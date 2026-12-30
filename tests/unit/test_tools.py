import pytest

from app import tools
from app.seed import DEMO_TENANT, TEMPLATE_ID
from app.tools import Identity, WorkflowError
from tests.unit.conftest import APPROVER, OWNER, OTHER_TENANT, run_input


def _template(store):
    return store.get("template", TEMPLATE_ID)


def test_mask_text_masks_email_phone_and_card():
    text = "mail jane.doe@example.com, card 4111 1111 1111 1111, phone +1 555 010 2030"
    masked = tools.mask_text(text)
    assert "jane.doe" not in masked and "4111" not in masked and "2030" not in masked
    assert "[email]" in masked and "[card]" in masked and "[phone]" in masked


def test_mask_text_keeps_plain_text():
    assert tools.mask_text("Refund for a duplicate charge") == "Refund for a duplicate charge"


def test_normalize_steps_accepts_valid_steps():
    steps = tools.normalize_steps([{"name": "reserve", "kind": "action", "action": "reserve_funds"},
                                   {"name": "gate", "kind": "approval"}])
    assert steps[1] == {"name": "gate", "kind": "approval", "action": None}


def test_normalize_steps_rejects_unknown_action():
    with pytest.raises(WorkflowError) as exc:
        tools.normalize_steps([{"name": "x", "kind": "action", "action": "wire_money"}])
    assert exc.value.status == 422 and exc.value.code == "validation_error"


def test_normalize_steps_rejects_duplicate_or_empty_names():
    with pytest.raises(WorkflowError):
        tools.normalize_steps([{"name": "a", "kind": "approval"}, {"name": "a", "kind": "approval"}])
    with pytest.raises(WorkflowError):
        tools.normalize_steps([{"name": "", "kind": "approval"}])


def test_normalize_steps_rejects_action_on_approval_step():
    with pytest.raises(WorkflowError):
        tools.normalize_steps([{"name": "gate", "kind": "approval", "action": "issue_refund"}])


def test_normalize_steps_rejects_unknown_kind_and_too_many_steps():
    with pytest.raises(WorkflowError):
        tools.normalize_steps([{"name": "x", "kind": "sleep"}])
    with pytest.raises(WorkflowError):
        tools.normalize_steps([{"name": f"s{i}", "kind": "approval"} for i in range(tools.MAX_STEPS + 1)])
    with pytest.raises(WorkflowError):
        tools.normalize_steps([])


def test_require_role_denies_missing_role():
    with pytest.raises(WorkflowError) as exc:
        tools.require_role(APPROVER, "workflow_owner")
    assert exc.value.status == 403 and exc.value.code == "forbidden"


def test_register_template_requires_owner_and_a_name(store):
    with pytest.raises(WorkflowError) as exc:
        tools.register_template(store, APPROVER, "t", [{"name": "g", "kind": "approval"}])
    assert exc.value.status == 403
    with pytest.raises(WorkflowError) as exc:
        tools.register_template(store, OWNER, "   ", [{"name": "g", "kind": "approval"}])
    assert exc.value.status == 422


def test_register_template_stores_normalised_steps(store):
    rec = tools.register_template(store, OWNER, " refunds ", [{"name": "g", "kind": "approval"}])
    assert rec["name"] == "refunds" and rec["tenant_id"] == DEMO_TENANT and rec["steps"][0]["kind"] == "approval"


def test_templates_are_scoped_to_tenant(store):
    assert [t["id"] for t in tools.list_templates(store, DEMO_TENANT)] == [TEMPLATE_ID]
    assert tools.list_templates(store, "TEN-OTHER") == []
    with pytest.raises(WorkflowError) as exc:
        tools.get_template(store, "TEN-OTHER", TEMPLATE_ID)
    assert exc.value.status == 404


def test_create_run_masks_note_before_storage(store):
    run = tools.create_run(store, OWNER, _template(store),
                           run_input(note="contact jane.doe@example.com"), allow_fault_injection=True)
    assert run["input"]["note"] == "contact [email]"
    assert run["status"] == "running" and run["completed"] == [] and run["compensations"] == []


def test_fault_injection_must_name_an_action_step(store):
    with pytest.raises(WorkflowError):
        tools.create_run(store, OWNER, _template(store), run_input(simulate_failure="finance_approval"),
                         allow_fault_injection=True)


def test_fault_injection_can_be_disabled(store):
    with pytest.raises(WorkflowError) as exc:
        tools.create_run(store, OWNER, _template(store), run_input(simulate_failure="issue_refund"),
                         allow_fault_injection=False)
    assert exc.value.status == 422


def test_get_run_checks_tenant(store):
    run = tools.create_run(store, OWNER, _template(store), run_input(), allow_fault_injection=True)
    with pytest.raises(WorkflowError) as exc:
        tools.get_run(store, OTHER_TENANT.tenant_id, run["id"])
    assert exc.value.status == 404


def test_list_runs_filters_by_status(store):
    run = tools.create_run(store, OWNER, _template(store), run_input(), allow_fault_injection=True)
    assert [r["id"] for r in tools.list_runs(store, DEMO_TENANT, "running")] == [run["id"]]
    assert tools.list_runs(store, DEMO_TENANT, "completed") == []


def test_open_approval_is_idempotent_per_run_and_step(store):
    run = tools.create_run(store, OWNER, _template(store), run_input(), allow_fault_injection=True)
    first = tools.open_approval(store, run, "finance_approval", 60)
    second = tools.open_approval(store, run, "finance_approval", 60)
    assert first["id"] == second["id"]
    assert len(tools.approvals_for_run(store, DEMO_TENANT, run["id"])) == 1
    assert first["status"] == "pending" and first["decision"] is None


def test_compensate_action_refuses_a_step_without_compensation(store):
    run = tools.create_run(store, OWNER, _template(store), run_input(), allow_fault_injection=True)
    with pytest.raises(ValueError):
        tools.compensate_action(store, run, {"step": "validate_claim", "action": "validate_claim"})


def test_identity_roles_default_to_none():
    assert Identity("T", "A").roles == frozenset()
