import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArchitectureFlow } from './ArchitectureFlow';
import { Card, PageHeader, Pill, StatTile } from './ui';
import { Icon } from './icons';
import { NAV_GROUPS } from './AppShell';
import { getJson } from '../api/client';

describe('shared components', () => {
  it('renders the flow diagram with every node label', () => {
    render(<ArchitectureFlow />);
    for (const label of ['Template', 'Run start', 'reserve_funds', 'finance_approval', 'issue_refund', 'release_funds']) {
      expect(screen.getByText(label)).not.toBeNull();
    }
  });

  it('renders page header actions, card titles, pills and stat tiles', () => {
    render(
      <>
        <PageHeader eyebrow="E" title="T" subtitle="S" actions={<button type="button">Act</button>} />
        <Card title="C" delay={10}>body</Card>
        <Pill tone="good">ok</Pill>
        <StatTile label="L" value={3} hint="H" tone="warn" />
        <Icon name="check" />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'T' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Act' })).not.toBeNull();
    expect(screen.getByText('C')).not.toBeNull();
    expect(screen.getByText('ok')).not.toBeNull();
    expect(screen.getByText('3')).not.toBeNull();
  });

  it('defines the knowledge base group with four items in the required order', () => {
    const kb = NAV_GROUPS.find((g) => g.id === 'kb');
    expect(kb?.label).toBe('Knowledge Base');
    expect(kb?.items.map((i) => i.label)).toEqual(['Term glossary', 'About this Project', 'Tools & Frameworks', 'Code explainer']);
  });

  it('getJson throws on a non-2xx response and parses JSON on success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"a":1}', { status: 200 })));
    await expect(getJson<{ a: number }>('/x')).resolves.toEqual({ a: 1 });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    await expect(getJson('/x')).rejects.toThrow('HTTP 404 for /x');
  });
});
