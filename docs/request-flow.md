# Request flow: start a run, approve, compensate

A run pauses at its approval point. The decision is recorded first, then the graph resumes with that decision.

```mermaid
sequenceDiagram
  participant Owner as Workflow owner
  participant API as FastAPI
  participant Agent as WorkflowAgent
  participant G as LangGraph graph
  participant T as tools.py
  participant Approver as Approver
  Owner->>API: POST /v1/runs with template and input
  API->>Agent: start_run (role workflow_owner)
  Agent->>T: create_run, masks note, audit run.started
  Agent->>G: invoke
  G->>T: reserve_funds, validate_claim (effects written)
  G->>T: open approval finance_approval (idempotent)
  G-->>Agent: paused by interrupt
  Agent-->>API: run status waiting_approval
  Approver->>API: POST /v1/approvals/{id}/decision approve
  API->>Agent: decide (role approver, not the starter)
  Agent->>T: record_decision, audit approval.decided
  Agent->>G: resume with decision approve
  G->>T: issue_refund, notify_customer
  G->>T: finish, status completed
  Agent-->>API: approval with replayed false
```

Reject, expiry or a failed action takes the other path: the graph routes to `compensate`, which undoes completed steps in reverse order, then to `finish`. A repeated identical decision returns `replayed: true` and does not resume the graph again.
