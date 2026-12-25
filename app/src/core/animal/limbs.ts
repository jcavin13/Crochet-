/** Arms, legs, tail, wings: what is sewn to the body. */
import { discCounts, dome, eggDown, flatCounts, horn, limb, pointCounts, solidCounts } from './shape';
import type { Def, Maker, Site } from './maker';
import { along, at, back, backStitch, both, explain, FIRM, FLAT, LIGHT, RAD, spanOf, whole, type Stage, type Ways } from './stage';
import { kindOf } from './looks';
import type { Role } from './types';

/** Paws of another colour. */
const pawed = (g: Stage, share: number, part: 'arms' | 'legs'): Role | ((k: number, n: number) => Role) => (kindOf(g.d, part) === 'fox' ? (i, n) => (i < n * share ? 'dark' : 'main') : g.d.extras.includes('wool') ? 'dark' : 'main');

export function arms(g: Stage) {
  const { d, L, m, body, H } = g, k = d.proportions.arms, long = L.armL * H * k;
  if (d.arms === 'none') return;
  if (d.arms === 'arms') {
    const r = (L.armW * H) / 2, def = m.def('Arm', solidCounts(limb(r * 1.1, r * 0.74, long, 0.25), m.params), pawed(g, 0.42, 'arms'), { before: ['An arm, from the paw up.', 'Stuff the paw firmly and the rest lightly. Leave the last three rounds empty.'] }), names = both(m, 'arm', def);
    // a slanting line at the shoulder, its front end higher: the arm hangs down and a little to the front
    const edge = (def.rings[def.rounds.length - 1].count / 2) * m.w, mid = m.roundAt(body, 0.84 * m.tall(body)), tilt = Math.max(1, Math.round((0.45 * edge) / m.h / 2)), a = Math.min(body.hi - 1, mid + tilt), b = mid - tilt;
    const line = m.slant(body, a, b, 94 * RAD, edge), eight = d.legs === 'eight', ways: Ways = eight ? ['out', 'down'] : ['down', 'forwards'];
    m.shut(names[0], body, [a, line.left[0]], [b, line.left[1]], ways, `Arms: sew the last round of each arm shut. Then sew that edge to the side of the body on a slant, its front end at Rnd ${a} and its back end at Rnd ${b}. ${m.apart(body, a, line.from, 0)} stitches lie between the arms at the front. ${eight ? 'They stand out a little to the sides, clear of the eight long arms.' : 'They hang down and a little forwards.'}`);
    m.shut(names[1], body, [a, line.right[0]], [b, line.right[1]], ways);
    return;
  }
  // flat: wings of a bird, flippers
  const word = d.arms === 'wings' ? 'wing' : 'flipper', wide = L.armW * H * Math.sqrt(k), low = d.posture === 'low';
  const def = m.def(word === 'wing' ? 'Wing' : 'Flipper', flatCounts(long, (t) => wide * (t < 0.55 ? Math.sin((t / 0.55) * 0.5 * Math.PI) ** 0.8 : 1 - 0.3 * ((t - 0.55) / 0.45)), m.params), 'main', { flat: true, before: [`A ${word}, from its tip up.`, FLAT] }), names = both(m, word, def);
  // (on a body that is all head, below the ears)
  const ear = d.cross && low ? m.sewing.find((x) => x.text.startsWith(`sew Left ear to ${body.name}:`))?.text : undefined, under = ear ? 2 + Math.max(...[...ear.matchAll(/Rnd (\d+)/g)].map((x) => Number(x[1]))) : 0;
  const round = low ? Math.min(body.hi - 2, Math.max(m.slope(body, -18), under)) : m.roundAt(body, (d.onePiece ? 0.9 : 0.8) * m.tall(body)), span = spanOf(m, body, def), a = along(m, body, round, (low ? 78 : 92) * RAD, span), ways: Ways = ['down', 'out'];
  m.flat(names[0], body, [round, a.left[0]], [round, a.left[1]], { ways }, `${word === 'wing' ? 'Wings' : 'Flippers'}: sew the edge of each ${word} shut along Rnd ${round} of the body, over ${span} stitches at the side${low ? '' : ', so that it hangs down and stands out a little'}. ${a.apart} stitches lie between them at the front.`);
  m.flat(names[1], body, [round, a.right[0]], [round, a.right[1]], { ways });
}

