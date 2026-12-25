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
import { add, cross, dot, formOf, len, smoothed, sub, unit, type Ball, type Cut, type Form, type P3 } from './cut';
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
}
/** A part that is worked out. */
export interface Part {
  name: string; def: Def; site: Site & { spot: string };
  /** the line it follows in the wish, from its first round on, and how far along the work each ball lies */
  line: Ball[]; form: Form;
  /** where its first round lies, seen from the part, and the side its marked stitch faces */
  first: P3; side: Facing;
  on: number;
  kind: number;
}
/** What a part's name and colour come from. */
export interface AnyPlan {
  making: Making; params: ParamSet; gauge: Gauge; measured: boolean;
  defs: Def[]; makes: { name: string; def: string }[]; sewing: SewLine[];
  parts: Part[];
  stitches: number;
  /** what was left out or changed, in sentences */
  notes: string[];
  text: string;
}
/** How the trunk is held: where its first round lies and which side its marked stitch faces. */
export interface Held { first: Facing; side: Facing }

const COLOURS: readonly Role[] = ['main', 'light', 'accent', 'dark', 'blush'];
export const roleOf = (kind: number, colours: number): Role => COLOURS[kind % Math.max(1, Math.min(COLOURS.length, colours))];

const plural = (n: string) => (/s$/.test(n) ? n : `${n}s`);
/** What a limb is called, by where it lies on the trunk (seen in the plane of the drawing, or in space). */
function nameOf(dir: P3, base: P3, lying: boolean, hub: boolean): string {
  if (hub) return 'Arm';
  if (lying) return dir[2] < -0.5 ? 'Leg' : dir[2] > 0.5 ? 'Top part' : 'End part';
  void base;
  return dir[2] < -0.55 ? 'Leg' : dir[2] > 0.75 ? 'Top part' : 'Arm';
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

interface Limb { cut: Cut; id: number; /** from its far end to where it leaves what it is sewn to */ line: Ball[]; tip?: P3; form: Form; base: P3; dir: P3; name: string }

/** `cuts` in space, in mm; the first one is the trunk. */
export function planParts(cuts: readonly Cut[], held: Held, making: Making, o: { names?: readonly string[]; notes?: readonly string[]; source: string; what: string; /** one part, but a tube: its length is corrected for the stuffing */ tube?: boolean }): AnyPlan {
  const base = hatYarn(making.yarnId);
  if (!base) throw new ShapeError('Choose a yarn first.');
  const params = making.gauge ? paramsFromGauge(making.gauge, 'sc', base, making.hookMm) : base, m = new Maker(params), notes = [...(o.notes ?? [])], w = m.w * GROWS, h = m.h * GROWS;
  const T = cuts[0], hub = T.line.length < 2, tl = smoothed(T.line, 6), tform = T.form ?? (hub ? ballForm(T.line[0].r) : formOf(tl, { first: T.first, last: T.last })), widest = (2 * Math.PI * Math.max(...tform.pts.map((p) => p.r))) / w;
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
    const form = formOf(line, { first: c.last, open: true }), thick = (2 * Math.PI * Math.max(...form.pts.map((p) => p.r))) / w;
    if (thick < 3.6 || form.long < 1.7 * h) { lost.add(id); return; }
    const dir = unit(sub(far, B.p));
    limbs.push({ cut: c, id, line, tip: c.last, form, base: B.p, dir, name: o.names?.[id] ?? (c.on === 0 ? nameOf(dir, B.p, held.first === 'front' && !hub, hub) : 'Small part') });
  });
  if (lost.size) notes.push(`${lost.size === 1 ? 'One part is' : `${lost.size} parts are`} too thin or too short to stuff at this size and left out. A larger piece or a thinner yarn keeps ${lost.size === 1 ? 'it' : 'them'}.`);

  /* parts that are alike are made alike */
  const kinds: Limb[][] = [];
  for (const l of limbs) {
    const like = kinds.find((k) => { const a = k[0]; return a.name === l.name && a.cut.on === l.cut.on && Math.abs(a.form.long - l.form.long) < 0.12 * Math.max(a.form.long, l.form.long) + 0.8 * h && a.form.pts.every((p, i) => Math.abs(p.r - l.form.pts[i].r) < 0.16 * p.r + 0.25 * w); });
    if (like) like.push(l); else kinds.push([l]);
  }
  const parts: Part[] = [], idOf = new Map<number, number>(), pick = (n: number) => roleOf(n, making.colours.length), used = new Set<string>();
  const fresh = (name: string) => { let n = name, k = 2; while (used.has(n)) n = `${name} ${k++}`; used.add(n); return n; };
  const stuffing = (widestStitches: number) => (widestStitches < 7.5 ? 'Too thin to stuff: leave it empty.' : widestStitches < 11 ? 'Stuff it lightly.' : 'Stuff it firmly, a little at a time.');

  const formed = (c: readonly number[]) => m.outline('part', c), pointed = (c: { first?: P3; last?: P3; line: readonly Ball[] }, tip?: P3, end = 0) => !!tip && len(sub(tip, c.line[end].p)) > 1.5 * c.line[end].r;
  const bodyCounts = countsOf(tform, params, { pointed: pointed(T, T.first), ...(cuts.length > 1 || o.tube ? { out: formed } : {}) }), bn = bodyCounts.length;
  const bodyDef = m.def(fresh('Body'), bodyCounts, pick(0), { before: [hub ? 'The middle, a ball.' : `The body, from ${held.first === 'bottom' ? 'the bottom up' : held.first === 'top' ? 'the top down' : 'one end to the other'}.`, stuffing(99)], notes: { [Math.max(2, bn - 2)]: ['Fill it now, before the opening gets too small.'] }, after: [CLOSE] });
  m.make('Body', bodyDef);
  const bodySite = m.site('Body', bodyDef, 1, Math.max(2, Math.round(bn * 0.5)));
  parts.push({ name: 'Body', def: bodyDef, site: bodySite, line: hub ? T.line : tl, form: tform, first: hub ? FACE[held.first] : FACE[held.first], side: held.side, on: -1, kind: 0 });
  idOf.set(0, 0);
  if (limbs.length) m.say(`hold Body: Rnd 1 at the ${held.first}, ${sideOf(bodySite.spot, held.side)}.`, `Hold the body ${held.first === 'front' ? 'with its first round towards you' : `standing, its first round at the ${held.first}`}. Mark ${bodySite.spot}: it faces ${held.side === 'top' ? 'up' : 'the front'}.`);

  let kindNo = 0;
  for (const kind of kinds) {
    kindNo++;
    // the mean of all that are alike
    const n = kind.length, form: Form = { ...kind[0].form, long: kind.reduce((s, l) => s + l.form.long, 0) / n, pts: kind[0].form.pts.map((_, i) => ({ r: same(kind.reduce((s, l) => s + l.form.pts[i].r, 0) / n), z: same(kind.reduce((s, l) => s + l.form.pts[i].z, 0) / n) })) };
    const counts = countsOf(form, params, { pointed: pointed(kind[0], kind[0].tip), out: formed }), thick = Math.max(...counts), name = fresh(kind[0].name), def = m.def(name, counts, pick(kindNo), { before: [`${n > 1 ? `Make ${n}. ` : ''}Worked from its far end to the edge that is sewn on.`, stuffing(thick)] });
    // from left to right as one looks at it, or round the middle
    const order = kind.map((l, k) => ({ l, k })).sort((a, b) => a.l.base[0] - b.l.base[0] || a.l.base[1] - b.l.base[1]).map((x) => x.l), said: number[][] = [];
    order.forEach((l, k) => {
      const P = parts[idOf.get(l.cut.on)!], d1 = P.first, F = FACE[P.side], S = cross(d1, F);
      // the place on what it is sewn to: how far along its work, and which way out
      let q = 0; P.line.forEach((b, i) => { if (len(sub(l.base, b.p)) - b.r < len(sub(l.base, P.line[q].p)) - P.line[q].r) q = i; });
      const v = sub(l.base, P.line[q].p), along = -dot(v, d1), rad = add(v, d1, along), O = P.def.out, grown = (O[O.length - 1].z + 0.5 * m.h) / P.form.long, z = (P.form.s[q] + along) * grown, R = len(rad);
      let round = 1; O.forEach((c, i) => { const e = (c.z - z) ** 2 + (c.r - R) ** 2, b = O[round - 1]; if (e < (b.z - z) ** 2 + (b.r - R) ** 2 - 1e-9) round = i + 1; });
      const theta = R > 1e-6 ? same(Math.atan2(dot(rad, S), dot(rad, F))) : 0, count = P.def.rings[round - 1].count, off = (Math.abs(theta) * count) / (2 * Math.PI);
      const st = off < 0.6 ? m.mid(P.site, round) : count / 2 - off < 0.6 ? backStitch(m, P.site, round) : m.pair(P.site, round, Math.abs(theta))[theta > 0 ? 0 : 1];
      // the surface there, from the rounds beside it
      const reach = Math.max(1, Math.round(m.radius(def) / h)), a = O[Math.max(0, round - 1 - reach)], b = O[Math.min(O.length - 1, round - 1 + reach)], out = R > 1e-6 ? unit(rad) : F;
      const nr = b.z - a.z, nz = -(b.r - a.r), normal = unit(add([out[0] * nr, out[1] * nr, out[2] * nr], d1, -nz)), ways = pointing(normal, l.dir);
      const own = n === 1 ? name : fresh(n === 2 && Math.abs(dot(order[0].base, S) - dot(order[1].base, S)) > w ? `${k === (dot(order[0].base, S) > dot(order[1].base, S) ? 0 : 1) ? 'Left' : 'Right'} ${name.toLowerCase()}` : `${name} ${k + 1}`), site = m.site(own, def, 1, Math.max(2, Math.round(counts.length / 2))), first = l.dir;
      const carries = cuts.some((c, id) => c.on === l.id && !lost.has(id)), side = (['front', 'top', 'back', 'bottom'] as const).reduce((x, y) => (Math.abs(dot(FACE[y], first)) < Math.abs(dot(FACE[x], first)) - 0.1 ? y : x));
      m.make(own, def);
      const on = m.open(own, def, P.site, round, st, { ...(ways ? { ways } : {}), ...(carries ? { turn: sideOf(site.spot, side) } : {}) });
      said.push([on.from, on.to]);
      parts.push({ name: own, def, site, line: l.line, form: l.form, first, side, on: idOf.get(l.cut.on)!, kind: kindNo });
      idOf.set(l.id, parts.length - 1);
    });
    const line = m.sewing[m.sewing.length - n], P = parts[parts.length - 1], what = parts[P.on].name, sameRounds = said.every((x) => x[0] === said[0][0] && x[1] === said[0][1]);
    line.say = [`${n > 1 ? plural(name) : name}: sew ${n > 1 ? 'each open edge' : 'the open edge'} to ${what === 'Body' ? 'the body' : what}${sameRounds ? `, over ${said[0][0] === said[0][1] ? `Rnd ${said[0][0]}` : `Rnds ${said[0][0]} to ${said[0][1]}`}` : ', at the places below'}. Pin ${n > 1 ? 'them all' : 'it'} first and compare with your picture.`];
  }
  const count = new Map(m.defs.map((d) => [d.name, d.rounds.reduce((s, r) => s + r.count, 0)]));
  const plan: AnyPlan = { making, params, gauge: making.gauge ?? gaugeFromParams(base, 'sc'), measured: !!making.gauge, defs: m.defs, makes: m.makes, sewing: m.sewing, parts, stitches: m.makes.reduce((s, x) => s + count.get(x.def)!, 0), notes, text: '' };
  plan.text = anyText(plan, o.source, o.what);
  return plan;
}
/** A ball as a form. */
const ballForm = (r: number): Form => { const pts = Array.from({ length: 33 }, (_, k) => { const a = (k / 32) * Math.PI; return { r: k === 0 || k === 32 ? 0 : same(r * Math.sin(a)), z: same(r * (1 - Math.cos(a))) }; }); return { pts, s: [r], long: 2 * r }; };

