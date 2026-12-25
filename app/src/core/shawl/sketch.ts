/**
 * The quick drawing: every stitch of the shawl as a line in its yarn, where the flat drawing has it (sim/shawl.ts), the same places the
 * trial on the board starts from. The lines are kept by yarn, so that another colour needs no new drawing.
 */
import { colorOf } from '../graph';
import type { ShawlPlan } from './types';

export interface Sketch {
  /** x, y, width, height of what is drawn, in half millimetres, y down */
  box: [number, number, number, number];
  /** a yarn's width there */
  yarn: number;
  /** per yarn (its letter): the way along the rows, the stitches, and what is thick (clusters) */
  inks: { mark: string; along: string; up: string; thick: string }[];
}

export function sketchOf(p: Pick<ShawlPlan, 'pattern' | 'layout'>, sc: number): Sketch {
  const g = p.pattern.graph, { qx, qy, has } = p.layout, X = (i: number) => Math.round(2 * qx[i]), Y = (i: number) => Math.round(-2 * qy[i]);
  const inks = new Map<string, { mark: string; along: string[]; up: string[]; thick: string[] }>(), ink = (mark: string) => inks.get(mark) ?? inks.set(mark, { mark, along: [], up: [], thick: [] }).get(mark)!;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], last = '', from = -1;
  // (each line begun afresh costs its place, one that goes on only the step)
  const step = (x: number, y: number) => `l${x}${y < 0 ? '' : ' '}${y}`;
  for (let i = 0; i < g.nodes.length; i++) {
    if (!has[i]) continue;
    const n = g.nodes[i], mark = colorOf(g, i) ?? 'A', at = ink(mark), x = X(i), y = Y(i);
    lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)];
    // along the row, from the stitch before
    if (from >= 0 && g.nodes[from].round === n.round && last === mark) at.along.push(step(x - X(from), y - Y(from))); else at.along.push(`M${x} ${y}`);
    last = mark; from = i;
    // up from what it is worked into: a stitch, the middle of a loop, the ring
    if (n.type === 'ch' || n.type === 'picot' || !n.into.length) continue;
    let fx = 0, fy = 0, k = 0;
    for (const a of n.into) {
      if ('node' in a) { fx += X(a.node); fy += Y(a.node); } else { const c = g.spaces[a.space].chains; if (c.length) { fx += 0.5 * (X(c[c.length >> 1]) + X(c[(c.length - 1) >> 1])); fy += 0.5 * (Y(c[c.length >> 1]) + Y(c[(c.length - 1) >> 1])); } }
      k++;
    }
    fx = Math.round(fx / k); fy = Math.round(fy / k);
    (n.tag === 'cluster' || n.type === 'puff' ? at.thick : at.up).push(`M${fx} ${fy}${step(x - fx, y - fy)}`);
  }
  const yarn = Math.round(2 * 0.36 * sc * 10) / 10, m = Math.ceil(2 * yarn);
  return { box: [lo[0] - m, lo[1] - m, hi[0] - lo[0] + 2 * m, hi[1] - lo[1] + 2 * m], yarn, inks: [...inks.values()].map((q) => ({ mark: q.mark, along: q.along.join(''), up: q.up.join(''), thick: q.thick.join('') })) };
}

/** The drawing as a picture of its own. `colors`: the hex of each letter. */
export function sketchSvg(s: Sketch, colors: Readonly<Record<string, string>>): string {
  const [x, y, w, h] = s.box, all = s.inks.map((q, k) => `<g id="i${k}"><path d="${q.along}"/><path d="${q.up}"/>${q.thick ? `<path d="${q.thick}" stroke-width="${2.4 * s.yarn}"/>` : ''}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}"><defs>${all}</defs><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${s.yarn}"><g stroke="#14100c" stroke-opacity="0.32" stroke-width="${Math.round(12 * s.yarn) / 10}" transform="translate(${0.5 * s.yarn} ${0.7 * s.yarn})">${s.inks.map((_, k) => `<use href="#i${k}"/>`).join('')}</g>${s.inks.map((q, k) => `<use href="#i${k}" stroke="${colors[q.mark] ?? '#888888'}"/>`).join('')}</g></svg>`;
}