/** The round to sew a part to that points straight out, so that it lies on the table. */
function level(m: Maker, s: Site, def: Def): number {
  let b = 2, best = Infinity;
  // (a body worked from the top down: from below the middle on)
  for (let r = s.down ? m.roundAt(s, 0.5 * m.tall(s)) + 1 : 2; r <= (s.down ? s.hi - 1 : s.hi) && m.up(s, r) < 0.5 * m.tall(s); r++) { const e = Math.abs(m.extent(def, m.up(s, r), m.faces(s, r, m.radius(def)), 0).low + 0.5 * m.h); if (e < best) { best = e; b = r; } }
  return b;
}

/** Legs of an animal that sits or stands upright; how far they reach below the body (mm, 0 or less). */
export function uprightLegs(g: Stage): number {
  const { d, L, m, body, H } = g, k = d.proportions.legs;
  if (d.legs === 'none') return 0;
  if (d.legs === 'eight') return Math.min(0, eightArms(g).low);
  if (d.legs === 'feet' && d.feet !== 'round') { flatFeet(g); return 0; }
  const feet = d.legs === 'feet', r = (L.legW * H) / 2, long = L.legL * H * k, stand = d.posture === 'standing' && !feet;
  const def = m.def(feet ? 'Foot' : 'Leg', solidCounts(feet ? limb(r * 1.15, r * 0.9, long, 0.4) : stand ? limb(r * 1.12, r, long, 0.2) : limb(r * 1.18, r, long, 0.28), m.params), feet ? 'accent' : pawed(g, 0.4, 'legs'), { before: [feet ? 'A foot, from the toes back.' : 'A leg, from the foot up.', feet ? LIGHT : stand ? FIRM : `${FIRM} Leave the last two rounds nearly empty.`] }), names = both(m, feet ? 'foot' : 'leg', def);
  const rr = m.radius(def), round = stand ? m.slope(body, -58) : level(m, body, def), deg = stand ? 90 : feet ? 30 : 40, ways: Ways = [stand ? 'down' : 'forwards'], [l, q] = m.pair(body, round, deg * RAD), over = m.open(names[0], def, body, round, l, { ways });
  const n = m.apart(body, round, deg * RAD, rr), where = `sew the open edges to Rnds ${over.from} to ${over.to} of the body, ${n} stitches apart at the front`;
  explain(m, feet ? `Feet: ${where}, so that they lie on the table and point forwards.` : stand ? `Legs: ${where}, straight below the body. Pin them and try it first: two soft legs seldom hold up a big head, so it may need something to lean on.` : `Legs: ${where}, so that they lie on the table and the animal sits.`);
  m.open(names[1], def, body, round, q, { ways });
  return Math.min(0, m.extent(def, m.up(body, round), m.faces(body, round, rr), stand ? -90 : 0).low);
}

/* what a baby of two kinds has where its other parent has none of it */

