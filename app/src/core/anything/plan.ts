/**
 * Parts in space → a pattern: the rounds of every part, where it is sewn on, and the words. Turned parts get their counts from
 * core/amigurumi, places are read off the compiled rounds (core/animal `Maker`), so a line names a real round and a real stitch.
 * The object stands as the notation has it: its front towards −y, up is z, its own left at +x (spec/project.md 3.y). mm. Pure.
 */
import { gaugeFromParams, hookLabel, paramsFromGauge, type Gauge } from '../amigurumi';
import { ROLE_KEY } from '../animal/looks';
import { Maker, type Def, type Site } from '../animal/maker';
import { GROWS } from '../animal/shape';
import { countsOf } from './counts';
import { at as sideOf, backStitch, CLOSE } from '../animal/stage';
import type { Colour, Role, SewLine } from '../animal/types';
import type { Facing, Way } from '../graph/types';
import { hatYarn } from '../hat/yarns';
import { rewrite } from '../notation';
import { paramSetById, type ParamSet } from '../params';
import { same } from '../sim/detmath';
import { add, cross, dot, formOf, isBent, len, smoothed, sub, turnTo, unit, type Ball, type Cut, type Form, type P3 } from './cut';
import { bentMore } from './bend';
import { distancesFrom, gridOf, nearestTo, pointAt, skinFrom, skinOf, type Skin } from './skinmesh';
import { workedOver, type Worked } from './uneven';
import { ShapeError } from './outline';

export const FACE: Record<Facing, P3> = { front: [0, -1, 0], back: [0, 1, 0], top: [0, 0, 1], bottom: [0, 0, -1] };

export interface Making {
  title: string;
  /** the longest side, stuffed (cm) */
  sizeCm: number;
  yarnId: string;
  gauge?: Gauge;
  hookMm?: number;
  /** one for the trunk, one for each kind of part after it, over and over */
  colours: Colour[];
  /** one round of this on every limb, a little above its end: icing at the wrists and ankles */
  icing?: Colour;
}
/** Every colour of the pattern, in the order of its letters. */
export const inksOf = (m: Pick<Making, 'colours' | 'icing'>): Colour[] => (m.icing ? [...m.colours.slice(0, COLOURS.length - 1), m.icing] : m.colours);
/** A part that is worked out. */
export interface Part {
  name: string; def: Def; site: Site & { spot: string };
  /** the line it follows in the wish, from its first round on, and how far along the work each ball lies */
  line: Ball[]; form: Form;
  /** where its first round lies, seen from the part, and the side its marked stitch faces */
  first: P3; side: Facing;
  /** where every stitch belongs, for a part whose rounds are uneven */
  at?: P3[][];
  /** which of the cuts it is */
  cut: number;
  on: number;
  kind: number;
}
/** What a part's name and colour come from. */
export interface AnyPlan {
  making: Making; params: ParamSet; gauge: Gauge; measured: boolean;
  defs: Def[]; makes: { name: string; def: string }[]; sewing: SewLine[];
  parts: Part[];
  stitches: number;
  /** the `source:` line, and what is said first */
  source: string; what: string;
  /** how everything had to be turned so that the trunk lies as it is held (for a bent trunk) */
  turned?: (p: P3) => P3;
  /** what was left out or changed, in sentences */
  notes: string[];
  text: string;
}
/** How the trunk is held: where its first round lies and which side its marked stitch faces. */
export interface Held { first: Facing; side: Facing }

const BENT = 'Its increases and decreases are not spread evenly: they are to make it bend. That bend is calculated and has not been tried in yarn. Count each round with care, and help the bend along with your hands as you stuff.';
const COLOURS: readonly Role[] = ['main', 'light', 'dark', 'accent', 'blush'];
export const roleOf = (kind: number, colours: number): Role => COLOURS[kind % Math.max(1, Math.min(COLOURS.length, colours))];

const plural = (n: string) => (/s$/.test(n) ? n : `${n}s`);
/** What a limb is called, by the way it points from the trunk. Only two that are alike and lie on either side are arms. */
function nameOf(dir: P3, lying: boolean): string {
  if (dir[2] < -0.55) return 'Leg';
  if (dir[2] > 0.7) return 'Top part';
  if (dir[1] > (lying ? 0.8 : 0.7)) return lying ? 'End part' : 'Back part';
  if (dir[1] < (lying ? -0.8 : -0.7)) return 'Front part';
  return 'Side part';
}

