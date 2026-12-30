"""Approval-gated workflow runner, implemented as a LangGraph StateGraph.

Each registered template becomes one graph: a node per step, in order. An approval node pauses the
run with LangGraph's interrupt(); the run stays in the checkpointer until an approver's decision
is recorded and the graph is resumed with that decision. Any rejection, expiry or failed action
sends the run to a compensate node, which undoes every completed step in reverse order, then to finish,
which records the final status. No step after an approval point runs before the decision exists.

Graph state holds only the control flow (run id, outcome, reason). Durable facts live in the store
(run record, approvals, effect ledger, audit trail), so a restarted process can still answer reads.
"""

from __future__ import annotations

import json
import threading
from typing import Any, TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from app import tools
from app.config import Settings
from app.llm import Summarizer, build_summarizer
from app.store import Store
from app.tools import Identity, WorkflowError


class RunState(TypedDict, total=False):
    run_id: str
    outcome: str | None                # None while running; "rejected" or "failed" once compensation is needed
    reason: str | None
    compensation_failures: list[str]


def build_graph(store: Store, steps: list[dict[str, Any]], checkpointer: Any, ttl_minutes: int):
    def action_node(index: int):
        step = steps[index]

        def node(state: RunState) -> dict[str, Any]:
            run = tools.set_run(store, store.get("run", state["run_id"]), current_step=step["name"])
            try:
                tools.perform_action(store, run, step)
            except tools.ActionFailed as exc:
                tools.audit(store, run["tenant_id"], run["id"], "step.failed", tools.SYSTEM_ACTOR,
                            {"step": step["name"], "error": str(exc)})
                return {"outcome": "failed", "reason": f"step {step['name']} failed: {exc}"}
            tools.record_step_done(store, run, step)
            return {}

        return node

    def approval_node(index: int):
        step = steps[index]

        def node(state: RunState) -> dict[str, Any]:
            run = store.get("run", state["run_id"])
            approval = tools.open_approval(store, run, step["name"], ttl_minutes)  # idempotent on resume
            if run["status"] != "waiting_approval":
                tools.set_run(store, run, status="waiting_approval", current_step=step["name"])
            # First pass: pauses here. Resume: returns the value passed in Command(resume=...).
            decision = interrupt({"approval_id": approval["id"], "step": step["name"]})["decision"]
            tools.set_run(store, store.get("run", state["run_id"]), status="running")
            if decision == "approve":
                return {}
            reason = "approval expired" if decision == "expire" else "approval rejected"
            return {"outcome": "rejected", "reason": f"step {step['name']}: {reason}"}

        return node

    def compensate(state: RunState) -> dict[str, Any]:
        run = store.get("run", state["run_id"])
        failures: list[str] = []
        for item in reversed(run["completed"]):
            compensation = tools.ACTION_SPECS[item["action"]]
            if compensation is None:
                continue
            try:
                record = tools.compensate_action(store, run, item)
            except Exception as exc:  # noqa: BLE001 - every failure is recorded and reported, never hidden
                record = {"step": item["step"], "action": item["action"], "compensation": compensation,
                          "status": "failed", "error": str(exc)}
                failures.append(item["step"])
            run = tools.record_compensation(store, run, record)
        return {"compensation_failures": failures}

    def finish(state: RunState) -> dict[str, Any]:
        run = store.get("run", state["run_id"])
        failures = state.get("compensation_failures") or []
        reason = state.get("reason")
        if failures:
            status = "compensation_failed"
            reason = f"{reason or 'run stopped'}; compensation failed for {', '.join(failures)}"
        elif state.get("outcome"):
            status = state["outcome"]
        else:
            status = "completed"
        tools.finish_run(store, run, status, reason)
        return {}

    graph = StateGraph(RunState)
    names = [f"step_{i}" for i in range(len(steps))]
    for i, step in enumerate(steps):
        graph.add_node(names[i], action_node(i) if step["kind"] == "action" else approval_node(i))
    graph.add_node("compensate", compensate)
    graph.add_node("finish", finish)

    graph.add_edge(START, names[0])
    for i, name in enumerate(names):
        following = names[i + 1] if i + 1 < len(names) else "finish"

        def route(state: RunState, following: str = following) -> str:
            return "compensate" if state.get("outcome") else following

        graph.add_conditional_edges(name, route, {"compensate": "compensate", following: following})
    graph.add_edge("compensate", "finish")
    graph.add_edge("finish", END)
    return graph.compile(checkpointer=checkpointer)