/** An octopus's eight arms round a body, side by side, thinner where it is narrow. How far they reach below it, and the height they leave free above them (mm). */
export function eightArms(g: Stage): { low: number; top: number } {
  const { m, L, H, d, body } = g, low = d.posture === 'low', girth = m.at(body, m.roundAt(body, (low ? 0.24 : 0.14) * m.tall(body))).r, r = Math.min((L.legW * H) / 2, (0.8 * Math.PI * girth) / 8), long = L.legL * H, k = d.proportions.legs;
  const arm = m.def('Long arm', solidCounts([{ r: 0, z: 0 }, { r: 0.5 * r, z: 0.06 * long }, { r: 0.72 * r, z: 0.4 * long * k }, { r, z: long * k }], m.params), 'main', { before: ['A long arm, like an octopus has, from its tip.', LIGHT] });
  const on = low ? m.roundAt(body, 1.15 * m.radius(arm)) : level(m, body, arm), ring = body.def.rings[on - 1].count;
  for (let q = 0; q < 8; q++) {
    const name = m.make(`Long arm ${q + 1}`, arm), o = m.open(name, arm, body, on, whole(m, body, on, ((q + 0.5) * Math.PI) / 4), { ways: ['out'] });
    if (!q) explain(m, `Long arms: sew the open edges of all eight to Rnds ${o.from} to ${o.to} of the body, ${+(ring / 8).toFixed(1)} stitches from the middle of one to the middle of the next, starting either side of the front. They lie on the table all round.`);
  }
  return { low: m.extent(arm, m.up(body, on), m.faces(body, on, m.radius(arm)), 0).low, top: armsTop(g) };
}
/** Up to where the eight arms reach on the body (mm), or 0 where there are none. */
function armsTop(g: Stage): number {
  const { m, body } = g, name = m.makes.find((x) => /^(Long arm|Arm) 1$/.test(x.name)), line = name && m.sewing.find((x) => x.text.startsWith(`sew ${name.name} `)), at = line && /Rnds? (\d+)(?:-(\d+))?/.exec(line.text);
  return at ? Math.max(m.up(body, Number(at[1])), m.up(body, Number(at[2] ?? at[1]))) : 0;
}
/** A round for a tail that clears the eight arms. */
function above(g: Stage, def: Def, round: number): number {
  const { m, body } = g, top = armsTop(g), clear = top ? m.roundAt(body, top + 1.1 * m.radius(def)) : round;
  return m.up(body, clear) > m.up(body, round) ? clear : round;
}
/** A turtle's four legs under the rim of a round body. */
export function lowLegs(g: Stage): number {
  const { d, L, m, body, H } = g, r = (L.legW * H) / 2, def = m.def('Leg', solidCounts(limb(r * 1.06, r, L.legL * H * d.proportions.legs, 0.3), m.params), pawed(g, 0.4, 'legs'), { before: ['A leg, from the foot up.', FIRM] }), round = m.slope(body, -34);
  ([['front', 48], ['back', 135]] as const).forEach(([which, deg], k) => {
    const names = [`Left ${which} leg`, `Right ${which} leg`].map((x) => m.make(x, def)), [l, q] = m.pair(body, round, deg * RAD), e = m.open(names[0], def, body, round, l, { ways: ['out', 'down'] });
    explain(m, k ? 'Back legs: sew them to the same rounds, further back.' : `Front legs: sew the open edges to Rnds ${e.from} to ${e.to} of the body, below its widest place, ${m.apart(body, round, deg * RAD, m.radius(def))} stitches apart at the front.`);
    m.open(names[1], def, body, round, q, { ways: ['out', 'down'] });
  });
  return m.extent(def, m.up(body, round), m.faces(body, round, m.radius(def)), -45).low;
}
/** A tail that ends in a whale's fin, on any body: it lies on the table behind an animal that sits, and stands out behind the others. */
export function finTail(g: Stage): number {
  const { d, L, m, body, H } = g, k = d.proportions.tail, long = L.tailL * H * k, r = (L.tailW * H) / 2, fours = d.posture === 'fours', low = d.posture === 'low' || d.posture === 'arms';
  const tl = m.def('Tail', solidCounts([{ r: 0, z: 0 }, { r: 0.34 * r, z: 0.03 * long }, { r: 0.45 * r, z: 0.3 * long }, { r: 0.7 * r, z: 0.7 * long }, { r, z: long }], m.params), 'main', { before: ['The tail, from its narrow end.', FIRM] });
  m.make('Tail', tl);
  const round = fours ? m.share(body, 0.88) : low ? m.slope(body, 4) : above(g, tl, level(m, body, tl)), st = fours ? m.mid(body, round) : back(m, body, round), s = m.site('Tail', tl, 1, Math.min(3, tl.rounds.length)), over = m.open('Tail', tl, body, round, st, { ways: fours ? ['backwards', 'up'] : low ? ['out', 'up'] : ['out'], turn: at(s.spot, 'top') });
  explain(m, `Tail: sew the open edge to Rnds ${over.from} to ${over.to} of the body, in the middle of the ${fours ? 'far end' : 'back'}.${fours || low ? ' It rises to its end.' : ' It lies on the table and props the animal up.'}`);
  const fl = 0.54 * long, wide = 0.34 * long, f = m.def('Fluke', flatCounts(fl, (t) => wide * (t < 0.6 ? Math.sin((t / 0.6) * 0.5 * Math.PI) ** 0.85 : 1 - 0.5 * ((t - 0.6) / 0.4)), m.params), 'main', { flat: true, before: ['One half of the tail fin, from its tip in.', FLAT] });
  const names = both(m, 'fluke', f), edge = (f.rings[f.rounds.length - 1].count / 2) * m.w, a = 1, b = Math.min(tl.rounds.length - 1, 1 + Math.max(1, Math.round(edge / (m.h * s.k)))), A = m.pair(s, a, 90 * RAD), B = m.pair(s, b, 90 * RAD);
  m.flat(names[0], s, [a, A[0]], [b, B[0]], { ways: ['out', 'backwards'] }, `Tail fin: sew the edge of each half shut over Rnds ${a} to ${b} at the narrow end of the tail, one on either side.`);
  m.flat(names[1], s, [a, A[1]], [b, B[1]], { ways: ['out', 'backwards'] });
  return body.down ? over.from : over.to;
}
/** A turtle's shell on the back of an animal that sits or stands: a dome, stuffed. */
export function shell(g: Stage) {
  const { d, m, body, L, H } = g, tall = m.tall(body), low = Math.max(0.08 * tall, armsTop(g) + 0.8 * m.w), r = Math.min(0.42 * L.bodyW * H * d.proportions.body, (0.9 * tall - low) / 2), def = m.def('Shell', solidCounts(dome(r, 0.7 * r), m.params), 'dark', { before: ['The shell, from its middle out.', 'Stuff it firmly before you close the last gap, and keep it evenly round.'] });
  m.make('Shell', def);
  const round = m.roundAt(body, Math.max(low + r, Math.min(0.5 * tall, 0.9 * tall - r))), over = m.open('Shell', def, body, round, back(m, body, round), { ways: ['out'] });
  explain(m, `Shell: sew its open edge over Rnds ${over.from} to ${over.to} of the body, in the middle of the back.`);
}

