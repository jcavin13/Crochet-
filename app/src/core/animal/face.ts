/** The face and what stands on the head. */
import { discCounts, discWidth, dome, eggDown, flatCounts, horn, pointCounts, solidCounts } from './shape';
import type { Def, Site } from './maker';
import { along, at, both, CLOSE, explain, FIRM, FLAT, LIGHT, moved, RAD, spanOf, whole, type Placed, type Stage, type Ways } from './stage';
import { nearest, noRoom, Room, steps, upTo, type Thing } from './room';
import { same } from '../sim/detmath';
import { kindOf, plainFace } from './looks';
import { spout } from './limbs';
import type { Extra, Role } from './types';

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
/** A word before a round, for what has to be done while the piece is still open. */
function early(def: Def, round: number, text: string) { const at = Math.min(def.rounds.length, round); ((def.notes ??= {})[at] ??= []).unshift(text); }

interface Face extends Stage {
  /** what lies on the head already */
  room: Room;
  /** the smile of a face with eyes on bumps: degrees above the middle, degrees out to either side */
  smile: readonly [up: number, out: number];
}
/** Free space asked for, in stitch widths (0.3 mm in DK): so much that nothing touches. */
const CLEAR = 0.06;
/** … beside a stuffed part that stands on its open edge, which is thicker above it */
const BULGE = 0.26;
/** … round a cheek, enough to be seen */
const ROUND_CHEEK = 0.6;

/** Everything on the head, each thing where there is room beside what is there already. */
export function face(on: Stage) {
  const g: Face = { ...on, room: new Room(on.m, on.head, on.hw), smile: [4, 34] }, { d, L, m, H } = g, mm = eyeSize(L.eye * H * d.proportions.eyes), has = (x: Extra) => d.extras.includes(x);
  // (the eyes are sewn in first, but they make room for the muzzle)
  // below eyes on bumps the smile lies lower where they come near, and is a narrow one where that is not enough
  if (has('eyebumps') && d.muzzle === 'none') g.smile = nearest([34, 18].flatMap((out, k) => upTo(-24, 4).map((low) => ({ way: 100 * k - low, make: () => [4 + low, out] as const }))), (smile) => Math.min(...middle({ ...g, smile }).flatMap((t) => bumpPair(g, 0).map((b) => g.room.between(t, b)))), CLEAR * m.w).got;
  g.room.put(...middle(g));
  if (has('eyebumps')) bumps(g, mm); else if (has('eyepatches')) patches(g, mm); else twoEyes(g, mm);
  muzzle(g);
  if (has('whiskers')) whiskers(g);
  ears(g);
  if (has('horns')) horns(g);
  if (has('tusks')) tusks(g);
  if (has('cheeks')) cheeks(g);
  // (a whale's is put on when its tail is there)
  if (d.cross && has('spout') && d.posture !== 'low') topSpout(g);
}
/** Water out of the top of any other head, where ears and horns leave it room. */
function topSpout(g: Face) {
  const { m, head, room } = g, it = room.disc('spout', room.at(head.down ? 1 : head.hi, Math.PI), 1.6 * m.w);
  if (room.free(it) < CLEAR * m.w) { g.m.notes.push({ by: 'extras', what: 'spout', why: 'The ears or horns leave no room for a water spout, so it is left out.' }); return; }
  spout({ ...g, body: head }, g.d.posture === 'arms' ? 0.8 : 0.46);
}
const leave = (g: Face, what: Extra, word: string, by: string[]) => { g.m.notes.push({ by: 'extras', what, why: noRoom(word, by) }); };

/** The animal's own place for its eyes, or the nearest one higher or further out where a large muzzle leaves them room. */
function twoEyes(g: Face, mm: number) {
  const { m, L, head, room } = g, dots = ([round, angle]: [number, number]): Thing[] => m.pair(head, round, angle, true).map((st) => ({ what: 'eyes', at: [room.st(round, st)], reach: mm / 2 }));
  const { got } = nearest(steps(upTo(36), upTo(30), (up, out): [number, number] => [m.slope(head, L.eyeUp + up), (L.eyeOut + out) * RAD], 0, 2), (t) => room.free(...dots(t)), CLEAR * m.w);
  room.put(...dots(got));
  eyes(g, head, got[0], got[1], mm);
}

