/**
 * An animal worked out: design → the counts of every part at this gauge → where each is sewn → the pattern. The height asked
 * for is met by scaling the whole until the rounds add up to it. Pure; no DOM.
 */
import { gaugeFromParams, paramsFromGauge } from '../amigurumi';
import { hatYarn } from '../hat/yarns';
import { stitchParam, type ParamSet } from '../params';
import { settled, type LeftOut } from './choices';
import { eyes, eyeSize, face } from './face';
import { arms, spout, backParts, belly, eightArms, finTail, lowLegs, shell, tail, uprightLegs } from './limbs';
import { kindOf, lookOf, ownHead, type Look } from './looks';
import { Maker } from './maker';
import { bodyUp, eggDown, flatCounts, GROWS, limb, solidCounts } from './shape';
import { at, CLOSE, explain, FIRM, FLAT, LIGHT, RAD, whole, type Placed, type Stage } from './stage';
import { animalText } from './text';
import { AnimalError, type AnimalDesign, type AnimalPlan, type Part, type Role } from './types';

export function planAnimal(asked: AnimalDesign): AnimalPlan {
  const { design: d, left } = settled(asked);
  const base = hatYarn(d.yarnId);
  if (!base) throw new AnimalError('Choose a yarn first.');
  if (d.gauge && !(d.gauge.stitches > 0 && d.gauge.rows > 0)) throw new AnimalError('Enter stitches and rounds in 10 cm, both above zero.');
  if (!(d.sizeCm >= 5 && d.sizeCm <= 80)) throw new AnimalError('Enter a height between 5 and 80 cm.');
  const params = d.gauge ? paramsFromGauge(d.gauge, 'sc', base, d.hookMm) : base, want = d.sizeCm * 10;
  let H = want, built = build(d, params, H), best = built;
  // whole rounds: a few tries at the scale that adds up nearest to the height
  for (let k = 0; k < 8 && Math.abs(best.tall - want) > 0.012 * want; k++) {
    H *= Math.max(0.75, Math.min(1.35, 1 + 0.8 * (want / built.tall - 1)));
    built = build(d, params, H);
    if (Math.abs(built.tall - want) < Math.abs(best.tall - want)) best = built;
  }
  const { m, tall } = best, notes: LeftOut[] = [...left, ...m.notes], count = new Map(m.defs.map((x) => [x.name, x.rounds.reduce((s, r) => s + r.count, 0)])), widest = Math.max(...m.defs.flatMap((x) => x.rounds.map((r) => r.count)));
  if (widest < 30) notes.push({ by: 'size', what: 'size', why: 'At this size the animal has few stitches, so small parts lose their shape. A thinner yarn or a larger animal shows more.' });
  // a baby's parts in the colour of its other parent
  if (d.cross?.second) for (const x of m.defs) { const part = partOf(x.name); if (part && d.cross.second.includes(part)) for (const r of x.rounds) if (r.role === 'main') r.role = 'dark'; }
  const plan: AnimalPlan = {
    design: d, params, gauge: d.gauge ?? gaugeFromParams(base, 'sc'), measured: !!d.gauge, defs: m.defs, makes: m.makes, sewing: m.sewing,
    heightCm: +(tall / 10).toFixed(1), stitches: m.makes.reduce((s, x) => s + count.get(x.def)!, 0), notes, warnings: notes.map((n) => n.why), text: '',
  };
  plan.text = animalText(plan);
  return plan;
}

/** Which part of a baby a piece belongs to, where its colour follows the part. */
const partOf = (piece: string): Part | null => (({ Head: 'head', 'Eye bump': 'head', Body: 'body', Ear: 'ears', Muzzle: 'muzzle', Trunk: 'muzzle', Arm: 'arms', Wing: 'arms', Flipper: 'arms', Leg: 'legs', 'Long arm': 'legs', Tail: 'tail', Fluke: 'tail' }) as Record<string, Part>)[piece] ?? null;

