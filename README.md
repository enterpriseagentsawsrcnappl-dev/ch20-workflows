# ch20: Approval-Gated Enterprise Workflows

A workflow service for multi-step business runs with human approval gates, compensation when a step
fails or is rejected, and an audit trail of every decision. A template lists ordered steps; a run
executes them in order, pauses at each approval point until an approver records a decision, and on
rejection, expiry or failure undoes the completed steps in reverse order. Customer data in free text
is masked before storage and in replies. All data is synthetic.

PRD: [PRD-CH20-WORKFLOWS](../../PRDs/PRD-CH20-WORKFLOWS.md)

## Architecture and flow diagrams

Full diagrams, each with a short description, are in `docs/`: [architecture](docs/architecture.md), [request flow](docs/request-flow.md), [agentic flow](docs/agentic-flow.md), [MCP and REST invocations](docs/mcp-agent-invocations.md).

```mermaid
flowchart LR
  Gateway["Gateway headers X-Tenant-Id, X-Actor-Id, X-Roles"] --> API["app/main.py REST"]
  MCP["app/mcp_server.py FastMCP"] --> Agent
  API --> Agent["app/agent.py WorkflowAgent"]
  Agent --> Graph["LangGraph StateGraph, one per template"]
  Graph --> Tools["app/tools.py"]
  Agent --> Tools
  Tools --> Store["app/store.py Store"]
  Graph -. interrupt at approval .-> Agent
```

## Run it

Unit tests (no Docker, no AWS credentials, no network):

```bash
python -m venv .venv && . .venv/bin/activate
pip install -e ".[test]"
python -m pytest -q -p no:cacheprovider tests/unit --cov=app --cov-report=term
```

Compose stack (API on port 19020, PostgreSQL with pgvector on port 25020, React UI on port 18020):

```bash
docker compose up --build
open http://localhost:18020      # UI
open http://localhost:19020/docs # Swagger UI
```

MCP server over stdio: `python -m app.mcp_server`.

## UI

A React 18 + TypeScript app in `ui/`, built on the same shell as ch30 (Vite, React Router, Vitest). It runs in compose as the `ui` service on port **18020**, after the `api` service is healthy. Vite proxies `/v1`, `/health`, `/openapi.json` and `/docs` to the API (`API_PROXY_TARGET`; `http://api:8000` inside compose, `http://localhost:19020` for local dev).

| Left menu item | What it shows |
|---|---|
| Overview | The refund workflow as an animated SVG diagram (CSS animation; off under `prefers-reduced-motion`), status tiles, run statuses and the routes for one run |
| API reference | Every operation of `/openapi.json`: method, path, summary, tags, request and response model, status codes. Filter box and a link to Swagger at `/docs` |
| Knowledge Base | Term glossary (21 terms with the code location of each), About this Project (purpose, PRD link, what is implemented, the README "Not exercised" list, PRD acceptance criteria with status), Tools & Frameworks (pinned versions and roles), Code explainer (layout file by file and the decision request flow) |
| Check My Understanding (bottom of the menu) | 8 multiple-choice questions, four options each, answers checked on request with an explanation |

Local UI development:

```bash
cd ui
npm ci
npm test          # 44 offline Vitest tests, coverage report
npm run build     # type check and production build
npm run dev       # http://localhost:18020, proxies to the API on 19020
```

The UI tests need no backend: the API document is a fixture copied from the real `/openapi.json` output (`ui/src/test/fixtures/openapi.json`).

Compose check (UI): `docker compose up --build` started postgres (healthy), api (healthy) and ui (healthy). `GET http://localhost:18020/` returned HTTP 200, `GET http://localhost:18020/openapi.json` returned HTTP 200 through the proxy, and `GET http://localhost:18020/v1/templates` with the gateway headers returned the demo template.

## Endpoints

Every request needs `X-Tenant-Id` and `X-Actor-Id`. Writes need a role in `X-Roles`: `workflow_owner` (register templates, start runs) or `approver` (decide approvals). The starter of a run cannot approve its steps. Errors use `{"code", "message"}`. Swagger UI is at `/docs` and the spec at `/openapi.json`.

