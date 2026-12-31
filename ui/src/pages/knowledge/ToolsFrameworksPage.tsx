import { TOOLS, type ToolEntry } from '../../content/tools';
import { Card, Pill } from '../../components/ui';
import { KnowledgeLayout } from './KnowledgeLayout';

const CATEGORIES: ToolEntry['category'][] = ['Backend', 'Agent and workflow', 'Database', 'Frontend', 'Testing', 'Build and runtime'];

export function ToolsFrameworksPage() {
  return (
    <KnowledgeLayout title="Tools & Frameworks" subtitle="Every tool, library and framework the project uses, with the pinned version and its role.">
      {CATEGORIES.map((cat, ci) => {
        const items = TOOLS.filter((t) => t.category === cat);
        if (items.length === 0) return null;
        return (
          <section key={cat} aria-label={cat} className="tool-section">
            <h2 className="letter-head">{cat}</h2>
            <ul className="kb-grid">
              {items.map((t, i) => (
                <li key={t.name} className="card kb-card enter" style={{ animationDelay: `${ci * 60 + i * 40}ms` }}>
                  <div className="row spread">
                    <h3 className="card-title">{t.name}</h3>
                    <Pill tone="info">{t.version}</Pill>
                  </div>
                  <p className="small">{t.role}</p>
                  <p className="small muted">Source: <code>{t.source}</code></p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Card title="Not used" delay={0}>
        <p className="small">Redis, OpenTelemetry and LangChain are not part of this project. It uses LangGraph only, and the records live in PostgreSQL.</p>
      </Card>
    </KnowledgeLayout>
  );
}
