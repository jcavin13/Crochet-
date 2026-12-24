/** The face and what stands on the head. */
import { discCounts, discWidth, dome, eggDown, flatCounts, horn, pointCounts, solidCounts } from './shape';
import type { Def, Site } from './maker';
import { along, at, both, CLOSE, explain, FIRM, FLAT, LIGHT, moved, RAD, spanOf, whole, type Placed, type Stage, type Ways } from './stage';
import { same } from '../sim/detmath';
import type { Role } from './types';

export const eyeSize = (mm: number) => Math.max(5, Math.min(24, Math.round(mm)));
const howEyes = (g: Stage, mm: number) => `${mm} mm, ${g.d.eyes === 'stitched' ? 'stitched in K, ' : ''}`;

/** Two eyes, either side of the front. */
export function eyes(g: Stage, s: Site, round: number, angle: number, mm: number) {
  const { m, d } = g, [l, r] = m.pair(s, round, angle, true), a = Math.min(l, r) + 0.5, b = Math.max(l, r) - 0.5, n = b - a + 1, piece = s.name.toLowerCase();
  m.say(`eyes on ${s.name}: ${howEyes(g, mm)}between Rnds ${round} and ${round + 1}, either side of sts ${a}-${b}.`,
    d.eyes === 'stitched' ? `Eyes: embroider two dots of about ${mm} mm, ${n} stitches apart at the front.`
      : `Eyes: ${mm} mm safety eyes between Rnds ${round} and ${round + 1} of the ${piece}, ${n} stitches apart at the front. Put them in before you stuff the ${piece}.`);
  if (d.eyes === 'safety') early(s.def, round + 3, `Safety eyes go in now, before any stuffing: ${mm} mm, between Rnds ${round} and ${round + 1}, ${n} stitches apart, opposite the start of the rounds.`);
}
/** The rim of an eye may lie against the muzzle by this much (mm): both give way. */
const TOUCH = 1.2;
/** Free space (mm) between an eye and the seam of the muzzle, in straight lines from the middle of the muzzle; the seam lies on the curve of the head. */
function free(g: Stage, round: number, angle: number, mm: number): number {
  const { m, L, head, hw, d } = g, n = head.def.rings[round - 1].count, [l, r] = m.pair(head, round, angle, true), apart = Math.min(Math.abs(l - r), n - Math.abs(l - r));
  const [z, x, y] = m.point(head, round, (Math.PI * apart) / n), c = m.point(head, m.slope(head, L.muzzleUp), 0);
  const R = hw / 2, q = Math.min(R, (L.muzzleW * hw * d.proportions.muzzle) / 2), seam = Math.sqrt(2 * R * (R - Math.sqrt(R * R - q * q)));
  return same(Math.sqrt((z - c[0]) ** 2 + (x - c[1]) ** 2 + (y - c[2]) ** 2) - seam - mm / 2 + TOUCH);
}
/** Where the eyes go: the animal's own place, or the nearest one higher or further out where a large muzzle leaves them room. */
function besideMuzzle(g: Stage, mm: number): [round: number, angle: number] {
  const { d, L, m, head } = g, spot = (up: number, out: number): [number, number] => [m.slope(head, L.eyeUp + up), (L.eyeOut + out) * RAD];
  if (d.muzzle !== 'round' && d.muzzle !== 'pointed' && d.muzzle !== 'snout') return spot(0, 0);
  let best = spot(0, 0), room = free(g, ...best, mm), far = 0;
  for (let up = 0; up <= 36; up += 3) for (let out = 0; out <= 30; out += 3) {
    const at = spot(up, out), r = free(g, ...at, mm), way = up * up + out * out;
    if (room >= 0 ? r >= 0 && way < far : r > room) { best = at; room = r; far = way; }
  }
  return best;
}
/** A word before a round, for what has to be done while the piece is still open. */
function early(def: Def, round: number, text: string) { const at = Math.min(def.rounds.length, round); ((def.notes ??= {})[at] ??= []).unshift(text); }

export function face(g: Stage) {
  const { d, L, m, head, H } = g, mm = eyeSize(L.eye * H * d.proportions.eyes);
  if (d.extras.includes('eyebumps')) bumps(g, mm);
  else if (d.extras.includes('eyepatches')) patches(g, mm);
  else { const [round, angle] = besideMuzzle(g, mm); eyes(g, head, round, angle, mm); }
  muzzle(g);
  if (d.extras.includes('whiskers')) whiskers(g);
  if (d.extras.includes('cheeks')) cheeks(g);
  if (d.extras.includes('horns')) horns(g);
  if (d.extras.includes('tusks')) tusks(g);
}

