/**
 * "My count is different": where to look, in plain words, from what the round has. No guess is
 * given as a fact; the likeliest comes first, and each hint names the stitches it is about so that
 * the chart can show them.
 */
import { nodeCounts } from '../graph/targets';
import { nameOf } from '../notation/vocab';
import type { Anchor, Graph, Terms } from '../graph/types';
import { roundRepeats } from '../counter/repeats';
import { startingChain } from './ends';
import { fullName } from './words';

export interface Hint {
  text: string;
  /** stitches of the round to look at */
  nodes: number[];
}

export interface RoundFacts {
  total: number;
  /** the round below, when it was all worked from it */
  below?: number;
  tch?: { nodes: number[]; as?: string };
  /** places that hold two or more stitches of this round (in a stitch below, not a space) */
  increases: number[][];
  decreases: number[];
  /** a space of the round below that is filled like most of the others: how many stitches each holds, and the stitches */
  filled?: { each: number; spaces: number; chains: number; nodes: number[] };
  /** chains between the stitches (the starting chain left out) */
  chains: number[];
  /** slip stitches */
  slips: number[];
  /** repeats: how many, and stitches in each */
  repeat?: { count: number; stitches: number };
  /** the last stitch worked, and whether it goes into the top of the turning chain below */
  last?: { node: number; intoTch: boolean };
  joined: boolean;
  row: boolean;
}

const anchorOf = (a: Anchor) => ('space' in a ? `s${a.space}` : `n${a.node}`);

export function roundFacts(graph: Graph, r: number, terms: Terms = 'US'): RoundFacts {
  const R = graph.rounds[r];
  const f: RoundFacts = { total: R.stitchCount, increases: [], decreases: [], chains: [], slips: [], joined: !!R.joined, row: R.kind === 'row' };
  const tch = startingChain(graph, r);
  if (tch) f.tch = tch;
  const into = new Map<string, number[]>(), held = new Map<number, number[]>();
  for (let i = R.first; i >= 0 && i <= R.last; i++) {
    const n = graph.nodes[i];
    if (n.type === 'slst') { f.slips.push(i); continue; }
    if (n.type === 'ch') { if (n.role !== 'tch' && !n.tag) f.chains.push(i); continue; }
    if (!nodeCounts(n)) continue;
    f.last = { node: i, intoTch: false };
    const a = n.into[0];
    if (!a) continue;
    if (n.into.length > 1 && new Set(n.into.map(anchorOf)).size > 1) f.decreases.push(i);
    if ('node' in a) {
      const t = graph.nodes[a.node];
      if (t.type === 'ch' && t.role === 'tch') f.last.intoTch = true;
      if (n.into.length === 1) { const k = anchorOf(a), l = into.get(k); if (l) l.push(i); else into.set(k, [i]); }
    } else if (graph.spaces[a.space]?.kind === 'chsp') { const l = held.get(a.space); if (l) l.push(i); else held.set(a.space, [i]); }
  }
  for (const l of into.values()) if (l.length > 1) f.increases.push(l);
  if (held.size > 1) {
    const by = new Map<number, number[]>();
    for (const [sp, l] of held) by.set(l.length, [...(by.get(l.length) ?? []), sp]);
    const [each, spaces] = [...by].sort((x, y) => y[1].length - x[1].length)[0];
    if (each > 1 && spaces.length > 1) f.filled = { each, spaces: spaces.length, chains: graph.spaces[spaces[0]].chains.length, nodes: spaces.flatMap((sp) => held.get(sp)!) };
  }
  const rep = roundRepeats(graph, r, terms);
  if (rep && rep.total > 1) {
    const per = new Map<number, number>();
    for (const [id, p] of rep.byNode) if (nodeCounts(graph.nodes[id])) per.set(p.index, (per.get(p.index) ?? 0) + 1);
    const sizes = [...per.values()], s = sizes[0];
    if (s && sizes.every((x) => x === s) && s * rep.total <= R.stitchCount) f.repeat = { count: rep.total, stitches: s };
  }
  if (r > 0 && !R.short && (graph.rounds[r - 1].piece ?? 0) === (R.piece ?? 0)) f.below = graph.rounds[r - 1].stitchCount;
  return f;
}

