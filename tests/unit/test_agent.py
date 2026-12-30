"""Graph behaviour: approval pauses, compensation, idempotent decisions and the audit trail."""

import pytest

from app import tools
from app.agent import WorkflowAgent
from app.config import Settings
from app.seed import TEMPLATE_ID
from app.tools import Identity, WorkflowError
from tests.unit.conftest import APPROVER, OTHER_APPROVER, OWNER, run_input


def _start(agent, **overrides):
    return agent.start_run(OWNER, TEMPLATE_ID, run_input(**overrides))


def _pending(agent, store, run_id):
    rows = [a for a in tools.approvals_for_run(store, OWNER.tenant_id, run_id) if a["status"] == "pending"]
    assert len(rows) == 1
    return rows[0]


def _effects(store, run_id, kind=None):
    return [(e["action"], e["kind"]) for e in tools.effects_for_run(store, OWNER.tenant_id, run_id)
            if kind is None or e["kind"] == kind]


def _events(store, run_id):
    return [a["event"] for a in tools.audit_trail(store, OWNER.tenant_id, run_id)]


def test_ac_no_step_after_approval_runs_before_decision(agent, store):
    run = _start(agent)
    assert run["status"] == "waiting_approval"
    assert [c["step"] for c in run["completed"]] == ["reserve_funds", "validate_claim"]
    performed = [action for action, kind in _effects(store, run["id"]) if kind == "perform"]
    assert performed == ["reserve_funds", "validate_claim"]
    assert _pending(agent, store, run["id"])["step"] == "finance_approval"


def test_ac_later_steps_run_only_after_the_recorded_decision(agent, store):
    run = _start(agent)
    approval = _pending(agent, store, run["id"])
    agent.decide(APPROVER, approval["id"], "approve", "checked against ticket")
    events = _events(store, run["id"])
    assert events.index("approval.decided") < events.index("step.completed", events.index("approval.decided"))
    assert ("issue_refund", "perform") in _effects(store, run["id"])


def test_approve_completes_every_step_without_compensation(agent, store):
    run = _start(agent)
    agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "approve", None)
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "completed"
    assert [c["step"] for c in done["completed"]] == ["reserve_funds", "validate_claim", "issue_refund", "notify_customer"]
    assert _effects(store, run["id"], kind="compensate") == []


def test_ac_rejected_approval_compensates_every_completed_step(agent, store):
    run = _start(agent)
    agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "reject", "amount not supported")
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "rejected"
    # validate_claim has nothing to undo; reserve_funds is the only compensable completed step.
    assert [c["step"] for c in done["compensations"]] == ["reserve_funds"]
    assert done["compensations"][0]["status"] == "done"
    assert _effects(store, run["id"], kind="compensate") == [("release_funds", "compensate")]
    assert ("issue_refund", "perform") not in _effects(store, run["id"])
    assert done["failure"] == "step finance_approval: approval rejected"


def test_failure_after_approval_compensates_in_reverse_order(agent, store):
    run = _start(agent, simulate_failure="notify_customer")
    agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "approve", None)
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "failed"
    assert "notify_customer" in done["failure"]
    assert [c["step"] for c in done["compensations"]] == ["issue_refund", "reserve_funds"]
    assert _effects(store, run["id"], kind="compensate") == [("reverse_refund", "compensate"), ("release_funds", "compensate")]


def test_failed_first_step_compensates_nothing(agent, store):
    run = _start(agent, simulate_failure="reserve_funds")
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "failed" and done["completed"] == [] and done["compensations"] == []
    assert _effects(store, run["id"]) == []


def test_ac_repeated_decision_is_idempotent(agent, store):
    run = _start(agent)
    approval = _pending(agent, store, run["id"])
    first, replayed_first = agent.decide(APPROVER, approval["id"], "approve", None)
    second, replayed_second = agent.decide(APPROVER, approval["id"], "approve", None)
    assert replayed_first is False and replayed_second is True
    assert first["status"] == second["status"] == "approved"
    assert _effects(store, run["id"]).count(("issue_refund", "perform")) == 1
    assert _events(store, run["id"]).count("approval.decided") == 1


def test_conflicting_decision_is_rejected_with_409(agent, store):
    run = _start(agent)
    approval = _pending(agent, store, run["id"])
    agent.decide(APPROVER, approval["id"], "approve", None)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(APPROVER, approval["id"], "reject", None)
    assert exc.value.status == 409 and exc.value.code == "conflict"


