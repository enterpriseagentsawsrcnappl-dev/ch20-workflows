import type { ReactNode } from 'react';

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-header enter">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Card({ title, children, delay = 0, className = '' }: { title?: string; children: ReactNode; delay?: number; className?: string }) {
  return (
    <section className={`card enter ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {title && <h2 className="card-title">{title}</h2>}
      {children}
    </section>
  );
}

export type StatusTone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

export function Pill({ tone = 'neutral', children }: { tone?: StatusTone; children: ReactNode }) {
  return (
    <span className={`pill pill-${tone}`}>
      <span className="pill-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Infographic tile: a big number or word with a label and a one-line hint. */
export function StatTile({ label, value, hint, tone = 'info', delay = 0 }: { label: string; value: string | number; hint: string; tone?: StatusTone; delay?: number }) {
  return (
    <div className={`kpi enter tone-${tone}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-hint">{hint}</div>
    </div>
  );
}