/** Eyes on small balls on top of the head. */
function bumps(g: Stage, mm: number) {
  const { m, head, L, hw } = g, r = 0.17 * hw, def = m.def('Eye bump', atLeast(4, solidCounts(eggDown(r, 2 * r, 0.8 * r), m.params)), 'main', { before: ['A bump for an eye, from its top down.', FIRM] });
  const names = both(m, 'eye bump', def), round = m.slope(head, Math.max(48, L.eyeUp)), out = Math.max(40, L.eyeOut), [l, q] = m.pair(head, round, out * RAD), s = m.site('', def, 1, Math.min(def.rounds.length, 4), { down: true });
  const over = m.open(names[0], def, head, round, l, { ways: ['up'], turn: at(s.spot, 'front') });
  explain(m, `Eye bumps: sew them to Rnds ${over.from} to ${over.to} on top of the head, ${m.apart(head, round, out * RAD, m.radius(def))} stitches apart at the front.`);
  m.open(names[1], def, head, round, q, { ways: ['up'], turn: at(s.spot, 'front') });
  const er = Math.max(2, Math.min(def.rounds.length - 1, m.slope(s, 22)));
  names.forEach((n, k) => m.say(`eye on ${n}: ${howEyes(g, mm)}at ${m.spotOn(s, er, m.mid(s, er))}.`, ...(k ? [] : [g.d.eyes === 'stitched' ? `Eyes: embroider a dot of about ${mm} mm on the front of each bump, at Rnd ${er}.` : `Eyes: one ${mm} mm safety eye in the front of each bump, at Rnd ${er}. Put it in before you stuff the bump.`])));
}

/** Eyes in round patches of the light colour. */
function patches(g: Stage, mm: number) {
  const { m, d, head, L, hw } = g, r = (d.species === 'penguin' ? 0.185 : 0.17) * hw, counts = discCounts(r, m.params), def = m.def('Eye patch', counts, 'light', { flat: true, before: ['A patch round an eye. Do not stuff it.'] });
  const names = both(m, 'eye patch', def), round = m.slope(head, L.eyeUp), [l, q] = m.pair(head, round, L.eyeOut * RAD);
  m.say(`sew ${names[0]} to ${head.name}: laid flat, ${m.centred(head, round, l)}.`, `Eye patches: lay them on the front, their middles at Rnd ${round}, and sew round their edges.`);
  m.say(`sew ${names[1]} to ${head.name}: laid flat, ${m.centred(head, round, q)}.`);
  names.forEach((n, k) => m.say(`eye on ${n}: ${howEyes(g, mm)}in the ring.`, ...(k ? [] : [g.d.eyes === 'stitched' ? `Eyes: embroider a dot of about ${mm} mm in the middle of each patch.` : `Eyes: one ${mm} mm safety eye through the middle ring of each patch and through the fabric below it. Put them in, with the patches, before you stuff the ${head.name.toLowerCase()}.`])));
  if (d.eyes !== 'stitched') early(head.def, round + 3, `The eyes go in now, before any stuffing. Work the two eye patches first. Lay them on opposite the start of the rounds, their middles at Rnd ${round} and ${m.apart(head, round, L.eyeOut * RAD, 0) + 1} stitches from each other, push a ${mm} mm safety eye through the middle of each and through the fabric, and close it on the inside.`);
}

/** … with even rounds added at its open end */
const atLeast = (n: number, counts: number[]) => [...counts, ...Array(Math.max(0, n - counts.length)).fill(counts[counts.length - 1])];
const noseKey = (g: Stage) => (['bunny', 'cat', 'mouse'].includes(g.d.species) ? 'D' : 'K');