interface Built { m: Maker; tall: number }
function build(d: AnimalDesign, params: ParamSet, H: number): Built {
  const m = new Maker(params), L = lookOf(d);
  return d.posture === 'fours' ? fours(d, L, m, H) : d.posture === 'arms' ? octopus(d, L, m, H) : d.posture === 'low' ? (d.species === 'turtle' ? turtle : whale)(d, L, m, H) : upright(d, L, m, H);
}

/** What the first sewing line means. */
const held = (how: string, body: Placed) => `Hold the body ${how}, the start of the rounds at the back. Mark ${body.spot}, the middle of its front.`;

/** The count of an open round of radius r (stuffed, mm), a multiple of six. */
const countAt = (r: number, params: ParamSet) => Math.max(12, 6 * Math.round((2 * Math.PI * r) / GROWS / stitchParam(params, 'sc').width / 6));
/** An egg that comes out `tall` mm high although its neck is cut off. */
const headDown = (w: number, tall: number, neck: number, low: number) => { const cut = 1 - Math.sqrt(Math.max(0, 1 - (neck / (w / 2)) ** 2)); return eggDown(w / 2, tall / (1 - cut * (1 - low)), neck, low); };
const wool = (g: { extras: string[] }) => (g.extras.includes('wool') ? (k: number) => k % 2 === 1 : undefined);

/** An animal that sits or stands upright: the body from the seat up, the head sewn on or worked on from it. */
function upright(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  const P = m.params, p = d.proportions, hw = L.headW * H * p.head, hh = L.headH * H * p.head, neckR = (L.neck * hw) / 2, neck = countAt(neckR, P), legs = d.posture === 'standing' && d.legs === 'legs' ? 0.78 * L.legL * H * p.legs : 0;
  const headCounts = solidCounts(headDown(hw, hh, neckR, L.low), P, { end: neck }), bodyCounts = solidCounts(bodyUp((L.bodyW * H * p.body) / 2, Math.max(0.3 * H, H - hh - legs), neckR), P, { end: neck });
  let head: Placed, body: Placed, tall: number;
  if (d.onePiece) {
    const up = headCounts.slice().reverse(), n = bodyCounts.length, counts = [...bodyCounts, ...up.slice(up[0] === neck ? 1 : 0)];
    const def = m.def('Body', counts, 'main', { before: ['Body and head in one piece, from the seat up.', FIRM], notes: { [n + 1]: ['The head begins here.'], [counts.length - 2]: ['Stuff the neck and the head now, before the opening gets too small.'] }, after: [CLOSE] });
    body = m.site(m.make('Body', def), def, -1, Math.round(n * 0.45), { hi: n });
    head = { ...body, lo: n, hi: counts.length };
    m.say(`hold Body: Rnd 1 at the bottom, ${at(body.spot, 'front')}.`, held('standing on its first round', body));
    tall = m.height(def);
  } else {
    const hd = m.def('Head', headCounts, 'main', { before: ['The head, from the top down to the neck.', FIRM] }), bd = m.def('Body', bodyCounts, 'main', { before: ['The body, from the seat up to the neck.', `${FIRM} Pack the neck well, or the head will nod.`], wool: wool(d) });
    m.make('Head', hd); m.make('Body', bd);
    body = m.site('Body', bd, -1, Math.round(bodyCounts.length * 0.45));
    head = m.site('Head', hd, 1, Math.max(3, Math.round(headCounts.length * 0.55)), { down: true });
    m.say(`hold Body: Rnd 1 at the bottom, ${at(body.spot, 'front')}.`, held('standing on its first round', body));
    m.say(`sew Head to Body: edge to edge, ${at(head.spot, 'front')}.`, `Head: hold the two open edges together, the starts of the rounds at the back, and sew them stitch to stitch (${neck} stitches). Add stuffing to the neck before you close the last gap.`);
    tall = m.height(hd) + m.height(bd);
  }
  const g: Stage = { d, L, m, H, hw, head, body };
  face(g); arms(g);
  const legLow = uprightLegs(g);
  belly(g);
  const top = tail(g);
  if (d.extras.includes('shell')) shell(g);
  backParts(g, top);
  return { m, tall: tall - Math.min(0, legLow) };
}

