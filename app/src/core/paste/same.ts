/**
 * Two patterns are the same when every stitch is: its kind, what it goes into, its loop, its colour.
 * Left aside on purpose: names and headers, the round a foundation chain is written in, whether a
 * chain nobody works into is called a turning chain or a loop, and the kind of a group of stitches
 * ("inc" or "2 sc in next st").
 */
import type { Graph } from '../graph/types';

export function signature(g: Graph, opts: { colours?: boolean } = {}): string {
  const out: string[] = [];
  const colours = new Map<string, number>();
  let colour = '';
  const starts = new Set((g.pieces ?? []).map((p) => p.firstNode));
  const space = (id: number) => { const s = g.spaces[id]; return s.kind === 'ring' ? `R${s.chains.length ? s.chains[0] : ''}` : `S${s.chains.join('.')}`; };
  g.nodes.forEach((n, i) => {
    if (starts.has(i)) { colour = ''; out.push('|'); }
    if (n.color !== undefined) colour = n.color;
    const into = n.into.map((a) => ('node' in a ? `${a.node}${a.part ? a.part[0] : ''}${a.between !== undefined ? `~${a.between}` : ''}` : space(a.space))).join('+');
    let s = `${n.type}${n.countsAs ? `=${n.countsAs}` : ''}${n.loop ? `/${n.loop}` : ''}${n.legs ? `l${n.legs}` : ''}${n.loops ? `o${n.loops}` : ''}${n.chains ? `c${n.chains}` : ''}${into ? `>${into}` : ''}`;
    if (opts.colours) { if (!colours.has(colour)) colours.set(colour, colours.size); s += `@${colours.get(colour)}`; }
    out.push(s);
  });
  // where the rounds end, but for the foundation
  out.push('#', g.rounds.filter((r) => r.kind !== 'foundation').map((r) => `${r.kind === 'row' ? 'w' : 'r'}${r.turned ? 't' : ''}${r.last}`).join(','));
  return out.join(' ');
}

/** The same stitches, and the same colours in the same places. */
export const samePattern = (a: Graph, b: Graph): boolean => signature(a, { colours: true }) === signature(b, { colours: true });
