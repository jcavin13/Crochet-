/**
 * Puts an animal together while it is planned: pieces, where they stand, and the lines that say where to sew them. Places
 * are read off the rounds as they are worked (project/sewing.ts `ringsOf`), so a line names a real round and a real stitch.
 *
 * A piece others are sewn to is a `Site`: its rounds as circles, its axis, and the side that faces the front (or the top, for
 * a piece that lies). Angles run from that side towards the animal's own left. The start of the rounds lies opposite.
 */
import { compilePattern } from '../notation';
import type { ParamSet } from '../params';
import { stitchParam } from '../params';
import { same } from '../sim/detmath';
import { ringsOf, spotAngle, spotPoint, type RoundRing } from '../project/sewing';
import type { Facing, Way } from '../graph/types';
import { puffed } from '../sim/puff';
import { GROWS, roundsOf } from './shape';
import type { LeftOut } from './choices';
import type { PieceDef, PieceRound, Role, SewLine } from './types';

const TAU = 2 * Math.PI;
/** `out`: radius and height of every round as the part comes out, stuffed or flat (mm). */
export interface Def extends PieceDef { rings: RoundRing[]; out: { r: number; z: number }[] }

/**
 * A piece as it stands. `sense`: 1 when its stitches run from the front to the animal's left. `lo` to `hi`: the rounds that
 * belong to this part of it (a head worked on from its body), `down`: they are worked from the top down.
 */
export interface Site { name: string; def: Def; zero: number; sense: 1 | -1; k: number; lo: number; hi: number; down: boolean }

/** parts worked out before (the same rounds at the same gauge) */
const KNOWN = new Map<string, Pick<Def, 'rings' | 'out'>>();

export class Maker {
  readonly defs: Def[] = [];
  readonly makes: { name: string; def: string }[] = [];
  readonly sewing: SewLine[] = [];
  /** what found no room */
  readonly notes: LeftOut[] = [];
  readonly w: number;
  readonly h: number;
  constructor(readonly params: ParamSet) { const s = stitchParam(params, 'sc'); this.w = s.width; this.h = s.height; }

