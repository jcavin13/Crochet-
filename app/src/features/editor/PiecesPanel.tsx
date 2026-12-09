// Pieces panel (spec/project.md 5): the definitions, copies and joins of a multi-piece pattern,
// a mini map from the pieces' `place`, per-piece counts, the join-fit verdicts; each piece opens
// on its own in the Chart / 3D view (cut out with pieceGraph).
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button } from '@/ui';
import type { Graph, Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { analyzeFlatness } from '@/core/flatness';
import { pieceGraph, pieceSummary, sidesOf } from '@/core/project';
import { useLibrary } from '@/store/library';
import { patternHref } from '@/app/hooks';

const FIT_TONE = { fit: 'ok', ease: 'warning', pucker: 'error' } as const;

/** Open one piece of a project on its own in another view (a graph-only pattern in My patterns). */
export function openPiece(pattern: Pattern, pieceId: number, view: 'chart' | 'sim', navigate: (to: string) => void) {
  const P = pattern.graph.pieces?.[pieceId];
  if (!P) return;
  const title = `${P.name} — from ${pattern.meta.title}`;
  const lib = useLibrary.getState();
  const graph = pieceGraph(pattern.graph, pieceId);
  const existing = Object.values(lib.records).find((r) => r.title === title && r.graph);
  const piecePattern: Pattern = { format: 'crochet-pattern', version: '0.1', meta: { ...pattern.meta, title }, graph };
  const text = `# ${title}\n# One piece of a project, cut out as worked (join stitches drawn as chains).\ntitle: ${title}\n`;
  const rec = existing ?? lib.create({ text, title, origin: 'user', graph: piecePattern });
  navigate(patternHref(view, rec.id));
}

function Polygon({ n, x, y, s }: { n: number; x: number; y: number; s: number }) {
  if (n < 3) return <circle cx={x} cy={y} r={s / 2} />;
  const R = s / (2 * Math.sin(Math.PI / n));
  const pts: string[] = [];
  // side 1 faces down the page (y down); sides follow counter-clockwise on the page
  for (let j = 0; j < n; j++) {
    const a = ((90 + 180 / n - j * (360 / n)) * Math.PI) / 180;
    pts.push(`${(x + R * Math.cos(a)).toFixed(1)},${(y + R * Math.sin(a)).toFixed(1)}`);
  }
  return <polygon points={pts.join(' ')} />;
}

function MiniMap({ graph, current, onPick }: { graph: Graph; current: number; onPick: (id: number) => void }) {
  const pieces = (graph.pieces ?? []).filter((p) => p.role === 'piece' && p.place);
  if (pieces.length < 1) return null;
  let s = Infinity;
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i].place!, b = pieces[j].place!;
    s = Math.min(s, Math.hypot(a.x - b.x, a.y - b.y));
  }
  if (!Number.isFinite(s) || s <= 0) s = 60;
  const xs = pieces.map((p) => p.place!.x), ys = pieces.map((p) => p.place!.y);
  const pad = s;
  const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad, w = Math.max(...xs) - minX + pad, h = Math.max(...ys) - minY + pad;
  const center = new Map(pieces.map((p) => [p.id, p.place!]));
  const shapes = new Map(pieces.map((p) => [p.id, sidesOf(graph, p.id)]));
  return (
    <svg className="ed-pieces__map" viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label="Layout of the pieces">
      <g fill="var(--accent-soft, rgba(201,123,90,.18))" stroke="var(--border-strong, #8a8172)" strokeWidth={s / 60}>
        {pieces.map((p) => {
          const S = shapes.get(p.id)!;
          const n = S.n;
          // a regular n-gon whose sides are about s apart (squares: side s; hexagons: across flats ≈ s)
          const side = n === 4 ? s * 0.96 : n === 6 ? s * 0.55 : n >= 3 ? (s * 0.96) * Math.tan(Math.PI / n) : s * 0.9;
          return (
            <g key={p.id} onClick={() => onPick(p.id)} style={{ cursor: 'pointer' }} opacity={p.id === current ? 1 : 0.75}>
              <Polygon n={n} x={p.place!.x} y={p.place!.y} s={side} />
            </g>
          );
        })}
      </g>
      <g stroke="var(--accent, #c97b5a)" strokeWidth={s / 25} strokeLinecap="round">
        {(graph.pieces ?? []).flatMap((p) => (p.joins ?? []).map((j, k) => {
          const a = center.get(j.piece), b = center.get(j.to);
          if (!a || !b) return null;
          return <line key={`${p.id}-${k}`} x1={a.x + (b.x - a.x) * 0.35} y1={a.y + (b.y - a.y) * 0.35} x2={a.x + (b.x - a.x) * 0.65} y2={a.y + (b.y - a.y) * 0.65} strokeDasharray={p.role === 'seam' ? `${s / 15} ${s / 15}` : undefined} />;
        }))}
      </g>
      {pieces.map((p) => <text key={p.id} x={p.place!.x} y={p.place!.y} style={{ fontSize: s / 5 }}>{p.name.replace(/^\D+\s/, '')}</text>)}
    </svg>
  );
}