/** The way a part must be told to point: nothing when it comes out right by itself. */
export function pointing(normal: P3, want: P3): Way[] | undefined {
  const out: P3 = [normal[0], normal[1], 0], D: Record<Way, P3> = { up: [0, 0, 1], down: [0, 0, -1], forwards: [0, -1, 0], backwards: [0, 1, 0], out: len(out) > 0.05 ? unit(out) : [0, 0, 0] };
  const names = Object.keys(D) as Way[], all: Way[][] = [...names.map((n) => [n]), ...names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b]))];
  // (cos 14°: closer than that nobody sews)
  let best: Way[] | undefined, most = Math.max(dot(normal, want) + 0.03, -1);
  if (dot(normal, want) > 0.97) return undefined;
  for (const w of all) { const v = w.reduce<P3>((s, n) => add(s, D[n]), [0, 0, 0]); if (len(v) < 0.3) continue; const c = same(dot(unit(v), want)); if (c > most + 1e-3) { most = c; best = w; } }
  return best;
}

/* ------------------------------------------------------------------ bent parts */

/** The surface of a line of balls, its ends included. */
function skinOfLine(l: readonly Ball[], tips: (P3 | undefined)[], w: number): Skin {
  const balls = [...l], end = (tip: P3 | undefined, b: Ball, first: boolean) => { if (!tip) return; const d = len(sub(tip, b.p)); if (d <= 1.08 * b.r) return; const t = (d - 0.3 * b.r) / d, x: Ball = { p: add(b.p, sub(tip, b.p), t), r: 0.3 * b.r }; if (first) balls.unshift(x); else balls.push(x); };
  end(tips[0], l[0], true); end(tips[1], l[l.length - 1], false);
  let cell = 0.42 * w; const lo = [0, 1, 2].map((d) => Math.min(...balls.map((b) => b.p[d] - b.r))), hi = [0, 1, 2].map((d) => Math.max(...balls.map((b) => b.p[d] + b.r))), room = (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]);
  cell = Math.max(cell, Math.cbrt(room / 9e5));
  return skinOf(gridOf(balls, same(cell)));
}
/** Sum of the areas the rounds go round: the way a piece of these stitches is turned when it is held (core/sim `axisOf`), from its first round on. */
function axisOfRounds(R: readonly P3[][]): P3 {
  let n: P3 = [0, 0, 0];
  for (const r of R) { const c = centre(r); r.forEach((p, k) => { n = add(n, cross(sub(p, c), sub(r[(k + 1) % r.length], c))); }); }
  return unit(dot(n, sub(centre(R[R.length - 1]), centre(R[0]))) < 0 ? [-n[0], -n[1], -n[2]] : n);
}
const centre = (P: readonly P3[]): P3 => { const c: P3 = [0, 0, 0]; for (const p of P) for (let d = 0; d < 3; d++) c[d] += p[d] / P.length; return c; };
/** The stitch of a round (from 0) that lies furthest to a side, seen along an axis through `o`. */
function facingStitch(R: readonly P3[], o: P3, axis: P3, side: Facing): number {
  const flat = (v: P3) => add(v, axis, -dot(v, axis)), F = unit(flat(FACE[side])); let b = 0, best = -Infinity;
  R.forEach((p, k) => { const c = same(dot(unit(flat(sub(p, o))), F)); if (c > best + 1e-6) { best = c; b = k; } });
  return b;
}

interface Limb { cut: Cut; id: number; /** from its far end to where it leaves what it is sewn to */ line: Ball[]; tip?: P3; form: Form; base: P3; dir: P3; name: string; work?: Worked }

