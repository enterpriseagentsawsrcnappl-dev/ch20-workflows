"""MCP server exposing the workflow tools (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
The host fills in tenant_id, actor_id and roles from its verified session; the model never sets them
on its own. The tools call the same functions as the REST routes (app/tools.py and app/agent.py).
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from app import tools
from app.agent import WorkflowAgent
from app.config import get_settings
from app.seed import seed
from app.store import build_store
from app.tools import Identity

mcp = FastMCP("approval-workflows")
_agent: WorkflowAgent | None = None


def bind_agent(agent: WorkflowAgent) -> None:
    global _agent
    _agent = agent


def _a() -> WorkflowAgent:
    global _agent
    if _agent is None:
        settings = get_settings()
        store = build_store(settings.database_url)
        seed(store)
        bind_agent(WorkflowAgent(store, settings))
    assert _agent is not None
    return _agent


def _identity(tenant_id: str, actor_id: str, roles: list[str]) -> Identity:
    return Identity(tenant_id=tenant_id, actor_id=actor_id, roles=frozenset(roles))


@mcp.tool(name="template.list")
def template_list(tenant_id: str) -> list[dict[str, Any]]:
    """Workflow templates of the tenant, with their ordered steps."""
    return tools.list_templates(_a().store, tenant_id)


@mcp.tool(name="run.start")
def run_start(tenant_id: str, actor_id: str, roles: list[str], template_id: str,
              customer_ref: str, amount_cents: int, note: str = "") -> dict[str, Any]:
    """Start a run of a template. It pauses at the first approval point. Needs role workflow_owner."""
    run_input = {"customer_ref": customer_ref, "amount_cents": amount_cents, "note": note}
    run = _a().start_run(_identity(tenant_id, actor_id, roles), template_id, run_input)
    return _a().run_view(run)


@mcp.tool(name="run.status")
def run_status(tenant_id: str, run_id: str) -> dict[str, Any]:
    """Status, completed steps, compensations and the summary of one run."""
    return _a().run_view(tools.get_run(_a().store, tenant_id, run_id))


@mcp.tool(name="approval.decide")
def approval_decide(tenant_id: str, actor_id: str, roles: list[str], approval_id: str,
                    decision: str, reason: str = "") -> dict[str, Any]:
    """Approve or reject a pending step. Needs role approver. decision is 'approve' or 'reject'."""
    approval, replayed = _a().decide(_identity(tenant_id, actor_id, roles), approval_id, decision, reason or None)
    return {**approval, "replayed": replayed}


@mcp.tool(name="audit.trail")
def audit_trail(tenant_id: str, run_id: str) -> list[dict[str, Any]]:
    """Audit trail of one run: steps, approvals, decisions and compensations."""
    tools.get_run(_a().store, tenant_id, run_id)
    return tools.audit_trail(_a().store, tenant_id, run_id)


if __name__ == "__main__":
    mcp.run()