  /** A definition from its counts. */
  def(name: string, counts: readonly number[], role: Role | ((k: number, n: number) => Role), o: { before?: string[]; notes?: Record<number, string[]>; flat?: boolean; after?: string[]; wool?: (k: number) => boolean } = {}): Def {
    const rounds: PieceRound[] = roundsOf(counts, typeof role === 'string' ? () => role : (k) => role(k, counts.length), o.wool);
    const d: Def = { name, rounds, before: o.before ?? [], ...(o.notes ? { notes: o.notes } : {}), flat: !!o.flat, ...(o.after ? { after: o.after } : {}), ...this.formed(name, rounds, !!o.flat) };
    this.defs.push(d);
    return d;
  }
  /** A definition from rounds that are written already (core/anything). */
  written(name: string, rounds: PieceRound[], o: { before?: string[]; after?: string[]; notes?: Record<number, string[]> } = {}): Def {
    const d: Def = { name, rounds, before: o.before ?? [], ...(o.notes ? { notes: o.notes } : {}), flat: false, ...(o.after ? { after: o.after } : {}), ...this.formed(name, rounds, false) };
    this.defs.push(d);
    return d;
  }
  /** How a part of these rounds comes out, before it is one of the pattern's. */
  outline(name: string, counts: readonly number[], flat = false): Def['out'] { return this.formed(name, roundsOf(counts, () => 'main'), flat).out; }
  /** The rounds as they lie over each other, read off the compiled part, and how it comes out. */
  private formed(name: string, rounds: readonly PieceRound[], flat: boolean): Pick<Def, 'rings' | 'out'> {
    const text = `terms: US\nnotation: 2\n${rounds.map((r, k) => `Rnd ${k + 1}: ${r.text}. (${r.count})`).join('\n')}\n`, key = `${this.w} ${this.h} ${flat}\n${text}`;
    let R = KNOWN.get(key);
    if (!R) {
      const c = compilePattern(text), g = c.pattern?.graph;
      if (!g) throw new Error(`${name}: ${c.diagnostics.map((x) => x.message).join(' ')}`);
      const rings = ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, this.params);
      if (KNOWN.size > 2000) KNOWN.clear();
      KNOWN.set(key, R = { rings, out: flat ? rings.map((q) => ({ r: q.r, z: q.z })) : puffed(rings) });
    }
    return R;
  }
  make(name: string, def: Def): string { this.makes.push({ name, def: def.name }); return name; }
  say(text: string, ...say: string[]) { this.sewing.push({ text, ...(say.length ? { say } : {}) }); }

  /** Sizes of a part as it is worked (`flat` ones do not grow with stuffing). */
  radius(def: Def, round = def.rounds.length): number { return def.out[round - 1].r; }
  /** … from its lowest stitch to its highest, with the yarn's own thickness */
  height(def: Def): number { const z = def.out.map((q) => q.z); return Math.max(...z) - Math.min(0, ...z) + 0.5 * this.w; }

  /** A piece that others are sewn to; its front is chosen at `round`, opposite the start of the rounds there. */
  site(name: string, def: Def, sense: 1 | -1, round: number, part: { lo?: number; hi?: number; down?: boolean } = {}): Site & { spot: string } {
    const R = def.rings[round - 1], half = Math.round(2 * (1 + R.count / 2)) / 2;
    const s: Site = { name, def, sense, zero: spotAngle(R, half), k: def.flat ? 1 : GROWS, lo: part.lo ?? 1, hi: part.hi ?? def.rounds.length, down: !!part.down };
    return { ...s, spot: this.spotOn(s, round, norm(half, R.count)) };
  }
  /** The front layer of a part pressed flat: the first stitch of its widest round lies in the middle of the back, as in the Stuffed view (`pressed` in sim/toy.ts). */
  layer(name: string, def: Def): Site {
    const R = def.rings.reduce((b, q) => (q.count > b.count ? q : b)), s = this.site(name, def, 1, 1);
    return { ...s, zero: spotAngle(R, 0.5 + R.count / 2) };
  }
  /** Stitch at an angle from the front, not rounded. */
  st(s: Site, round: number, angle: number): number { const R = s.def.rings[round - 1]; return norm(same(1 + ((s.zero + s.sense * angle - R.turn) * R.count) / TAU), R.count); }
  /** The front middle of a round, to half a stitch. */
  mid(s: Site, round: number): number { return norm(Math.round(2 * this.st(s, round, 0)) / 2, s.def.rings[round - 1].count); }
  /** Two whole stitches, as far to the left as to the right of the front: [the animal's left, its right]. `half`: gaps between stitches. */
  pair(s: Site, round: number, angle: number, half = false): [number, number] {
    const n = s.def.rings[round - 1].count, c = this.mid(s, round), want = (angle * n) / TAU, whole = half ? c + 0.5 : c, part = whole % 1, d = Math.max(part || 1, Math.round(want - part) + part);
    return [norm(c + s.sense * d, n), norm(c - s.sense * d, n)];
  }
  /** … where the round may end between the two stitches */
  spotOn(s: Site, round: number, st: number): string {
    const n = s.def.rings[round - 1].count, a = Math.floor(st);
    return Number.isInteger(st) ? `st ${st} of Rnd ${round}` : `between sts ${a} and ${a + 1 > n ? 1 : a + 1} of Rnd ${round}`;
  }
  centred(s: Site, round: number, st: number): string { const t = this.spotOn(s, round, st); return t.startsWith('b') ? `centred ${t}` : `centred on ${t}`; }

  /** How wide (mm) and how high from Rnd 1 a round stands. */
  at(s: Site, round: number): { r: number; z: number } { return s.def.out[round - 1]; }
  last(s: Site): number { return s.def.rounds.length; }
  /** Height of a round over the lowest one of its part (mm). */
  up(s: Site, round: number): number { const z = this.at(s, round).z; return s.down ? this.at(s, s.hi).z - z : z - (s.lo > 1 ? this.at(s, s.lo).z : 0); }
  tall(s: Site): number { return this.up(s, s.down ? s.lo : s.hi); }
  /** The round of the part nearest to a height (mm). */
  roundAt(s: Site, z: number): number { let b = s.lo; for (let r = s.lo; r <= s.hi; r++) if (Math.abs(this.up(s, r) - z) < Math.abs(this.up(s, b) - z)) b = r; return b; }
  /** The round a share of the way along the axis from Rnd 1 (a piece that lies). */
  share(s: Site, u: number): number { const all = this.at(s, this.last(s)).z; let b = 1; for (let r = 2; r <= this.last(s); r++) if (Math.abs(this.at(s, r).z - u * all) < Math.abs(this.at(s, b).z - u * all)) b = r; return b; }
  /** Degrees above the middle of the part at which a round is seen from there. */
  slopeOf(s: Site, round: number): number { return same((Math.atan2(this.up(s, round) - 0.5 * this.tall(s), this.at(s, round).r) * 180) / Math.PI); }
  slope(s: Site, deg: number): number { let b = s.lo; for (let r = s.lo; r <= s.hi; r++) if (Math.abs(this.slopeOf(s, r) - deg) < Math.abs(this.slopeOf(s, b) - deg)) b = r; return b; }
  /** The rounds a ring `r` mm in radius covers when it is centred on `round`. */
  over(s: Site, round: number, r: number): [number, number] {
    // (rounds of bobbles are taller than plain ones) from the tops of `round` outwards both ways
    const R = s.def.rings, tall = (k: number) => (R[k - 1]?.h ?? 0) * s.k;
    let a = round, b = round, low = tall(round), up = 0;
    while (low + up + 0.5 * this.h < 2 * r && (a > 1 || b < R.length)) { if (b < R.length && (up <= low || a === 1)) { b++; up += tall(b); } else { a--; low += tall(a); } }
    return [a, b];
  }

  /** Sews a part on by its open edge. Returns what to say about it. */
  open(part: string, def: Def, s: Site, round: number, st: number, o: { ways?: Way[]; turn?: string } = {}, ...say: string[]): { from: number; to: number } {
    const [a, b] = this.over(s, round, this.radius(def));
    this.say(`sew ${part} to ${s.name}: over ${a === b ? `Rnd ${a}` : `Rnds ${a}-${b}`}, ${this.centred(s, round, st)}${points(o.ways)}${o.turn ? `, ${o.turn}` : ''}.`, ...say);
    return { from: a, to: b };
  }
  /** Sews a pressed part on along a line. */
  flat(part: string, s: Site, a: [round: number, st: number], b: [round: number, st: number], o: { cupped?: boolean; ways?: Way[] } = {}, ...say: string[]) {
    this.say(`sew ${part} to ${s.name}: flat, from st ${a[1]} of Rnd ${a[0]} to st ${b[1]} of Rnd ${b[0]}${o.cupped ? ', cupped' : ''}${points(o.ways)}.`, ...say);
  }
  /** Sews a stuffed part on by its last round, sewn shut along a line. */
  shut(part: string, s: Site, a: [round: number, st: number], b: [round: number, st: number], ways: Way[], ...say: string[]) {
    this.say(`sew ${part} to ${s.name}: edge shut, from st ${a[1]} of Rnd ${a[0]} to st ${b[1]} of Rnd ${b[0]}${points(ways)}.`, ...say);
  }
  /** Point of a place in the piece's own frame: along the axis from Rnd 1, to its front, to the animal's left. */
  point(s: Site, round: number, angle: number): [number, number, number] { const p = this.at(s, round); return [p.z, p.r * Math.cos(angle), p.r * Math.sin(angle)]; }
  /**
   * A line `long` mm from round a to round b, its middle at `angle`: the two places on the animal's left and on its right,
   * whole stitches. `off`: how far (mm) the worse of the two sides is from that length. `spread`: how many stitches the ends
   * may move to either side.
   */
  slant(s: Site, a: number, b: number, angle: number, long: number, spread = [Math.ceil((1.2 * long) / this.w) + 1, 0]): { left: [number, number]; right: [number, number]; from: number; off: number } {
    let best = Infinity, out = { left: [1, 1] as [number, number], right: [1, 1] as [number, number], from: angle, off: Infinity };
    const na = s.def.rings[a - 1].count, nb = s.def.rings[b - 1].count, place = (r: number, st: number) => this.point(s, r, this.angleOf(s, r, st)), rest = (r: number, st: number) => spotPoint(s.def.rings, 1, { round: r, st }).map((v) => v * s.k);
    for (let i = -spread[1]; i <= spread[0]; i++) for (let j = -spread[1]; j <= spread[0]; j++) {
      const A = this.pair(s, a, angle - (i * TAU) / na / 2), B = this.pair(s, b, angle + (j * TAU) / nb / 2);
      // (as the piece comes out, and as the pattern is checked when it is read)
      const off = Math.max(...[0, 1].flatMap((k) => [place, rest].map((f) => { const p = f(a, A[k]), q = f(b, B[k]); return Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - long); })));
      const e = same(off / this.w + 0.3 * Math.abs(i - j) + (spread[1] ? 0.3 * (Math.abs(i) + Math.abs(j)) : 0));
      if (e < best) { best = e; out = { left: [A[0], B[0]], right: [A[1], B[1]], from: Math.abs(this.angleOf(s, a, A[0])), off }; }
    }
    return out;
  }
  /** The angle from the front of a stitch, −180° to 180°. */
  angleOf(s: Site, round: number, st: number): number { const v = s.sense * (spotAngle(s.def.rings[round - 1], st) - s.zero); return v - TAU * Math.round(v / TAU); }
  /** An edge `long` mm sewn on across the rounds at one angle, its middle nearest to `deg` above the middle of the part: upper round, lower round, stitches; `off`: how far from that length it comes out (mm). */
  across(s: Site, deg: number, angle: number, long: number): { a: number; b: number; left: [number, number]; right: [number, number]; off: number } {
    let best = Infinity, out: { a: number; b: number; left: [number, number]; right: [number, number]; off: number } | undefined;
    const upper = (x: number, y: number): [number, number] => (s.down ? [x, y] : [y, x]);
    for (let x = s.lo; x < s.hi; x++) for (let y = x + 1; y <= s.hi && y - x <= long / this.h + 2; y++) {
      const [a, b] = upper(x, y), l = this.slant(s, a, b, angle, long, [1, 1]), e = same(l.off / this.w + Math.abs((this.slopeOf(s, a) + this.slopeOf(s, b)) / 2 - deg) / 10);
      if (e < best) { best = e; out = { a, b, left: l.left, right: l.right, off: l.off }; }
    }
    return out!;
  }
  /** How steeply the surface faces up round a place, taken over what a part of radius `r` covers (degrees; 0: level, −90: straight down). */
  faces(s: Site, round: number, r = 0): number {
    const R = Math.max(1.2 * r, 2 * this.w), c = { r: this.at(s, round).r, u: this.up(s, round) };
    let out = 0, up = 0;
    for (let k = s.lo; k < s.hi; k++) {
      const a = { r: this.at(s, k).r, u: this.up(s, k) }, b = { r: this.at(s, k + 1).r, u: this.up(s, k + 1) }, q = 1 - (((a.r + b.r) / 2 - c.r) ** 2 + ((a.u + b.u) / 2 - c.u) ** 2) / (R * R), d = b.u < a.u ? -1 : 1;
      // (the outward normal of the band between two rounds, as wide as it is round the axis)
      if (q > 0) { const f = (q * (a.r + b.r)) / 2; out += f * d * (b.u - a.u); up -= f * d * (b.r - a.r); }
    }
    return same((Math.atan2(up, out) * 180) / Math.PI);
  }
  /** The lowest and the highest point of a part that leaves a place at height `z` facing `from` degrees up and turns to `to` (as core/sim/toy.ts sets it). */
  extent(def: Def, z: number, from: number, to: number): { low: number; high: number } {
    const O = def.out, n = O.length, long = O[n - 1].z + 0.5 * this.w, r0 = O[n - 1].r, b = ((to - from) * Math.PI) / 180, T = Math.min(0.95 * long, Math.max(2.4 * Math.abs(b) * r0, long > 5 * r0 ? 0.7 * long : 0));
    let low = Infinity, high = -Infinity, h = z, k = n - 1;
    const steps = 60, dt = long / steps;
    for (let i = 0; i <= steps; i++) {
      const t = i * dt, u = T > 0 ? Math.min(1, t / T) : 1, a = (from * Math.PI) / 180 + b * u * u * (3 - 2 * u);
      while (k > 0 && O[n - 1].z - O[k].z < t) k--;
      const r = Math.cos(a) * (i === steps ? 0 : O[k].r);
      low = Math.min(low, h - r); high = Math.max(high, h + r); h += Math.sin(a) * dt;
    }
    return { low: same(low), high: same(high) };
  }
  /** Stitches left free between two parts of radius r sewn either side of the front of a round; r 0: between two edges that end in a stitch each. */
  apart(s: Site, round: number, angle: number, r: number): number { const n = s.def.rings[round - 1].count, [a, b] = this.pair(s, round, angle), d = Math.min(Math.abs(a - b), n - Math.abs(a - b)); return Math.max(0, Math.round(d - (r ? (2 * r) / (this.w * s.k) : 1))); }
}
/** A stitch number from 1 to n; the gap before the first stitch is the one after the last (n + 0.5). */
const norm = (st: number, n: number) => { const v = (((st - 0.5) % n) + n) % n; return v < 1e-9 || v > n - 1e-9 ? n + 0.5 : v + 0.5; };
export const points = (ways?: Way[]) => (ways?.length ? `, pointing ${ways.join(' and ')}` : '');
export const facingAt = (spot: string, side: Facing) => `${spot} at the ${side}`;