/** Feet like a duck's: pressed flat, wide at the toes, their edge sewn on under the front of the body so that they lie on the table. */
function flatFeet(g: Stage) {
  const { d, L, m, body, H } = g, k = d.proportions.legs;
  // where the body has risen just enough for the thickness of the foot and its bend at the seam
  let round = 2;
  for (let r = 2; r <= body.hi && m.up(body, r) < 0.12 * H; r++) if (Math.abs(m.up(body, r) - 1.2 * m.w) < Math.abs(m.up(body, round) - 1.2 * m.w)) round = r;
  const widest = Math.max(...Array.from({ length: body.hi - body.lo + 1 }, (_, i) => m.at(body, body.lo + i).r)), deg = 30 * RAD;
  // as much of it as shows in front of the body, and what lies under it
  const long = 0.95 * L.legL * H * k + Math.max(0, widest - m.at(body, round).r) * Math.cos(deg), wide = 1.35 * L.legW * H * k;
  const def = m.def('Foot', flatCounts(long, (t) => wide * (t < 0.3 ? 0.72 + 0.28 * Math.sin((t / 0.3) * 0.5 * Math.PI) : 1 - 0.55 * ((t - 0.3) / 0.7)), m.params), 'accent', { flat: true, before: ['A foot, from the toes back.', FLAT] }), names = both(m, 'foot', def);
  const span = spanOf(m, body, def), a = along(m, body, round, deg, span), ways: Ways = ['forwards'];
  m.flat(names[0], body, [round, a.left[0]], [round, a.left[1]], { ways }, `Feet: sew the edge of each foot shut along Rnd ${round} of the body, under its front, over ${span} stitches. ${a.apart} stitches lie between the feet. They lie flat on the table and point forwards.`);
  m.flat(names[1], body, [round, a.right[0]], [round, a.right[1]], { ways });
}

/** Water blown up out of the top of a whale: a short stem, and two jets that rise and fall to either side. */
export function spout(g: Stage, size = 1) {
  const { m, body } = g, H = size * g.H, tube = (long: number, ring: number) => Array(Math.max(3, Math.round(long / m.h))).fill(ring) as number[];
  const stem = m.def('Spout', tube(0.24 * H, 6), 'accent', { before: ['The stem of the water spout, from its top.', LIGHT] }), jet = m.def('Jet', tube(0.44 * H, 4), 'accent', { before: ['A jet of water, from its tip. Too thin to stuff: leave it empty.'] });
  m.make('Spout', stem);
  const s = m.site('Spout', stem, 1, 2, { down: true }), names = both(m, 'jet', jet), on = m.open('Spout', stem, body, 1, back(m, body, 1), { ways: ['up'], turn: at(s.spot, 'front') });
  explain(m, `Water spout: sew the open edge of the stem over Rnds ${on.from} to ${on.to} of the body, on top, a little behind the middle. It stands straight up.`);
  const [l, r] = m.pair(s, 1, 90 * RAD), over = m.open(names[0], jet, s, 1, l, { ways: ['out', 'down'] });
  explain(m, `Jets: sew the open edges over ${over.from === over.to ? `Rnd ${over.from}` : `Rnds ${over.from} to ${over.to}`} at the top of the stem, one on either side. They rise a little and fall outwards.`);
  m.open(names[1], jet, s, 1, r, { ways: ['out', 'down'] });
}

