/** The open edge of a piece, past the foot of its form: loops, and what is worked into them. */
import type { Build } from '../ball/build';
import { BallError } from '../ball/types';
import { ch, chs, each, inSp, inSt, range, skSt, st, tidy } from '../ball/weave';
import type { Item, Op } from '../generate/types';
import type { Edge } from './types';

const PICOT: Item = { k: 'picot', n: 3 };
const lens = (b: Build) => b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));

/** Loops over a close round, about `gap` stitches wide, evenly round the repeat; an even number where the edge goes by twos. */
function loopsOver(b: Build, gap: number, even: boolean) {
  const n = b.tier.spots.length; let m = Math.max(1, Math.round(n / gap));
  if (even && m % 2) m = m > 1 && n / m > gap ? m + 1 : Math.max(2, m - 1);
  const at = range(0, m - 1).map((k) => Math.round((k * n) / m)), ops: Op[] = [], w = b.g.params.stitches;
  at.forEach((i, k) => { const next = at[k + 1] ?? n, wide = (next - i) * w.sc.width, c = Math.max(3, 2 * Math.round((1.12 * wide - w.sc.width) / w.ch.width / 2) + 1); ops.push(inSt(st('sc')), ch(c), ...(next - i > 1 ? [skSt(next - i - 1)] : [])); });
  b.put(tidy(ops));
}
/** So many stitches for a scallop in a loop: as wide as the loop at its foot, half as much again at its top. */
const bow = (c: number) => (c <= 3 ? 1 : c <= 5 ? 3 : 5);

/** A flounce over a close round: a V in every third stitch, a wider one in each, a shell with a picot in those. */
export const VEES: Op[] = [inSt(st('dc'), chs(2), st('dc')), skSt(2)], WIDER: Op[] = [skSt(1), inSp(2, st('dc', 2), chs(2), st('dc', 2)), skSt(1)];
export const SHELLS: Op[] = [skSt(2), inSp(2, st('dc', 3), PICOT, st('dc', 3)), skSt(2)];

/** How high the loops of the last round stand when they are drawn out to points, mm: what an egg's half needs before the line round the middle. */
export function archOf(b: Build): number {
  const L = lens(b), w = b.g.params.stitches; if (!L.length) return 0;
  const base = Math.max(0, b.arc(b.end) / L.length - w.sc.width) / 2;
  // (a little less than the sum of it: the stitches the loops hang on lean towards each other)
  return (0.85 * L.reduce((s, c) => { const side = ((c + 1) * w.ch.width) / 2; return s + Math.sqrt(Math.max(0, side * side - base * base)); }, 0)) / L.length;
}

/** The edge, round by round; says how many rounds it has. `second`: its last round is worked in the second colour. */
export function finish(b: Build, kind: Edge, flare: number, gap = 4): number {
  const from = b.rounds.length;
  if (kind === 'plain') return 0;
  if (kind === 'flounce') { const m = b.tier.spots.length / 3; if (!Number.isInteger(m)) throw new BallError('The hem does not go by threes.'); for (const r of [VEES, WIDER, SHELLS]) b.put(range(1, m).flatMap(() => r)); return 3; }
  if (!lens(b).length) loopsOver(b, gap, kind === 'fans');
  // loops over loops, longer and longer: the edge begins to stand out
  for (let k = 0; k < flare; k++) { const L = lens(b), c = Math.min(9, Math.max(...L) + 2); b.put(L.flatMap((l) => [inSp(l, st('sc')), ch(c)])); }
  const L = lens(b);
  if (kind === 'loops') return b.rounds.length - from;
  if (kind === 'fans') {
    // a fan in every other loop, caught down in the ones between
    if ((L.length * b.g.order) % 2) throw new BallError('These loops do not go by twos.');
    if (L.length % 2) throw new BallError('A fan would run over the repeat.');
    b.put(L.flatMap((l, k): Op[] => (k % 2 ? [inSp(l, st('sc')), ch(1)] : [inSp(l, ...range(1, 6).flatMap((i): Item[] => (i > 1 ? [chs(1), st('dc')] : [st('dc')]))), ch(1)])));
  } else b.put(L.map((l): Op => {
    const m = bow(l);
    if (kind === 'scallops') return inSp(l, st('sc'), st('hdc'), st('dc', m), st('hdc'), st('sc'));
    if (kind === 'points') return inSp(l, st('sc'), st('hdc'), st('dc', Math.max(1, m - 1)), PICOT, st('dc', Math.max(1, m - 1)), st('hdc'), st('sc'));
    return inSp(l, st('sc', Math.max(2, (l + 1) / 2)), PICOT, st('sc', Math.max(2, (l + 1) / 2)));
  }));
  return b.rounds.length - from;
}
export { each };
