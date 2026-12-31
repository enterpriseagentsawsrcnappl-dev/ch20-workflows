import { describe, expect, it } from 'vitest';
import type { OpenApiDocument } from '../api/types';
import { filterOperations, flattenOperations, groupByTag, isSimpleGet, requestSchemaName } from './openapi';
import { responseSchemaName } from './openapi-extra';
import openapi from '../test/fixtures/openapi.json';

const doc = openapi as unknown as OpenApiDocument;

describe('openapi helpers on the real document shape', () => {
  it('flattens every operation of the API (13 routes, health included)', () => {
    const flat = flattenOperations(doc);
    expect(flat).toHaveLength(13);
    const keys = flat.map((f) => `${f.method} ${f.path}`);
    expect(keys).toContain('POST /v1/runs');
    expect(keys).toContain('POST /v1/approvals/{approval_id}/decision');
    expect(keys).toContain('GET /health/live');
  });

  it('groups operations by tag in the document order', () => {
    const groups = groupByTag(flattenOperations(doc), ['health', 'templates', 'runs', 'approvals']);
    expect(groups.map(([tag]) => tag)).toEqual(['health', 'templates', 'runs', 'approvals']);
    expect(groups.find(([tag]) => tag === 'runs')?.[1]).toHaveLength(6);
  });

  it('places untagged operations under "Other" and keeps unknown tags after the ordered ones', () => {
    const items = [{ method: 'GET', path: '/x', tag: 'Other', op: {} }, { method: 'GET', path: '/y', tag: 'zeta', op: {} }];
    const groups = groupByTag(items, ['zeta']);
    expect(groups.map(([tag]) => tag)).toEqual(['zeta', 'Other']);
  });

  it('filters by path, summary and tag, case-insensitively, and returns all for an empty query', () => {
    const flat = flattenOperations(doc);
    expect(filterOperations(flat, '  ')).toHaveLength(13);
    expect(filterOperations(flat, 'REFUND')).toHaveLength(0);
    expect(filterOperations(flat, 'compensat').map((f) => f.path)).toEqual(['/v1/runs/{run_id}', '/v1/runs/{run_id}/audit', '/v1/runs/{run_id}/effects']);
    expect(filterOperations(flat, 'approver').length).toBe(1);
  });

  it('names the request model and the response model of an operation', () => {
    const flat = flattenOperations(doc);
    const start = flat.find((f) => f.method === 'POST' && f.path === '/v1/runs');
    expect(start && requestSchemaName(start.op)).toBe('RunStartIn');
    expect(start && responseSchemaName(start.op)).toBe('RunOut');
    const list = flat.find((f) => f.method === 'GET' && f.path === '/v1/templates');
    expect(list && responseSchemaName(list.op)).toBe('TemplateOut[]');
    const health = flat.find((f) => f.path === '/health/live');
    expect(health && requestSchemaName(health.op)).toBeNull();
    expect(health && responseSchemaName(health.op)).toBe('object');
  });

  it('marks only parameter-free GET routes as simple', () => {
    const simple = flattenOperations(doc).filter(isSimpleGet).map((f) => f.path);
    expect(simple).toContain('/v1/templates');
    expect(simple).not.toContain('/v1/templates/{template_id}');
  });

  it('returns no model name when a route has no responses or no content', () => {
    expect(responseSchemaName({})).toBeNull();
    expect(responseSchemaName({ responses: { '500': { description: 'x' } } })).toBeNull();
    expect(responseSchemaName({ responses: { '200': { description: 'x' } } })).toBeNull();
    expect(responseSchemaName({ responses: { '200': { content: { 'text/plain': { schema: { type: 'string' } } } } } })).toBe('string');
    expect(requestSchemaName({})).toBeNull();
  });
});