const s = (n: number, w: string) => `${n} ${n === 1 ? w : w.endsWith('ch') ? `${w}es` : `${w}s`}`;

/** Where to look when the person counts `got` stitches in round r. Empty when the count is right. */
export function whereToLook(graph: Graph, r: number, got: number, terms: Terms = 'US'): Hint[] {
  const f = roundFacts(graph, r, terms), out: Hint[] = [];
  const off = got - f.total;
  if (off === 0) return out;
  const say = (text: string, nodes: number[] = []) => { out.push({ text, nodes }); };
  const word = f.row ? 'row' : 'round';
  const tchLen = f.tch?.nodes.length ?? 0;
  if (off < 0) {
    const m = -off;
    if (f.tch?.as && m === 1) say(`The chain ${tchLen} at the start counts as the first ${fullName(nameOf(f.tch.as as never, terms), terms)}. Did you count it?`, f.tch.nodes);
    if (m === 1 && f.last?.intoTch) say(`The last stitch is easily missed: it goes into the top of the chain at the start of the ${word} below.`, [f.last.node]);
    else if (m === 1 && f.last && f.row) say('Look at the end of the row: the very last stitch below is easily missed.', [f.last.node]);
    else if (m === 1 && f.last && f.joined) say('Look just before the join: the last stitch below is easily missed.', [f.last.node]);
    if (f.repeat && m % f.repeat.stitches === 0 && m / f.repeat.stitches < f.repeat.count) {
      say(`${s(m, 'stitch')} ${m === 1 ? 'is' : 'are'} exactly ${s(m / f.repeat.stitches, 'repeat')}. Count the repeats: there must be ${f.repeat.count}.`);
    }
    if (f.increases.length) {
      const many = f.increases.length, all = f.increases.flat();
      say(many === 1 ? `This ${word} has one place with ${f.increases[0].length} stitches in one. Does yours have them all?`
        : `This ${word} has ${many} places with two or more stitches in one. ${m === 1 ? 'One of them' : 'Some of them'} may have got only one.`, all);
    }
    if (f.filled && m < f.filled.each) say(`${f.filled.spaces} chain-${f.filled.chains} spaces hold ${f.filled.each} stitches each. Look for one of yours that has fewer.`, f.filled.nodes);
    else say(f.chains.length && !f.increases.length ? 'Look for a space or a stitch of the round below that was left out.' : 'Look along the edge below for a stitch with nothing in it.');
    if (f.below !== undefined) say(`If you find nothing, count the ${word} below: it must have ${f.below}.`);
  } else {
    if (f.tch && !f.tch.as && (off === 1 || off === tchLen)) say(`The chain ${tchLen} at the start does not count here. Leave it out.`, f.tch.nodes);
    if (f.joined && f.slips.length && off <= f.slips.length) say('The slip stitch that joins is not a stitch of the round. Leave it out.', f.slips.slice(-1));
    if (f.chains.length && off >= f.chains.length) say(`Chains are not counted here: ${off === f.chains.length ? `there are ${f.chains.length} of them, just as many as you have too many` : `there are ${f.chains.length} of them`}.`, f.chains);
    if (f.repeat && off % f.repeat.stitches === 0) say(`${s(off, 'stitch')} ${off === 1 ? 'is' : 'are'} exactly ${s(off / f.repeat.stitches, 'repeat')}. Count the repeats: there must be ${f.repeat.count}.`);
    if (f.decreases.length) say(`This ${word} has ${s(f.decreases.length, 'decrease')}. ${off === 1 ? 'One' : 'Some'} may have been worked as separate stitches.`, f.decreases);
    if (f.last && off <= 2) say(f.row ? 'Look at both ends of the row: an extra stitch at the edge is the usual reason.' : 'Look near the start: a stitch in the place of the join is easily one too many.', [f.last.node]);
    if (f.filled && off < f.filled.each) say(`${f.filled.spaces} chain-${f.filled.chains} spaces hold ${f.filled.each} stitches each. Look for one of yours that has more.`, f.filled.nodes);
    else say(f.increases.length ? 'Look for two stitches in one where the pattern has only one.' : `No stitch of this ${word} shares its place with another: look for two in one.`);
    if (f.below !== undefined) say(`If you find nothing, count the ${word} below: it must have ${f.below}.`);
  }
  return out.slice(0, 4);
}
