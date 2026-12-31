import { useMemo, useState } from 'react';
import { GLOSSARY } from '../../content/glossary';
import { KnowledgeLayout } from './KnowledgeLayout';

export function GlossaryPage() {
  const [query, setQuery] = useState('');
  const terms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY.filter((t) => !q || `${t.term} ${t.definition} ${t.location}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <KnowledgeLayout title="Term glossary" subtitle={`${GLOSSARY.length} terms from this project's domain, each with the code where it appears.`}>
      <div className="search-box" style={{ marginBottom: 16 }}>
        <label htmlFor="glossary-search" className="sr-only">Search terms</label>
        <input id="glossary-search" type="search" placeholder="Search terms, definitions or files" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="kb-grid" aria-label="Glossary terms">
        {terms.map((t, i) => (
          <li key={t.term} className="card kb-card enter" style={{ animationDelay: `${Math.min(i * 30, 400)}ms` }}>
            <h2 className="card-title">{t.term}</h2>
            <p className="small">{t.definition}</p>
            <p className="small muted">Where: <code>{t.location}</code></p>
          </li>
        ))}
      </ul>
      {terms.length === 0 && <p className="muted">No term matches that search.</p>}
    </KnowledgeLayout>
  );
}