/** Where two balls with the eyes stand, `more` degrees further out than they belong. */
function bumpPair(g: Face, more: number): Thing[] {
  const { m, head, L, hw, room } = g, round = m.slope(head, Math.max(48, L.eyeUp));
  return m.pair(head, round, (Math.max(40, L.eyeOut) + more) * RAD).map((st) => room.seam('eye bumps', room.st(round, st), 0.17 * hw));
}
/** Eyes on small balls on top of the head. */
function bumps(g: Face, mm: number) {
  const { m, head, L, hw, room } = g, r = 0.17 * hw, def = m.def('Eye bump', atLeast(4, solidCounts(eggDown(r, 2 * r, 0.8 * r), m.params)), 'main', { before: ['A bump for an eye, from its top down.', FIRM] });
  const names = both(m, 'eye bump', def), round = m.slope(head, Math.max(48, L.eyeUp)), { got: more } = nearest(upTo(30).map((x) => ({ way: x, make: () => x })), (x) => room.free(...bumpPair(g, x)), -0.6 * m.w), out = Math.max(40, L.eyeOut) + more, [l, q] = m.pair(head, round, out * RAD), s = m.site('', def, 1, Math.min(def.rounds.length, 4), { down: true });
  const over = m.open(names[0], def, head, round, l, { ways: ['up'], turn: at(s.spot, 'front') });
  explain(m, `Eye bumps: sew them to Rnds ${over.from} to ${over.to} on top of the head, ${m.apart(head, round, out * RAD, m.radius(def))} stitches apart at the front.`);
  m.open(names[1], def, head, round, q, { ways: ['up'], turn: at(s.spot, 'front') });
  room.put(...bumpPair(g, more));
  const er = Math.max(2, Math.min(def.rounds.length - 1, m.slope(s, 22)));
  names.forEach((n, k) => m.say(`eye on ${n}: ${howEyes(g, mm)}at ${m.spotOn(s, er, m.mid(s, er))}.`, ...(k ? [] : [g.d.eyes === 'stitched' ? `Eyes: embroider a dot of about ${mm} mm on the front of each bump, at Rnd ${er}.` : `Eyes: one ${mm} mm safety eye in the front of each bump, at Rnd ${er}. Put it in before you stuff the bump.`])));
}

/** Eyes in round patches of the light colour. */
function patches(g: Face, mm: number) {
  const { m, d, head, L, hw, room } = g, full = discCounts((d.posture === 'low' || d.posture === 'arms' ? 0.13 : 0.17) * hw, m.params).length, least = Math.min(full, Math.max(1, Math.ceil((mm / 2 + 1) / m.h)));
  // a round less is about as good as six degrees to one side
  const two = (n: number, round: number, angle: number): Thing[] => m.pair(head, round, angle).map((st) => room.disc('eye patches', room.st(round, st), n * m.h));
  const tries = Array.from({ length: full - least + 1 }, (_, k) => steps(upTo(33), upTo(33), (up, out) => ({ n: full - k, round: m.slope(head, L.eyeUp + up), angle: (L.eyeOut + out) * RAD }), 36 * k * k, 4)).flat();
  const { got: { n, round, angle }, free } = nearest(tries, (t) => room.free(...two(t.n, t.round, t.angle)), CLEAR * m.w);
  if (free < 0) { leave(g, 'eyepatches', 'eye patches', room.crowding(0, ...two(n, round, angle))); twoEyes(g, mm); return; }
  room.put(...two(n, round, angle));
  const def = m.def('Eye patch', discCounts(n * m.h, m.params), 'light', { flat: true, before: ['A patch round an eye. Do not stuff it.'] }), names = both(m, 'eye patch', def), [l, q] = m.pair(head, round, angle);
  m.say(`sew ${names[0]} to ${head.name}: laid flat, ${m.centred(head, round, l)}.`, `Eye patches: lay them on the front, their middles at Rnd ${round}, and sew round their edges.`);
  m.say(`sew ${names[1]} to ${head.name}: laid flat, ${m.centred(head, round, q)}.`);
  names.forEach((n, k) => m.say(`eye on ${n}: ${howEyes(g, mm)}in the ring.`, ...(k ? [] : [g.d.eyes === 'stitched' ? `Eyes: embroider a dot of about ${mm} mm in the middle of each patch.` : `Eyes: one ${mm} mm safety eye through the middle ring of each patch and through the fabric below it. Put them in, with the patches, before you stuff the ${head.name.toLowerCase()}.`])));
  if (d.eyes !== 'stitched') early(head.def, round + 3, `The eyes go in now, before any stuffing. Work the two eye patches first. Lay them on opposite the start of the rounds, their middles at Rnd ${round} and ${m.apart(head, round, angle, 0) + 1} stitches from each other, push a ${mm} mm safety eye through the middle of each and through the fabric, and close it on the inside.`);
}

