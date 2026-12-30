import pytest

from app.agent import WorkflowAgent
from app.config import Settings
from app.seed import DEMO_TENANT, seed
from app.store import MemoryStore
from app.tools import Identity

OWNER = Identity(DEMO_TENANT, "owner-1", frozenset({"workflow_owner"}))
APPROVER = Identity(DEMO_TENANT, "approver-1", frozenset({"approver"}))
OTHER_APPROVER = Identity(DEMO_TENANT, "approver-2", frozenset({"approver"}))
OTHER_TENANT = Identity("TEN-OTHER", "owner-9", frozenset({"workflow_owner", "approver"}))


def run_input(**overrides):
    data = {"customer_ref": "CUST-0001", "amount_cents": 12500, "note": "Refund for a duplicate charge"}
    data.update(overrides)
    return data


@pytest.fixture
def store():
    s = MemoryStore()
    seed(s)
    return s


@pytest.fixture
def settings():
    return Settings(model_provider="offline", approval_ttl_minutes=1440)


@pytest.fixture
def agent(store, settings):
    return WorkflowAgent(store, settings)
