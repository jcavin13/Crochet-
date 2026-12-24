/** Lace growing round by round down a form: the pencil of the balls (core/ball/build.ts), told how wide this body is. */
import { Build, type Memory } from '../ball/build';
import type { ParamSet } from '../params';
import { Profile, type FormSpec } from './shape';

export class FormBuild extends Build {
  private readonly foot: number;
  /** `over`: how much larger than the pencil's the taut lace comes out. */
  constructor(readonly on: Profile, order: number, params: ParamSet, over: number, memory: Memory = new Map()) {
    super({ R: on.foot / over / (0.5 * Math.PI), order, params, round: (s) => on.around(on.from + s * over) / over }, false, false, memory);
    this.foot = (on.foot - on.from) / over;
  }
  /** Where the idea begins: below the head of a doll. */
  top = 0;
  /** Rounds (from 1) whose front loops stay free, for a flounce each. */
  tiers: number[] = [];
  /** Kept free above the foot, for a last round of loops. */
  spare = 0;
  override get left() { return this.end - this.s - this.spare; }
  override get end() { return this.foot; }
  /** 0 where the idea begins, 0.5 at the foot of the form: as on the half of a ball. */
  override lat(s = this.s) { return (0.5 * (s - this.top)) / (this.end - this.top); }
}
/** The form a design is made on, for each of its pieces. */
export const profileOf = (f: FormSpec): Profile => new Profile(f, 1200);