function muzzle(g: Stage) {
  const { d, L, m, head, hw } = g, w = L.muzzleW * hw * d.proportions.muzzle, deep = L.muzzleDeep * w, round = m.slope(head, L.muzzleUp), mid = m.mid(head, round);
  const front = (name: string, def: Def, spot: string, ways?: Ways) => { const o = m.open(name, def, head, round, mid, { ways, ...(spot ? { turn: spot } : {}) }); return `over Rnds ${o.from} to ${o.to} of the ${head.name.toLowerCase()}, in the middle of the front`; };
  switch (d.muzzle) {
    case 'none': {
      if (d.extras.includes('eyebumps') || d.posture === 'low' || d.posture === 'arms') { smile(g, head, d.extras.includes('eyebumps') ? 4 : d.species === 'whale' ? L.eyeUp - 17 : L.eyeUp - 12, d.extras.includes('eyebumps') ? 34 : d.species === 'whale' ? 24 : 11); return; }
      const down = head.down ? 1 : -1, r = m.slope(head, L.eyeUp - 13), mid = (k: number) => m.spotOn(head, r + k * down, m.mid(head, r + k * down)), [l, q] = m.pair(head, r, 7 * RAD), [a, b] = m.pair(head, r + 2 * down, 12 * RAD);
      m.say(`nose on ${head.name}: in K, filled, from st ${l} of Rnd ${r} to st ${q} of Rnd ${r} to ${mid(1)}.`, 'Nose: satin stitch, a small triangle with its point down.');
      m.say(`mouth on ${head.name}: in K, from ${mid(1)} to ${mid(3)} and from st ${a} of Rnd ${r + 2 * down} to ${mid(3)} to st ${b} of Rnd ${r + 2 * down}.`, 'Mouth: one straight stitch down from the nose, then a line up to either side.');
      return;
    }
    case 'round': case 'pointed': {
      const pointed = d.muzzle === 'pointed', counts = atLeast(4, solidCounts(pointed ? horn(w / 2, deep, 0.78) : dome(w / 2, deep), m.params)), role: Role = d.species === 'mouse' || d.species === 'dragon' ? 'main' : 'light';
      const def = m.def('Muzzle', counts, role, { before: ['The muzzle, from its middle out.', `${LIGHT} Leave a long end for sewing.`] });
      m.make('Muzzle', def);
      const s = m.site('Muzzle', def, -1, Math.min(counts.length, 3)), where = front('Muzzle', def, at(s.spot, 'top'));
      explain(m, `Muzzle: pin its open edge ${where}, with the start of its rounds at the bottom. Sew it on all round, and stuff it before you close the last gap.`);
      if (d.species === 'dragon') nostrils(g, s, 'Muzzle', 3, 30); else noseAndMouth(g, s, pointed);
      return;
    }
    case 'snout': {
      const flat = discCounts(w / 2 / 1.02, m.params), n = Math.max(2, Math.round(deep / m.h)), counts = [...flat, ...Array(n).fill(flat[flat.length - 1])];
      const def = m.def('Snout', counts, 'accent', { before: ['The snout: a flat circle, then straight up.', 'Stuff it lightly, so that the front stays flat.'] });
      m.make('Snout', def);
      const s = m.site('Snout', def, -1, Math.min(counts.length, 3)), where = front('Snout', def, at(s.spot, 'top'));
      explain(m, `Snout: sew its open edge ${where}, with the start of its rounds at the bottom.`);
      nostrils(g, s, 'Snout', Math.max(2, flat.length - 2), 66);
      return;
    }
    case 'beak': {
      const def = m.def('Beak', solidCounts(horn(w / 2, deep, 0.7), m.params), 'accent', { before: ['The beak, from its point.', LIGHT] });
      m.make('Beak', def);
      explain((front('Beak', def, ''), m), `Beak: sew its open edge to the ${head.name.toLowerCase()}, in the middle of the front, just below the eyes.`);
      return;
    }
    case 'bill': {
      const wide = w, def = m.def('Bill', flatCounts(deep, (t) => wide * Math.min(1, 1.25 * Math.sin(Math.min(1, t / 0.5) * 0.5 * Math.PI)) * (t > 0.6 ? 1 - 0.18 * (t - 0.6) : 1), m.params), 'accent', { flat: true, before: ['The bill, from its front edge in.', 'Do not stuff. Press it flat, with the start of the rounds in the middle of its lower side.'] });
      m.make('Bill', def);
      const span = spanOf(m, head, def), n = head.def.rings[round - 1].count, c = mid - span / 2, a = moved(Math.round(c), 0, n), b = moved(Math.round(c) + span, 0, n), o: [number, number] = head.sense > 0 ? [b, a] : [a, b];
      m.flat('Bill', head, [round, o[0]], [round, o[1]], { ways: ['forwards'] }, `Bill: sew its edge shut along Rnd ${round} of the ${head.name.toLowerCase()}, over ${span} stitches in the middle of the front, just below the eyes.`);
      return;
    }
    case 'trunk': {
      const long = deep, def = m.def('Trunk', solidCounts([{ r: 0, z: 0 }, { r: 0.44 * w * 0.8, z: 0.02 * long }, { r: 0.5 * w * 0.8, z: 0.12 * long }, { r: 0.44 * w, z: 0.6 * long }, { r: 0.5 * w, z: long }], m.params), 'main', { before: ['The trunk, from its tip up.', 'Stuff the half next to the head, and leave the tip nearly empty so that it bends.'] });
      m.make('Trunk', def);
      explain((front('Trunk', def, '', ['down']), m), `Trunk: sew its open edge to Rnds of the head in the middle of the front, between and below the eyes. It hangs down.`);
      const o = m.over(head, round, m.radius(def));
      explain(m, `Trunk: sew its open edge over Rnds ${o[0]} to ${o[1]} of the head, in the middle of the front, between and below the eyes. It hangs down.`);
    }
  }
}

