import { useEffect, useMemo, useState } from 'react';
import { getJson } from '../api/client';
import type { OpenApiDocument } from '../api/types';
import { Card, PageHeader, Pill } from '../components/ui';
import { Icon } from '../components/icons';
import { responseSchemaName } from '../lib/openapi-extra';
import { filterOperations, flattenOperations, groupByTag, requestSchemaName, type FlatOperation } from '../lib/openapi';

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; doc: OpenApiDocument };

export function ApiReferencePage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    getJson<OpenApiDocument>('/openapi.json')
      .then((doc) => alive && setState({ status: 'ready', doc }))
      .catch((err: unknown) => alive && setState({ status: 'error', message: err instanceof Error ? err.message : 'request failed' }));
    return () => {
      alive = false;
    };
  }, []);

  const all = useMemo(() => (state.status === 'ready' ? flattenOperations(state.doc) : []), [state]);
  const groups = useMemo(() => {
    if (state.status !== 'ready') return [];
    return groupByTag(filterOperations(all, query), (state.doc.tags ?? []).map((t) => t.name));
  }, [state, all, query]);

  return (
    <>
      <PageHeader
        eyebrow="Developer"
        title="API reference"
        subtitle="Every operation from /openapi.json, grouped by tag. Swagger UI at /docs runs the same routes interactively."
        actions={
          <>
            <a className="btn btn-primary" href="/docs" target="_blank" rel="noreferrer">
              <Icon name="external" size={16} /> Open Swagger UI
            </a>
            <a className="btn" href="/openapi.json" target="_blank" rel="noreferrer">
              <Icon name="api" size={16} /> Raw openapi.json
            </a>
          </>
        }
      />

      {state.status === 'loading' && <p className="muted" role="status">Loading the API document...</p>}
      {state.status === 'error' && (
        <Card title="The API document could not be loaded">
          <p className="small">{state.message}. Start the API (docker compose up) and check that port 19020 answers.</p>
        </Card>
      )}

      {state.status === 'ready' && (
        <>
          <Card delay={0}>
            <div className="row spread">
              <div>
                <h2 className="card-title">{state.doc.info.title}</h2>
                <p className="small muted">version {state.doc.info.version} · OpenAPI {state.doc.openapi} · {all.length} operations</p>
              </div>
              <div className="search-box">
                <label htmlFor="api-search" className="sr-only">Filter operations</label>
                <input id="api-search" type="search" placeholder="Filter by path, method, summary or tag" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
          </Card>

          {groups.length === 0 && <p className="muted">No operation matches that filter.</p>}

          {groups.map(([tag, items]) => (
            <section key={tag} aria-label={`${tag} operations`} className="api-group">
              <h2 className="letter-head">{tag} <span className="small muted">({items.length})</span></h2>
              {items.map((item) => (
                <OperationRow key={`${item.method}-${item.path}`} item={item} />
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}

function OperationRow({ item }: { item: FlatOperation }) {
  const { op } = item;
  const request = requestSchemaName(op);
  const response = responseSchemaName(op);
  const codes = Object.keys(op.responses ?? {});
  return (
    <details className="op">
      <summary className="op-summary">
        <span className={`method method-${item.method.toLowerCase()}`}>{item.method}</span>
        <code className="op-path">{item.path}</code>
        <span className="small muted op-text">{op.summary ?? ''}</span>
      </summary>
      <div className="op-body">
        {op.description && <p className="small">{op.description}</p>}
        <dl className="op-facts">
          <dt>Tags</dt>
          <dd>{(op.tags ?? []).join(', ') || 'none'}</dd>
          <dt>Request model</dt>
          <dd>{request ? <code>{request}</code> : 'none'}</dd>
          <dt>Response model</dt>
          <dd>{response ? <code>{response}</code> : 'none'}</dd>
          <dt>Status codes</dt>
          <dd>{codes.map((c) => <Pill key={c} tone={c.startsWith('2') ? 'good' : 'neutral'}>{c}</Pill>)}</dd>
        </dl>
        {op.parameters && op.parameters.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Parameter</th><th scope="col">In</th><th scope="col">Required</th><th scope="col">Description</th></tr></thead>
              <tbody>
                {op.parameters.map((p) => (
                  <tr key={`${p.in}-${p.name}`}><td><code>{p.name}</code></td><td>{p.in}</td><td>{p.required ? 'yes' : 'no'}</td><td className="small">{p.description ?? ''}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  );
}