/** The tail; the highest round of the body it covers. */
export function tail(g: Stage): number {
  const { d, L, m, body, H } = g, k = d.proportions.tail, long = L.tailL * H * k, r = (L.tailW * H * k) / 2, kind = d.tail;
  if (kind === 'fluke' && d.cross && d.posture !== 'low') return finTail(g);
  if (kind === 'none' || kind === 'fluke') return 0;
  const fours = d.posture === 'fours';
  const make = (counts: number[], role: Role | ((k: number, n: number) => Role), ...before: string[]) => { const def = m.def('Tail', counts, role, { before }); m.make('Tail', def); return def; };
  let def: Def, ways: Ways | undefined, up = 0.22, say = '';
  switch (kind) {
    case 'ball': def = make(solidCounts(eggDown(r, 2 * r, 0.8 * r), m.params), kindOf(d, 'tail') === 'bunny' ? 'light' : 'main', 'The tail, a small ball.', FIRM); break;
    case 'long': case 'thin': {
      const thin = kind === 'thin', e = Math.max(r, (5 * m.w) / 6.9);
      def = make(solidCounts([{ r: 0, z: 0 }, { r: 0.92 * e, z: 0.3 * e }, { r: e, z: 0.12 * long }, { r: e, z: 0.7 * long }, { r: 1.12 * e, z: long }], m.params, { ring: thin ? 5 : 6 }), kindOf(d, 'tail') === 'mouse' ? 'light' : 'main', 'The tail, from its tip.', thin ? 'Too thin to stuff: leave it empty.' : LIGHT);
      ways = kindOf(d, 'tail') === 'mouse' ? ['up', 'out'] : ['up']; say = ' It curves up.'; up = 0.2; break;
    }
    case 'curl': def = make(solidCounts([{ r: 0, z: 0 }, { r: 0.9 * r, z: 0.3 * r }, { r, z: 0.2 * long }, { r, z: long }], m.params, { ring: 5 }), 'main', 'The tail, from its tip. Leave it empty.'); ways = ['up']; say = ' Twist it once and catch the tip with a stitch, so that it curls.'; break;
    case 'bushy': def = make(solidCounts([{ r: 0, z: 0 }, { r: 0.55 * r, z: 0.1 * long }, { r, z: 0.42 * long }, { r: 0.8 * r, z: 0.72 * long }, { r: 0.42 * r, z: long }], m.params), (i, n) => (i < n * 0.32 ? 'light' : 'main'), 'The tail, from its tip.', FIRM); ways = ['up', 'out']; say = ' It stands up behind the animal.'; up = 0.26; break;
    case 'thick': def = make(solidCounts([{ r: 0, z: 0 }, { r: 0.3 * r, z: 0.12 * long }, { r: 0.72 * r, z: 0.6 * long }, { r, z: long }], m.params), 'main', 'The tail, from its tip.', FIRM); ways = ['out']; up = 0; say = ' It lies on the table and props the animal up.'; break;
    default: def = make(solidCounts(horn(r, long, 0.8), m.params), 'main', 'The tail, from its tip.', LIGHT); ways = d.posture === 'low' ? ['out', 'down'] : ['up', 'out']; up = 0.3;
  }
  let round = fours ? m.share(body, kind === 'curl' ? 0.93 : 0.9) : up ? m.roundAt(body, Math.max(up * m.tall(body), 0.7 * m.radius(def))) : level(m, body, def);
  // (above the eight arms, where there are any)
  if (d.cross && !fours) round = above(g, def, round);
  // on four legs the body lies: its back is the far end, a little below the top
  const st = fours ? m.mid(body, round) : back(m, body, round), over = m.open('Tail', def, body, round, st, { ways });
  explain(m, `Tail: sew the open edge to ${over.from === over.to ? `Rnd ${over.from}` : `Rnds ${over.from} to ${over.to}`} of the body, in the middle of the ${fours ? 'far end, a little above its middle' : 'back'}.${say}`);
  return body.down ? over.from : over.to;
}