/** Nose and mouth on a muzzle worked from its middle out: angles run from its top. */
function noseAndMouth(g: Stage, s: Site, pointed: boolean) {
  const { m } = g, n = s.def.rounds.length, r = Math.min(n - 1, pointed ? 2 : m.at(s, 3).r > 0.62 * m.at(s, n).r ? 2 : 3), [l, q] = m.pair(s, r, (r < 3 ? 62 : 44) * RAD), low = `st ${whole(m, s, 1, Math.PI)} of Rnd 1`;
  m.say(`nose on ${s.name}: in ${noseKey(g)}, filled, from st ${l} of Rnd ${r} to st ${q} of Rnd ${r} to ${low}.`, 'Nose: satin stitch over the middle of the muzzle, a triangle with its point down.');
  if (pointed) return;
  const a = Math.min(n - 1, 3), b = Math.min(n, a + 1), down = `st ${whole(m, s, a, Math.PI)} of Rnd ${a}`, [x, y] = m.pair(s, b, 122 * RAD);
  m.say(`mouth on ${s.name}: in K, from ${low} to ${down} and from st ${x} of Rnd ${b} to ${down} to st ${y} of Rnd ${b}.`, 'Mouth: one straight stitch down from the nose, then a line to either side.');
}
function nostrils(g: Stage, s: Site, name: string, round: number, angle: number) {
  // two short upright lines: from a little above to a little below the level of the middle
  const { m } = g, r = Math.max(2, Math.min(round, s.def.rounds.length - 1)), a = m.pair(s, r, angle * RAD), b = m.pair(s, r, (angle + 48) * RAD);
  m.say(`nostrils on ${name}: in K, from st ${a[0]} of Rnd ${r} to st ${b[0]} of Rnd ${r} and from st ${a[1]} of Rnd ${r} to st ${b[1]} of Rnd ${r}.`, 'Nostrils: one short upright stitch on either side, worked three times over.');
}
/** A curved mouth on the head itself: its middle lies at `up` degrees, its ends `out` degrees to the side. */
function smile(g: Stage, s: Site, up: number, out: number) {
  const { m } = g, r = m.slope(s, up), step = s.down ? 1 : -1, wide = out > 20, st = (round: number, share: number) => m.pair(s, round, share * out * RAD);
  const e = st(r - step * (wide ? 2 : 1), 1), h = st(r - step, 0.72), low = st(r, wide ? 0.32 : 0.42), spot = (n: number, round: number) => `st ${n} of Rnd ${round}`, ends = r - step * (wide ? 2 : 1);
  const pts = [spot(e[0], ends), ...(wide ? [spot(h[0], r - step)] : []), spot(low[0], r), spot(low[1], r), ...(wide ? [spot(h[1], r - step)] : []), spot(e[1], ends)];
  m.say(`mouth on ${s.name}: in K, from ${pts.join(' to ')}.`, 'Mouth: backstitch in a curve.');
}
function whiskers(g: Stage) {
  const { m, head } = g, lines: string[] = [], a = m.slope(head, -9), b = m.slope(head, -19);
  for (const side of [0, 1] as const) for (const [r, to] of [[a, a - 1], [b, b]] as const) lines.push(`from st ${m.pair(head, r, 33 * RAD)[side]} of Rnd ${r} to st ${m.pair(head, to, 58 * RAD)[side]} of Rnd ${to}`);
  m.say(`whiskers on ${head.name}: in K, ${lines.join(' and ')}.`, 'Whiskers: two long straight stitches on either side of the muzzle.');
}
function cheeks(g: Stage) {
  const { m, head, L, hw, d } = g, def = m.def('Cheek', discCounts(Math.max(1.6 * m.h, 0.07 * hw), m.params), 'blush', { flat: true, before: ['A cheek. Do not stuff it.'] }), names = both(m, 'cheek', def);
  const round = m.slope(head, d.extras.includes('eyebumps') ? 2 : L.eyeUp - (d.muzzle === 'none' ? 14 : 18)), deg = d.extras.includes('eyebumps') ? 52 : L.eyeOut + 15, [l, q] = m.pair(head, round, deg * RAD);
  m.say(`sew ${names[0]} to ${head.name}: laid flat, ${m.centred(head, round, l)}.`, `Cheeks: lay them on the ${head.name.toLowerCase()} at Rnd ${round}, a little below and outside the eyes, and sew round their edges.`);
  m.say(`sew ${names[1]} to ${head.name}: laid flat, ${m.centred(head, round, q)}.`);
}
function horns(g: Stage) {
  // beside ears the horns stay slim, however large the ears are
  const { m, head, L, hw } = g, r = (Math.min(0.22, L.earW) * hw) / 2, def = m.def('Horn', solidCounts(horn(r, Math.min(0.36, L.earL) * hw), m.params), g.d.extras.includes('wool') ? 'dark' : 'light', { before: ['A horn, from its point.', FIRM] }), names = both(m, 'horn', def);
  const alone = g.d.ears === 'none', round = m.slope(head, alone ? 52 : 50), deg = alone ? 74 : 40, [l, q] = m.pair(head, round, deg * RAD), over = m.open(names[0], def, head, round, l, { ways: ['up'] });
  explain(m, `Horns: sew them to Rnds ${over.from} to ${over.to} on top of the head, ${m.apart(head, round, deg * RAD, m.radius(def))} stitches apart at the front.`);
  m.open(names[1], def, head, round, q, { ways: ['up'] });
}
function tusks(g: Stage) {
  const { m, head, L, hw } = g, r = 0.05 * hw, def = m.def('Tusk', solidCounts(horn(r, 0.33 * hw), m.params, { ring: 5 }), 'light', { before: ['A tusk, from its point.', LIGHT] }), names = both(m, 'tusk', def);
  const round = m.slope(head, -22), beside = same(Math.asin(Math.min(0.8, L.muzzleW * g.d.proportions.muzzle)) / RAD) + 11, deg = Math.max(27, g.d.muzzle === 'trunk' ? beside : 0), [l, q] = m.pair(head, round, deg * RAD), over = m.open(names[0], def, head, round, l, { ways: ['forwards'] });
  explain(m, `Tusks: sew them to Rnds ${over.from} to ${over.to} of the head, one on either side of the trunk.`);
  m.open(names[1], def, head, round, q, { ways: ['forwards'] });
}