/** … with even rounds added at its open end */
const atLeast = (n: number, counts: number[]) => [...counts, ...Array(Math.max(0, n - counts.length)).fill(counts[counts.length - 1])];
const noseKey = (g: Stage) => (['bunny', 'cat', 'mouse'].includes(kindOf(g.d, g.d.muzzle === 'none' ? 'head' : 'muzzle')) ? 'D' : 'K');

/** The rounds of what is in the middle of the face, from its front. */
function middleCounts(g: Stage): number[] {
  const { d, L, m, hw } = g, w = L.muzzleW * hw * d.proportions.muzzle, deep = L.muzzleDeep * w, P = m.params;
  switch (d.muzzle) {
    case 'none': return [];
    case 'round': return atLeast(4, solidCounts(dome(w / 2, deep), P));
    case 'pointed': return atLeast(4, solidCounts(horn(w / 2, deep, 0.78), P));
    case 'snout': { const flat = discCounts(w / 2 / 1.02, P); return [...flat, ...Array(Math.max(2, Math.round(deep / m.h))).fill(flat[flat.length - 1])]; }
    case 'beak': return solidCounts(horn(w / 2, deep, 0.7), P);
    case 'bill': return flatCounts(deep, (t) => w * Math.min(1, 1.25 * Math.sin(Math.min(1, t / 0.5) * 0.5 * Math.PI)) * (t > 0.6 ? 1 - 0.18 * (t - 0.6) : 1), P);
    case 'trunk': return solidCounts([{ r: 0, z: 0 }, { r: 0.44 * w * 0.8, z: 0.02 * deep }, { r: 0.5 * w * 0.8, z: 0.12 * deep }, { r: 0.44 * w, z: 0.6 * deep }, { r: 0.5 * w, z: deep }], P);
  }
}
type Dot = readonly [round: number, st: number];
/** Nose and mouth on the head itself. */
function ownFace(g: Face): { nose?: Dot[]; mouth: Dot[][] } {
  const { d, L, m, head } = g;
  if (d.extras.includes('eyebumps')) return { mouth: [smile(g, head, ...g.smile)] };
  if (plainFace(d)) return { mouth: [kindOf(d, 'head') === 'whale' ? smile(g, head, L.eyeUp - 17, 24) : smile(g, head, L.eyeUp - 12, 11)] };
  const down = head.down ? 1 : -1, r = m.slope(head, L.eyeUp - 13), mid = (k: number): Dot => [r + k * down, m.mid(head, r + k * down)], [l, q] = m.pair(head, r, 7 * RAD), [a, b] = m.pair(head, r + 2 * down, 12 * RAD);
  return { nose: [[r, l], [r, q], mid(1)], mouth: [[mid(1), mid(3)], [[r + 2 * down, a], mid(3), [r + 2 * down, b]]] };
}
/** The middle of the face as far as the rest has to leave room for it, before a word of it is written. */
function middle(g: Face): Thing[] {
  const { d, L, m, head, room } = g, round = m.slope(head, L.muzzleUp), mid = m.mid(head, round), counts = middleCounts(g), at = (l: Dot[]) => l.map(([r, st]) => room.st(r, st));
  if (d.muzzle === 'none') { const { nose, mouth } = ownFace(g); return [...(nose ? [room.line('nose', at([...nose, nose[0]]))] : []), room.line('mouth', ...mouth.map(at))]; }
  if (d.muzzle === 'bill') { const half = Math.max(1, Math.round((counts[counts.length - 1] * m.w) / 2 / (m.w * head.k))) / 2; return [{ ...room.line('bill', at([[round, mid - half], [round, mid], [round, mid + half]])), reach: 0.8 * m.w }]; }
  // (a trunk bends down where it is sewn on, and is thicker there for it)
  const bend = d.muzzle === 'trunk' ? 0.4 * m.w : 0;
  return [room.seam(d.muzzle === 'round' || d.muzzle === 'pointed' ? 'muzzle' : d.muzzle, room.st(round, mid), m.outline(d.muzzle, counts)[counts.length - 1].r + bend)];
}

