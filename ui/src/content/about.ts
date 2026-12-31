// Facts for the "About this Project" page. Quoted and paraphrased from README.md and PRD-CH20-WORKFLOWS.

export const PROJECT = {
  name: 'Approval-Gated Enterprise Workflows',
  chapter: 'Chapter 20: Enterprise Multi-Agent Workflows, Resilience and Security',
  purpose:
    'Run a multi-step business workflow with human approval gates, compensation when a step fails or is rejected, and an audit trail of every decision. All data is synthetic.',
  prdPath: '../../PRDs/PRD-CH20-WORKFLOWS.md',
  prdId: 'PRD-CH20-WORKFLOWS',
};

export const IMPLEMENTED: string[] = [
  'Workflow templates with ordered action and approval steps (POST and GET /v1/templates)',
  'Runs that execute steps in order and pause at each approval gate (LangGraph StateGraph with interrupt)',
  'Approve or reject decisions with approver identity and time, idempotent repeats, and 409 on conflicting repeats',
  'Compensation in reverse order after a rejection, an expiry or a failed action, with compensation_failed reported',
  'Segregation of duties: the run starter cannot approve the run',
  'Audit trail, decision history and effect ledger per run',
  'Masking of e-mails, card-like numbers and phone numbers before storage and in replies',
  'REST API with Swagger UI, and an MCP server with five tools over stdio',
];

/** Quoted from the "Not exercised" section of README.md. */
export const NOT_EXERCISED: string[] = [
  'AWS services named in the PRD (Step Functions task tokens, DynamoDB, SNS notifications) are not implemented. The store and LangGraph interrupt stand in for them. Live AWS tests are not run.',
  'The PostgreSQL store and the Bedrock summarizer branches (compose check only; Docker was not running when this project was built).',
  'The compose stack has not been started here. Only docker compose config was run.',
  'Durability: the LangGraph checkpointer is in memory. A restarted API cannot resume a paused run, although run, approval and audit records remain in the store. A production deployment needs a durable checkpointer.',
  'Concurrency: writes are serialised inside one process. Several API replicas would need conditional writes in the store.',
  'Business approval policy, ERP integration and real notifications are out of scope, as in the PRD.',
];

export type CriterionStatus = 'met (offline test)' | 'partly met' | 'not exercised';

export interface Criterion {
  criterion: string;
  status: CriterionStatus;
  test: string;
}

/** PRD section 8 acceptance criteria, with the offline test that checks each one. */
export const ACCEPTANCE: Criterion[] = [
  {
    criterion: 'No step after an approval point runs before the decision is recorded',
    status: 'met (offline test)',
    test: 'tests/unit/test_agent.py: test_ac_no_step_after_approval_runs_before_decision',
  },
  {
    criterion: 'A rejected approval triggers compensation for every completed step',
    status: 'met (offline test)',
    test: 'tests/unit/test_agent.py: test_ac_rejected_approval_compensates_every_completed_step',
  },
  {
    criterion: 'A repeated decision submission is idempotent',
    status: 'met (offline test)',
    test: 'tests/unit/test_agent.py: test_ac_repeated_decision_is_idempotent',
  },
  {
    criterion: 'Every decision appears in the audit trail',
    status: 'met (offline test)',
    test: 'tests/unit/test_agent.py: test_ac_every_decision_appears_in_the_audit_trail',
  },
];
