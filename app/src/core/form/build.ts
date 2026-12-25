/** Lace growing round by round down a form: the pencil of the balls (core/ball/build.ts), told how wide this body is. */
import { Build, type Memory } from '../ball/build';
import type { Tier } from '../ball/model';
import { skSp, tidy } from '../ball/weave';
import type { Op } from '../generate/types';
import type { ParamSet } from '../params';
import { Profile, type FormSpec } from './shape';

export class FormBuild extends Build {
  private readonly foot: number;
  /** `over`: how much larger than the pencil's the taut lace comes out. */
  constructor(readonly on: Profile, order: number, params: ParamSet, over: number, memory: Memory = new Map()) {
    super({ R: on.foot / over / (0.5 * Math.PI), order, params, round: (s) => on.around(on.from + s * over) / over }, false, false, memory);
    this.foot = (on.foot - on.from) / over;
  }
  override put(ops: Op[]): Tier { return super.put(this.rounds.length ? named(ops, this.tier) : ops); }
  /** Where the idea begins: below the head of a doll. */
  top = 0;
  /** Rounds (from 1) whose front loops stay free, for a flounce each. */
  tiers: number[] = [];
  /** Rounds that did not lie well in a draft before this one, by `roundKey`. */
  avoid: ReadonlySet<string> = new Set();
  /** Kept free above the foot, for a last round of loops. */
  spare = 0;
  /** How much wider than the pencil's a close round is made. */
  hem = 1.03;
  override get left() { return this.end - this.s - this.spare; }
  /** On a jar, whose sides go on: worked so much longer than the pencil says is wanted. */
  past = 0;
  override get end() { return this.foot + this.past; }
  /** 0 where the idea begins, 0.5 at the foot of the form: as on the half of a ball. */
  override lat(s = this.s) { return (0.5 * (s - this.top)) / (this.end - this.top); }
}
/** A round at its place: the first is 0. */
export const roundKey = (at: number, ops: readonly Op[]): string => `${at} ${JSON.stringify(ops.filter((o) => o.k !== 'skipSp'))}`;
/** The ops of a repeat with every loop named that is passed over on the way to a stitch: `sk next ch-2 sp`. */
export function named(ops: Op[], below: Tier): Op[] {
  const s = below.spots, out: Op[] = []; let i = 0, new_ = false;
  const loops = () => { while (i < s.length) { const e = s[i].e; if (e.kind !== 'sp') return; out.push(skSp(e.len)); new_ = true; i++; } };
  const stitches = (n: number, part: (k: number) => Op) => { let run = 0; for (let k = 0; k < n; k++) { if (s[i]?.e.kind === 'sp') { if (run) out.push(part(run)); run = 0; loops(); } run++; i++; } if (run) out.push(run === n ? part(n) : part(run)); };
  for (const o of ops) {
    if (o.k === 'skipSp' || (o.k === 'into' && o.place.to === 'sp')) { while (i < s.length && s[i].e.kind !== 'sp') i++; i++; out.push(o); }
    else if (o.k === 'into' && o.place.to === 'st') { loops(); i++; out.push(o); }
    else if (o.k === 'skipSt') stitches(o.n, (n) => (n === o.n ? o : { ...o, n }));
    else if (o.k === 'each') stitches(o.count, (n) => (n === o.count ? o : { ...o, count: n }));
    else if (o.k === 'tog') { loops(); for (let k = 0; k < o.legs; i++) if (s[i]?.e.kind !== 'sp') k++; out.push(o); }
    else out.push(o);
  }
  loops();
  return new_ ? tidy(out) : ops;
}
/** The form a design is made on, for each of its pieces. */
export const profileOf = (f: FormSpec): Profile => new Profile(f, 1200);
