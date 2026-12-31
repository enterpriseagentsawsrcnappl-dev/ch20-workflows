import type { ReactNode } from 'react';

export function KnowledgeLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <>
      <header className="page-header enter">
        <div>
          <p className="eyebrow">Knowledge Base</p>
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
        </div>
      </header>
      {children}
    </>
  );
}
