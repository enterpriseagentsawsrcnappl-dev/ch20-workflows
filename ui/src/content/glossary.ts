export interface GlossaryTerm {
  term: string;
  definition: string;
  /** Where the term appears in the code (file and function or symbol). */
  location: string;
}

/** Domain terms of the approval-gated workflow service. Every location is a real file in ch20-workflows. */
export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Workflow template',
    definition: 'A named, ordered list of steps registered by a workflow owner. Steps are validated when the template is saved.',
    location: 'app/tools.py: register_template, normalize_steps',
  },
  {
    term: 'Run',
    definition: 'One execution of a template for one customer request. It holds the input, the steps completed so far, compensations and a status.',
    location: 'app/tools.py: create_run',
  },
  {
    term: 'Action step',
    definition: 'A step that performs a side effect through a named action from the action table, such as reserve_funds or issue_refund.',
    location: 'app/tools.py: ACTION_SPECS, perform_action',
  },
  {
    term: 'Approval step (approval gate)',
    definition: 'A step that pauses the run until an approver records approve or reject. Steps after it do not run before that decision.',
    location: 'app/agent.py: build_graph, approval_node',
  },
  {
    term: 'interrupt()',
    definition: 'LangGraph call that saves graph state under the run id and stops execution at the approval node.',
    location: 'app/agent.py: approval_node',
  },
  {
    term: 'Command(resume=...)',
    definition: 'LangGraph input that resumes a paused graph and passes the approver decision back into the interrupted node.',
    location: 'app/agent.py: WorkflowAgent._resume',
  },
  {
    term: 'Compensating action',
    definition: 'The undo action for a completed step, for example release_funds undoes reserve_funds. A step with no undo maps to None.',
    location: 'app/tools.py: ACTION_SPECS',
  },
  {
    term: 'Compensation (saga rollback)',
    definition: 'Running the compensating actions of completed steps in reverse order after a rejection, an expiry or a failed step.',
    location: 'app/agent.py: build_graph, compensate',
  },
  {
    term: 'Idempotent decision',
    definition: 'A repeated submission of the same decision by the same approver returns the stored result with replayed set to true. The graph is not resumed again.',
    location: 'app/agent.py: WorkflowAgent.decide; app/main.py: DecisionOut',
  },
  {
    term: 'Segregation of duties',
    definition: 'The person who started a run cannot approve any of its steps. The API answers 403 segregation_of_duties.',
    location: 'app/agent.py: WorkflowAgent.decide',
  },
  {
    term: 'Approval expiry (TTL)',
    definition: 'An approval older than the configured time to live is expired on the next decision attempt. The run is then compensated.',
    location: 'app/tools.py: is_expired, open_approval; app/config.py: approval_ttl_minutes',
  },
  {
    term: 'Audit trail',
    definition: 'Append-only records of run start, steps, approvals opened, decisions, compensations and the final status. Text is masked before it is stored.',
    location: 'app/tools.py: audit, audit_trail',
  },
  {
    term: 'Effect ledger',
    definition: 'Records of each side effect performed or compensated. It stands in for the external systems a real workflow would call.',
    location: 'app/tools.py: write_effect, effects_for_run',
  },
  {
    term: 'Fault injection (simulate_failure)',
    definition: 'A demo input that makes one named action step fail so compensation can be shown. It can be switched off by configuration.',
    location: 'app/tools.py: perform_action, create_run; app/config.py: allow_fault_injection',
  },
  {
    term: 'Masking',
    definition: 'Replacement of e-mail addresses, card-like numbers and phone numbers with placeholders before storage and in replies.',
    location: 'app/tools.py: mask_text',
  },
  {
    term: 'Gateway identity headers',
    definition: 'X-Tenant-Id, X-Actor-Id and X-Roles set by the gateway. Scope and roles come from these headers, never from the request body.',
    location: 'app/main.py: get_identity',
  },
  {
    term: 'Store protocol',
    definition: 'The small interface (put, get, list) that MemoryStore and PostgresStore both implement.',
    location: 'app/store.py: Store, MemoryStore, PostgresStore',
  },
  {
    term: 'StateGraph',
    definition: 'LangGraph graph builder. This project builds one graph per template, with a node per step and conditional edges to compensate.',
    location: 'app/agent.py: build_graph',
  },
  {
    term: 'Checkpointer',
    definition: 'LangGraph component that stores paused graph state. This project uses the in-memory saver, so a restart loses paused runs.',
    location: 'app/agent.py: WorkflowAgent.__init__ (InMemorySaver)',
  },
  {
    term: 'MCP tool',
    definition: 'A Model Context Protocol tool exposed over stdio. The MCP tools call the same functions as the REST routes.',
    location: 'app/mcp_server.py: FastMCP tools',
  },
  {
    term: 'Run summary',
    definition: 'Text describing a run. The offline summarizer is deterministic and cannot change a run status.',
    location: 'app/llm.py: OfflineSummarizer.summarize; app/agent.py: WorkflowAgent.run_view',
  },
];