/** An animal on four legs: the body lies, worked from the chest to the back end; the head is sewn on top of its front. */
function fours(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  const P = m.params, p = d.proportions, hw = L.headW * H * p.head, hh = L.headH * H * p.head, neckR = (0.8 * L.neck * hw) / 2, neck = countAt(neckR, P), bw = L.bodyW * H * p.body, woolly = d.extras.includes('wool');
  const headCounts = solidCounts(headDown(hw, hh, neckR, L.low), P, { end: neck }), bodyCounts = solidCounts(eggDown(bw / 2, L.bodyL * H * p.body, 0, 0.5), P), n = bodyCounts.length;
  const bd = m.def('Body', bodyCounts, 'main', { before: ['The body, from the chest to the back end.', FIRM], notes: { [n - 2]: ['Fill the body now, before the opening gets too small.'] }, after: [CLOSE], wool: wool(d) });
  // wool on top of the head, the face below it
  const cap = Math.round(headCounts.length * 0.42), hd = m.def('Head', headCounts, woolly ? (k) => (k < cap ? 'main' : 'dark') : 'main', { before: ['The head, from the top down to the neck.', FIRM], ...(woolly ? { wool: (k: number) => k % 2 === 1 && k < cap } : {}) });
  m.make('Body', bd); m.make('Head', hd);
  const body = m.site('Body', bd, -1, Math.round(n / 2)), head = m.site('Head', hd, 1, Math.max(3, Math.round(headCounts.length * 0.55)), { down: true });
  m.say(`hold Body: Rnd 1 at the front, ${at(body.spot, 'top')}.`, `Hold the body lying down, its first round to the front and the start of the rounds underneath. Mark ${body.spot}, the middle of its back.`);
  const on = m.share(body, 0.27), over = m.open('Head', hd, body, on, m.mid(body, on), { ways: ['up'], turn: at(head.spot, 'front') });
  explain(m, `Head: sew its open edge over Rnds ${over.from} to ${over.to} on top of the body, near its front end. Stuff the neck well before you close the last gap.`);
  const g: Stage = { d, L, m, H, hw, head, body };
  face(g);

  const r = (L.legW * H) / 2, leg = m.def('Leg', solidCounts(limb(r * 1.1, r, L.legL * H * p.legs, 0.24), P), woolly ? 'dark' : kindOf(d, 'legs') === 'fox' ? (i, k) => (i < k * 0.45 ? 'dark' : 'main') : 'main', { before: ['A leg, from the foot up.', FIRM] });
  const names = ['Left front leg', 'Right front leg', 'Left back leg', 'Right back leg'].map((x) => m.make(x, leg)), deg = 148 * RAD;
  // front and back pair where the body is equally thick, or the animal leans
  const front = m.share(body, 0.24), wide = m.at(body, front).r;
  let rear = m.share(body, 0.78);
  for (let q = m.share(body, 0.66); q <= m.share(body, 0.88); q++) if (Math.abs(m.at(body, q).r - wide) < Math.abs(m.at(body, rear).r - wide) - 0.3) rear = q;
  [front, rear].forEach((round, k) => {
    const [l, q] = m.pair(body, round, deg), o = m.open(names[2 * k], leg, body, round, l, { ways: ['down'] }), below = Math.round(((Math.PI - deg) * body.def.rings[round - 1].count) / Math.PI - (2 * m.radius(leg)) / (m.w * GROWS));
    explain(m, `${k ? 'Back' : 'Front'} legs: sew the open edges to Rnds ${o.from} to ${o.to} of the body, ${Math.max(0, below)} stitches apart underneath. ${k ? 'Check that all four feet stand on the table before you sew.' : 'They point straight down.'}`);
    m.open(names[2 * k + 1], leg, body, round, q, { ways: ['down'] });
  });
  tail(g);
  // heights over the middle of the body: the feet, and the top of the head, whose neck sinks a little over the round back
  const low = m.extent(leg, m.at(body, front).r * Math.cos(deg), 90 - deg / RAD, -90).low, back = m.at(body, on), sink = m.radius(hd) ** 2 / (4 * back.r);
  return { m, tall: back.r - sink + m.height(hd) - low };
}

