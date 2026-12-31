import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '../content/glossary';
import { QUESTIONS } from '../content/quizzes';
import { TOOLS } from '../content/tools';
import { CODE_LAYOUT, DECISION_FLOW } from '../content/codeExplainer';
import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PROJECT } from '../content/about';
import { ACTION_SPECS_FROM_CODE } from './expected';

describe('glossary', () => {
  it('has at least 12 terms, each with a term, a definition and a location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const t of GLOSSARY) {
      expect(t.term.trim()).not.toBe('');
      expect(t.definition.trim()).not.toBe('');
      expect(t.location.trim()).not.toBe('');
    }
  });

  it('has no duplicate terms', () => {
    const names = GLOSSARY.map((t) => t.term);
    expect(new Set(names).size).toBe(names.length);
  });

  it('points only at files that exist in app/', () => {
    for (const t of GLOSSARY) {
      expect(t.location).toMatch(/app\/(tools|agent|main|config|store|llm|mcp_server)\.py/);
    }
  });
});

describe('check my understanding questions', () => {
  it('has at least 7 questions', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
  });

  it('gives each question four options and exactly one correct answer index inside them', () => {
    for (const q of QUESTIONS) {
      expect(q.options).toHaveLength(4);
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(4);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });

  it('has unique ids', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  });
});

describe('tools and frameworks', () => {
  it('lists each tool with a version and a role, and no Azure entries', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(15);
    for (const t of TOOLS) {
      expect(t.version).not.toBe('');
      expect(t.role).not.toBe('');
    }
    expect(TOOLS.some((t) => /azure/i.test(`${t.name} ${t.role}`))).toBe(false);
  });

  it('pins the same FastAPI and LangGraph versions as pyproject.toml', () => {
    expect(TOOLS.find((t) => t.name === 'FastAPI')?.version).toBe('0.169.0');
    expect(TOOLS.find((t) => t.name === 'LangGraph')?.version).toBe('1.3.6');
  });
});

describe('code explainer and about', () => {
  it('explains every app module and the decision request flow', () => {
    const paths = CODE_LAYOUT.map((f) => f.path);
    for (const p of ['app/config.py', 'app/store.py', 'app/llm.py', 'app/tools.py', 'app/agent.py', 'app/mcp_server.py', 'app/seed.py', 'app/main.py']) {
      expect(paths).toContain(p);
    }
    expect(DECISION_FLOW.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('keeps the compensation table in the excerpt identical to the code', () => {
    const tools = CODE_LAYOUT.find((f) => f.path === 'app/tools.py');
    for (const [action, comp] of Object.entries(ACTION_SPECS_FROM_CODE)) {
      expect(tools?.excerpt).toContain(`"${action}": ${comp === null ? 'None' : `"${comp}"`}`);
    }
  });

  it('quotes the README "Not exercised" list and the four PRD acceptance criteria', () => {
    expect(NOT_EXERCISED).toHaveLength(6);
    expect(ACCEPTANCE).toHaveLength(4);
    expect(IMPLEMENTED.length).toBeGreaterThan(0);
    expect(PROJECT.prdPath).toContain('PRD-CH20-WORKFLOWS.md');
  });
});
