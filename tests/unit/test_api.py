import pytest
from fastapi.testclient import TestClient

from app import main
from app.agent import WorkflowAgent
from app.config import Settings
from app.seed import DEMO_TENANT, TEMPLATE_ID
from app.store import MemoryStore
from app.seed import seed

OWNER_H = {"X-Tenant-Id": DEMO_TENANT, "X-Actor-Id": "owner-1", "X-Roles": "workflow_owner"}
APPROVER_H = {"X-Tenant-Id": DEMO_TENANT, "X-Actor-Id": "approver-1", "X-Roles": "approver"}
APPROVER_2_H = {"X-Tenant-Id": DEMO_TENANT, "X-Actor-Id": "approver-2", "X-Roles": "approver"}
BODY = {"template_id": TEMPLATE_ID, "input": {"customer_ref": "CUST-0001", "amount_cents": 12500,
                                              "note": "Refund for a duplicate charge"}}


@pytest.fixture
def client():
    store = MemoryStore()
    seed(store)
    settings = Settings(model_provider="offline")
    main._state["store"] = store
    main._state["agent"] = WorkflowAgent(store, settings)
    return TestClient(main.app)


def _start(client):
    r = client.post("/v1/runs", json=BODY, headers=OWNER_H)
    assert r.status_code == 201
    return r.json()


def _pending_id(client):
    rows = client.get("/v1/approvals", params={"status": "pending"}, headers=APPROVER_H).json()
    assert len(rows) == 1
    return rows[0]["id"]


def test_health_endpoints(client):
    assert client.get("/health/live").json() == {"status": "ok"}
    ready = client.get("/health/ready").json()
    assert ready["model"] == "offline" and ready["store"] == "memory"


def test_missing_identity_headers_are_unauthenticated(client):
    r = client.get("/v1/templates")
    assert r.status_code == 401 and r.json()["code"] == "unauthenticated"


def test_list_and_get_seeded_template(client):
    templates = client.get("/v1/templates", headers=OWNER_H).json()
    assert [t["id"] for t in templates] == [TEMPLATE_ID]
    one = client.get(f"/v1/templates/{TEMPLATE_ID}", headers=OWNER_H).json()
    assert [s["kind"] for s in one["steps"]].count("approval") == 1
    assert client.get("/v1/templates/tpl-none", headers=OWNER_H).json()["code"] == "not_found"


def test_register_template_needs_owner_role(client):
    body = {"name": "vendor-onboarding", "steps": [{"name": "gate", "kind": "approval"}]}
    assert client.post("/v1/templates", json=body, headers=APPROVER_H).status_code == 403
    r = client.post("/v1/templates", json=body, headers=OWNER_H)
    assert r.status_code == 201 and r.json()["name"] == "vendor-onboarding"


def test_register_template_rejects_unknown_action_with_envelope(client):
    body = {"name": "bad", "steps": [{"name": "x", "kind": "action", "action": "wire_money"}]}
    r = client.post("/v1/templates", json=body, headers=OWNER_H)
    assert r.status_code == 422 and r.json()["code"] == "validation_error"


def test_start_run_validation_errors_use_the_envelope(client):
    bad = {"template_id": TEMPLATE_ID, "input": {"customer_ref": "bob", "amount_cents": 0}}
    r = client.post("/v1/runs", json=bad, headers=OWNER_H)
    assert r.status_code == 422 and r.json()["code"] == "validation_error"


def test_start_run_pauses_at_approval(client):
    run = _start(client)
    assert run["status"] == "waiting_approval"
    assert [c["step"] for c in run["completed"]] == ["reserve_funds", "validate_claim"]
    assert run["summary"].startswith(f"Run {run['id']}")


def test_approve_then_repeat_is_idempotent_over_http(client):
    run = _start(client)
    approval_id = _pending_id(client)
    first = client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "approve", "reason": "ok"}, headers=APPROVER_H)
    again = client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "approve"}, headers=APPROVER_H)
    assert first.status_code == 200 and first.json()["replayed"] is False
    assert again.status_code == 200 and again.json()["replayed"] is True
    done = client.get(f"/v1/runs/{run['id']}", headers=OWNER_H).json()
    assert done["status"] == "completed"


def test_conflicting_decision_returns_409(client):
    _start(client)
    approval_id = _pending_id(client)
    client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "reject"}, headers=APPROVER_H)
    r = client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "approve"}, headers=APPROVER_2_H)
    assert r.status_code == 409 and r.json()["code"] == "conflict"


def test_decision_needs_approver_role(client):
    _start(client)
    approval_id = _pending_id(client)
    r = client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "approve"}, headers=OWNER_H)
    assert r.status_code == 403


def test_rejected_run_exposes_compensation_and_history(client):
    run = _start(client)
    approval_id = _pending_id(client)
    client.post(f"/v1/approvals/{approval_id}/decision", json={"decision": "reject", "reason": "no"}, headers=APPROVER_H)
    view = client.get(f"/v1/runs/{run['id']}", headers=OWNER_H).json()
    assert view["status"] == "rejected" and view["compensations"][0]["compensation"] == "release_funds"
    decisions = client.get(f"/v1/runs/{run['id']}/decisions", headers=OWNER_H).json()
    assert [d["status"] for d in decisions] == ["rejected"]
    events = [a["event"] for a in client.get(f"/v1/runs/{run['id']}/audit", headers=OWNER_H).json()]
    assert "approval.decided" in events
    effects = client.get(f"/v1/runs/{run['id']}/effects", headers=OWNER_H).json()
    assert [e["kind"] for e in effects].count("compensate") == 1


def test_run_list_filter_and_not_found(client):
    _start(client)
    assert len(client.get("/v1/runs", params={"status": "waiting_approval"}, headers=OWNER_H).json()) == 1
    assert client.get("/v1/runs", params={"status": "completed"}, headers=OWNER_H).json() == []
    r = client.get("/v1/runs/run-none", headers=OWNER_H)
    assert r.status_code == 404 and r.json()["code"] == "not_found"
    assert client.get("/v1/runs/run-none/audit", headers=OWNER_H).status_code == 404


def test_openapi_documents_every_route_with_summary_and_tags(client):
    spec = client.get("/openapi.json").json()
    for path in ("/v1/templates", "/v1/runs", "/v1/approvals/{approval_id}/decision", "/v1/runs/{run_id}/audit"):
        assert path in spec["paths"]
    for path, methods in spec["paths"].items():
        if path.startswith("/health"):
            continue
        for method, op in methods.items():
            assert op.get("summary") and op.get("tags"), f"{method} {path} lacks summary or tags"
