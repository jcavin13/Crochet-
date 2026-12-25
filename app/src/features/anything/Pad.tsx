/** The sheet to draw on: with a finger, a pen or the mouse. The outline can be pulled into shape afterwards. */
import { useRef, useState, type PointerEvent } from 'react';
import type { P2 } from '@/core/anything';
import type { Made } from './work';
import { mirrored, tidyLine } from './state';

export type Tool = 'draw' | 'pull';
/** How far round the finger the line gives way when it is pulled. */
const REACH = 16;
const path = (P: readonly P2[], close: boolean) => (P.length ? `M${P.map((p) => `${p[0].toFixed(1)} ${(100 - p[1]).toFixed(1)}`).join('L')}${close ? 'Z' : ''}` : '');

export function Pad({ line, mirror, tool, seen, colours, onLine, busy }: { line: readonly P2[]; mirror: boolean; tool: Tool; /** how it was cut into parts, in the drawing's units */ seen?: NonNullable<Made['drawing']>['seen']; colours: readonly string[]; onLine: (l: P2[]) => void; busy: boolean }) {
  const svg = useRef<SVGSVGElement>(null), [going, setGoing] = useState<P2[] | null>(null), pull = useRef<{ from: P2; line: readonly P2[] } | null>(null);
  const at = (e: PointerEvent): P2 => { const b = svg.current!.getBoundingClientRect(); return [Math.max(0, Math.min(100, ((e.clientX - b.left) / b.width) * 100)), Math.max(0, Math.min(100, 100 - ((e.clientY - b.top) / b.height) * 100))]; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const p = at(e);
    if (tool === 'pull' && line.length) { pull.current = { from: p, line }; setGoing([...line]); } else { pull.current = null; setGoing([p]); }
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!going) return;
    const p = at(e), P = pull.current;
    if (P) {
      const d: P2 = [p[0] - P.from[0], p[1] - P.from[1]], give = (q: P2, c: P2) => { const s = ((q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2) / (REACH * REACH); return s < 1 ? (1 - s) ** 2 : 0; }, other: P2 = [100 - P.from[0], P.from[1]];
      setGoing(P.line.map((q): P2 => { const a = give(q, P.from), b = mirror ? give(q, other) : 0; return [q[0] + a * d[0] - b * d[0], q[1] + Math.max(a, b) * d[1]]; }));
    } else { const last = going[going.length - 1]; if ((p[0] - last[0]) ** 2 + (p[1] - last[1]) ** 2 > 0.35) setGoing([...going, p]); }
  };
  const up = () => {
    if (!going) return;
    const P = pull.current, g = going; setGoing(null); pull.current = null;
    if (P) { onLine(g.map((p): P2 => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100])); return; }
    // (a tap is no drawing)
    if (g.length < 6) return;
    onLine(tidyLine(mirror ? mirrored(g) : g));
  };
  const free = going && !pull.current, shown = free ? line : going ?? line, d = path(shown, true);
  return (
    <svg ref={svg} viewBox="0 0 100 100" className="cx-pad" data-tool={tool} role="img" aria-label={line.length ? 'Your outline. Draw a new one, or pull this one into shape.' : 'An empty sheet to draw an outline on.'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { setGoing(null); pull.current = null; }}>
      {mirror && <line x1="50" y1="2" x2="50" y2="98" className="cx-pad__mid" />}
      {!free && line.length > 2 && <>
        <defs><clipPath id="cx-inside"><path d={d} /></clipPath></defs>
        <path d={d} className="cx-pad__fill" style={{ fill: colours[0] }} />
        {!going && !busy && seen && <g clipPath="url(#cx-inside)">{[...seen.slice(1), seen[0]].map((p, i) => <g key={i} style={{ stroke: colours[p.kind % colours.length], fill: colours[p.kind % colours.length] }}>{p.line.map((b, k) => { const c = p.line[k + 1] ?? b; return <line key={k} x1={b.x} y1={100 - b.y} x2={c.x + 0.01} y2={100 - c.y} strokeWidth={(p === seen[0] ? 2 : 2.5) * b.r} strokeLinecap={p !== seen[0] && k === p.line.length - 1 ? 'butt' : 'round'} />; })}</g>)}</g>}
        <path d={d} className="cx-pad__line" />
      </>}
      {free && <><path d={path(going, false)} className="cx-pad__line" />{mirror && <path d={path(going.map((p): P2 => [100 - p[0], p[1]]), false)} className="cx-pad__line cx-pad__line--other" />}</>}
      {!line.length && !going && <text x="50" y="50" className="cx-pad__hint">{mirror ? 'Draw one half here' : 'Draw a shape here'}</text>}
    </svg>
  );
}