class WorkflowAgent:
    """Starts runs and applies approval decisions. Writes are serialised within the process."""

    def __init__(self, store: Store, settings: Settings, checkpointer: Any = None,
                 summarizer: Summarizer | None = None) -> None:
        self._store = store
        self._settings = settings
        self._checkpointer = checkpointer or InMemorySaver()
        self._summarizer = summarizer or build_summarizer(settings)
        self._graphs: dict[str, Any] = {}
        self._lock = threading.RLock()

    @property
    def store(self) -> Store:
        return self._store

    def _graph(self, steps: list[dict[str, Any]]):
        key = json.dumps(steps, sort_keys=True)
        if key not in self._graphs:
            self._graphs[key] = build_graph(self._store, steps, self._checkpointer, self._settings.approval_ttl_minutes)
        return self._graphs[key]

    def _resume(self, run: dict[str, Any], decision: str) -> None:
        config = {"configurable": {"thread_id": run["id"]}}
        self._graph(run["steps"]).invoke(Command(resume={"decision": decision}), config)

    def start_run(self, identity: Identity, template_id: str, run_input: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            tools.require_role(identity, tools.ROLE_WORKFLOW_OWNER)
            template = tools.get_template(self._store, identity.tenant_id, template_id)
            run = tools.create_run(self._store, identity, template, run_input, self._settings.allow_fault_injection)
            initial: RunState = {"run_id": run["id"], "outcome": None, "reason": None, "compensation_failures": []}
            self._graph(run["steps"]).invoke(initial, {"configurable": {"thread_id": run["id"]}})
            return tools.get_run(self._store, identity.tenant_id, run["id"])

    def decide(self, identity: Identity, approval_id: str, decision: str, reason: str | None) -> tuple[dict[str, Any], bool]:
        """Record an approver's decision and resume the run. Returns (approval, replayed)."""
        if decision not in ("approve", "reject"):
            raise WorkflowError(422, "validation_error", "decision must be 'approve' or 'reject'")
        with self._lock:
            tools.require_role(identity, tools.ROLE_APPROVER)
            approval = tools.get_approval(self._store, identity.tenant_id, approval_id)
            run = tools.get_run(self._store, identity.tenant_id, approval["run_id"])
            if identity.actor_id == run["started_by"]:
                raise WorkflowError(403, "segregation_of_duties", "the person who started a run cannot approve its steps")

            if approval["status"] != "pending":
                same = approval["decision"] == decision and approval["decided_by"] == identity.actor_id
                if same and approval["status"] in ("approved", "rejected"):
                    return approval, True  # repeated submission of the same decision: no second effect
                if approval["status"] == "expired":
                    raise WorkflowError(409, "approval_expired", "the approval window has expired")
                raise WorkflowError(409, "conflict", f"approval is already {approval['status']}")

            if tools.is_expired(approval):
                tools.record_decision(self._store, approval, tools.SYSTEM_ACTOR, "expire", "expired",
                                      "approval window elapsed")
                self._resume(run, "expire")
                raise WorkflowError(409, "approval_expired", "the approval window has expired; the run was compensated")

            status = "approved" if decision == "approve" else "rejected"
            updated = tools.record_decision(self._store, approval, identity.actor_id, decision, status, reason)
            self._resume(run, decision)
            return updated, False

    def run_view(self, run: dict[str, Any]) -> dict[str, Any]:
        return {**run, "summary": self._summarizer.summarize(run)}