function muzzle(g: Face) {
  const { d, L, m, head } = g, round = m.slope(head, L.muzzleUp), mid = m.mid(head, round), counts = middleCounts(g);
  const front = (name: string, def: Def, spot: string, ways?: Ways) => { const o = m.open(name, def, head, round, mid, { ways, ...(spot ? { turn: spot } : {}) }); return `over Rnds ${o.from} to ${o.to} of the ${head.name.toLowerCase()}, in the middle of the front`; };
  switch (d.muzzle) {
    case 'none': {
      const { nose, mouth } = ownFace(g), spot = ([r, st]: Dot) => m.spotOn(head, r, st);
      if (nose) m.say(`nose on ${head.name}: in K, filled, from ${nose.map(spot).join(' to ')}.`, 'Nose: satin stitch, a small triangle with its point down.');
      m.say(`mouth on ${head.name}: in K, from ${mouth.map((l) => l.map(spot).join(' to ')).join(' and from ')}.`, nose ? 'Mouth: one straight stitch down from the nose, then a line up to either side.' : 'Mouth: backstitch in a curve.');
      return;
    }
    case 'round': case 'pointed': {
      const pointed = d.muzzle === 'pointed', kind = kindOf(d, 'muzzle'), role: Role = kind === 'mouse' || kind === 'dragon' ? 'main' : 'light';
      const def = m.def('Muzzle', counts, role, { before: ['The muzzle, from its middle out.', `${LIGHT} Leave a long end for sewing.`] });
      m.make('Muzzle', def);
      const s = m.site('Muzzle', def, -1, Math.min(counts.length, 3)), where = front('Muzzle', def, at(s.spot, 'top'));
      explain(m, `Muzzle: pin its open edge ${where}, with the start of its rounds at the bottom. Sew it on all round, and stuff it before you close the last gap.`);
      if (kind === 'dragon') nostrils(g, s, 'Muzzle', 3, 30); else noseAndMouth(g, s, pointed);
      return;
    }
    case 'snout': {
      const flat = counts.findIndex((n, k) => n === counts[k + 1]) + 1, def = m.def('Snout', counts, 'accent', { before: ['The snout: a flat circle, then straight up.', 'Stuff it lightly, so that the front stays flat.'] });
      m.make('Snout', def);
      const s = m.site('Snout', def, -1, Math.min(counts.length, 3)), where = front('Snout', def, at(s.spot, 'top'));
      explain(m, `Snout: sew its open edge ${where}, with the start of its rounds at the bottom.`);
      nostrils(g, s, 'Snout', Math.max(2, flat - 2), 66);
      return;
    }
    case 'beak': {
      const def = m.def('Beak', counts, 'accent', { before: ['The beak, from its point.', LIGHT] });
      m.make('Beak', def);
      explain((front('Beak', def, ''), m), `Beak: sew its open edge to the ${head.name.toLowerCase()}, in the middle of the front, just below the eyes.`);
      return;
    }
    case 'bill': {
      const def = m.def('Bill', counts, 'accent', { flat: true, before: ['The bill, from its front edge in.', 'Do not stuff. Press it flat, with the start of the rounds in the middle of its lower side.'] });
      m.make('Bill', def);
      const span = spanOf(m, head, def), n = head.def.rings[round - 1].count, c = mid - span / 2, a = moved(Math.round(c), 0, n), b = moved(Math.round(c) + span, 0, n), o: [number, number] = head.sense > 0 ? [b, a] : [a, b];
      m.flat('Bill', head, [round, o[0]], [round, o[1]], { ways: ['forwards'] }, `Bill: sew its edge shut along Rnd ${round} of the ${head.name.toLowerCase()}, over ${span} stitches in the middle of the front, just below the eyes.`);
      return;
    }
    case 'trunk': {
      const def = m.def('Trunk', counts, 'main', { before: ['The trunk, from its tip up.', 'Stuff the half next to the head, and leave the tip nearly empty so that it bends.'] });
      m.make('Trunk', def);
      // (on a body close to the ground it would hang to the table)
      const low = !!d.cross && (d.posture === 'low' || d.posture === 'arms'), how = low ? 'It points straight out.' : 'It hangs down.';
      explain((front('Trunk', def, '', [low ? 'forwards' : 'down']), m), `Trunk: sew its open edge to Rnds of the head in the middle of the front, between and below the eyes. It hangs down.`);
      const o = m.over(head, round, m.radius(def));
      explain(m, `Trunk: sew its open edge over Rnds ${o[0]} to ${o[1]} of the head, in the middle of the front, between and below the eyes. ${how}`);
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
function smile(g: Stage, s: Site, up: number, out: number): Dot[] {
  const { m } = g, r = m.slope(s, up), step = s.down ? 1 : -1, wide = out > 20, st = (round: number, share: number) => m.pair(s, round, share * out * RAD), ends = r - step * (wide ? 2 : 1);
  const e = st(ends, 1), h = st(r - step, 0.72), low = st(r, wide ? 0.32 : 0.42);
  return [[ends, e[0]], ...(wide ? [[r - step, h[0]] as const] : []), [r, low[0]], [r, low[1]], ...(wide ? [[r - step, h[1]] as const] : []), [ends, e[1]]];
}
function whiskers(g: Face) {
  const { m, head, room } = g, rise = head.down ? -1 : 1, side = (k: 0 | 1, up: number, out: number, long: number): Dot[][] => {
    const a = m.slope(head, -9 + up), b = m.slope(head, -19 + up);
    return ([[a, a + rise], [b, b]] as const).map(([r, to]) => [[r, m.pair(head, r, (33 + out) * RAD)[k]], [to, m.pair(head, to, (33 + out + long) * RAD)[k]]] as const);
  };
  const tries = [25, 17].flatMap((long, k) => steps(upTo(-15), upTo(33), (up, out) => [side(0, up, out, long), side(1, up, out, long)], 64 * k)), lines = (t: Dot[][][]) => t.map((l) => room.line('whiskers', ...l.map((x) => x.map(([r, st]) => room.st(r, st)))));
  const { got, free } = nearest(tries, (t) => room.free(...lines(t)), 0.16 * m.w);
  if (free < 0) { leave(g, 'whiskers', 'whiskers', room.crowding(0, ...lines(got))); return; }
  room.put(...lines(got));
  m.say(`whiskers on ${head.name}: in K, ${got.flat().map(([a, b]) => `from st ${a[1]} of Rnd ${a[0]} to st ${b[1]} of Rnd ${b[0]}`).join(' and ')}.`, `Whiskers: two long straight stitches on either side of the ${g.d.muzzle === 'none' ? 'nose' : 'muzzle'}.`);
}
function cheeks(g: Face) {
  const { m, head, L, hw, d, room } = g, full = Math.max(hw < 18 * m.h ? 1 : 2, Math.round((0.07 * hw) / m.h)), bumps = d.extras.includes('eyebumps'), up0 = bumps ? 2 : L.eyeUp - (d.muzzle === 'none' ? 14 : 18), out0 = bumps ? 52 : L.eyeOut + 15, low = d.posture === 'arms' ? -32 : -42;
  // a round less is about as good as ten degrees to one side
  const two = (t: { n: number; round: number; angle: number }): Thing[] => m.pair(head, t.round, t.angle).map((st) => room.disc('cheeks', room.st(t.round, st), t.n * m.h));
  const tries = Array.from({ length: full }, (_, k) => steps(upTo(-24).filter((up) => !up || up0 + up >= low), [...upTo(27), -3, -6], (up, out) => ({ n: full - k, round: m.slope(head, up0 + up), angle: Math.min(75, out0 + out) * RAD }), 100 * k * k)).flat();
  const { got, free } = nearest(tries, (t) => room.free(...two(t)), ROUND_CHEEK * m.w);
  if (free < 0.1 * m.w) { leave(g, 'cheeks', 'cheeks', room.crowding(0.1 * m.w, ...two(got))); return; }
  room.put(...two(got));
  const { n, round, angle } = got, def = m.def('Cheek', discCounts(n * m.h, m.params), 'blush', { flat: true, before: ['A cheek. Do not stuff it.'] }), names = both(m, 'cheek', def), [l, q] = m.pair(head, round, angle);
  m.say(`sew ${names[0]} to ${head.name}: laid flat, ${m.centred(head, round, l)}.`, `Cheeks: lay them on the ${head.name.toLowerCase()} at Rnd ${round}, a little below and outside the eyes, and sew round their edges.`);
  m.say(`sew ${names[1]} to ${head.name}: laid flat, ${m.centred(head, round, q)}.`);
}
function horns(g: Face) {
  // beside ears the horns stay slim, however large the ears are
  const { m, head, L, hw, room } = g, r = (Math.min(0.22, L.earW) * hw) / 2, counts = solidCounts(horn(r, Math.min(0.36, L.earL) * hw), m.params), rim = m.outline('Horn', counts)[counts.length - 1].r, alone = g.d.ears === 'none';
  const two = (t: { round: number; deg: number }): Thing[] => m.pair(head, t.round, t.deg * RAD).map((st) => room.seam('horns', room.st(t.round, st), rim));
  const { got, free } = nearest(steps([...upTo(18), -4, -8], [...upTo(24), ...upTo(-24).slice(1)], (up, out) => ({ round: m.slope(head, (alone ? 52 : 50) + up), deg: (alone ? 74 : 40) + out })), (t) => room.free(...two(t)), BULGE * m.w);
  if (free < CLEAR * m.w) { leave(g, 'horns', 'horns', room.crowding(CLEAR * m.w, ...two(got))); return; }
  room.put(...two(got));
  const { round, deg } = got, def = m.def('Horn', counts, g.d.extras.includes('wool') ? 'dark' : 'light', { before: ['A horn, from its point.', FIRM] }), names = both(m, 'horn', def), [l, q] = m.pair(head, round, deg * RAD), over = m.open(names[0], def, head, round, l, { ways: ['up'] });
  explain(m, `Horns: sew them to Rnds ${over.from} to ${over.to} on top of the head, ${m.apart(head, round, deg * RAD, m.radius(def))} stitches apart at the front.`);
  m.open(names[1], def, head, round, q, { ways: ['up'] });
}
function tusks(g: Face) {
  const { m, head, L, hw, room } = g, counts = solidCounts(horn(0.05 * hw, 0.33 * hw), m.params, { ring: 5 }), rim = m.outline('Tusk', counts)[counts.length - 1].r, round = m.slope(head, -22), beside = same(Math.asin(Math.min(0.8, L.muzzleW * g.d.proportions.muzzle)) / RAD) + 11;
  const two = (deg: number): Thing[] => m.pair(head, round, deg * RAD).map((st) => room.seam('tusks', room.st(round, st), rim));
  const { got: deg, free } = nearest(upTo(30, 2).map((more) => ({ way: more, make: () => Math.max(27, beside) + more })), (t) => room.free(...two(t)), BULGE * m.w);
  if (free < CLEAR * m.w) { leave(g, 'tusks', 'tusks', room.crowding(CLEAR * m.w, ...two(deg))); return; }
  room.put(...two(deg));
  const def = m.def('Tusk', counts, 'light', { before: ['A tusk, from its point.', LIGHT] }), names = both(m, 'tusk', def), [l, q] = m.pair(head, round, deg * RAD), over = m.open(names[0], def, head, round, l, { ways: ['forwards'] });
  explain(m, `Tusks: sew them to Rnds ${over.from} to ${over.to} of the head, one on either side of the trunk.`);
  m.open(names[1], def, head, round, q, { ways: ['forwards'] });
}

/* ------------------------------------------------------------------ ears */

/** The edges of two ears that stand on the head, bowed to the front by `bow` mm in their middle. */
function standing(g: Face, t: { a: number; b: number; left: [number, number]; right: [number, number] }, bow: number): Thing[] {
  const { m, head, room } = g;
  return [t.left, t.right].map((ends) => {
    const u = m.angleOf(head, t.a, ends[0]), v = m.angleOf(head, t.b, ends[1]), n = Math.abs(t.b - t.a), at = Array.from({ length: n + 1 }, (_, k) => { const q = k / n, round = t.a + Math.sign(t.b - t.a) * k, x = u + q * (v - u); return room.at(round, x - (Math.sign(x) * 4 * q * (1 - q) * bow) / Math.max(m.w, m.at(head, round).r)); });
    return { what: 'ears', at, reach: 0.8 * m.w };
  });
}
/** Two ears that hang down from round r: along the head to where it is widest, straight down from there. */
function hanging(g: Face, def: Def, r: number, t: { left: [number, number]; right: [number, number] }): Thing[] {
  const { m, head } = g, rings = def.rings, z0 = m.at(head, r).z, down = head.down ? 1 : -1;
  return [t.left, t.right].map((ends) => {
    const mid = (m.angleOf(head, r, ends[0]) + m.angleOf(head, r, ends[1])) / 2, at: [number, number, number][] = [];
    let wide = m.at(head, r).r;
    for (let k = rings.length - 1, z = z0; k >= 0; z += down * rings[k].h, k--) {
      for (let q = head.lo; q <= head.hi; q++) if (Math.abs(m.at(head, q).z - z) < m.h) wide = Math.max(wide, m.at(head, q).r);
      const half = (rings[k].count * rings[k].w) / 4;
      for (const x of [-1, -0.5, 0, 0.5, 1]) { const angle = mid + (x * half) / wide; at.push([z, wide * Math.cos(angle), wide * Math.sin(angle)]); }
    }
    return { what: 'ears', at, reach: 0.8 * m.w };
  });
}

function ears(g: Face) {
  const { d, L, m, head, hw, room } = g;
  if (d.ears === 'none') return;
  const P = m.params, k = d.proportions.ears, long = L.earL * hw * k, wide = Math.min(L.earW * hw * k, 0.92 * m.tall(head));
  const make = (counts: number[], role: Parameters<typeof m.def>[2], what: string) => { const def = m.def('Ear', counts, role, { flat: true, before: [what, FLAT] }), [l, r] = both(m, 'ear', def); return { def, l, r, edge: (def.rings[counts.length - 1].count / 2) * m.w }; };
  if (d.ears === 'floppy') {
    const e = make(flatCounts(long, (t) => wide * (t < 0.35 ? Math.sin((t / 0.35) * 0.5 * Math.PI) ** 0.6 : 1 - 0.42 * ((t - 0.35) / 0.65)), P), kindOf(d, 'ears') === 'dog' || d.extras.includes('wool') ? 'dark' : 'main', 'An ear, from its rounded tip up.');
    const r = m.slope(head, L.earUp), span = spanOf(m, head, e.def), own = d.extras.includes('eyebumps') || d.extras.includes('horns') ? 108 : 88;
    const { got: a } = nearest(upTo(28, 4).map((more) => ({ way: more, make: () => along(m, head, r, (own + more) * RAD, span) })), (t) => room.free(...hanging(g, e.def, r, t)), CLEAR * m.w);
    room.put(...hanging(g, e.def, r, a));
    m.flat(e.l, head, [r, a.left[0]], [r, a.left[1]], { ways: ['down'] }, `Ears: sew the edge of each ear shut along Rnd ${r} of the head, over ${span} stitches at the side, so that it hangs down. ${a.apart} stitches lie between the ears at the front.`);
    m.flat(e.r, head, [r, a.right[0]], [r, a.right[1]], { ways: ['down'] });
    return;
  }
  let e: ReturnType<typeof make>, cupped = true, deg = L.earUp, ways: Ways | undefined, angle = 92;
  switch (d.ears) {
    case 'round': e = make(flatCounts(long, discWidth(wide, long), P), 'main', 'An ear, from its top edge down.'); break;
    case 'pointed': e = make(pointCounts(long, wide, P), kindOf(d, 'ears') === 'fox' ? (i, n) => (i < n * 0.4 ? 'dark' : 'main') : 'main', 'An ear, from its point down.'); ways = kindOf(d, 'ears') === 'pig' ? ['forwards', 'up'] : ['up']; break;
    case 'long': e = make(flatCounts(long, (t) => wide * (t < 0.55 ? 0.2 + 0.8 * Math.sin((t / 0.55) * 0.5 * Math.PI) ** 0.8 : 1 - 0.35 * ((t - 0.55) / 0.45) ** 1.3), P), 'main', 'An ear, from its tip down.'); ways = ['up']; angle = 96; break;
    case 'big': e = make(flatCounts(long, discWidth(wide, long * 1.05), P), 'main', 'An ear, from its outer edge in.'); cupped = false; angle = 98; break;
    default: e = make(flatCounts(long, (t) => wide * Math.sin(Math.PI * (0.06 + 0.86 * t)) ** 0.7, P), d.extras.includes('wool') ? 'dark' : 'main', 'An ear, from its tip in.'); ways = ['out']; angle = 88;
  }
  const tries = steps(upTo(d.cross ? -42 : -18, 6), upTo(24, 6), (up, out) => m.across(head, deg + up, (angle + out) * RAD, e.edge * (cupped ? 0.88 : 1)));
  // (nor is there room where the edge would have to be stretched or gathered)
  const { got: on } = nearest(tries, (t) => (t.off > Math.max(m.w, 0.12 * e.edge) ? -100 - t.off : room.free(...standing(g, t, cupped ? 0.21 * e.edge : 0))), CLEAR * m.w), { a, b, left, right } = on, [lo, hi] = a < b ? [a, b] : [b, a];
  room.put(...standing(g, on, cupped ? 0.21 * e.edge : 0));
  m.flat(e.l, head, [a, left[0]], [b, left[1]], { cupped, ways }, `Ears: sew the edge of each ear shut over Rnds ${lo} to ${hi} ${m.slopeOf(head, a) > 72 ? 'on top' : 'at the side'} of the head, its upper end at Rnd ${a}${cupped ? ', in a slight curve so that the ear cups to the front' : ''}. The upper ends are about ${(2 * m.at(head, a).r / 10).toFixed(1)} cm apart, straight across. Pin both and look from the front before you sew.`);
  m.flat(e.r, head, [a, right[0]], [b, right[1]], { cupped, ways });
  if (d.extras.includes('innerears')) {
    // on the front layer, across from the start of the rounds; no larger than the ear is there, and in a pointed ear where that is widest
    const { rings } = e.def, n = rings.length, up = rings.map((_, i) => rings.slice(1, i + 1).reduce((t, q) => t + q.h, 0));
    const room = (c: number) => Math.min(up[n - 1] - up[c], ...rings.map((q, i) => Math.sqrt((q.count * q.w / 4) ** 2 + (up[i] - up[c]) ** 2)));
    const usual = Math.min(n - 1, Math.max(2, Math.round(n * 0.52))), at = d.ears === 'pointed' ? rings.reduce((b, _, c) => (room(c) > room(b) + 1e-6 ? c : b), 1) : usual - 1, round = at + 1;
    const r = Math.min(0.29 * Math.min(wide, 1.3 * long), 0.8 * room(at)), def = m.def('Inner ear', discCounts(r, P), 'light', { flat: true, before: ['The inside of an ear. Do not stuff it.'] }), names = both(m, 'inner ear', def);
    ([[names[0], e.l], [names[1], e.r]] as const).forEach(([part, ear], i) => { const s = m.layer(ear, e.def); m.say(`sew ${part} to ${ear}: laid flat, ${m.centred(s, round, m.mid(s, round))}.`, ...(i ? [] : [`Inner ears: lay them on the front of the ears, their middles at Rnd ${round}, and sew round their edges. Do this before you sew the ears on.`])); });
  }
}
export { CLOSE };