/** A round patch on the front. */
export function belly(g: Stage) {
  const { d, m, body, L, H } = g;
  if (!d.extras.includes('belly')) return;
  const big = kindOf(d, 'body') === 'penguin', r = (big ? 0.38 : 0.31) * L.bodyW * H * d.proportions.body, def = m.def('Belly', discCounts(r, m.params), 'light', { flat: true, before: ['The belly, a flat circle. Do not stuff it.'] });
  m.make('Belly', def);
  const round = m.roundAt(body, (big ? 0.5 : 0.47) * m.tall(body));
  m.say(`sew Belly to Body: laid flat, ${m.centred(body, round, m.mid(body, round))}.`, `Belly: lay it on the front of the body, its middle at Rnd ${round}, and sew round its edge.`);
}

/** Points along the middle of the back, and wings beside them. */
export function backParts(g: Stage, above: number) {
  const { d, m, body, head, H, hw } = g;
  if (d.extras.includes('wings')) {
    // no wider at the seam (`foot` of its width) than the back is high
    const large = d.wingSize !== 'small', foot = large ? 0.58 : 0.83, long = (large ? 0.62 : 0.42) * H, under = d.cross ? Math.max(armsTop(g) && armsTop(g) + 0.5 * m.h, d.tail === 'thick' && above ? m.up(body, above) : 0, 0.22 * m.tall(body)) : 0;
    // (a baby's stay clear of a thick tail and of eight arms)
    const wide = Math.min((large ? 0.46 : 0.32) * H, (0.64 * m.tall(body)) / foot, d.cross ? (0.86 * m.tall(body) - under) / foot : Infinity);
    const shape = (t: number) => (large ? (t < 0.55 ? 0.22 + 0.78 * Math.sin((t / 0.55) * 0.5 * Math.PI) ** 0.9 : 1 - (1 - foot) * ((t - 0.55) / 0.45)) : 0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.72 * t + 0.02)) ** 0.8);
    const def = m.def('Back wing', flatCounts(long, (t) => wide * shape(t), m.params), 'accent', { flat: true, before: ['A wing, from its tip in.', FLAT] }), names = both(m, 'back wing', def);
    const edge = (def.rings[def.rounds.length - 1].count / 2) * m.w, deg = 142 * RAD, top = m.roundAt(body, 0.86 * m.tall(body)), low = m.roundAt(body, Math.max(0.2 * m.tall(body), m.up(body, top) - edge)), line = m.slant(body, top, low, deg, edge, [1, 1]), ways: Ways = ['out', 'up'];
    m.flat(names[0], body, [top, line.left[0]], [low, line.left[1]], { ways }, `Wings on the back: sew the edge of each shut over Rnds ${low} to ${top} on the back, ${m.apart(body, top, Math.PI - deg, 0)} stitches apart at Rnd ${top}, so that they stand out to the sides.`);
    m.flat(names[1], body, [top, line.right[0]], [low, line.right[1]], { ways });
  }
  if (d.extras.includes('spikes')) {
    const size = 0.17 * hw, def = m.def('Spike', pointCounts(size, 1.2 * size, m.params), 'accent', { flat: true, before: ['A spike, from its point.', FLAT] }), edge = (def.rings[def.rounds.length - 1].count / 2) * m.w;
    const spots: { s: typeof body; a: number; b: number }[] = [];
    // down the back of the head, then down the back of the body
    const run = (s: typeof body, from: number, to: number) => {
      const rounds = Math.max(1, Math.round(edge / (m.h * s.k))), step = Math.sign(to - from);
      for (let a = from; (to - a) * step >= rounds; a += step * (rounds + 1)) spots.push({ s, a, b: a + step * rounds });
    };
    const one = head.name === body.name && head.hi === body.hi;
    run(head, m.slope(head, 74), one && above ? Math.min(m.slope(head, 14), above - 2) : m.slope(head, -14));
    if (!one)
    run(body, m.roundAt(body, 0.78 * m.tall(body)), Math.max(above + 2, m.roundAt(body, 0.42 * m.tall(body))));
    spots.forEach(({ s, a, b }, k) => { const name = m.make(`Spike ${k + 1}`, def); m.flat(name, s, [a, backStitch(m, s, a)], [b, backStitch(m, s, b)], {}, ...(k ? [] : [`Spikes: sew the ${spots.length} spikes one behind the other down the middle of the back, from the top of the head. Each covers ${Math.abs(b - a)} rounds, with one round free before the next.`])); });
  }
}
