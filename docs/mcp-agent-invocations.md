# MCP and REST invocations

The MCP server and the REST routes share `app/tools.py` and `WorkflowAgent`, so each MCP tool follows the same role and tenant rules as its route.

```mermaid
sequenceDiagram
  participant Host as MCP host
  participant MCP as app/mcp_server.py
  participant Agent as WorkflowAgent
  participant T as tools.py
  Host->>MCP: run.start with tenant_id, actor_id, roles, template_id
  MCP->>Agent: start_run(Identity)
  Agent->>T: require_role workflow_owner, create_run
  Agent-->>MCP: run view, status waiting_approval
  MCP-->>Host: result
  Host->>MCP: approval.decide with approver identity
  MCP->>Agent: decide(Identity, approve)
  Agent-->>MCP: approval, replayed flag
  Host->>MCP: audit.trail
  MCP->>T: audit_trail for run and tenant
  MCP-->>Host: ordered events
```

The host fills `tenant_id`, `actor_id` and `roles` from its verified session. The model must not choose them.
