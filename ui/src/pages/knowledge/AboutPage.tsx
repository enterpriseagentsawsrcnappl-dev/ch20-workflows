import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PROJECT } from '../../content/about';
import { Card, Pill } from '../../components/ui';
import { KnowledgeLayout } from './KnowledgeLayout';

export function AboutPage() {
  const done = ACCEPTANCE.filter((c) => c.status.startsWith('met')).length;
  return (
    <KnowledgeLayout title="About this project" subtitle={PROJECT.chapter}>
      <Card title="Purpose" delay={0}>
        <p>{PROJECT.purpose}</p>
        <p className="small">PRD: <code>{PROJECT.prdPath}</code> ({PROJECT.prdId}). The PRD sits outside this repository, next to the other chapter PRDs.</p>
      </Card>

      <div className="grid grid-2">
        <Card title="What is implemented" delay={60}>
          <ul className="check-list">
            {IMPLEMENTED.map((item) => (
              <li key={item}><span className="check-mark" aria-hidden="true">✓</span> {item}</li>
            ))}
          </ul>
        </Card>
        <Card title="What is not exercised" delay={120}>
          <ul className="check-list warn">
            {NOT_EXERCISED.map((item) => (
              <li key={item}><span className="check-mark" aria-hidden="true">•</span> {item}</li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={`PRD acceptance criteria (${done} of ${ACCEPTANCE.length} met offline)`} delay={180}>
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Criterion</th><th scope="col">Status</th><th scope="col">Where it is tested</th></tr></thead>
            <tbody>
              {ACCEPTANCE.map((c) => (
                <tr key={c.criterion}>
                  <td>{c.criterion}</td>
                  <td><Pill tone={c.status.startsWith('met') ? 'good' : 'warn'}>{c.status}</Pill></td>
                  <td className="small"><code>{c.test}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </KnowledgeLayout>
  );
}