/** Eight arms round the foot of a ball. */
function octopus(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  const P = m.params, p = d.proportions, w = L.headW * H * p.head, counts = solidCounts(eggDown(w / 2, L.headH * H * p.head, 0, 0.52), P), n = counts.length;
  const woolly = d.extras.includes('wool'), cap = Math.round(0.42 * n);
  const def = m.def('Body', counts, woolly ? (k) => (k < cap ? 'main' : 'dark') : 'main', { before: ['Head and body, from the top down.', FIRM], notes: { [n - 2]: ['Fill it now, before the opening gets too small.'] }, after: [CLOSE], ...(woolly ? { wool: (k: number) => k % 2 === 1 && k < cap } : {}) });
  m.make('Body', def);
  const body = m.site('Body', def, 1, Math.round(n * 0.55), { down: true }), g: Stage = { d, L, m, H, hw: w, head: body, body };
  m.say(`hold Body: Rnd 1 at the top, ${at(body.spot, 'front')}.`, held('with its first round on top', body));
  face(g);
  const r = ((d.cross ? 0.93 : 1) * L.legW * H) / 2, arm = m.def('Arm', solidCounts([{ r: 0, z: 0 }, { r: 0.5 * r, z: 0.06 * L.legL * H }, { r: 0.72 * r, z: 0.4 * L.legL * H * p.legs }, { r, z: L.legL * H * p.legs }], P), woolly ? 'dark' : 'main', { before: ['An arm, from its tip.', LIGHT] });
  const round = m.roundAt(body, 1.15 * m.radius(arm)), ring = body.def.rings[round - 1].count;
  for (let k = 0; k < 8; k++) {
    const name = m.make(`Arm ${k + 1}`, arm), o = m.open(name, arm, body, round, whole(m, body, round, ((k + 0.5) * Math.PI) / 4), { ways: ['out'] });
    if (!k) explain(m, `Arms: sew the open edges of all eight to Rnds ${o.from} to ${o.to} of the body, ${+(ring / 8).toFixed(1)} stitches from the middle of one to the middle of the next, starting either side of the front.`);
  }
  if (d.cross) { arms(g); backParts(g, tail(g)); }
  return { m, tall: m.height(def) - Math.min(0, m.extent(arm, m.up(body, round), m.faces(body, round, m.radius(arm)), 0).low) };
}

/** A round body close to the ground, worked from the top down, its underside in another colour. */
function lowBody(d: AnimalDesign, m: Maker, w: number, tall: number, low: number, under: number, top: Role): Placed {
  const counts = solidCounts(eggDown(w / 2, tall, 0, low), m.params), n = counts.length, woolly = d.extras.includes('wool'), cap = Math.round(0.42 * n), def = m.def('Body', counts, (k) => (k < n * under ? (woolly && k >= cap ? 'dark' : top) : 'light'), { ...(woolly ? { wool: (k: number) => k % 2 === 1 && k < cap } : {}), before: ['The body, from the middle of the back down.', FIRM], notes: { [n - 2]: ['Fill it now, before the opening gets too small. Press the underside flat.'] }, after: [CLOSE] });
  m.make('Body', def);
  const body = m.site('Body', def, 1, Math.max(3, Math.round(n * 0.5)), { down: true });
  m.say(`hold Body: Rnd 1 at the top, ${at(body.spot, 'front')}.`, held('with its first round on top', body));
  return body;
}

