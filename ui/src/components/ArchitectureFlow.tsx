// Animated SVG flow of the demo refund workflow. Pure CSS animation (no SMIL, no libraries).
// The moving dot follows each path with CSS offset-path; prefers-reduced-motion stops it (see index.css).

interface Node {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  tone: 'action' | 'approval' | 'system' | 'compensate';
}

const NODES: Node[] = [
  { id: 'template', x: 20, y: 40, label: 'Template', sub: 'POST /v1/templates', tone: 'system' },
  { id: 'start', x: 200, y: 40, label: 'Run start', sub: 'POST /v1/runs', tone: 'system' },
  { id: 'reserve', x: 380, y: 40, label: 'reserve_funds', sub: 'action', tone: 'action' },
  { id: 'validate', x: 560, y: 40, label: 'validate_claim', sub: 'action', tone: 'action' },
  { id: 'gate', x: 560, y: 180, label: 'finance_approval', sub: 'approval gate: pauses', tone: 'approval' },
  { id: 'refund', x: 380, y: 180, label: 'issue_refund', sub: 'action', tone: 'action' },
  { id: 'notify', x: 200, y: 180, label: 'notify_customer', sub: 'action', tone: 'action' },
  { id: 'done', x: 20, y: 180, label: 'Completed', sub: 'status completed', tone: 'system' },
  { id: 'release', x: 380, y: 300, label: 'release_funds', sub: 'compensation', tone: 'compensate' },
  { id: 'rejected', x: 200, y: 300, label: 'Rejected', sub: 'compensated in reverse', tone: 'compensate' },
];

const W = 150;
const H = 64;

const EDGES: { from: string; to: string; kind?: 'forward' | 'reject' }[] = [
  { from: 'template', to: 'start' },
  { from: 'start', to: 'reserve' },
  { from: 'reserve', to: 'validate' },
  { from: 'validate', to: 'gate' },
  { from: 'gate', to: 'refund', kind: 'forward' },
  { from: 'refund', to: 'notify' },
  { from: 'notify', to: 'done' },
  { from: 'gate', to: 'release', kind: 'reject' },
  { from: 'release', to: 'rejected', kind: 'reject' },
];

function byId(id: string): Node {
  const n = NODES.find((x) => x.id === id);
  if (!n) throw new Error(`unknown node ${id}`);
  return n;
}

function edgePath(a: Node, b: Node): string {
  const ax = a.x + W / 2;
  const ay = a.y + H / 2;
  const bx = b.x + W / 2;
  const by = b.y + H / 2;
  if (a.y === b.y) {
    const dir = bx > ax ? 1 : -1;
    return `M ${ax + (dir * W) / 2} ${ay} L ${bx - (dir * W) / 2} ${by}`;
  }
  return `M ${ax} ${a.y + H} L ${bx} ${b.y}`;
}

export function ArchitectureFlow() {
  return (
    <figure className="flow-figure enter" aria-labelledby="flow-caption">
      <svg className="flow-svg" viewBox="0 0 740 380" role="img" aria-label="Refund workflow: steps run in order, the approval gate pauses the run, a rejection compensates completed steps in reverse">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="flow-arrow" />
          </marker>
          <marker id="arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="flow-arrow-bad" />
          </marker>
        </defs>
        {EDGES.map((e, i) => {
          const d = edgePath(byId(e.from), byId(e.to));
          const cls = e.kind === 'reject' ? 'flow-edge flow-edge-bad' : 'flow-edge';
          return (
            <g key={`${e.from}-${e.to}`}>
              <path id={`edge-${i}`} d={d} className={cls} markerEnd={e.kind === 'reject' ? 'url(#arrow-bad)' : 'url(#arrow)'} style={{ animationDelay: `${i * 0.25}s` }} />
              <path d={d} className={`flow-pulse ${e.kind === 'reject' ? 'flow-pulse-bad' : ''}`} style={{ animationDelay: `${i * 0.6}s` }} />
            </g>
          );
        })}
        {NODES.map((n, i) => (
          <g key={n.id} className={`flow-node flow-${n.tone}`} style={{ animationDelay: `${i * 0.08}s` }}>
            <rect x={n.x} y={n.y} width={W} height={H} rx={12} />
            <text x={n.x + W / 2} y={n.y + 27} textAnchor="middle" className="flow-label">{n.label}</text>
            <text x={n.x + W / 2} y={n.y + 46} textAnchor="middle" className="flow-sub">{n.sub}</text>
          </g>
        ))}
      </svg>
      <figcaption id="flow-caption" className="small muted">
        Blue steps run in order. The amber gate pauses the run until an approver decides. A rejection (red path) runs the compensating action of each completed step, newest first.
      </figcaption>
    </figure>
  );
}