/** `cuts` in space, in mm; the first one is the trunk. */
export function planParts(cuts0: readonly Cut[], held: Held, making: Making, o: { names?: readonly string[]; notes?: readonly string[]; source: string; what: string; /** one part, but a tube: its length is corrected for the stuffing */ tube?: boolean; /** everything lies in one plane: across this axis */ plane?: 0 | 1 }): AnyPlan {
  let cuts = cuts0;
  const base = hatYarn(making.yarnId);
  if (!base) throw new ShapeError('Choose a yarn first.');
  const params = making.gauge ? paramsFromGauge(making.gauge, 'sc', base, making.hookMm) : base, m = new Maker(params), notes = [...(o.notes ?? [])], w = m.w * GROWS, h = m.h * GROWS;
  let turned: AnyPlan['turned'], bodyWork: Worked | null = null;
  {
    // a bent trunk: its rounds first, for they say how it lies when it is held
    const T = cuts[0], skin = T.skin ?? (!T.form && T.line.length > 1 && isBent(T.line, w) ? skinOfLine(smoothed(T.line, 6), [T.first, T.last], w) : null);
    if (skin) {
      const from = nearestTo(skin, T.first ?? add(T.line[0].p, unit(sub(T.line[0].p, T.line[Math.min(T.line.length - 1, 3)].p)), T.line[0].r)), side = FACE[held.side];
      const more = bentMore(skin, smoothed(T.line, 6));
      bodyWork = workedOver(more.skin, from, params, { start: [-side[0], -side[1], -side[2]], ring: T.first && len(sub(T.first, T.line[0].p)) > 1.5 * T.line[0].r ? 5 : 6 });
      // (a surface that gives no rounds is worked as if it were straight)
      if (bodyWork.rounds.length < 6) bodyWork = null;
      else {
        bodyWork.at = bodyWork.at.map((r) => r.map(more.back));
        const a = axisOfRounds(bodyWork.at); if (o.plane !== undefined) a[o.plane] = 0;
        const F = FACE[held.first], f = turnTo(unit(a), [-F[0], -F[1], -F[2]]), all = (c: Cut): Cut => ({ ...c, line: c.line.map((b) => ({ p: f(b.p), r: b.r })), ...(c.first ? { first: f(c.first) } : {}), ...(c.last ? { last: f(c.last) } : {}), ...(c.skin ? { skin: moved(c.skin, f) } : {}) });
        turned = f; cuts = cuts.map(all); bodyWork.at = bodyWork.at.map((r) => r.map(f));
      }
    }
  }
  const T = cuts[0], hub = T.line.length < 2, tl = smoothed(T.line, 6), tform = (T.form && laidOn(T.form, tl, T.first)) ?? (hub ? ballForm(T.line[0].r) : formOf(tl, { first: T.first, last: T.last })), widest = (2 * Math.PI * Math.max(...tform.pts.map((p) => p.r))) / w;
  if (widest < 9 || tform.long < 4 * h) throw new ShapeError('At this size there are too few stitches for this shape. Make it larger, or take a thinner yarn.');

  /* the limbs, each from its far end to the surface it grows from */
  const limbs: Limb[] = [], lost = new Set<number>();
  cuts.forEach((c, id) => {
    if (!id) return;
    if (lost.has(c.on)) { lost.add(id); return; }
    const on = cuts[c.on].line, l = smoothed(c.line, 6), out = (p: P3) => Math.min(...on.map((b) => len(sub(p, b.p)) - b.r));
    let k = 0; while (k < l.length && out(l[k].p) <= 0) k++;
    const line = l.slice(Math.max(0, Math.min(k, l.length - 1))).reverse(), B = line[line.length - 1], far = c.last ?? line[0].p;
    // where it leaves, a limb is as thick as it is a little further on: the circle in the corner is wider than the limb
    const mid = [...line].sort((a, b) => a.r - b.r)[Math.floor(line.length / 2)].r; if (line.length > 3) B.r = Math.min(B.r, 1.3 * mid);
    const form = (c.form && laidOn(c.form, line, c.last)) ?? formOf(line, { first: c.last, open: true }), thick = (2 * Math.PI * Math.max(...form.pts.map((p) => p.r))) / w;
    if (thick < 3.6 || form.long < 1.7 * h) { lost.add(id); return; }
    const dir = unit(sub(far, B.p));
    let work: Worked | undefined;
    if (c.skin || (!c.form && isBent(line, w))) {
      const skin = c.skin ?? skinOfLine(line, [c.last, undefined], w), from = nearestTo(skin, far), more = bentMore(skin, line), D = distancesFrom(more.skin, from);
      // as far as it goes before it meets what it is sewn to
      let s = 0, n = 0; for (let i = 0; i < D.length; i++) { const v = out(pointAt(skin, i)); if (Math.abs(v) < 0.6 * w) { s += D[i]; n++; } }
      if (n > 5) { const got = workedOver(more.skin, from, params, { start: o.plane === 0 ? [-1, 0, 0] : [0, 1, 0], until: s / n, ring: 6 }); if (got.rounds.length > 2) work = { ...got, at: got.at.map((r) => r.map(more.back)) }; }
    }
    limbs.push({ cut: c, id, line, tip: c.last, form, base: B.p, dir, ...(work ? { work } : {}), name: o.names?.[id] ?? (c.on === 0 ? nameOf(dir, held.first === 'front' && !hub) : 'Small part') });
  });
  if (lost.size) notes.push(`${lost.size === 1 ? 'One part is' : `${lost.size} parts are`} too thin or too short to stuff at this size and left out. A larger piece or a thinner yarn keeps ${lost.size === 1 ? 'it' : 'them'}.`);

  // two parts that begin close to each other are drawn in where they are sewn on, so that both find room
  for (const a of limbs) if (!a.work) {
    let room = Infinity; for (const b of limbs) if (b !== a && b.cut.on === a.cut.on) { const d = len(sub(a.base, b.base)), rb = b.form.pts[b.form.pts.length - 1].r, ra = a.form.pts[a.form.pts.length - 1].r; room = Math.min(room, (0.86 * d * ra) / Math.max(1e-6, ra + rb)); }
    const P = a.form.pts, end = P[P.length - 1].r, to = Math.max(0.55 * end, room);
    if (to < end) a.form = { ...a.form, pts: P.map((p) => { const t = Math.max(0, (p.z / a.form.long - 0.6) / 0.4); return { ...p, r: same(p.r * (1 - t * (1 - to / end))) }; }) };
  }
  if (!o.names) {
    // a head: one part that is thick further out than where it begins, and nearly as thick as the body; a tail: one long thin part on something with legs
    const body = Math.max(...tform.pts.map((p) => p.r)), own = limbs.filter((l) => l.cut.on === 0), most = (l: Limb, a: number, b: number) => Math.max(...l.form.pts.filter((p) => p.z >= a * l.form.long && p.z <= b * l.form.long).map((p) => p.r));
    const heads = own.filter((l) => l.dir[2] > (held.first === 'front' ? -0.3 : 0.2) && most(l, 0, 0.7) > 0.6 * body && most(l, 0, 0.7) > 1.12 * l.form.pts[l.form.pts.length - 1].r), tails = own.filter((l) => l.form.long > 5 * most(l, 0, 0.8) && l.dir[2] > -0.55 && Math.abs(l.dir[0]) < 0.6);
    if (heads.length === 1) heads[0].name = 'Head';
    if (tails.length === 1 && tails[0] !== heads[0] && own.filter((l) => l.name === 'Leg').length > 1) tails[0].name = 'Tail';
  }
  /* parts that are alike are made alike */
  const kinds: Limb[][] = [];
  for (const l of limbs) {
    const like = kinds.find((k) => { const a = k[0]; return !a.work && !l.work && (hub || a.name === l.name || (held.first === 'front' && l.cut.on === 0 && a.cut.on === 0 && Math.abs(a.base[1] - l.base[1]) < 1.5 * h && Math.abs(a.dir[1] - l.dir[1]) < 0.2)) && a.cut.on === l.cut.on && Math.abs(a.form.long - l.form.long) < 0.12 * Math.max(a.form.long, l.form.long) + 0.8 * h && a.form.pts.every((p, i) => Math.abs(p.r - l.form.pts[i].r) < 0.16 * p.r + 0.25 * w); });
    if (like) like.push(l); else kinds.push([l]);
  }
  // two side parts that are alike are arms; so are the rays of a middle
  for (const k of kinds) if (!o.names && ((k.length === 2 && k[0].name === 'Side part') || (hub && k.length > 2))) for (const l of k) l.name = 'Arm';
  // … and one above and one below, as on a fish, are fins
  for (const k of kinds) if (!o.names && k.length === 2 && k[0].name !== k[1].name) for (const l of k) l.name = 'Fin';
  const headId = limbs.find((l) => l.name === 'Head')?.id;
  for (const k of kinds) if (!o.names && k.length === 2 && k[0].dir[2] > 0.3 && k[0].form.long < 1.6 * Math.max(...tform.pts.map((p) => p.r)) && (k[0].cut.on === headId || (headId === undefined && k[0].name === 'Top part' && held.first === 'bottom'))) for (const l of k) l.name = 'Ear';
  const parts: Part[] = [], idOf = new Map<number, number>(), pick = (n: number) => roleOf(n, making.colours.length), iced = making.icing ? COLOURS[inksOf(making).length - 1] : null, used = new Set<string>();
  const fresh = (name: string) => { let n = name, k = 2; while (used.has(n)) n = `${name} ${k++}`; used.add(n); return n; };
  const stuffing = (widestStitches: number) => (widestStitches < 7.5 ? 'Too thin to stuff: leave it empty.' : widestStitches < 11 ? 'Stuff it lightly.' : 'Stuff it firmly, a little at a time.');

  const formed = (c: readonly number[]) => m.outline('part', c), pointed = (c: { line: readonly Ball[] }, tip?: P3, end = 0) => !!tip && len(sub(tip, c.line[end].p)) > 1.5 * c.line[end].r;
  // (a limb of a few rounds has no room for it)
  const inked = (kind: number) => (k: number, n: number): Role => (iced && kind && n >= 8 && k === Math.round(0.34 * n) ? iced : pick(kind));
  const lines = (W: Worked, kind: number) => W.rounds.map((r, k) => ({ count: r.count, text: r.text, role: inked(kind)(k, W.rounds.length) }));
  const firstWords = [hub ? 'The middle, a ball.' : `The body, from ${held.first === 'bottom' ? 'the bottom up' : held.first === 'top' ? 'the top down' : 'one end to the other'}.`, stuffing(99)], fillNow = (n: number) => ({ [Math.max(2, n - 2)]: ['Fill it now, before the opening gets too small.'] });
  let body: Part;
  if (bodyWork) {
    const n = bodyWork.rounds.length, def = m.written(fresh('Body'), lines(bodyWork, 0), { before: [...firstWords, BENT], notes: fillNow(n), after: [CLOSE] }), k = Math.max(1, Math.round(n * 0.5)) - 1, F = FACE[held.first];
    m.make('Body', def);
    const st = facingStitch(bodyWork.at[k], centre(bodyWork.at.map(centre)), F, held.side) + 1, site = { ...m.site('Body', def, 1, k + 1), spot: `st ${st} of Rnd ${k + 1}` };
    body = { name: 'Body', def, site, line: tl, form: tform, first: F, side: held.side, at: bodyWork.at, cut: 0, on: -1, kind: 0 };
  } else {
    const counts = countsOf(tform, params, { pointed: pointed(T, T.first), ...(cuts.length > 1 || o.tube ? { out: formed } : {}) }), n = counts.length, def = m.def(fresh('Body'), counts, pick(0), { before: firstWords, notes: fillNow(n), after: [CLOSE] });
    m.make('Body', def);
    body = { name: 'Body', def, site: m.site('Body', def, 1, Math.max(2, Math.round(n * 0.5))), line: hub ? T.line : tl, form: tform, first: FACE[held.first], side: held.side, cut: 0, on: -1, kind: 0 };
  }
  parts.push(body); const bodySite = body.site;
  idOf.set(0, 0);
  if (limbs.length) m.say(`hold Body: Rnd 1 at the ${held.first}, ${sideOf(bodySite.spot, held.side)}.`, `Hold the body ${held.first === 'front' ? 'with its first round towards you' : `standing, its first round at the ${held.first}`}. Mark ${bodySite.spot}: it faces ${held.side === 'top' ? 'up' : 'the front'}.`);

  let kindNo = 0;
  /** Where a limb is sewn on, and how it must be told to point so that it goes the way it should. */
  const place = (l: Limb, want: P3, radius: number) => {
    const P = parts[idOf.get(l.cut.on)!], d1 = P.first, F = FACE[P.side], S = cross(d1, F);
    if (P.at) {
      // on a bent part: the stitch nearest to the place
      let round = 1, st = 1, best = Infinity; P.at.forEach((R, i) => R.forEach((p, k) => { const e = len(sub(p, l.base)); if (e < best - 1e-9) { best = e; round = i + 1; st = k + 1; } }));
      let c = P.line[0]; for (const b of P.line) if (len(sub(l.base, b.p)) - b.r < len(sub(l.base, c.p)) - c.r) c = b;
      return { P, round, st, ways: pointing(unit(sub(l.base, c.p)), want), S };
    }
    // the place on what it is sewn to: how far along its work, and which way out
    let q = 0; P.line.forEach((b, i) => { if (len(sub(l.base, b.p)) - b.r < len(sub(l.base, P.line[q].p)) - P.line[q].r) q = i; });
    const v = sub(l.base, P.line[q].p), along = -dot(v, d1), rad = add(v, d1, along), O = P.def.out, grown = (O[O.length - 1].z + 0.5 * m.h) / P.form.long, z = (P.form.s[q] + along) * grown, R = len(rad);
    let round = 1; O.forEach((c, i) => { const e = (c.z - z) ** 2 + (c.r - R) ** 2, b = O[round - 1]; if (e < (b.z - z) ** 2 + (b.r - R) ** 2 - 1e-9) round = i + 1; });
    const theta = R > 1e-6 ? same(Math.atan2(dot(rad, S), dot(rad, F))) : 0, count = P.def.rings[round - 1].count, off = (Math.abs(theta) * count) / (2 * Math.PI);
    const st = off < 0.6 ? m.mid(P.site, round) : count / 2 - off < 0.6 ? backStitch(m, P.site, round) : m.pair(P.site, round, Math.abs(theta))[theta > 0 ? 0 : 1];
    // the surface there, from the rounds beside it
    const reach = Math.max(1, Math.round(radius / h)), a = O[Math.max(0, round - 1 - reach)], b = O[Math.min(O.length - 1, round - 1 + reach)], out = R > 1e-6 ? unit(rad) : F;
    // (round an end of the piece the sides level each other out: there it faces straight on)
    const nr = (b.z - a.z) * Math.min(1, R / Math.max(1e-6, reach * h)), nz = -(b.r - a.r), normal = unit(add([out[0] * nr, out[1] * nr, out[2] * nr], d1, -nz)), ways = pointing(normal, want);
    return { P, round, st, ways, S };
  };
  const words = (name: string, n: number, P: Part, said: readonly { from: number; to: number }[], leans: 'straight' | 'bent' | null = null) => { const same1 = said.every((x) => x.from === said[0].from && x.to === said[0].to), a = said[0]; return `${n > 1 ? plural(name) : name}: sew ${n > 1 ? 'each open edge' : 'the open edge'} to ${P.name === 'Body' ? 'the body' : P.name}${same1 ? `, over ${a.from === a.to ? `Rnd ${a.from}` : `Rnds ${a.from} to ${a.to}`}` : ', at the places below'}. Pin ${n > 1 ? 'them all' : 'it'} first and compare with your picture.${leans === 'straight' ? ` ${n > 1 ? 'They are' : 'It is'} worked straight: the slant comes from how you sew ${n > 1 ? 'them' : 'it'} on.` : leans ? ' Part of its slant comes from how you sew it on, the rest from its uneven rounds.' : ''}`; };
  /** A bent limb: made once, and turned so that it bends the right way. */
  const sewBent = (l: Limb, kind: number) => {
    const W = l.work!, R = W.at[W.at.length - 1], c = centre(R), N = R.reduce<P3>((s, p, k) => add(s, cross(sub(p, c), sub(R[(k + 1) % R.length], c))), [0, 0, 0]), out = unit(dot(N, sub(W.at.length > 3 ? centre(W.at[W.at.length - 4]) : l.line[0].p, c)) < 0 ? [-N[0], -N[1], -N[2]] : N), wide = Math.max(...W.rounds.map((r) => r.count));
    const name = fresh(l.name), def = m.written(name, lines(W, kind), { before: ['Worked from its far end to the edge that is sewn on.', BENT, stuffing(wide)] }), { P, round, st, ways } = place(l, out, m.radius(def));
    // (its marked stitch lies two rounds before the edge: there the rounds go round the middle of the edge)
    const side = (['front', 'top', 'back', 'bottom'] as const).reduce((x, y) => (Math.abs(dot(FACE[y], out)) < Math.abs(dot(FACE[x], out)) - 0.1 ? y : x)), k = Math.max(0, W.at.length - 2), mark = facingStitch(W.at[k], c, out, side) + 1;
    m.make(name, def);
    const on = m.open(name, def, P.site, round, st, { ...(ways ? { ways } : {}), turn: sideOf(`st ${mark} of Rnd ${k + 1}`, side) });
    m.sewing[m.sewing.length - 1].say = [`${words(name, 1, P, [on], ways ? 'bent' : null)} Turn it until it bends the way it should.`];
    parts.push({ name, def, site: m.site(name, def, 1, k + 1), line: l.line, form: l.form, first: out, side, at: W.at, cut: l.id, on: idOf.get(l.cut.on)!, kind });
    idOf.set(l.id, parts.length - 1);
  };
  for (const kind of kinds) {
    kindNo++;
    if (kind[0].work) { sewBent(kind[0], kindNo); continue; }
    // the mean of all that are alike
    const n = kind.length, form: Form = { ...kind[0].form, long: kind.reduce((s, l) => s + l.form.long, 0) / n, pts: kind[0].form.pts.map((_, i) => ({ r: same(kind.reduce((s, l) => s + l.form.pts[i].r, 0) / n), z: same(kind.reduce((s, l) => s + l.form.pts[i].z, 0) / n) })) };
    const counts = countsOf(form, params, { pointed: pointed(kind[0], kind[0].tip), out: formed }), thick = Math.max(...counts), name = fresh(kind[0].name), def = m.def(name, counts, inked(kindNo), { before: [`${n > 1 ? `Make ${n}. ` : ''}Worked from its far end to the edge that is sewn on.`, stuffing(thick)] });
    // from left to right as one looks at it, or round the middle
    const order = kind.map((l, k) => ({ l, k })).sort((a, b) => a.l.base[0] - b.l.base[0] || a.l.base[1] - b.l.base[1]).map((x) => x.l), said: { from: number; to: number }[] = []; let leans = false;
    order.forEach((l, k) => {
      const { P, round, st, ways, S } = place(l, l.dir, m.radius(def));
      const own = n === 1 ? name : fresh(n === 2 && Math.abs(dot(order[0].base, S) - dot(order[1].base, S)) > w ? `${k === (dot(order[0].base, S) > dot(order[1].base, S) ? 0 : 1) ? 'Left' : 'Right'} ${name.toLowerCase()}` : `${name} ${k + 1}`), site = m.site(own, def, 1, Math.max(2, Math.round(counts.length / 2))), first = l.dir;
      const carries = cuts.some((c, id) => c.on === l.id && !lost.has(id)), side = (['front', 'top', 'back', 'bottom'] as const).reduce((x, y) => (Math.abs(dot(FACE[y], first)) < Math.abs(dot(FACE[x], first)) - 0.1 ? y : x));
      m.make(own, def);
      const on = m.open(own, def, P.site, round, st, { ...(ways ? { ways } : {}), ...(carries ? { turn: sideOf(site.spot, side) } : {}) });
      said.push(on); if (ways) leans = true;
      parts.push({ name: own, def, site, line: l.line, form: l.form, first, side, cut: l.id, on: idOf.get(l.cut.on)!, kind: kindNo });
      idOf.set(l.id, parts.length - 1);
    });
    m.sewing[m.sewing.length - n].say = [words(name, n, parts[parts.length - 1].on >= 0 ? parts[parts[parts.length - 1].on] : parts[0], said, leans ? 'straight' : null)];
  }
  const count = new Map(m.defs.map((d) => [d.name, d.rounds.reduce((s, r) => s + r.count, 0)]));
  const plan: AnyPlan = { making, params, gauge: making.gauge ?? gaugeFromParams(base, 'sc'), measured: !!making.gauge, defs: m.defs, makes: m.makes, sewing: m.sewing, parts, source: o.source, what: o.what, ...(turned ? { turned } : {}), stitches: m.makes.reduce((s, x) => s + count.get(x.def)!, 0), notes, text: '' };
  plan.text = anyText(plan);
  return plan;
}
const moved = (s: Skin, f: (p: P3) => P3): Skin => { const X = new Float64Array(s.X.length); for (let i = 0; i < X.length / 3; i++) X.set(f(pointAt(s, i)), 3 * i); return skinFrom(X, s.T); };
/** A form that is known already, with the places of a part's balls along it. */
function laidOn(f: Form, l: readonly Ball[], tip?: P3): Form {
  if (l.length < 2) return { ...f, s: [l[0].r] };
  const e = l[l.length - 1].p, a = tip ?? add(l[0].p, unit(sub(l[0].p, e)), l[0].r), d = unit(sub(e, a));
  return { ...f, s: l.map((b) => same(dot(sub(b.p, a), d))) };
}
/** A ball as a form. */
const ballForm = (r: number): Form => { const pts = Array.from({ length: 33 }, (_, k) => { const a = (k / 32) * Math.PI; return { r: k === 0 || k === 32 ? 0 : same(r * Math.sin(a)), z: same(r * (1 - Math.cos(a))) }; }); return { pts, s: [r], long: 2 * r }; };