function whale(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  const P = m.params, p = d.proportions, body = lowBody(d, m, L.bodyW * H * p.body, H, 0.56, 0.6, 'main'), g: Stage = { d, L, m, H, hw: L.bodyW * H, head: body, body };
  face(g); arms(g);
  // a baby's legs, and its other parent's tail
  let below = 0;
  if (d.cross) {
    if (d.legs === 'legs') below = lowLegs(g); else if (d.legs === 'eight') below = eightArms(g).low;
    if (d.tail !== 'fluke') backParts(g, tail(g));
  }
  if (d.tail === 'fluke' || (!d.cross && d.tail !== 'none')) {
    const long = L.tailL * H * p.tail, r = (L.tailW * H) / 2, tl = m.def('Tail', solidCounts([{ r: 0, z: 0 }, { r: 0.3 * r, z: 0.03 * long }, { r: 0.42 * r, z: 0.3 * long }, { r: 0.68 * r, z: 0.7 * long }, { r, z: long }], P), 'main', { before: ['The tail, from its narrow end.', FIRM] });
    m.make('Tail', tl);
    const round = m.slope(body, 4), n = body.def.rings[round - 1].count, st = ((m.mid(body, round) - 1 + n / 2) % n) + 1, s = m.site('Tail', tl, 1, Math.min(3, tl.rounds.length)), o = m.open('Tail', tl, body, round, st, { ways: ['out', 'up'], turn: at(s.spot, 'top') });
    explain(m, `Tail: sew the open edge to Rnds ${o.from} to ${o.to} of the body, in the middle of the back, so that it rises to its end.`);
    if (d.tail === 'fluke') {
      const fl = 0.42 * H * p.tail, wide = 0.26 * H * p.tail, f = m.def('Fluke', flatCounts(fl, (t) => wide * (t < 0.6 ? Math.sin((t / 0.6) * 0.5 * Math.PI) ** 0.85 : 1 - 0.5 * ((t - 0.6) / 0.4)), P), 'main', { flat: true, before: ['One half of the tail fin, from its tip in.', FLAT] });
      const names = ['Left fluke', 'Right fluke'].map((x) => m.make(x, f)), edge = (f.rings[f.rounds.length - 1].count / 2) * m.w, a = 1, b = Math.min(tl.rounds.length - 1, 1 + Math.max(1, Math.round(edge / (m.h * GROWS)))), A = m.pair(s, a, 90 * RAD), B = m.pair(s, b, 90 * RAD);
      m.flat(names[0], s, [a, A[0]], [b, B[0]], { ways: ['out', 'backwards'] }, `Tail fin: sew the edge of each half shut over Rnds ${a} to ${b} at the narrow end of the tail, one on either side.`);
      m.flat(names[1], s, [a, A[1]], [b, B[1]], { ways: ['out', 'backwards'] });
    }
  }
  if (d.cross && d.tail === 'fluke') backParts(g, Number(/over Rnds? (\d+)/.exec(m.sewing.find((x) => x.text.startsWith('sew Tail '))?.text ?? '')?.[1] ?? 0));
  if (d.extras.includes('spout')) spout(g);
  return { m, tall: m.height(body.def) - Math.min(0, below) };
}

