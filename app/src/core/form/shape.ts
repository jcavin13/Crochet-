/**
 * Forms that stiffened lace is dried on: round bodies, given by how wide they are at every distance along their surface from
 * the place where the lace begins. Millimetres. What a pattern says about its form is the header `form:` (spec/notation.md 1).
 * The curves are tables of rounded numbers, read with sums and products only, so that lace lies on them the same in every browser
 * (spec/physics.md 7.6 and 7.7). Pure; no DOM.
 */

/** cone: a paper cone, its tip cut off; bell: a ball pushed up into such a cone; egg: one end of an egg, up to where it is widest; jar: straight sides; doll: a small ball for a head, set on the cut tip of a cone; flat: nothing to lie on but the table. */
export type FormKind = 'cone' | 'bell' | 'egg' | 'jar' | 'doll' | 'flat';
export interface FormSpec {
  kind: FormKind;
  /** The piece it is for; none: the whole pattern. */
  piece?: string;
  /** Across at the widest, mm (a jar: all the way round). */
  wide?: number; around?: number;
  /** From end to end, mm, as it stands. */
  high?: number;
  /** cone: across the tip where it is cut; bell and doll: the ball. */
  tip?: number; ball?: number;
  /** egg: which end. */
  end?: 'blunt' | 'pointed';
  /** Shown with the beginning of the lace at the bottom. */
  down?: boolean;
  /** The round that ends at the foot of the form; what follows is its edge. */
  to?: number;
}

const KINDS: readonly FormKind[] = ['cone', 'bell', 'egg', 'jar', 'doll', 'flat'];
/** What each kind has to say. */
const NEEDS: Readonly<Record<FormKind, readonly (keyof FormSpec)[]>> = { cone: ['wide', 'high'], bell: ['ball', 'wide', 'high'], egg: ['wide', 'high', 'end'], jar: ['around', 'high'], doll: ['ball', 'wide', 'high'], flat: [] };

/** `form: cone, 78 mm wide, 118 mm high, 6 mm tip, to Rnd 25`; several for a pattern in pieces: `Skirt: cone, …; Wing: flat`. Undefined: not understood. */
export function parseForms(value: string): FormSpec[] | undefined {
  const out: FormSpec[] = [];
  for (const part of value.split(';')) {
    const named = /^\s*([^:,]+):\s*(.*)$/.exec(part), words = (named ? named[2] : part).split(',').map((w) => w.trim().toLowerCase()), kind = words[0] as FormKind;
    if (!KINDS.includes(kind)) return undefined;
    const f: FormSpec = { kind, ...(named ? { piece: named[1].trim() } : {}) };
    for (const w of words.slice(1)) {
      const m = /^(\d+(?:\.\d+)?) ?mm (wide|high|around|tip|ball)$/.exec(w), r = /^to (?:rnd|round|row) (\d+)$/.exec(w);
      if (m) { const v = Number(m[1]); if (!(v > 0 && v < 2000)) return undefined; f[m[2] as 'wide'] = v; }
      else if (r) f.to = Number(r[1]);
      else if (w === 'blunt end' || w === 'pointed end') f.end = w === 'blunt end' ? 'blunt' : 'pointed';
      else if (w === 'tip down') f.down = true;
      else return undefined;
    }
    if (NEEDS[kind].some((k) => f[k] === undefined) || !possible(f)) return undefined;
    out.push(f);
  }
  return out.length ? out : undefined;
}
const mm = (v: number) => `${Math.round(v * 10) / 10} mm`;
export function formText(fs: readonly FormSpec[]): string {
  return fs.map((f) => `${f.piece ? `${f.piece}: ` : ''}${[f.kind, ...(f.ball ? [`${mm(f.ball)} ball`] : []), ...(f.around ? [`${mm(f.around)} around`] : []), ...(f.wide ? [`${mm(f.wide)} wide`] : []), ...(f.high ? [`${mm(f.high)} high`] : []), ...(f.tip ? [`${mm(f.tip)} tip`] : []), ...(f.end ? [`${f.end} end`] : []), ...(f.down ? ['tip down'] : []), ...(f.to ? [`to Rnd ${f.to}`] : [])].join(', ')}`).join('; ');
}
/** A bell's cone has to stand wider than its ball, and to be higher than it; a cone's tip is narrower than its foot. */
function possible(f: FormSpec): boolean {
  if (f.kind === 'cone') return f.wide! > (f.tip ?? 0);
  if (f.kind === 'bell') return f.wide! >= f.ball! && f.high! > f.ball! / 2;
  if (f.kind === 'doll') return f.high! > 1.2 * f.ball!;
  return true;
}

/** Rounded to about a millionth, a power of two (onBall.ts does the same, and says why). */
export const same = (v: number): number => Math.round(v * 1048576) / 1048576 + 0;