def test_other_approver_cannot_repeat_a_decision(agent, store):
    run = _start(agent)
    approval = _pending(agent, store, run["id"])
    agent.decide(APPROVER, approval["id"], "approve", None)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(OTHER_APPROVER, approval["id"], "approve", None)
    assert exc.value.code == "conflict"


def test_ac_every_decision_appears_in_the_audit_trail(agent, store):
    run = _start(agent)
    agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "reject", "not in policy")
    decided = [a for a in tools.audit_trail(store, OWNER.tenant_id, run["id"]) if a["event"] == "approval.decided"]
    assert len(decided) == 1
    assert decided[0]["actor"] == APPROVER.actor_id
    assert decided[0]["detail"]["decision"] == "reject" and decided[0]["detail"]["status"] == "rejected"


def test_expired_approval_is_compensated_and_reported(store):
    agent = WorkflowAgent(store, Settings(model_provider="offline", approval_ttl_minutes=0))
    run = _start(agent)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "approve", None)
    assert exc.value.status == 409 and exc.value.code == "approval_expired"
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "rejected" and "expired" in done["failure"]
    assert [c["step"] for c in done["compensations"]] == ["reserve_funds"]
    assert tools.approvals_for_run(store, OWNER.tenant_id, run["id"])[0]["status"] == "expired"


def test_decision_after_expiry_is_reported_as_expired(store):
    agent = WorkflowAgent(store, Settings(model_provider="offline", approval_ttl_minutes=0))
    run = _start(agent)
    approval = tools.approvals_for_run(store, OWNER.tenant_id, run["id"])[0]
    with pytest.raises(WorkflowError):
        agent.decide(APPROVER, approval["id"], "approve", None)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(APPROVER, approval["id"], "approve", None)
    assert exc.value.code == "approval_expired"


def test_segregation_of_duties_blocks_the_starter(agent, store):
    run = _start(agent)
    same_person = Identity(OWNER.tenant_id, OWNER.actor_id, frozenset({"approver"}))
    with pytest.raises(WorkflowError) as exc:
        agent.decide(same_person, _pending(agent, store, run["id"])["id"], "approve", None)
    assert exc.value.status == 403 and exc.value.code == "segregation_of_duties"


def test_invalid_decision_value_is_rejected(agent, store):
    run = _start(agent)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "maybe", None)
    assert exc.value.status == 422


def test_compensation_failure_is_reported_not_hidden(agent, store, monkeypatch):
    original = tools.write_effect

    def flaky(store_, run, action, kind, step):
        if kind == "compensate":
            raise RuntimeError("ledger unavailable")
        return original(store_, run, action, kind, step)

    monkeypatch.setattr(tools, "write_effect", flaky)
    run = _start(agent)
    agent.decide(APPROVER, _pending(agent, store, run["id"])["id"], "reject", None)
    done = tools.get_run(store, OWNER.tenant_id, run["id"])
    assert done["status"] == "compensation_failed"
    assert done["compensations"][0]["status"] == "failed" and "ledger unavailable" in done["compensations"][0]["error"]
    assert "compensation failed for reserve_funds" in done["failure"]
    assert "compensation.failed" in _events(store, run["id"])


def test_owner_cannot_decide_and_approver_cannot_start(agent, store):
    run = _start(agent)
    with pytest.raises(WorkflowError) as exc:
        agent.decide(OWNER, _pending(agent, store, run["id"])["id"], "approve", None)
    assert exc.value.status == 403
    with pytest.raises(WorkflowError) as exc:
        agent.start_run(APPROVER, TEMPLATE_ID, run_input())
    assert exc.value.status == 403


def test_other_tenant_cannot_see_or_decide(agent, store):
    run = _start(agent)
    other = Identity("TEN-OTHER", "approver-9", frozenset({"approver"}))
    with pytest.raises(WorkflowError) as exc:
        agent.decide(other, _pending(agent, store, run["id"])["id"], "approve", None)
    assert exc.value.status == 404


def test_start_run_with_unknown_template_is_404(agent):
    with pytest.raises(WorkflowError) as exc:
        agent.start_run(OWNER, "tpl-missing", run_input())
    assert exc.value.status == 404


def test_run_view_adds_a_summary_without_changing_status(agent, store):
    run = _start(agent)
    view = agent.run_view(run)
    assert view["status"] == "waiting_approval" and "reserve_funds" in view["summary"]
