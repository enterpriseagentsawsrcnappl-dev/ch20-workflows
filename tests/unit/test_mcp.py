import asyncio

from app import mcp_server
from app.agent import WorkflowAgent
from app.config import Settings
from app.seed import DEMO_TENANT, TEMPLATE_ID, seed
from app.store import MemoryStore


def _call(name, args):
    return asyncio.run(mcp_server.mcp.call_tool(name, args))


def test_mcp_server_exposes_the_workflow_tools():
    names = {t.name for t in asyncio.run(mcp_server.mcp.list_tools())}
    assert names == {"template.list", "run.start", "run.status", "approval.decide", "audit.trail"}


def test_mcp_start_run_and_decide_use_the_bound_agent():
    store = MemoryStore()
    seed(store)
    mcp_server.bind_agent(WorkflowAgent(store, Settings(model_provider="offline")))
    started = _call("run.start", {"tenant_id": DEMO_TENANT, "actor_id": "owner-1", "roles": ["workflow_owner"],
                                  "template_id": TEMPLATE_ID, "customer_ref": "CUST-0002", "amount_cents": 900})
    assert "waiting_approval" in str(started)
    approval = next(a for a in store.list("approval"))
    decided = _call("approval.decide", {"tenant_id": DEMO_TENANT, "actor_id": "approver-1", "roles": ["approver"],
                                        "approval_id": approval["id"], "decision": "approve"})
    assert "approved" in str(decided)
    trail = _call("audit.trail", {"tenant_id": DEMO_TENANT, "run_id": approval["run_id"]})
    assert "approval.decided" in str(trail)
