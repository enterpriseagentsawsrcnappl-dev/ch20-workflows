import { CODE_LAYOUT, DECISION_FLOW } from '../../content/codeExplainer';
import { Card } from '../../components/ui';
import { KnowledgeLayout } from './KnowledgeLayout';

export function CodeExplainerPage() {
  return (
    <KnowledgeLayout title="Code explainer" subtitle="The layout file by file, then the request flow for one approval decision. Excerpts are copied from the real files.">
      <Card title="Request flow: POST /v1/approvals/{id}/decision" delay={0}>
        <ol className="flow-steps">
          {DECISION_FLOW.map((s, i) => (
            <li key={s.n} className="enter" style={{ animationDelay: `${i * 70}ms` }}>
              <span className="flow-step-n" aria-hidden="true">{s.n}</span>
              <div>
                <strong>{s.title}</strong>
                <p className="small">{s.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <h2 className="letter-head">Layout, file by file</h2>
      <ul className="kb-grid code-grid">
        {CODE_LAYOUT.map((f, i) => (
          <li key={f.path} className="card kb-card enter" style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}>
            <h3 className="card-title"><code>{f.path}</code></h3>
            <p className="small">{f.role}</p>
            <pre className="code-block"><code>{f.excerpt}</code></pre>
            <p className="small muted">Excerpt from <code>{f.excerptFrom}</code></p>
          </li>
        ))}
      </ul>
    </KnowledgeLayout>
  );
}