/* ------------------------------------------------------------------ ears */

export function ears(g: Stage) {
  const { d, L, m, head, hw } = g;
  if (d.ears === 'none') return;
  const P = m.params, k = d.proportions.ears, long = L.earL * hw * k, wide = Math.min(L.earW * hw * k, 0.92 * m.tall(head));
  const make = (counts: number[], role: Parameters<typeof m.def>[2], what: string) => { const def = m.def('Ear', counts, role, { flat: true, before: [what, FLAT] }), [l, r] = both(m, 'ear', def); return { def, l, r, edge: (def.rings[counts.length - 1].count / 2) * m.w }; };
  if (d.ears === 'floppy') {
    const e = make(flatCounts(long, (t) => wide * (t < 0.35 ? Math.sin((t / 0.35) * 0.5 * Math.PI) ** 0.6 : 1 - 0.42 * ((t - 0.35) / 0.65)), P), d.species === 'dog' || d.extras.includes('wool') ? 'dark' : 'main', 'An ear, from its rounded tip up.');
    const r = m.slope(head, L.earUp), span = spanOf(m, head, e.def), a = along(m, head, r, (d.extras.includes('eyebumps') || d.extras.includes('horns') ? 108 : 88) * RAD, span);
    m.flat(e.l, head, [r, a.left[0]], [r, a.left[1]], { ways: ['down'] }, `Ears: sew the edge of each ear shut along Rnd ${r} of the head, over ${span} stitches at the side, so that it hangs down. ${a.apart} stitches lie between the ears at the front.`);
    m.flat(e.r, head, [r, a.right[0]], [r, a.right[1]], { ways: ['down'] });
    return;
  }
  let e: ReturnType<typeof make>, cupped = true, deg = L.earUp, ways: Ways | undefined, angle = 92;
  switch (d.ears) {
    case 'round': e = make(flatCounts(long, discWidth(wide, long), P), 'main', 'An ear, from its top edge down.'); break;
    case 'pointed': e = make(pointCounts(long, wide, P), d.species === 'fox' ? (i, n) => (i < n * 0.4 ? 'dark' : 'main') : 'main', 'An ear, from its point down.'); ways = d.species === 'pig' ? ['forwards', 'up'] : ['up']; break;
    case 'long': e = make(flatCounts(long, (t) => wide * (t < 0.55 ? 0.2 + 0.8 * Math.sin((t / 0.55) * 0.5 * Math.PI) ** 0.8 : 1 - 0.35 * ((t - 0.55) / 0.45) ** 1.3), P), 'main', 'An ear, from its tip down.'); ways = ['up']; angle = 96; break;
    case 'big': e = make(flatCounts(long, discWidth(wide, long * 1.05), P), 'main', 'An ear, from its outer edge in.'); cupped = false; angle = 98; break;
    default: e = make(flatCounts(long, (t) => wide * Math.sin(Math.PI * (0.06 + 0.86 * t)) ** 0.7, P), d.extras.includes('wool') ? 'dark' : 'main', 'An ear, from its tip in.'); ways = ['out']; angle = 88;
  }
  const { a, b, left, right } = m.across(head, deg, angle * RAD, e.edge * (cupped ? 0.88 : 1)), [lo, hi] = a < b ? [a, b] : [b, a];
  m.flat(e.l, head, [a, left[0]], [b, left[1]], { cupped, ways }, `Ears: sew the edge of each ear shut over Rnds ${lo} to ${hi} ${m.slopeOf(head, a) > 72 ? 'on top' : 'at the side'} of the head, its upper end at Rnd ${a}${cupped ? ', in a slight curve so that the ear cups to the front' : ''}. The upper ends are about ${(2 * m.at(head, a).r / 10).toFixed(1)} cm apart, straight across. Pin both and look from the front before you sew.`);
  m.flat(e.r, head, [a, right[0]], [b, right[1]], { cupped, ways });
  if (d.extras.includes('innerears')) {
    // on the front layer, across from the start of the rounds; no larger than the ear is there, and in a pointed ear where that is widest
    const { rings } = e.def, n = rings.length, up = rings.map((_, i) => rings.slice(1, i + 1).reduce((t, q) => t + q.h, 0));
    const room = (c: number) => Math.min(up[n - 1] - up[c], ...rings.map((q, i) => Math.sqrt((q.count * q.w / 4) ** 2 + (up[i] - up[c]) ** 2)));
    const usual = Math.min(n - 1, Math.max(2, Math.round(n * 0.52))), at = d.ears === 'pointed' ? rings.reduce((b, _, c) => (room(c) > room(b) + 1e-6 ? c : b), 1) : usual - 1, round = at + 1;
    const r = Math.min(0.29 * Math.min(wide, 1.3 * long), 0.8 * room(at)), def = m.def('Inner ear', discCounts(r, P), 'light', { flat: true, before: ['The inside of an ear. Do not stuff it.'] }), names = both(m, 'inner ear', def);
    ([[names[0], e.l], [names[1], e.r]] as const).forEach(([part, ear], i) => { const s: Placed = m.site(ear, e.def, 1, Math.max(2, Math.round(n * 0.6))); m.say(`sew ${part} to ${ear}: laid flat, ${m.centred(s, round, m.mid(s, round))}.`, ...(i ? [] : [`Inner ears: lay them on the front of the ears, their middles at Rnd ${round}, and sew round their edges. Do this before you sew the ears on.`])); });
  }
}
export { CLOSE };
