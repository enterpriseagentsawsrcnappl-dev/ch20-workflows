"""Plain-Python tools. This is the only place domain side effects happen.

Templates, runs, approvals, the effect ledger (a synthetic stand-in for the systems a real
workflow would call) and the audit trail. The REST routes, the MCP tools and the LangGraph
graph all call these functions.

Deny by default: writes need a role on the caller's identity. Identity comes from headers set
by the gateway (see app/main.py), never from the request body.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from app.store import Store

MAX_STEPS = 20
SYSTEM_ACTOR = "workflow-engine"
ROLE_WORKFLOW_OWNER = "workflow_owner"
ROLE_APPROVER = "approver"

# Action name -> compensating action name (None: nothing to undo). Only these actions exist.
ACTION_SPECS: dict[str, str | None] = {
    "validate_claim": None,
    "reserve_funds": "release_funds",
    "issue_refund": "reverse_refund",
    "notify_customer": "send_correction_notice",
}


class WorkflowError(Exception):
    """Carries an HTTP-style status, a stable code and a message. Mapped to {"code", "message"} by the API."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


class ActionFailed(Exception):
    """A forward action did not complete. The graph compensates the steps completed before it."""


@dataclass(frozen=True)
class Identity:
    tenant_id: str
    actor_id: str
    roles: frozenset[str] = frozenset()


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime) -> str:
    return value.isoformat()


# ---- masking ---------------------------------------------------------------------------

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_CARD = re.compile(r"\b(?:\d[ -]?){13,16}\b")
_PHONE = re.compile(r"\+?\d{1,3}[ -]?\(?\d{2,4}\)?[ -]?\d{3}[ -]?\d{3,4}")


def mask_text(text: str) -> str:
    """Mask emails, card-like numbers and phone numbers before storage, audit or reply."""
    text = _EMAIL.sub("[email]", text)
    text = _CARD.sub("[card]", text)
    return _PHONE.sub("[phone]", text)


def _mask_detail(detail: dict[str, Any]) -> dict[str, Any]:
    return {k: mask_text(v) if isinstance(v, str) else v for k, v in detail.items()}


# ---- authorisation and validation ------------------------------------------------------

def require_role(identity: Identity, role: str) -> None:
    if role not in identity.roles:
        raise WorkflowError(403, "forbidden", f"role '{role}' is required for this action")