export function PiecesPanel({ pattern, params, onJump, recordId }: { pattern: Pattern; params: ParamSet; onJump: (line: number) => void; recordId?: string }) {
  const graph = pattern.graph;
  const navigate = useNavigate();
  const [current, setCurrent] = useState(0);
  const rows = useMemo(() => pieceSummary(graph), [graph]);
  const fits = useMemo(() => {
    try { return analyzeFlatness(graph, params, { rule: 'v0.4.4' }).joinFit ?? []; } catch { return []; }
  }, [graph, params]);
  const defs = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.def) m.set(r.def, (m.get(r.def) ?? 0) + 1);
    return [...m];
  }, [rows]);
  if (!graph.pieces) return null;
  const pieceName = (id: number) => graph.pieces![id]?.name ?? `#${id}`;
  return (
    <div className="ed-pieces">
      <p className="ed-pieces__note muted">
        {defs.map(([d, n]) => `${n} × ${d}`).join(' · ')}
        {rows.some((r) => r.role === 'seam') ? ` · ${rows.filter((r) => r.role === 'seam').length} seams` : ''}
        {rows.some((r) => r.role === 'border') ? ' · border' : ''}
        {' · '}{graph.nodes.length} stitches and chains in all
      </p>
      <MiniMap graph={graph} current={current} onPick={setCurrent} />
      <ul className="ed-pieces__list" aria-label="Pieces">
        {rows.map((r) => (
          <li key={r.id} className="ed-pieces__item" aria-current={r.id === current}>
            <button type="button" className="ed-pieces__name" onClick={() => { setCurrent(r.id); const l = graph.rounds[graph.pieces![r.id].firstRound]?.src?.line; if (l) onJump(l); }}>
              {r.name}{r.def && r.def !== r.name ? <span className="muted small"> · {r.def}</span> : null}
            </button>
            <span className="ed-pieces__actions">
              {r.role === 'piece' && (
                <>
                  <Button size="sm" onClick={() => (recordId ? navigate(`${patternHref('chart', recordId)}?piece=${r.id}`) : openPiece(pattern, r.id, 'chart', navigate))} aria-label={`Open ${r.name} in the chart`}>Chart</Button>
                  <Button size="sm" onClick={() => openPiece(pattern, r.id, 'sim', navigate)} aria-label={`Open ${r.name} in 3D`}>3D</Button>
                </>
              )}
            </span>
            <span className="ed-pieces__meta">
              {r.stitches} sts · {r.rounds} {r.role === 'seam' ? 'row' : 'rounds'}
              {r.joins ? ` · ${r.joins}` : r.role === 'piece' && r.id > 0 ? ' · not joined' : ''}
              {r.joinNodes && r.role === 'piece' ? ` · ${r.joinNodes} join sts` : ''}
              {r.sameAs !== undefined ? ` · same as ${pieceName(r.sameAs)}` : ''}
            </span>
          </li>
        ))}
      </ul>
      {fits.length > 0 && (
        <div>
          <h3 className="ed-diaggroup__title">Join fit</h3>
          <ul className="ed-pieces__fit">
            {fits.map((f, i) => (
              <li key={i}><Badge tone={FIT_TONE[f.verdict]}>{f.verdict}</Badge><span>{f.message}</span></li>
            ))}
          </ul>
        </div>
      )}
      <p className="ed-pieces__note muted">Chart opens the assembled chart on that piece (its joins drawn, the neighbours ghosted); 3D opens that piece on its own (the header's 3D shows the whole assembly).</p>
    </div>
  );
}
