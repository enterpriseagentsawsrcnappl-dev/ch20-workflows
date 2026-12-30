# Architecture: approval-gated workflows

The FastAPI routes in `app/main.py` and the MCP server in `app/mcp_server.py` both call the same plain-Python functions in `app/tools.py`. Only `WorkflowAgent` in `app/agent.py` drives a run through its LangGraph graph. The store is in memory for tests and PostgreSQL in compose. AWS services named in the PRD (Step Functions, DynamoDB, SNS) are not wired; their role is covered by the store, the LangGraph checkpointer and the approval records.

```mermaid
flowchart LR
  Gateway["Gateway sets X-Tenant-Id, X-Actor-Id, X-Roles"] --> API["app/main.py FastAPI routes"]
  Host["MCP host with verified session"] --> MCP["app/mcp_server.py FastMCP tools"]
  API --> Agent["app/agent.py WorkflowAgent"]
  MCP --> Agent
  API --> Tools["app/tools.py roles, templates, runs, approvals, ledger, audit"]
  MCP --> Tools
  Agent --> Graph["LangGraph StateGraph per template"]
  Graph --> Tools
  Graph --> Ckpt["InMemorySaver checkpointer, keyed by run id"]
  Agent --> Summ["app/llm.py Summarizer, offline by default"]
  Tools --> Store["app/store.py Store"]
  Store --> Mem["MemoryStore, tests"]
  Store --> PG["PostgresStore, compose stand-in for DynamoDB"]
```

Notes:
- The graph state holds control flow only (run id, outcome, reason). Facts live in the store: run, approval, effect ledger and audit records.
- `Summarizer` only writes the run summary. It cannot change status.
- Roles are checked in `tools.require_role` before any write (deny by default).
