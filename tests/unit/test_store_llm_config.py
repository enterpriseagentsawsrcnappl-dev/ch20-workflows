from app.config import Settings
from app.llm import OfflineSummarizer, build_summarizer
from app.store import MemoryStore, build_store


def test_memory_store_round_trip_and_kind_isolation():
    store = MemoryStore()
    rec = store.put("run", {"tenant_id": "T", "status": "running"})
    assert store.get("run", rec["id"])["status"] == "running"
    assert store.get("run", "missing") is None
    assert store.list("approval") == []
    assert [r["id"] for r in store.list("run")] == [rec["id"]]


def test_store_put_overwrites_the_same_id():
    store = MemoryStore()
    rec = store.put("run", {"id": "r1", "status": "running"})
    store.put("run", {**rec, "status": "completed"})
    assert store.get("run", "r1")["status"] == "completed"


def test_build_store_defaults_to_memory():
    assert isinstance(build_store(None), MemoryStore)


def test_offline_summary_names_status_steps_and_compensations():
    run = {"id": "r1", "template_name": "refund-request", "status": "rejected",
           "completed": [{"step": "reserve_funds"}], "compensations": [{"step": "reserve_funds", "status": "done"}],
           "failure": "step finance_approval: approval rejected"}
    text = OfflineSummarizer().summarize(run)
    assert "rejected" in text and "reserve_funds" in text and "approval rejected" in text


def test_offline_summary_handles_a_run_with_no_steps():
    text = OfflineSummarizer().summarize({"id": "r2", "template_name": "t", "status": "running"})
    assert "Completed steps: none" in text and "Compensated steps: none" in text


def test_default_summarizer_is_offline():
    assert build_summarizer(Settings(model_provider="offline")).name == "offline-template-v1"


def test_settings_defaults():
    s = Settings()
    assert s.model_provider == "offline" and s.approval_ttl_minutes == 1440 and s.allow_fault_injection is True
