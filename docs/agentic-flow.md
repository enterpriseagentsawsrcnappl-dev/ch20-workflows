# Agentic flow: the LangGraph state machine

One graph is built per distinct template step list. Nodes are steps in order; the approval node pauses the run.

```mermaid
stateDiagram-v2
  [*] --> step_0
  step_0 --> step_1 : reserve_funds ok
  step_1 --> step_2 : validate_claim ok
  step_2 --> Paused : finance_approval, no decision yet
  Paused --> step_2 : resumed with decision
  step_2 --> step_3 : approve
  step_2 --> compensate : reject or expire
  step_3 --> step_4 : issue_refund ok
  step_3 --> compensate : issue_refund failed
  step_4 --> finish : notify_customer ok
  step_4 --> compensate : notify_customer failed
  compensate --> finish : undo completed steps, reverse order
  finish --> [*]
```

The node names match the refund-request template in `app/seed.py`: `step_0` reserve_funds, `step_1` validate_claim, `step_2` finance_approval, `step_3` issue_refund, `step_4` notify_customer. Nodes `compensate` and `finish` are fixed.