function turtle(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  if (d.cross && (!ownHead(d) || d.legs === 'eight' || d.tail === 'fluke' || d.extras.some((x) => x === 'wings' || x === 'spikes') || kindOf(d, 'legs') !== 'turtle')) return shelled(d, L, m, H);
  const P = m.params, p = d.proportions, body = lowBody(d, m, L.bodyW * H * p.body, 0.86 * H, 0.66, 0.66, 'dark'), g: Stage = { d, L, m, H, hw: L.headW * H, head: body, body };
  /* the head, worked from the nose back to an open neck */
  const hw = L.headW * H * p.head, hl = L.headH * H * p.head, neckR = 0.36 * hw, hd = m.def('Head', solidCounts([...eggDown(hw / 2, 0.86 * hl, neckR, 0.5), { r: neckR, z: -0.2 * hl }], P), 'main', { before: ['The head, from the nose back to the neck.', FIRM] });
  m.make('Head', hd);
  const s = m.site('Head', hd, -1, Math.round(hd.rounds.length * 0.35)), round = m.slope(body, -16), o = m.open('Head', hd, body, round, m.mid(body, round), { ways: ['forwards', 'up'], turn: at(s.spot, 'top') });
  explain(m, `Head: sew the open neck to Rnds ${o.from} to ${o.to} of the body, in the middle of the front, so that the head looks forwards and a little up.`);
  eyes({ ...g, head: s }, s, m.share(s, 0.13), 57 * RAD, eyeSize(L.eye * H * p.eyes));
  const mr = Math.max(2, m.share(s, 0.1)), [a, b] = m.pair(s, mr + 1, 118 * RAD), low = whole(m, s, mr, Math.PI);
  m.say(`mouth on Head: in K, from st ${a} of Rnd ${mr + 1} to st ${low} of Rnd ${mr} to st ${b} of Rnd ${mr + 1}.`, 'Mouth: backstitch in a curve below the nose.');
  /* legs and tail under the rim */
  const r = (L.legW * H) / 2, leg = m.def('Leg', solidCounts(limb(r * 1.06, r, L.legL * H * p.legs, 0.3), P), 'main', { before: ['A leg, from the foot up.', FIRM] }), lr = m.slope(body, -34);
  ([['front', 48], ['back', 135]] as const).forEach(([which, deg], k) => {
    const names = [`Left ${which} leg`, `Right ${which} leg`].map((x) => m.make(x, leg)), [l, q] = m.pair(body, lr, deg * RAD), e = m.open(names[0], leg, body, lr, l, { ways: ['out', 'down'] });
    explain(m, k ? `Back legs: sew them to the same rounds, further back.` : `Front legs: sew the open edges to Rnds ${e.from} to ${e.to} of the body, below the rim, ${m.apart(body, lr, deg * RAD, m.radius(leg))} stitches apart at the front.`);
    m.open(names[1], leg, body, lr, q, { ways: ['out', 'down'] });
  });
  tail(g);
  return { m, tall: m.height(body.def) - Math.min(0, m.extent(leg, m.up(body, lr), m.faces(body, lr, m.radius(leg)), -45).low) };
}

/** A baby with a turtle's shell for a body: any head on a neck at the front of it, and the legs, arms and tail of either parent. */
function shelled(d: AnimalDesign, L: Look, m: Maker, H: number): Built {
  const P = m.params, p = d.proportions, hw = L.headW * H * p.head, hh = L.headH * H * p.head, neckR = (0.8 * L.neck * hw) / 2, neck = countAt(neckR, P), woolly = d.extras.includes('wool');
  const body = lowBody({ ...d, extras: [] }, m, L.bodyW * H * p.body, 0.86 * H, 0.66, 0.66, 'dark'), headCounts = solidCounts(headDown(hw, hh, neckR, L.low), P, { end: neck }), cap = Math.round(headCounts.length * 0.42);
  const hd = m.def('Head', headCounts, 'main', { before: ['The head, from the top down to the neck.', FIRM], ...(woolly ? { wool: (k: number) => k % 2 === 1 && k < cap } : {}) });
  m.make('Head', hd);
  const head = m.site('Head', hd, 1, Math.max(3, Math.round(headCounts.length * 0.55)), { down: true }), on = m.slope(body, 34), over = m.open('Head', hd, body, on, m.mid(body, on), { ways: ['up'], turn: at(head.spot, 'front') });
  explain(m, `Head: sew its open edge over Rnds ${over.from} to ${over.to} at the front of the shell, so that it stands upright. Stuff the neck well before you close the last gap.`);
  const g: Stage = { d, L, m, H, hw, head, body };
  face(g);
  const low = d.legs === 'eight' ? eightArms(g).low : lowLegs(g);
  const top = d.tail === 'fluke' ? finTail(g) : tail(g);
  if (d.extras.includes('spikes') || d.extras.includes('wings')) backParts({ ...g, head: body }, top);
  return { m, tall: Math.max(m.height(body.def), m.up(body, on) + m.height(hd) - 0.25 * neckR) - Math.min(0, low) };
}