/* ------------------------------------------------------------------ the words */

const r1 = (x: number) => String(+x.toFixed(1));
export function anyText(p: AnyPlan, source: string, what: string): string {
  const d = p.making, lines: string[] = [], used = [...new Set(p.defs.flatMap((x) => x.rounds.map((r) => r.role)))].sort((a, b) => COLOURS.indexOf(a) - COLOURS.indexOf(b)), hook = hookLabel(d.hookMm ?? p.params.hook_mm);
  const head: [string, string][] = [['title', d.title], ['terms', 'US'], ['notation', '2'], ['yarn', p.params.yarn_weight], ['hook', hook]];
  if (paramSetById(p.params.id)) head.push(['params', p.params.id]);
  head.push(['colors', used.map((r) => { const c = d.colours[COLOURS.indexOf(r)] ?? d.colours[0]; return `${ROLE_KEY[r]} ${c.name} ${c.hex}`; }).join('; ')], ['source', source], ['license', 'CC0-1.0'],
    ['notes', `About ${r1(d.sizeCm)} cm at its longest, stuffed firmly. Gauge ${r1(p.gauge.stitches)} sts x ${r1(p.gauge.rows)} rounds = 10 cm in sc before stuffing (${p.measured ? 'your own' : 'estimated, make a swatch'}). Worked in a spiral, right side out; mark the first stitch of each round.`]);
  for (const [k, v] of head) lines.push(`${k}: ${v}`);
  lines.push('', `# ${what}`, '# Work tightly: the stuffing must not show between the stitches. If it does, take a smaller hook; all parts then come out a little smaller alike.');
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
