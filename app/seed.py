"""Synthetic demo data only: one refund-request template for one fake tenant."""

from __future__ import annotations

from app import tools
from app.store import Store

DEMO_TENANT = "TEN-DEMO"
TEMPLATE_ID = "tpl-refund-001"

REFUND_STEPS = [
    {"name": "reserve_funds", "kind": "action", "action": "reserve_funds"},
    {"name": "validate_claim", "kind": "action", "action": "validate_claim"},
    {"name": "finance_approval", "kind": "approval"},
    {"name": "issue_refund", "kind": "action", "action": "issue_refund"},
    {"name": "notify_customer", "kind": "action", "action": "notify_customer"},
]


def seed(store: Store) -> None:
    """Idempotent: writes the demo template once, keyed by a fixed id."""
    if store.get("template", TEMPLATE_ID) is not None:
        return
    store.put("template", {
        "id": TEMPLATE_ID,
        "tenant_id": DEMO_TENANT,
        "name": "refund-request",
        "steps": tools.normalize_steps(REFUND_STEPS),
        "created_by": "seed",
        "created_at": "2026-01-01T00:00:00+00:00",
    })
