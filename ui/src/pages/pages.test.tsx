import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, stubFetchWithFixture } from '../test/renderApp';
import { GLOSSARY } from '../content/glossary';
import { QUESTIONS } from '../content/quizzes';
import { TOOLS } from '../content/tools';
import openapi from '../test/fixtures/openapi.json';

describe('routing: every left-menu item renders its page', () => {
  const cases: [string, RegExp][] = [
    ['/', /Approval-Gated Enterprise Workflows/],
    ['/api', /API reference/],
    ['/kb/glossary', /Term glossary/],
    ['/kb/about', /About this project/],
    ['/kb/tools', /Tools & Frameworks/],
    ['/kb/code', /Code explainer/],
    ['/learn', /Check My Understanding/],
  ];

  for (const [path, heading] of cases) {
    it(`renders ${path}`, async () => {
      stubFetchWithFixture();
      renderAt(path);
      expect(await screen.findByRole('heading', { level: 1, name: heading })).not.toBeNull();
    });
  }

  it('shows the not-found page for an unknown route', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { name: 'Page not found' })).not.toBeNull();
  });

  it('puts Check My Understanding at the bottom of the menu and Knowledge Base items under its group', () => {
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const kb = within(nav).getByRole('list', { name: 'Knowledge Base' });
    expect(within(kb).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Term glossary',
      'About this Project',
      'Tools & Frameworks',
      'Code explainer',
    ]);
    const footer = document.querySelector('.nav-footer');
    expect(footer?.textContent).toContain('Check My Understanding');
  });
});

describe('overview', () => {
  it('shows the animated flow with an accessible name and the real routes', () => {
    renderAt('/');
    expect(screen.getByRole('img', { name: /Refund workflow/ })).not.toBeNull();
    expect(screen.getByText('/v1/approvals/{approval_id}/decision')).not.toBeNull();
    expect(screen.getByText('compensation_failed')).not.toBeNull();
  });
});

describe('API reference', () => {
  it('renders every operation of the openapi document with method, path, tags and models', async () => {
    const fetchMock = stubFetchWithFixture();
    renderAt('/api');
    await screen.findByText(/13 operations/);
    expect(fetchMock).toHaveBeenCalledWith('/openapi.json', expect.anything());
    const rows = Array.from(document.querySelectorAll('details.op')).map(
      (row) => `${row.querySelector('.method')?.textContent} ${row.querySelector('.op-path')?.textContent}`,
    );
    expect(rows).toHaveLength(13);
    for (const [path, methods] of Object.entries(openapi.paths)) {
      for (const method of Object.keys(methods)) {
        expect(rows).toContain(`${method.toUpperCase()} ${path}`);
      }
    }
    expect(screen.getAllByText('RunStartIn').length).toBeGreaterThan(0);
    expect(screen.getAllByText('RunOut').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Open Swagger UI/ }).getAttribute('href')).toBe('/docs');
  });

  it('filters operations by text', async () => {
    stubFetchWithFixture();
    renderAt('/api');
    await screen.findByText(/13 operations/);
    fireEvent.change(screen.getByLabelText('Filter operations'), { target: { value: 'approver' } });
    expect(document.querySelectorAll('details.op')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Filter operations'), { target: { value: 'zzz-nothing' } });
    expect(screen.getByText('No operation matches that filter.')).not.toBeNull();
  });

  it('expands an operation to show its facts', async () => {
    stubFetchWithFixture();
    renderAt('/api');
    await screen.findByText(/13 operations/);
    const details = document.querySelector('details.op') as HTMLDetailsElement;
    details.open = true;
    expect(within(details).getByText('Request model')).not.toBeNull();
  });

  it('shows an error state when the document cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    renderAt('/api');
    expect(await screen.findByText(/HTTP 503/)).not.toBeNull();
  });

  it('shows a loading state first', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    renderAt('/api');
    expect(screen.getByRole('status').textContent).toContain('Loading the API document');
  });
});

describe('knowledge base pages', () => {
  it('glossary lists at least 12 terms with their locations and filters them', () => {
    renderAt('/kb/glossary');
    const list = screen.getByRole('list', { name: 'Glossary terms' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(GLOSSARY.length);
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'masking' } });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'nothing-matches-this' } });
    expect(screen.getByText('No term matches that search.')).not.toBeNull();
  });

  it('about page shows the PRD path, the not-exercised list and the acceptance criteria', () => {
    renderAt('/kb/about');
    expect(screen.getByText('../../PRDs/PRD-CH20-WORKFLOWS.md')).not.toBeNull();
    expect(screen.getByText(/What is not exercised/)).not.toBeNull();
    expect(screen.getByText(/4 of 4 met offline/)).not.toBeNull();
  });

  it('tools page shows every tool name and no Azure entry', () => {
    renderAt('/kb/tools');
    for (const t of TOOLS) {
      expect(screen.getByText(t.name)).not.toBeNull();
    }
    expect(screen.queryByText(/azure/i)).toBeNull();
  });

  it('code explainer shows the layout and the eight request-flow steps', () => {
    renderAt('/kb/code');
    expect(screen.getAllByText('app/agent.py').length).toBeGreaterThan(0);
    expect(screen.getByText('Separate duties')).not.toBeNull();
    expect(document.querySelectorAll('.flow-steps li')).toHaveLength(8);
  });
});

describe('check my understanding', () => {
  it('has at least 7 questions with four options each', () => {
    renderAt('/learn');
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
    expect(document.querySelectorAll('fieldset.quiz')).toHaveLength(QUESTIONS.length);
    expect(document.querySelectorAll('fieldset.quiz input[type="radio"]')).toHaveLength(QUESTIONS.length * 4);
  });

  it('scores the answers and shows explanations after checking', () => {
    renderAt('/learn');
    expect((screen.getByRole('button', { name: 'Check answers' }) as HTMLButtonElement).disabled).toBe(true);
    const first = QUESTIONS[0];
    const fieldset = document.getElementById(first.id) ?? document.querySelector(`input[name="${first.id}"]`)!.closest('fieldset')!;
    const radios = fieldset.querySelectorAll('input[type="radio"]');
    fireEvent.click(radios[first.answer]);
    fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
    expect(screen.getByText(/score 1 of/)).not.toBeNull();
    expect(screen.getByText('correct')).not.toBeNull();
    expect(screen.getByText(first.explanation)).not.toBeNull();
  });

  it('marks a wrong answer as not quite and resets', async () => {
    renderAt('/learn');
    const first = QUESTIONS[0];
    const fieldset = document.querySelector(`input[name="${first.id}"]`)!.closest('fieldset')!;
    const wrong = (first.answer + 1) % 4;
    fireEvent.click(fieldset.querySelectorAll('input[type="radio"]')[wrong]);
    fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
    expect(screen.getByText('not quite')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.getByText(/0 of/)).not.toBeNull());
  });
});