/** The neck of a doll: this share of the head's width; and how far down it is. */
const NECK = 0.5, neckAt = (f: FormSpec) => (f.ball! / 2) * (1 + Math.sqrt(1 - NECK * NECK));
/** Half the angle at the tip of a cone, or of the cone of a bell or a doll (radians). */
export function slope(f: FormSpec): number {
  if (f.kind === 'cone') return Math.atan2((f.wide! - (f.tip ?? 0)) / 2, f.high!);
  if (f.kind === 'doll') return Math.atan2(f.wide! / 2 - NECK * (f.ball! / 2), f.high! - neckAt(f));
  // the ball touches the cone from inside: the wider the cone, the higher up
  const q = f.ball! / 2, b = f.wide! / 2, foot = (a: number) => q * Math.cos(a) + (f.high! - q + q * Math.sin(a)) * Math.tan(a);
  let lo = 0, hi = 1.4;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (foot(m) < b) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Points along a form from where the lace begins: how far from the axis, how far down. */
type Curve = (s: number) => [r: number, z: number];
/** The blunt end of an egg takes this share of its length. */
const BLUNT = 0.43;

interface Body { curve: Curve; /** where the lace begins, and the foot of the form */ from: number; foot: number }
function bodyOf(f: FormSpec): Body {
  if (f.kind === 'cone') {
    const t = (f.tip ?? 0) / 2, a = slope(f), l = f.high! / Math.cos(a);
    return { from: 0, foot: t + l, curve: (s) => (s < t ? [s, 0] : [t + (s - t) * Math.sin(a), -(s - t) * Math.cos(a)]) };
  }
  if (f.kind === 'bell') {
    const q = f.ball! / 2, a = slope(f), top = q * (Math.PI / 2 - a), r = q * Math.cos(a), z = -q + q * Math.sin(a), l = (f.high! + z) / Math.cos(a);
    return { from: 0, foot: top + l, curve: (s) => (s < top ? [q * Math.sin(s / q), -q + q * Math.cos(s / q)] : [r + (s - top) * Math.sin(a), z - (s - top) * Math.cos(a)]) };
  }
  if (f.kind === 'egg') {
    // a quarter of an ellipse, walked in small steps; past the widest place straight on
    const b = f.wide! / 2, h = f.high! * (f.end === 'blunt' ? BLUNT : 1 - BLUNT), n = 4000, len = [0], at = (k: number): [number, number] => { const t = (k / n) * (Math.PI / 2); return [b * Math.sin(t), -h * (1 - Math.cos(t))]; };
    for (let k = 1; k <= n; k++) { const [r0, z0] = at(k - 1), [r1, z1] = at(k); len.push(len[k - 1] + Math.hypot(r1 - r0, z1 - z0)); }
    let k = 0;
    return { from: 0, foot: len[n], curve: (s) => { if (s >= len[n]) return [b, -h - (s - len[n])]; if (s < len[k]) k = 0; while (len[k + 1] < s) k++; const u = (s - len[k]) / (len[k + 1] - len[k]), [r0, z0] = at(k), [r1, z1] = at(k + 1); return [r0 + u * (r1 - r0), z0 + u * (z1 - z0)]; } };
  }
  if (f.kind === 'jar') { const r = f.around! / (2 * Math.PI); return { from: r, foot: r + f.high!, curve: (s) => [r, r - s] }; }
  if (f.kind === 'doll') {
    const q = f.ball! / 2, top = q * (Math.PI - Math.asin(NECK)), a = slope(f), z = -neckAt(f);
    return { from: 0, foot: top + (f.high! + z) / Math.cos(a), curve: (s) => (s < top ? [q * Math.sin(s / q), -q + q * Math.cos(s / q)] : [NECK * q + (s - top) * Math.sin(a), z - (s - top) * Math.cos(a)]) };
  }
  return { from: 0, foot: 1e4, curve: (s) => [s, 0] };
}

/** Steps of the tables: half a millimetre, a power of two. */
const STEP = 0.5;
/** Corners are rounded over this much on either side, as card and lace round them (mm). */
const SOFT = 1.25;

/**
 * A form as a curve the solver can read. `edge`: from the foot on the lace leaves the form and goes on outwards at this angle
 * from upright (radians); none: as the form does. `leave`: a second surface that leaves the form at a place `at` along it, at an
 * angle (a flounce). `past`: only what lies beyond that place; back over it one goes down the same way again, so that an edge hangs
 * out and cannot lie turned up over the form, where a narrow one would be just as much at ease.
 */
export class Profile {
  readonly from: number; readonly foot: number;
  private readonly r: Float64Array; private readonly z: Float64Array; private readonly dr: Float64Array; private readonly dz: Float64Array;
  constructor(f: FormSpec, readonly long: number, o: { edge?: number; leave?: { at: number; angle: number }; past?: boolean } = {}) {
    const b = bodyOf(f), stop = o.leave?.at ?? (o.edge === undefined ? Infinity : b.foot), angle = o.leave?.angle ?? o.edge ?? 0;
    this.from = b.from; this.foot = b.foot;
    const [re, ze] = b.curve(Math.min(stop, 1e6)), raw = (s0: number): [number, number] => { const s = o.past ? stop + Math.abs(s0 - stop) : s0; if (s < 0) { const [r, z] = b.curve(-s); return b.from ? b.curve(s) : [-r, z]; } return s <= stop ? b.curve(s) : [re + (s - stop) * Math.sin(angle), ze - (s - stop) * Math.cos(angle)]; };
    const soft = (s: number): [number, number] => { let r = 0, z = 0, w = 0; for (let k = -5; k <= 5; k++) { const v = 1 - (k / 6) ** 2, [a, c] = raw(s + (k * SOFT) / 5); r += v * a; z += v * c; w += v; } return [r / w, z / w]; };
    const n = Math.ceil(long / STEP) + 3;
    this.r = new Float64Array(n); this.z = new Float64Array(n); this.dr = new Float64Array(n); this.dz = new Float64Array(n);
    for (let k = 0; k < n; k++) { const [r, z] = soft(k * STEP), [r0, z0] = soft((k - 1) * STEP), [r1, z1] = soft((k + 1) * STEP); this.r[k] = same(r); this.z[k] = same(z); this.dr[k] = same((r1 - r0) / (2 * STEP)); this.dz[k] = same((z1 - z0) / (2 * STEP)); }
  }
  /** Distance from the axis and height at s, and how they change there: [r, z, r', z']. Between two entries of the table a cubic. */
  read(s: number, out: Float64Array): void {
    const x = Math.max(0, s) / STEP, n = this.r.length - 2, k = Math.min(n, Math.floor(x)), t = Math.min(1, x - k), u = 1 - t;
    const h0 = (1 + 2 * t) * u * u, h1 = t * u * u * STEP, h2 = t * t * (3 - 2 * t), h3 = -t * t * u * STEP, g0 = (-6 * t * u) / STEP, g1 = u * (1 - 3 * t), g3 = t * (3 * t - 2);
    const { r, z, dr, dz } = this;
    out[0] = h0 * r[k] + h1 * dr[k] + h2 * r[k + 1] + h3 * dr[k + 1]; out[1] = h0 * z[k] + h1 * dz[k] + h2 * z[k + 1] + h3 * dz[k + 1];
    out[2] = g0 * r[k] + g1 * dr[k] - g0 * r[k + 1] + g3 * dr[k + 1]; out[3] = g0 * z[k] + g1 * dz[k] - g0 * z[k + 1] + g3 * dz[k + 1];
  }
  /** Round the form at s, mm. */
  around(s: number): number { const o = new Float64Array(4); this.read(s, o); return 2 * Math.PI * Math.max(0, o[0]); }
}

/** A form of the same shape, `k` times as large. */
export const scaled = (f: FormSpec, k: number): FormSpec => ({ ...f, ...Object.fromEntries((['wide', 'high', 'around', 'tip', 'ball'] as const).flatMap((q) => (f[q] === undefined ? [] : [[q, f[q]! * k]]))) });

/** The outline for drawing, from where the lace begins to the foot: distance from the axis, height. */
export function outline(f: FormSpec, n = 60): [number, number][] {
  const b = bodyOf(f);
  return Array.from({ length: n + 1 }, (_, k) => b.curve(b.from + ((b.foot - b.from) * k) / n));
}

/** The card for a cone (or the cone of a bell or a doll): a part of a ring. Radii and overlap in mm, the angle in degrees without the overlap. */
export interface CardCut { inner: number; outer: number; angle: number; overlap: number }
/** What to cut out: `spare` more at the foot, to hold it by. */
export function cardOf(f: FormSpec, spare = 0): CardCut | null {
  if (f.kind !== 'cone' && f.kind !== 'bell' && f.kind !== 'doll') return null;
  const a = slope(f), top = f.kind === 'cone' ? (f.tip ?? 0) / 2 : f.kind === 'doll' ? (NECK * f.ball!) / 2 : (f.ball! / 2) * Math.cos(a);
  return { inner: top / Math.sin(a), outer: f.wide! / 2 / Math.sin(a) + spare, angle: 360 * Math.sin(a), overlap: 10 };
}

/** How far below the top of its head a doll's neck is. */
export const neckDrop = neckAt;
/** Where the head of a doll ends, along the form (mm): there the ball goes in. */
export const neckOf = (f: FormSpec): number => (f.ball! / 2) * (Math.PI - Math.asin(NECK));
