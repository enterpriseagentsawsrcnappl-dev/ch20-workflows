// Excerpts are copied from the real files in ch20-workflows/app. Each excerpt is short and unchanged except for elided lines marked with "...".

export interface CodeFile {
  path: string;
  role: string;
  excerpt: string;
  excerptFrom: string;
}

export const CODE_LAYOUT: CodeFile[] = [
  {
    path: 'app/config.py',
    role: 'Settings read from WORKFLOW_ environment variables: database URL, model provider, approval TTL and fault-injection switch.',
    excerptFrom: 'app/config.py',
    excerpt: `class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="WORKFLOW_", extra="ignore")

    database_url: str | None = None          # None: in-memory store (tests, local demo)
    model_provider: str = "offline"          # "offline" or "bedrock"
    approval_ttl_minutes: int = 1440
    allow_fault_injection: bool = True`,
  },
  {
    path: 'app/store.py',
    role: 'Store protocol with MemoryStore (tests) and PostgresStore (compose). Records are kept as JSONB in one table.',
    excerptFrom: 'app/store.py',
    excerpt: `class Store(Protocol):
    def put(self, kind: str, record: dict[str, Any]) -> dict[str, Any]: ...
    def get(self, kind: str, record_id: str) -> dict[str, Any] | None: ...
    def list(self, kind: str) -> list[dict[str, Any]]: ...

def build_store(database_url: str | None) -> Store:
    return PostgresStore(database_url) if database_url else MemoryStore()`,
  },
  {
    path: 'app/llm.py',
    role: 'Run summary adapter. The offline summarizer is the default; the Bedrock summarizer is used only when configured. Neither changes a status.',
    excerptFrom: 'app/llm.py',
    excerpt: `def build_summarizer(settings: Settings) -> Summarizer:
    if settings.model_provider == "bedrock":  # pragma: no cover
        return BedrockSummarizer(settings)
    return OfflineSummarizer()`,
  },
  {
    path: 'app/tools.py',
    role: 'The only place domain side effects happen: templates, runs, approvals, the effect ledger, the audit trail and masking.',
    excerptFrom: 'app/tools.py',
    excerpt: `ACTION_SPECS: dict[str, str | None] = {
    "validate_claim": None,
    "reserve_funds": "release_funds",
    "issue_refund": "reverse_refund",
    "notify_customer": "send_correction_notice",
}`,
  },
  {
    path: 'app/agent.py',
    role: 'WorkflowAgent and the LangGraph StateGraph built per template: action nodes, approval nodes with interrupt(), a compensate node and a finish node.',
    excerptFrom: 'app/agent.py',
    excerpt: `decision = interrupt({"approval_id": approval["id"], "step": step["name"]})["decision"]
tools.set_run(store, store.get("run", state["run_id"]), status="running")
if decision == "approve":
    return {}
reason = "approval expired" if decision == "expire" else "approval rejected"
return {"outcome": "rejected", "reason": f"step {step['name']}: {reason}"}`,
  },
  {
    path: 'app/mcp_server.py',
    role: 'The MCP server (FastMCP) with five tools. The host supplies tenant_id, actor_id and roles.',
    excerptFrom: 'app/mcp_server.py',
    excerpt: `@mcp.tool(name="approval.decide")
...
def approval_decide(tenant_id: str, actor_id: str, roles: list[str], approval_id: str, ...)`,
  },
  {
    path: 'app/seed.py',
    role: 'Synthetic demo data only: one refund-request template for one fake tenant (TEN-DEMO).',
    excerptFrom: 'app/seed.py',
    excerpt: `REFUND_STEPS = [
    {"name": "reserve_funds", "kind": "action", "action": "reserve_funds"},
    {"name": "validate_claim", "kind": "action", "action": "validate_claim"},
    {"name": "finance_approval", "kind": "approval"},
    {"name": "issue_refund", "kind": "action", "action": "issue_refund"},
    {"name": "notify_customer", "kind": "action", "action": "notify_customer"},
]`,
  },
  {
    path: 'app/main.py',
    role: 'FastAPI app: identity from gateway headers, Pydantic models, error envelope, and one route per operation with tags and summaries.',
    excerptFrom: 'app/main.py',
    excerpt: `@app.post("/v1/approvals/{approval_id}/decision", response_model=DecisionOut, tags=["approvals"], ...)
def decide(approval_id: str, body: DecisionIn, identity: Identity = Depends(get_identity),
           agent: WorkflowAgent = Depends(get_agent)) -> DecisionOut:
    approval, replayed = agent.decide(identity, approval_id, body.decision, body.reason)`,
  },
  {
    path: 'tests/unit/',
    role: 'Offline pytest suite (60 tests): agent paths, tools, API, MCP and store configuration. Acceptance criteria are named test_ac_*.',
    excerptFrom: 'tests/unit/test_agent.py',
    excerpt: `def test_ac_repeated_decision_is_idempotent(agent, store):
    ...`,
  },
];

export interface FlowStep {
  n: number;
  title: string;
  detail: string;
}

/** Request flow for POST /v1/approvals/{id}/decision, traced through the real call chain. */
export const DECISION_FLOW: FlowStep[] = [
  { n: 1, title: 'Route', detail: 'app/main.py decide() receives the body and the gateway identity, then calls WorkflowAgent.decide.' },
  { n: 2, title: 'Authorise', detail: 'tools.require_role checks the approver role. The approval and its run are loaded with the tenant check.' },
  { n: 3, title: 'Separate duties', detail: 'If the actor started the run, the call answers 403 segregation_of_duties.' },
  { n: 4, title: 'Idempotency', detail: 'An approval that already holds the same decision returns replayed: true. A different decision answers 409.' },
  { n: 5, title: 'Expiry', detail: 'An expired approval is recorded as expired and the run is resumed with "expire", which compensates it.' },
  { n: 6, title: 'Record', detail: 'tools.record_decision stores the decision, the approver and the time, and appends an audit record.' },
  { n: 7, title: 'Resume', detail: 'WorkflowAgent._resume calls graph.invoke(Command(resume=...)). The approval node continues and the next step or compensate runs.' },
  { n: 8, title: 'Finish', detail: 'The finish node stores the final run status (completed, rejected, failed or compensation_failed). The route returns the approval record with replayed; GET /v1/runs/{id} shows the run status.' },
];