def normalize_steps(steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not 1 <= len(steps) <= MAX_STEPS:
        raise WorkflowError(422, "validation_error", f"a template needs 1 to {MAX_STEPS} steps")
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for step in steps:
        name, kind, action = step.get("name"), step.get("kind"), step.get("action")
        if not name or name in seen:
            raise WorkflowError(422, "validation_error", "step names must be non-empty and unique")
        seen.add(name)
        if kind == "approval":
            if action is not None:
                raise WorkflowError(422, "validation_error", f"approval step '{name}' takes no action")
            out.append({"name": name, "kind": "approval", "action": None})
        elif kind == "action":
            if action not in ACTION_SPECS:
                raise WorkflowError(422, "validation_error", f"step '{name}' uses an unknown action")
            out.append({"name": name, "kind": "action", "action": action})
        else:
            raise WorkflowError(422, "validation_error", f"step '{name}' has an unknown kind")
    return out


# ---- templates -------------------------------------------------------------------------

def register_template(store: Store, identity: Identity, name: str, steps: list[dict[str, Any]]) -> dict[str, Any]:
    require_role(identity, ROLE_WORKFLOW_OWNER)
    if not name.strip():
        raise WorkflowError(422, "validation_error", "template name is required")
    return store.put("template", {
        "tenant_id": identity.tenant_id,
        "name": name.strip(),
        "steps": normalize_steps(steps),
        "created_by": identity.actor_id,
        "created_at": _iso(now_utc()),
    })


def get_template(store: Store, tenant_id: str, template_id: str) -> dict[str, Any]:
    rec = store.get("template", template_id)
    if rec is None or rec["tenant_id"] != tenant_id:
        raise WorkflowError(404, "not_found", "template not found")
    return rec


def list_templates(store: Store, tenant_id: str) -> list[dict[str, Any]]:
    return [t for t in store.list("template") if t["tenant_id"] == tenant_id]


# ---- runs ------------------------------------------------------------------------------

def create_run(store: Store, identity: Identity, template: dict[str, Any], run_input: dict[str, Any],
               allow_fault_injection: bool) -> dict[str, Any]:
    require_role(identity, ROLE_WORKFLOW_OWNER)
    fault = run_input.get("simulate_failure")
    if fault:
        if not allow_fault_injection:
            raise WorkflowError(422, "validation_error", "fault injection is disabled")
        if fault not in {s["name"] for s in template["steps"] if s["kind"] == "action"}:
            raise WorkflowError(422, "validation_error", "simulate_failure must name an action step")
    clean = {
        "customer_ref": run_input["customer_ref"],
        "amount_cents": run_input["amount_cents"],
        "note": mask_text(run_input.get("note") or ""),
        "simulate_failure": fault,
    }
    now = _iso(now_utc())
    run = store.put("run", {
        "tenant_id": identity.tenant_id,
        "template_id": template["id"],
        "template_name": template["name"],
        "steps": template["steps"],
        "status": "running",
        "started_by": identity.actor_id,
        "input": clean,
        "current_step": None,
        "completed": [],
        "compensations": [],
        "failure": None,
        "created_at": now,
        "updated_at": now,
    })
    audit(store, identity.tenant_id, run["id"], "run.started", identity.actor_id,
          {"template_id": template["id"], "customer_ref": clean["customer_ref"]})
    return run


def get_run(store: Store, tenant_id: str, run_id: str) -> dict[str, Any]:
    rec = store.get("run", run_id)
    if rec is None or rec["tenant_id"] != tenant_id:
        raise WorkflowError(404, "not_found", "run not found")
    return rec


def list_runs(store: Store, tenant_id: str, status: str | None = None) -> list[dict[str, Any]]:
    return [r for r in store.list("run") if r["tenant_id"] == tenant_id and (status is None or r["status"] == status)]


def set_run(store: Store, run: dict[str, Any], **changes: Any) -> dict[str, Any]:
    return store.put("run", {**run, **changes, "updated_at": _iso(now_utc())})


def record_step_done(store: Store, run: dict[str, Any], step: dict[str, Any]) -> dict[str, Any]:
    completed = run["completed"] + [{"step": step["name"], "action": step["action"]}]
    audit(store, run["tenant_id"], run["id"], "step.completed", SYSTEM_ACTOR, {"step": step["name"]})
    return set_run(store, run, completed=completed, current_step=None)


def record_compensation(store: Store, run: dict[str, Any], record: dict[str, Any]) -> dict[str, Any]:
    event = "compensation.performed" if record["status"] == "done" else "compensation.failed"
    audit(store, run["tenant_id"], run["id"], event, SYSTEM_ACTOR,
          {"step": record["step"], "compensation": record["compensation"], "error": record.get("error") or ""})
    return set_run(store, run, compensations=run["compensations"] + [record])


def finish_run(store: Store, run: dict[str, Any], status: str, failure: str | None) -> dict[str, Any]:
    audit(store, run["tenant_id"], run["id"], "run.finished", SYSTEM_ACTOR,
          {"status": status, "reason": failure or "none"})
    return set_run(store, run, status=status, failure=failure, current_step=None)


# ---- approvals -------------------------------------------------------------------------

def open_approval(store: Store, run: dict[str, Any], step_name: str, ttl_minutes: int) -> dict[str, Any]:
    """Idempotent per (run, step): a resumed graph finds the approval it already opened."""
    for existing in store.list("approval"):
        if existing["run_id"] == run["id"] and existing["step"] == step_name:
            return existing
    now = now_utc()
    rec = store.put("approval", {
        "tenant_id": run["tenant_id"],
        "run_id": run["id"],
        "step": step_name,
        "status": "pending",
        "decision": None,
        "decided_by": None,
        "decided_at": None,
        "reason": None,
        "expires_at": _iso(now + timedelta(minutes=ttl_minutes)),
        "created_at": _iso(now),
    })
    audit(store, run["tenant_id"], run["id"], "approval.opened", SYSTEM_ACTOR, {"step": step_name, "approval_id": rec["id"]})
    return rec


def get_approval(store: Store, tenant_id: str, approval_id: str) -> dict[str, Any]:
    rec = store.get("approval", approval_id)
    if rec is None or rec["tenant_id"] != tenant_id:
        raise WorkflowError(404, "not_found", "approval not found")
    return rec


def list_approvals(store: Store, tenant_id: str, status: str | None = None) -> list[dict[str, Any]]:
    return [a for a in store.list("approval") if a["tenant_id"] == tenant_id and (status is None or a["status"] == status)]


def approvals_for_run(store: Store, tenant_id: str, run_id: str) -> list[dict[str, Any]]:
    return [a for a in store.list("approval") if a["tenant_id"] == tenant_id and a["run_id"] == run_id]


def is_expired(approval: dict[str, Any]) -> bool:
    return now_utc() >= datetime.fromisoformat(approval["expires_at"])


def record_decision(store: Store, approval: dict[str, Any], decided_by: str, decision: str,
                    status: str, reason: str | None) -> dict[str, Any]:
    updated = {**approval, "status": status, "decision": decision, "decided_by": decided_by,
               "decided_at": _iso(now_utc()), "reason": reason}
    store.put("approval", updated)
    audit(store, approval["tenant_id"], approval["run_id"], "approval.decided", decided_by,
          {"approval_id": approval["id"], "step": approval["step"], "decision": decision, "status": status})
    return updated


# ---- effects (synthetic ledger) and audit ---------------------------------------------

def write_effect(store: Store, run: dict[str, Any], action: str, kind: str, step: str) -> dict[str, Any]:
    """Record a side effect in the ledger. The only write to the synthetic external systems."""
    return store.put("effect", {"tenant_id": run["tenant_id"], "run_id": run["id"], "step": step,
                                "action": action, "kind": kind, "status": "done", "at": _iso(now_utc())})


def perform_action(store: Store, run: dict[str, Any], step: dict[str, Any]) -> None:
    if run["input"].get("simulate_failure") == step["name"]:
        raise ActionFailed(f"simulated failure of {step['action']}")
    write_effect(store, run, step["action"], "perform", step["name"])


def compensate_action(store: Store, run: dict[str, Any], completed: dict[str, Any]) -> dict[str, Any]:
    """Undo one completed step. Raises if the undo fails; the caller records that as a failed compensation."""
    compensation = ACTION_SPECS[completed["action"]]
    if compensation is None:
        raise ValueError("step has no compensation")
    write_effect(store, run, compensation, "compensate", completed["step"])
    return {"step": completed["step"], "action": completed["action"], "compensation": compensation, "status": "done"}


def audit(store: Store, tenant_id: str, run_id: str, event: str, actor: str, detail: dict[str, Any]) -> dict[str, Any]:
    return store.put("audit", {"tenant_id": tenant_id, "run_id": run_id, "event": event, "actor": actor,
                               "detail": _mask_detail(detail), "at": _iso(now_utc())})


def audit_trail(store: Store, tenant_id: str, run_id: str) -> list[dict[str, Any]]:
    return [a for a in store.list("audit") if a["tenant_id"] == tenant_id and a["run_id"] == run_id]


def effects_for_run(store: Store, tenant_id: str, run_id: str) -> list[dict[str, Any]]:
    return [e for e in store.list("effect") if e["tenant_id"] == tenant_id and e["run_id"] == run_id]