| Method and path | Purpose | Role |
|---|---|---|
| `GET /health/live`, `GET /health/ready` | Probes | none |
| `POST /v1/templates` | Register a template with ordered steps and approval points | workflow_owner |
| `GET /v1/templates`, `GET /v1/templates/{id}` | List or read templates | any identity |
| `POST /v1/runs` | Start a run; it pauses at the first approval point | workflow_owner |
| `GET /v1/runs?status=` | List runs | any identity |
| `GET /v1/runs/{id}` | Status, completed steps, compensations, failure, summary | any identity |
| `GET /v1/runs/{id}/decisions` | Decision history of the run | any identity |
| `GET /v1/runs/{id}/audit` | Audit trail: steps, approvals, decisions, compensations | any identity |
| `GET /v1/runs/{id}/effects` | Ledger of performed and compensated effects | any identity |
| `GET /v1/approvals?status=pending` | Pending approvals | any identity |
| `POST /v1/approvals/{id}/decision` | Approve or reject. Repeating the same decision returns `replayed: true` | approver |

Run statuses: `running`, `waiting_approval`, `completed`, `rejected` (approval rejected or expired, compensated), `failed` (a step failed, compensated), `compensation_failed` (a compensation failed; operations must investigate).

## MCP tools

| Tool | Purpose |
|---|---|
| `template.list` | Templates of a tenant |
| `run.start` | Start a run (needs `workflow_owner` in `roles`) |
| `run.status` | Status and summary of a run |
| `approval.decide` | Approve or reject (needs `approver` in `roles`) |
| `audit.trail` | Audit trail of a run |

The host sets `tenant_id`, `actor_id` and `roles` from its verified session.

## Design notes

- **Approval gate.** A LangGraph `interrupt()` pauses the graph at the approval node. Steps after the gate are not reached until the decision is recorded and the graph is resumed with `Command(resume=...)`.
- **Compensation.** Each action has an optional compensating action (`ACTION_SPECS` in `app/tools.py`). A rejection, expiry or failure sends the run to a compensate node that undoes completed steps in reverse order and records each result.
- **Idempotency.** An approval is opened once per (run, step). A repeat of the same decision by the same approver returns the stored result without resuming the graph again. A different decision returns 409.
- **Expiry.** An approval older than `WORKFLOW_APPROVAL_TTL_MINUTES` is expired on the next decision attempt; the run is compensated and the caller gets 409 `approval_expired`.
- **Audit.** Every run start, step, approval opened, decision, compensation and finish is an audit record. Text is masked before it is stored.
- **Demo fault injection.** `input.simulate_failure` names an action step to fail, so compensation can be shown. It can be turned off with `WORKFLOW_ALLOW_FAULT_INJECTION=false`.

## Tests

UI tests (`ui/`, Vitest, offline): 44 passed, 0 failed, and `npm run build` passes (type check and Vite build).

Unit tests: 60 passed, 0 failed. Line coverage of `app/`: 97% (566 statements, 15 missed; the missed lines are the MCP default-agent path, the seed guard and the FastAPI lifespan). The PostgreSQL store and the Bedrock summarizer are marked `pragma: no cover` and are exercised only by the compose check.

Acceptance criteria from the PRD and where they are tested (`tests/unit/test_agent.py`):

| PRD criterion | Test |
|---|---|
| No step after an approval point runs before the decision is recorded | `test_ac_no_step_after_approval_runs_before_decision`, `test_ac_later_steps_run_only_after_the_recorded_decision` |
| A rejected approval triggers compensation for every completed step | `test_ac_rejected_approval_compensates_every_completed_step` |
| A repeated decision submission is idempotent | `test_ac_repeated_decision_is_idempotent` |
| Every decision appears in the audit trail | `test_ac_every_decision_appears_in_the_audit_trail` |

Functional requirements are covered by `test_agent.py` (pause, decision recording with identity and time, reverse-order compensation after a failure, status and history API in `test_api.py`). Other tests: `test_tools.py` (masking, step validation, roles, tenant scope), `test_api.py` (status codes, envelope, OpenAPI summaries and tags), `test_mcp.py` (tool list and calls), `test_store_llm_config.py`.

## Not exercised

