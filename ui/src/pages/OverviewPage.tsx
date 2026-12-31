import { ArchitectureFlow } from '../components/ArchitectureFlow';
import { Card, PageHeader, Pill, StatTile, type StatusTone } from '../components/ui';
import { Icon } from '../components/icons';

const RUN_STATUSES: { status: string; tone: StatusTone; meaning: string }[] = [
  { status: 'running', tone: 'info', meaning: 'Steps are executing.' },
  { status: 'waiting_approval', tone: 'warn', meaning: 'Paused at an approval gate.' },
  { status: 'completed', tone: 'good', meaning: 'Every step ran; no compensation.' },
  { status: 'rejected', tone: 'bad', meaning: 'Approval rejected or expired; completed steps compensated.' },
  { status: 'failed', tone: 'bad', meaning: 'An action failed; completed steps compensated.' },
  { status: 'compensation_failed', tone: 'bad', meaning: 'A compensation failed. Operations must investigate.' },
];

/** The real routes a caller uses for one run, with the role each one needs (app/main.py). */
const FLOW_ROUTES: { method: string; path: string; role: string }[] = [
  { method: 'POST', path: '/v1/templates', role: 'workflow_owner' },
  { method: 'POST', path: '/v1/runs', role: 'workflow_owner' },
  { method: 'GET', path: '/v1/approvals?status=pending', role: 'any identity' },
  { method: 'POST', path: '/v1/approvals/{approval_id}/decision', role: 'approver' },
  { method: 'GET', path: '/v1/runs/{run_id}/audit', role: 'any identity' },
];

export function OverviewPage() {
  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Approval-Gated Enterprise Workflows"
        subtitle="Run a multi-step business workflow with human approval gates, compensation when a step fails or is rejected, and an audit trail of every decision."
        actions={
          <a className="btn btn-primary" href="/docs" target="_blank" rel="noreferrer">
            <Icon name="external" size={16} /> Open Swagger UI
          </a>
        }
      />

      <div className="grid grid-4 tiles">
        <StatTile label="Action types" value={4} hint="reserve_funds, validate_claim, issue_refund, notify_customer" tone="info" delay={0} />
        <StatTile label="Run statuses" value={6} hint="from running to compensation_failed" tone="warn" delay={60} />
        <StatTile label="Approval statuses" value={4} hint="pending, approved, rejected, expired" tone="good" delay={120} />
        <StatTile label="Demo steps" value={5} hint="one refund template for TEN-DEMO" tone="info" delay={180} />
      </div>

      <Card title="How a run moves through the gate" delay={120}>
        <ArchitectureFlow />
      </Card>

      <div className="grid grid-2">
        <Card title="Run statuses" delay={160}>
          <ul className="status-list">
            {RUN_STATUSES.map((s) => (
              <li key={s.status}>
                <Pill tone={s.tone}>{s.status}</Pill>
                <span className="small muted">{s.meaning}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Routes for one run" delay={200}>
          <ol className="route-steps">
            {FLOW_ROUTES.map((r, i) => (
              <li key={`${r.method}-${r.path}`} style={{ animationDelay: `${i * 80}ms` }} className="enter">
                <span className={`method method-${r.method.toLowerCase()}`}>{r.method}</span>
                <code>{r.path}</code>
                <span className="pill pill-neutral">{r.role}</span>
              </li>
            ))}
          </ol>
          <p className="small muted">Identity comes from the gateway headers X-Tenant-Id, X-Actor-Id and X-Roles. Every route is listed in the API reference.</p>
        </Card>
      </div>
    </>
  );
}
