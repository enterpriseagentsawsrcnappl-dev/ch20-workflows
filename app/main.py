"""HTTP API for the approval-gated workflow service. Swagger UI at /docs, OpenAPI at /openapi.json.

Identity comes from gateway headers: X-Tenant-Id, X-Actor-Id and X-Roles (comma separated).
Writes need a role: workflow_owner (register templates, start runs) or approver (decide approvals).
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import Depends, FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import mcp_server, tools
from app.agent import WorkflowAgent
from app.config import get_settings
from app.seed import seed
from app.store import Store, build_store
from app.tools import Identity, WorkflowError


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    store = build_store(settings.database_url)
    seed(store)
    _state["store"] = store
    _state["agent"] = WorkflowAgent(store, settings)
    mcp_server.bind_agent(_state["agent"])
    yield


app = FastAPI(
    title="Approval-Gated Enterprise Workflows (ch20)",
    version="0.1.0",
    description="Registers workflow templates, runs steps in order, pauses at approval points, "
                "compensates completed steps when a run is rejected or fails, and keeps an audit trail.",
    lifespan=lifespan,
)

_state: dict[str, Any] = {}


# ---- schemas ---------------------------------------------------------------------------

class ErrorOut(BaseModel):
    code: str
    message: str


class StepIn(BaseModel):
    name: str = Field(min_length=1, max_length=60, examples=["finance_approval"])
    kind: Literal["action", "approval"]
    action: str | None = Field(default=None, max_length=60, description="Required for action steps; must be a known action.")


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120, examples=["refund-request"])
    steps: list[StepIn] = Field(min_length=1, max_length=20)


class StepOut(BaseModel):
    name: str
    kind: str
    action: str | None


class TemplateOut(BaseModel):
    id: str
    name: str
    steps: list[StepOut]
    created_by: str
    created_at: str


class RunInput(BaseModel):
    customer_ref: str = Field(pattern=r"^CUST-\d{4,}$", examples=["CUST-0001"], description="Synthetic customer reference.")
    amount_cents: int = Field(gt=0, le=10_000_000, examples=[12500])
    note: str = Field(default="", max_length=500, description="Free text. Emails and phone numbers are masked.")
    simulate_failure: str | None = Field(default=None, max_length=60,
                                         description="Demo fault injection: name of an action step to fail.")


class RunStartIn(BaseModel):
    template_id: str = Field(min_length=1, max_length=64, examples=["tpl-refund-001"])
    input: RunInput


class RunInputOut(BaseModel):
    customer_ref: str
    amount_cents: int
    note: str
    simulate_failure: str | None


class CompletedOut(BaseModel):
    step: str
    action: str


class CompensationOut(BaseModel):
    step: str
    action: str
    compensation: str
    status: str
    error: str | None = None


class RunOut(BaseModel):
    id: str
    template_id: str
    template_name: str
    status: str = Field(description="running, waiting_approval, completed, rejected, failed or compensation_failed.")
    current_step: str | None
    started_by: str
    input: RunInputOut
    completed: list[CompletedOut]
    compensations: list[CompensationOut]
    failure: str | None
    summary: str
    created_at: str
    updated_at: str


class ApprovalOut(BaseModel):
    id: str
    run_id: str
    step: str
    status: str = Field(description="pending, approved, rejected or expired.")
    decision: str | None
    decided_by: str | None
    decided_at: str | None
    reason: str | None
    expires_at: str
    created_at: str


class DecisionIn(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str | None = Field(default=None, max_length=300)


class DecisionOut(ApprovalOut):
    replayed: bool = Field(description="True when this exact decision was already recorded (no second effect).")


class AuditOut(BaseModel):
    id: str
    run_id: str
    event: str
    actor: str
    detail: dict[str, Any]
    at: str


class EffectOut(BaseModel):
    id: str
    run_id: str
    step: str
    action: str
    kind: str = Field(description="perform or compensate.")
    status: str
    at: str


ERRORS = {401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 404: {"model": ErrorOut},
          409: {"model": ErrorOut}, 422: {"model": ErrorOut}}


# ---- dependencies and error mapping ----------------------------------------------------

def get_store() -> Store:
    return _state["store"]


def get_agent() -> WorkflowAgent:
    return _state["agent"]


def get_identity(
    x_tenant_id: str | None = Header(default=None, description="Tenant, set by the gateway."),
    x_actor_id: str | None = Header(default=None, description="Authenticated person or service, set by the gateway."),
    x_roles: str | None = Header(default=None, description="Comma-separated roles, set by the gateway."),
) -> Identity:
    if not x_tenant_id or not x_actor_id:
        raise WorkflowError(401, "unauthenticated", "X-Tenant-Id and X-Actor-Id headers are required")
    roles = frozenset(r.strip() for r in (x_roles or "").split(",") if r.strip())
    return Identity(tenant_id=x_tenant_id, actor_id=x_actor_id, roles=roles)


@app.exception_handler(WorkflowError)
async def workflow_error(_request: Request, exc: WorkflowError) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"code": exc.code, "message": exc.message})


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0]
    where = ".".join(str(p) for p in first.get("loc", []) if p not in ("body", "query"))
    return JSONResponse(status_code=422, content={"code": "validation_error", "message": f"{where}: {first.get('msg')}"})


def _run_out(agent: WorkflowAgent, run: dict[str, Any]) -> RunOut:
    view = agent.run_view(run)
    return RunOut(
        id=view["id"], template_id=view["template_id"], template_name=view["template_name"], status=view["status"],
        current_step=view.get("current_step"), started_by=view["started_by"], input=RunInputOut(**view["input"]),
        completed=[CompletedOut(**c) for c in view["completed"]],
        compensations=[CompensationOut(**c) for c in view["compensations"]],
        failure=view.get("failure"), summary=view["summary"], created_at=view["created_at"], updated_at=view["updated_at"],
    )


def _approval_out(rec: dict[str, Any]) -> ApprovalOut:
    return ApprovalOut(**{k: rec[k] for k in ApprovalOut.model_fields})


# ---- health ----------------------------------------------------------------------------

@app.get("/health/live", tags=["health"], summary="Liveness probe")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"], summary="Readiness probe")
def ready() -> dict[str, str]:
    settings = get_settings()
    return {"status": "ok", "model": settings.model_provider, "store": "postgres" if settings.database_url else "memory"}


# ---- templates -------------------------------------------------------------------------

@app.post("/v1/templates", response_model=TemplateOut, status_code=201, tags=["templates"],
          summary="Register a workflow template (role workflow_owner)", responses=ERRORS)
def register_template(body: TemplateIn, identity: Identity = Depends(get_identity),
                      store: Store = Depends(get_store)) -> TemplateOut:
    steps = [s.model_dump() for s in body.steps]
    return TemplateOut(**tools.register_template(store, identity, body.name, steps))


@app.get("/v1/templates", response_model=list[TemplateOut], tags=["templates"],
         summary="List the workflow templates of the caller's tenant", responses=ERRORS)
def list_templates(identity: Identity = Depends(get_identity), store: Store = Depends(get_store)) -> list[TemplateOut]:
    return [TemplateOut(**t) for t in tools.list_templates(store, identity.tenant_id)]


@app.get("/v1/templates/{template_id}", response_model=TemplateOut, tags=["templates"],
         summary="Get one workflow template", responses=ERRORS)
def get_template(template_id: str, identity: Identity = Depends(get_identity),
                 store: Store = Depends(get_store)) -> TemplateOut:
    return TemplateOut(**tools.get_template(store, identity.tenant_id, template_id))


# ---- runs ------------------------------------------------------------------------------

@app.post("/v1/runs", response_model=RunOut, status_code=201, tags=["runs"],
          summary="Start a run of a template; it pauses at the first approval point (role workflow_owner)",
          responses=ERRORS)
def start_run(body: RunStartIn, identity: Identity = Depends(get_identity),
              agent: WorkflowAgent = Depends(get_agent)) -> RunOut:
    run = agent.start_run(identity, body.template_id, body.input.model_dump())
    return _run_out(agent, run)


@app.get("/v1/runs", response_model=list[RunOut], tags=["runs"],
         summary="List runs, optionally filtered by status", responses=ERRORS)
def list_runs(status: str | None = Query(default=None, max_length=40), identity: Identity = Depends(get_identity),
              store: Store = Depends(get_store), agent: WorkflowAgent = Depends(get_agent)) -> list[RunOut]:
    return [_run_out(agent, r) for r in tools.list_runs(store, identity.tenant_id, status)]


@app.get("/v1/runs/{run_id}", response_model=RunOut, tags=["runs"],
         summary="Run status, completed steps, compensations and failure reason", responses=ERRORS)
def get_run(run_id: str, identity: Identity = Depends(get_identity), store: Store = Depends(get_store),
            agent: WorkflowAgent = Depends(get_agent)) -> RunOut:
    return _run_out(agent, tools.get_run(store, identity.tenant_id, run_id))


@app.get("/v1/runs/{run_id}/decisions", response_model=list[ApprovalOut], tags=["runs"],
         summary="Decision history: every approval point of the run and its decision", responses=ERRORS)
def run_decisions(run_id: str, identity: Identity = Depends(get_identity),
                  store: Store = Depends(get_store)) -> list[ApprovalOut]:
    tools.get_run(store, identity.tenant_id, run_id)  # tenant check
    return [_approval_out(a) for a in tools.approvals_for_run(store, identity.tenant_id, run_id)]


@app.get("/v1/runs/{run_id}/audit", response_model=list[AuditOut], tags=["runs"],
         summary="Audit trail of the run: every step, approval, decision and compensation", responses=ERRORS)
def run_audit(run_id: str, identity: Identity = Depends(get_identity), store: Store = Depends(get_store)) -> list[AuditOut]:
    tools.get_run(store, identity.tenant_id, run_id)
    return [AuditOut(id=a["id"], run_id=a["run_id"], event=a["event"], actor=a["actor"], detail=a["detail"], at=a["at"])
            for a in tools.audit_trail(store, identity.tenant_id, run_id)]


@app.get("/v1/runs/{run_id}/effects", response_model=list[EffectOut], tags=["runs"],
         summary="Ledger of side effects performed and compensated for the run", responses=ERRORS)
def run_effects(run_id: str, identity: Identity = Depends(get_identity), store: Store = Depends(get_store)) -> list[EffectOut]:
    tools.get_run(store, identity.tenant_id, run_id)
    return [EffectOut(id=e["id"], run_id=e["run_id"], step=e["step"], action=e["action"], kind=e["kind"],
                      status=e["status"], at=e["at"]) for e in tools.effects_for_run(store, identity.tenant_id, run_id)]


# ---- approvals -------------------------------------------------------------------------

@app.get("/v1/approvals", response_model=list[ApprovalOut], tags=["approvals"],
         summary="List approvals, optionally filtered by status (for example pending)", responses=ERRORS)
def list_approvals(status: str | None = Query(default=None, max_length=40), identity: Identity = Depends(get_identity),
                   store: Store = Depends(get_store)) -> list[ApprovalOut]:
    return [_approval_out(a) for a in tools.list_approvals(store, identity.tenant_id, status)]


@app.post("/v1/approvals/{approval_id}/decision", response_model=DecisionOut, tags=["approvals"],
          summary="Approve or reject a pending step (role approver). Repeats of the same decision are idempotent",
          responses=ERRORS)
def decide(approval_id: str, body: DecisionIn, identity: Identity = Depends(get_identity),
           agent: WorkflowAgent = Depends(get_agent)) -> DecisionOut:
    approval, replayed = agent.decide(identity, approval_id, body.decision, body.reason)
    return DecisionOut(**_approval_out(approval).model_dump(), replayed=replayed)
