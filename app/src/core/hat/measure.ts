/** Tests only: a hat's size worked out again from its compiled text, without using the planner's own numbers. */
import { compilePattern } from '../notation';
import { analyzeFlatness } from '../flatness';
import { stitchCounting, type Pattern } from '../graph';
import { stitchParam } from '../params';
import type { HatPlan } from './types';

const GROUND = ['sc', 'hdc', 'dc'];

export interface Measured {
  pattern: Pattern;
  problems: string[];
  /** counted stitches of every round */
  counts: number[];
  circumferenceCm: number;
  lengthCm: number;
  /** flatness class of every round, and the largest departure of a crown round from flat */
  classes: string[];
  crownOff: number;
}

export function measure(p: HatPlan): Measured {
  const c = compilePattern(p.text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`);
  if (!c.pattern) return { pattern: undefined as never, problems, counts: [], circumferenceCm: NaN, lengthCm: NaN, classes: [], crownOff: NaN };
  const g = c.pattern.graph, d = p.design;
  const rounds = g.rounds.map((r) => g.nodes.slice(r.first, r.last + 1).filter(stitchCounting));
  const loops = g.rounds.map((r) => g.nodes.slice(r.first, r.last + 1).some((n) => n.loop === 'flo'));
  // a round is as tall as its plain (or post) stitches; a puff or bobble (a dc in the graph) bulges out between them
  const tall = (r: number) => Math.min(...rounds[r].filter((n) => GROUND.includes(n.type)).map((n) => stitchParam(p.params, n.type).height));
  const wide = (r: number) => rounds[r].reduce((s, n) => s + stitchParam(p.params, n.type).width, 0);
  const n = rounds.length, sum = (a: number, b: number) => { let s = 0; for (let r = a; r < b; r++) s += tall(r); return s; };
  // where the brim begins, read off the stitches
  const post = (r: number) => rounds[r].every((x) => x.loop === 'fp' || x.loop === 'bp');
  let brim = n, seen = 0;
  if (d.brim === 'rib' || d.brim === 'folded') {
    // the rib's rounds are alike to the last; a texture above it is followed by a plain round
    const last = p.rounds[n - 1].text;
    while (brim > 0 && post(brim - 1) && p.rounds[brim - 1].text === last) brim--;
    seen = sum(brim, n) / (d.brim === 'folded' ? 2 : 1);
  } else if (d.brim === 'bucket' || d.brim === 'sun') brim = loops.indexOf(true);
  else if (d.brim === 'rolled') { brim = p.rounds.findIndex((r) => r.part === 'brim'); seen = sum(brim, n) / 3; }
  const flat = analyzeFlatness(g, p.params);
  const crown = p.rounds.filter((r) => r.part === 'crown' && r.flat).length;
  return {
    pattern: c.pattern, problems, counts: rounds.map((r) => r.length),
    circumferenceCm: wide(brim === n ? n - 1 : brim - 1) / 10,
    lengthCm: (sum(0, brim) + seen) / 10,
    classes: flat.rounds.map((r) => r.class),
    crownOff: Math.max(...flat.rounds.slice(0, crown).map((r) => Math.abs(r.e))),
  };
}
