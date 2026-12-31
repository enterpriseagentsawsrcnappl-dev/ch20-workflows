export interface Question {
  id: string;
  question: string;
  options: [string, string, string, string];
  /** Index into options of the single correct answer. */
  answer: number;
  explanation: string;
}

/** Each question is answerable from the code or README of ch20-workflows. Exactly one option is correct. */
export const QUESTIONS: Question[] = [
  {
    id: 'q1-interrupt',
    question: 'Why does the approval node call interrupt() instead of returning early?',
    options: [
      'It writes the decision to the audit trail before the next step.',
      'It saves the graph state under the run id and stops, so no later step runs until the graph is resumed with a decision.',
      'It retries the failed step automatically.',
      'It sends an SNS notification to the approver.',
    ],
    answer: 1,
    explanation: 'app/agent.py approval_node calls interrupt(). The next step runs only after WorkflowAgent._resume sends Command(resume=...).',
  },
  {
    id: 'q2-resume-approval',
    question: 'When the graph resumes after an approval, why does the approval node not create a second approval record?',
    options: [
      'The approval node is never executed twice.',
      'tools.open_approval looks up an existing approval for the same run and step and returns it.',
      'The store rejects duplicate records with a 409.',
      'The checkpointer deletes the old approval first.',
    ],
    answer: 1,
    explanation: 'open_approval in app/tools.py is idempotent per (run, step). A resumed node re-executes and finds the record it already opened.',
  },
  {
    id: 'q3-compensation-scope',
    question: 'A run has completed reserve_funds and validate_claim, and the approver rejects at finance_approval. What is compensated?',
    options: [
      'Nothing, because a rejection is not a failure.',
      'Both steps, in forward order.',
      'Only reserve_funds, which is undone by release_funds. validate_claim has no compensating action.',
      'Only validate_claim, because it ran last.',
    ],
    answer: 2,
    explanation: 'ACTION_SPECS maps reserve_funds to release_funds and validate_claim to None. compensate walks completed steps in reverse and skips the None entry.',
  },
  {
    id: 'q4-repeat-decision',
    question: 'What happens when the same approver submits "approve" twice for the same approval?',
    options: [
      'The second call returns 409 conflict and the run is compensated.',
      'A second approval record is created and the step runs twice.',
      'The second call returns the stored approval with replayed set to true, and the graph is not resumed again.',
      'The second call is ignored with a 500 error.',
    ],
    answer: 2,
    explanation: 'WorkflowAgent.decide returns (approval, True) when the same decision by the same actor is repeated. No second effect is written.',
  },
  {
    id: 'q5-starter-approves',
    question: 'Why is the person who started a run blocked from approving it?',
    options: [
      'Their token has no approver role.',
      'Segregation of duties: decide() answers 403 segregation_of_duties when actor_id equals the run starter.',
      'Runs can only be approved by the workflow owner of another tenant.',
      'The approval has already expired for the starter.',
    ],
    answer: 1,
    explanation: 'WorkflowAgent.decide raises WorkflowError(403, "segregation_of_duties", ...) when identity.actor_id equals run["started_by"].',
  },
  {
    id: 'q6-compensation-failed',
    question: 'What does the run status compensation_failed mean?',
    options: [
      'The run was rejected and every compensation succeeded.',
      'The approval window expired before any step ran.',
      'A compensating action raised an error. The run is not treated as cleanly undone, and operations must check the effect ledger.',
      'The template had no compensating actions.',
    ],
    answer: 2,
    explanation: 'In app/agent.py the compensate node records a failed compensation and finish sets status compensation_failed. The effect ledger is at /v1/runs/{id}/effects.',
  },
  {
    id: 'q7-fault-injection',
    question: 'How do you turn off simulate_failure (fault injection) for a deployment?',
    options: [
      'Remove the simulate_failure field from the template.',
      'Set WORKFLOW_ALLOW_FAULT_INJECTION=false. Runs that request a fault are then refused with 422.',
      'Set the DecisionIn reason to an empty string.',
      'Start the API with the MCP server only.',
    ],
    answer: 1,
    explanation: 'app/config.py allow_fault_injection is read from WORKFLOW_ALLOW_FAULT_INJECTION. create_run raises 422 validation_error "fault injection is disabled".',
  },
  {
    id: 'q8-identity-source',
    question: 'Why are tenant_id, actor_id and roles not chosen by the model in the MCP tools?',
    options: [
      'Because FastMCP does not accept string arguments.',
      'They decide scope and permissions, so the host sets them from its verified session and the same checks as the REST routes apply.',
      'Because the model cannot call tools with more than one argument.',
      'They are stored in the environment and never leave the process.',
    ],
    answer: 1,
    explanation: 'README design rules: scope comes from the host, not model output. The MCP tools call the same tools.py and agent.py functions as REST.',
  },
];