/* ------------------------------------------------------------------ the words */

const r1 = (x: number) => String(+x.toFixed(1));
export function anyText(p: Omit<AnyPlan, 'parts' | 'turned' | 'text'>): string {
  const d = p.making, inks = inksOf(d), lines: string[] = [], used = [...new Set(p.defs.flatMap((x) => x.rounds.map((r) => r.role)))].sort((a, b) => COLOURS.indexOf(a) - COLOURS.indexOf(b)), hook = hookLabel(d.hookMm ?? p.params.hook_mm);
  const head: [string, string][] = [['title', d.title], ['terms', 'US'], ['notation', '2'], ['yarn', p.params.yarn_weight], ['hook', hook]];
  if (paramSetById(p.params.id)) head.push(['params', p.params.id]);
  head.push(['colors', used.map((r) => { const c = inks[COLOURS.indexOf(r)] ?? inks[0]; return `${ROLE_KEY[r]} ${c.name} ${c.hex}`; }).join('; ')], ['source', p.source], ['license', 'CC0-1.0'],
    ['notes', `About ${r1(d.sizeCm)} cm at its longest, stuffed firmly. Gauge ${r1(p.gauge.stitches)} sts x ${r1(p.gauge.rows)} rounds = 10 cm in sc before stuffing (${p.measured ? 'your own' : 'estimated, make a swatch'}). Worked in a spiral, right side out; mark the first stitch of each round.`]);
  for (const [k, v] of head) lines.push(`${k}: ${v}`);
  lines.push('', `# ${p.what}`, '# Work tightly: the stuffing must not show between the stitches. If it does, take a smaller hook; all parts then come out a little smaller alike.');
  if (p.makes.length > 1) lines.push('# Leave a long end at every open edge and sew with it. Pin every part in place and look at it from the front before you sew.');
  for (const x of p.defs) {
    if (p.makes.length > 1) lines.push('', `piece ${x.name}:`); else lines.push('');
    lines.push(...x.before.map((b) => `# ${b}`));
    const R = x.rounds;
    for (let i = 0; i < R.length;) {
      let j = i; while (j + 1 < R.length && R[j + 1].text === R[i].text && R[j + 1].count === R[i].count && R[j + 1].role === R[i].role && !x.notes?.[j + 2]) j++;
      if (j === R.length - 1 && j > i) j--;
      for (const n of x.notes?.[i + 1] ?? []) lines.push(`# ${n}`);
      lines.push(`${j > i ? `Rnds ${i + 1}-${j + 1}` : `Rnd ${i + 1}`}${i === 0 || R[i - 1].role !== R[i].role ? ` (${ROLE_KEY[R[i].role]})` : ''}: ${R[i].text}${j === R.length - 1 ? ', fasten off' : ''}. (${R[i].count})`);
      i = j + 1;
    }
    lines.push(...(x.after ?? []).map((b) => `# ${b}`));
  }
  if (p.makes.length > 1) {
    lines.push('');
    for (const x of p.makes) lines.push(`make ${x.name}: ${x.def}.`);
    lines.push('', '# Sewing up. In a spiral the start of the rounds wanders to one side as you go up, by how much depends on your hand. So find each place by its round and by how it looks from the front; the stitch numbers are for a spiral that wanders very little.');
    for (const s of p.sewing) { for (const b of s.say ?? []) lines.push(`# ${b}`); lines.push(s.text); }
  }
  return `${lines.join('\n')}\n`;
}
export const inTerms = (text: string, terms: 'US' | 'UK'): string => (terms === 'US' ? text : rewrite(text, { terms }).replace('= 10 cm in sc before', '= 10 cm in dc before'));