- AWS services named in the PRD (Step Functions task tokens, DynamoDB, SNS notifications) are not implemented. The store and LangGraph interrupt stand in for them. Live AWS tests are not run.
- The PostgreSQL store and the Bedrock summarizer branches (compose check only; Docker was not running when this project was built).
- The compose stack has not been started here. Only `docker compose config` was run.
- Durability: the LangGraph checkpointer is in memory. A restarted API cannot resume a paused run, although run, approval and audit records remain in the store. A production deployment needs a durable checkpointer.
- Concurrency: writes are serialised inside one process. Several API replicas would need conditional writes in the store.
- Business approval policy, ERP integration and real notifications are out of scope, as in the PRD.

## Check My Understanding

1. Why does the graph call `interrupt()` in the approval node instead of returning early?
   *Answer:* `interrupt()` saves the graph's state under the run id and stops execution at that node. The next node (`issue_refund`) can run only when the graph is resumed with a decision, so no later step runs before the decision is recorded.

2. When the graph resumes after an approval, why does the approval node not create a second approval record?
   *Answer:* `tools.open_approval` looks up the (run, step) pair first and returns the existing record. Node re-execution on resume therefore does not duplicate the approval.

3. A run has completed `reserve_funds` and `validate_claim`, and the approver rejects at `finance_approval`. What is compensated?
   *Answer:* Only `reserve_funds`, which is undone by `release_funds`. `validate_claim` has no compensating action, so nothing is recorded for it.

4. What happens if the same approver submits "approve" twice?
   *Answer:* The second call returns the stored approval with `replayed: true`. The graph is not resumed again and no `issue_refund` effect is written a second time.

5. Why is the starter of a run blocked from approving it?
   *Answer:* Segregation of duties. The starter cannot be the approver of their own run, so the API returns 403 `segregation_of_duties`.

6. What does the status `compensation_failed` mean, and why not `rejected`?
   *Answer:* A compensating action raised an error. The run is not treated as cleanly undone. The failing step names are listed in `failure`, and operations must act on the ledger in `/v1/runs/{id}/effects`.

7. Why does `simulate_failure` exist, and how would you disable it in production?
   *Answer:* It lets a test or demo make a named action step fail, so compensation can be shown. Set `WORKFLOW_ALLOW_FAULT_INJECTION=false`; runs that request it are then refused with 422.

8. Why are the MCP tool arguments `tenant_id`, `actor_id` and `roles` not chosen by the model?
   *Answer:* Those values decide scope and permissions. The host sets them from its verified session, and the same role and tenant checks as the REST routes apply.

## Docker check

`docker compose config` parses the compose file. The stack was not started.

## Screenshots

**Compose verification (31 Dec 2026):** `docker compose up --build` started the API and PostgreSQL containers, and `GET http://localhost:19020/health/live` returned HTTP 200. Statements elsewhere in this README that say the stack was not run describe the original build pass; this check ran afterwards.

![Swagger UI](docs/screenshots/swagger.png)

Swagger UI (`/docs`), captured from the running docker compose stack.

UI screenshots, taken from the running compose stack (`ui` on port 18020):

![Overview: animated refund workflow diagram and status tiles](docs/screenshots/ui-overview.png)

Overview: the refund workflow, with the approval gate and the compensation path.

![API reference: every operation from openapi.json](docs/screenshots/ui-api-reference.png)

API reference: each operation with method, path, tags and models, and a link to Swagger.

![Term glossary](docs/screenshots/ui-knowledge-glossary.png)

Knowledge Base, Term glossary: each term with the code where it appears.

![About this project](docs/screenshots/ui-knowledge-about.png)

Knowledge Base, About this Project: implemented items, the "Not exercised" list and the PRD acceptance criteria.

![Tools and frameworks](docs/screenshots/ui-knowledge-tools.png)

Knowledge Base, Tools & Frameworks: pinned versions and the role of each tool.

![Code explainer](docs/screenshots/ui-knowledge-code.png)

Knowledge Base, Code explainer: the request flow and the layout file by file.

![Check My Understanding](docs/screenshots/ui-check-my-understanding.png)

Check My Understanding: eight questions with four options each.
