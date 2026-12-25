/** From a choice to a written pattern. Counts and words only; the shape in space comes afterwards (shape.ts). */
import { hookLabel } from '../amigurumi';
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { NAMES } from './about';
import { bandSet, type BandPiece, type BandSet } from './band';
import { coralPiece, reefPlan, CORAL_COLOURS, type CoralPiece, type ReefPlan } from './coral';
import { knotOf, type KnotId } from './curves';
import { barPlan, mugPlan, type HandlePlan } from './handles';
import { kleinPlan, type KleinPlan } from './klein';
import { circleStitches, rimStitches } from './laws';
import { Rounds, roundLines, type Rnd } from './rounds';
import { seifertPlan, type SeifertPlan } from './seifert';
import { torusRounds, tubeRounds } from './tube';
import { yarnsOf } from './colours';
import { PIECES, type MathDesign, type PieceId, type Yarn } from './types';

/** What the solver has to know beside the stitches. */
export type Making =
  | { kind: 'band'; pieces: BandPiece[] } | { kind: 'klein'; plan: KleinPlan } | { kind: 'torus' } | { kind: 'handles'; plan: HandlePlan } | { kind: 'knot'; id: KnotId }
  | { kind: 'seifert'; plan: SeifertPlan } | { kind: 'free'; stem: boolean; stuffed: boolean; /** rounds that stay round */ calm: number } | { kind: 'reef'; plan: ReefPlan };
export interface MathPlan { design: MathDesign; title: string; text: string; making: Making; params: ParamSet; yarns: Yarn[] }

export const MATHS_SOURCE = 'generated (mathematical pieces)';
export const DEFAULTS: Omit<MathDesign, 'piece'> = { size: 2, every: 4, curl: 2, form: 'lettuce', seed: 1, yarnId: paramsFile.default_set, colours: 'lagoon' };
export const mathDesign = (piece: PieceId, over: Partial<MathDesign> = {}): MathDesign => ({ ...DEFAULTS, ...(piece === 'trumpet' ? { size: 1, every: 6 } : piece === 'hyperbolic' ? { size: 3 } : piece === 'reef' ? { seed: 7 } : {}), colours: piece === 'coral' || piece === 'reef' ? 'reef' : 'lagoon', ...over, piece });
/** The largest size of each piece. */
export const mostOf = (p: PieceId): number => (p === 'hyperbolic' || p === 'trumpet' || p === 'coral' ? 5 : 3);
const KNOT: Partial<Record<PieceId, KnotId>> = { unknot: 'unknot', trefoil: 'trefoil', trefoilleft: 'trefoilleft', eight: 'eight', hopf: 'hopf', solomon: 'solomon', borromean: 'borromean' };
const TIE: Partial<Record<PieceId, string[]>> = {
  unknot: ['Lay the tube in the shape of the picture, always on top of what is lying there already, and bring its end up and round to the beginning.'],
  trefoil: ['Tie one ordinary overhand knot in the tube, as in the picture; its mirror image is the left-handed one. Then bring the ends together.'],
  trefoilleft: ['Tie one ordinary overhand knot in the tube, as in the picture; its mirror image is the right-handed one. Then bring the ends together.'],
  eight: ['Tie a figure of eight in the tube: make a loop, take the end once behind the long part, and down through the loop from the front. Then bring the ends together.'],
};
const RINGS: Partial<Record<PieceId, string[][]>> = {
  hopf: [[], ['Pass the second tube through the first ring before you close it.']],
  solomon: [[], ['Pass the second tube through the first ring, once round it, and through again, before you close it: the two rings hold each other twice.']],
  borromean: [
    ['The first ring. Close it, and lay it flat.'],
    ['The second ring goes round the first like a belt, over the top of its two long sides and below them, and never through it.'],
    ['The third ring goes down through the first on one side of the belt, under the belt, up through the first on the other side, and closes over the belt.'],
  ],
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number.isFinite(v) ? v : a)));
/** A design as it can be made: every number within its limits. */
export function settled(d: MathDesign): MathDesign {
  const piece = PIECES.includes(d.piece) ? d.piece : 'mobius';
  return { ...d, piece, size: clamp(d.size, 1, mostOf(piece)), every: clamp(d.every, 1, 9), curl: clamp(d.curl, 1, 3), seed: Math.max(1, Math.floor(Number.isFinite(d.seed) ? d.seed : 1) >>> 0 || 1), yarnId: paramSetById(d.yarnId) && !/thread/.test(paramSetById(d.yarnId)!.yarn_weight) ? d.yarnId : paramsFile.default_set };
}

/** Counts of a disc of the hyperbolic plane: the circle's law near the middle, and from where it has settled the plain rule. */
export function planeRounds(every: number, rounds: number, w: number, h: number): Rnd[] {
  const p = new Rounds(); p.ring(Math.max(6, Math.round(circleStitches(every, 1, w, h)))); let rule = false;
  while (p.rounds < rounds) {
    const want = Math.round(circleStitches(every, p.rounds + 1, w, h));
    if (!rule && p.rounds > 3 && want - p.count <= (1.05 * p.count) / (every + 1)) { rule = true; p.half(every).say(`From here on it is one rule, round and round without minding where a round begins: ${every} sc, then an increase.`); }
    if (rule) p.rule(every); else p.to(want);
  }
  return p.list;
}
/** The same rule from a narrow tube: the trumpet, to where its edge lies flat, and `beyond` rounds more. */
export function trumpetRounds(every: number, beyond: number, w: number, h: number): Rnd[] {
  const p = new Rounds(), rim = rimStitches(every, w, h); p.ring(6).say(`One rule from the start: ${every} sc, then an increase, on and on round the spiral.`);
  while (p.count * ((every + 2) / (every + 1)) <= rim) p.rule(every);
  if (beyond) { p.say('Here the trumpet’s edge is as wide as it can be and still be smooth. Go on by the same rule, and it ruffles.'); p.rule(every, beyond); }
  return p.list;
}

interface Part { name: string; lines: string[]; make?: string[] }
const lineOf = (d: MathDesign): string => `${d.piece}; size ${d.size}; every ${d.every}; curl ${d.curl}; form ${d.form}; no. ${d.seed}; colours ${d.colours}`;
/** The design a saved pattern says it is, from its `source:` line; null for any other. */
export function readSource(source: string | undefined, yarnId?: string): MathDesign | null {
  if (!source?.startsWith(MATHS_SOURCE)) return null;
  const f = source.slice(MATHS_SOURCE.length).split(/[;:]/).map((v) => v.trim()).filter(Boolean), num = (k: string, v: number) => Number(f.find((q) => q.startsWith(`${k} `))?.slice(k.length + 1) ?? v), word = (k: string, v: string) => f.find((q) => q.startsWith(`${k} `))?.slice(k.length + 1) ?? v;
  const piece = f[0] as PieceId; if (!PIECES.includes(piece)) return null;
  return settled({ piece, size: num('size', 2), every: num('every', 4), curl: num('curl', 2), form: word('form', 'lettuce') as MathDesign['form'], seed: num('no.', 1), colours: word('colours', 'lagoon'), yarnId: yarnId ?? DEFAULTS.yarnId });
}

export function planMaths(design: MathDesign): MathPlan {
  const d = settled(design), params = paramSetById(d.yarnId)!, sc = params.stitches.sc, w = sc.width, h = sc.height, yarns = yarnsOf(d.colours), K = (k: number) => 'ABCDEF'[k], parts: Part[] = [], notes: string[] = []; let making: Making;
  const single = (lines: string[]) => parts.push({ name: '', lines });
  switch (d.piece) {
    case 'mobius': case 'hopfband': case 'trefoilband': case 'half': case 'third': case 'chain': {
      const set: BandSet = d.piece === 'half' || d.piece === 'third' || d.piece === 'chain' ? d.piece : 'one', twists = d.piece === 'hopfband' ? 2 : d.piece === 'trefoilband' ? 3 : 1;
      const cowl = Math.round((d.size === 1 ? 190 : d.size === 2 ? 420 : 640) / w), around = d.piece === 'chain' ? 24 + 6 * d.size : twists > 1 ? 54 + 18 * d.size : cowl, height = d.piece === 'chain' ? 2 : twists > 1 ? 3 + (twists === 2 ? 2 : 0) : d.size === 1 ? 2 : d.size === 2 ? 4 : 8;
      const pieces = bandSet(set, around, set === 'third' ? Math.max(3, height) : height, twists, 'sc', h); making = { kind: 'band', pieces };
      pieces.forEach((p, k) => {
        // the middle line of the whole band is the edge along which the long band was cut
        const main = set === 'chain' ? K(k % 5) : 'A', line = set === 'chain' ? main : 'B', edge = twists > 1, body = roundLines(p.rounds), recolour = (l: string, i: number) => l.replace(/^(Rnds? [\d-]+):/, `$1 (${i}):`.replace(`(${i})`, `(${i === 0 ? line : main})`));
        let n = 0; const lines = body.map((l) => { if (l.startsWith('#')) return l; const k0 = n++; if (set === 'third' && k === 0) return k0 === 0 ? l.replace(/^(Rnds? [\d-]+):/, '$1 (C):') : l; return k0 === 0 || k0 === 1 ? recolour(l, k0) : l; });
        const chain = set === 'third' && k === 0 ? 'C' : line;
        // the edge in a colour of its own: the last round by itself
        if (edge) splitLast(lines, twists === 2 ? 'C' : 'B', twists === 2 ? undefined : 'A');
        const col = edge && twists === 3 ? 'A' : chain;
        if (edge && twists === 3) lines.forEach((l, i) => { lines[i] = l.replace(/^(Rnd 1) \(B\):/, '$1:').replace(/^(Rnds? (?:2|2-\d+)) \(A\):/, '$1:'); });
        parts.push({ name: pieces.length > 1 ? p.name : '', lines: [...(p.first ? [`# ${p.first}`] : []), `Foundation (${col}): ch ${p.around}, join to form ring.`, ...lines] });
      });
      if (set === 'one' && twists === 1) notes.push('Every pattern in the round says: join, being careful not to twist. Here you twist on purpose.');
      if (d.piece === 'trefoilband') notes.push('Twist it as in the picture; the other way round its edge is the left-handed trefoil.');
      break;
    }
    case 'klein': case 'kleinhat': {
      const hat = d.piece === 'kleinhat', st = hat ? 'hdc' : 'sc', q = params.stitches[st], head = [500, 540, 580][d.size - 1], p = kleinPlan(hat ? 'hat' : 'bottle', d.size, st, q.width, q.height, Math.round((0.94 * head) / q.width));
      making = { kind: 'klein', plan: p }; parts.push({ name: 'Bottle', lines: roundLines(p.bottle, 'A') }, { name: 'Funnel', lines: roundLines(p.funnel, 'B') });
      notes.push(hat ? `For a head of about ${head / 10} cm. The head goes into the lining, from below.` : 'A little stuffing between the walls and in the neck, put in through the slit, helps it stand.'); break;
    }
    case 'torus': making = { kind: 'torus' }; single(roundLines(torusRounds(12 + 6 * d.size, 10 + 2 * d.size, w, h).rounds, 'A')); break;
    case 'double': case 'triple': case 'mug': {
      const p = d.piece === 'mug' ? mugPlan(d.size, w, h) : barPlan(d.piece === 'double' ? 1 : 2, w, h, d.size); making = { kind: 'handles', plan: p };
      parts.push({ name: p.body.name, lines: roundLines(p.body.rounds, 'A') }, ...p.handles.map((q, k) => ({ name: q.name, lines: roundLines(q.rounds, K(1 + k)) }))); break;
    }
    case 'unknot': case 'trefoil': case 'trefoilleft': case 'eight': case 'hopf': case 'solomon': case 'borromean': {
      const id = KNOT[d.piece]!, k = knotOf(id), n = 4 + 2 * d.size, thick = (n * w) / Math.PI, rows = Math.round((1.75 * k.rope * thick) / k.rings / h); making = { kind: 'knot', id };
      for (let q = 0; q < k.rings; q++) { const r = tubeRounds(n, rows), last = r[r.length - 1]; r[r.length - 1] = { ...last, before: [...(k.rings > 1 ? RINGS[d.piece]?.[q] ?? [] : TIE[d.piece] ?? []), ...(last.before ?? [])] }; parts.push({ name: k.rings > 1 ? `Ring ${q + 1}` : '', lines: roundLines(r, K(q === 0 ? 0 : q === 1 ? 1 : 2)) }); }
      notes.push(`The tube is ${Math.round((rows * h * k.rings) / thick)} times as long as it is thick${k.rings > 1 ? ', all rings together' : ''}.${id === 'unknot' || k.rope < 4 ? '' : ` With less than about ${Math.round(k.rope)} times it could not be ${k.rings > 1 ? 'linked' : 'tied'} at all.`}`); break;
    }
    case 'seifert': case 'trousers': {
      const p = seifertPlan(4 + d.size, d.piece === 'seifert'); making = { kind: 'seifert', plan: p };
      for (const n of ['Top', 'Bottom']) parts.push({ name: n, lines: roundLines(p.disc, 'A') }); for (const s of p.strips) parts.push({ name: s.name, lines: roundLines(s.rows).map((l) => l.replace(/^Rnd/, 'Row')) }); break;
    }
    case 'hyperbolic': making = { kind: 'free', stem: false, stuffed: false, calm: 0 }; single(roundLines(planeRounds(d.every, Math.round((2.1 + 0.28 * d.size) * Math.sqrt(d.every + 1.5) + 1.4 * d.size), w, h), 'A')); break;
    case 'trumpet': { const more = [0, 2, 3, 4, 5][d.size - 1], r = trumpetRounds(d.every, more, w, h); making = { kind: 'free', stem: true, stuffed: false, calm: r.length - more }; single(roundLines(r, 'A')); break; }
    case 'coral': { const p: CoralPiece = coralPiece(d.form, d.size, d.curl, w, h); making = { kind: 'free', stem: d.form !== 'brain' && d.form !== 'plate', stuffed: p.stuffed, calm: 0 }; single(roundLines(p.rounds, 'A')); break; }
    case 'reef': {
      const p = reefPlan(d.size, d.curl, d.seed, w, h); making = { kind: 'reef', plan: p }; parts.push({ name: 'Rock', lines: roundLines(p.rock.rounds, 'F') });
      for (const q of p.defs) parts.push({ name: q.name, lines: roundLines(q.piece.rounds, K((q.colour - 1) % CORAL_COLOURS)), make: p.parts.filter((v) => v.def === q.name).map((v) => v.name) });
      notes.push('Sew the rock’s corals on where they look well: frills, brains, cups and plates by their first round, fingers by their open end, stuffed. The picture shows one way.'); break;
    }
  }
  if (d.piece === 'seifert') notes.push('Twist all three strips as in the picture; the other way round the edge is the left-handed trefoil.');
  if (making.kind === 'torus' || making.kind === 'handles' || making.kind === 'knot' || making.kind === 'reef') notes.push('Work tightly where you stuff, with a smaller hook if need be: the stuffing should not show.');
  const title = d.title?.trim() || NAMES[d.piece].name, used = yarns.filter((y) => parts.some((p) => p.lines.some((l) => new RegExp(`\\(${y.key}\\):|change to ${y.key}\\b`).test(l))));
  const head = [`title: ${title}`, 'terms: US', 'notation: 2', `yarn: ${params.yarn_weight}`, `hook: ${hookLabel(params.hook_mm)}`, `params: ${params.id}`, `colors: ${used.map((y) => `${y.key} ${y.name} ${y.hex}`).join('; ')}`, `source: ${MATHS_SOURCE}: ${lineOf(d)}`, 'license: CC0-1.0', `notes: ${[NAMES[d.piece].what, ...notes].join(' ')} Worked in a spiral${d.piece === 'seifert' || d.piece === 'trousers' ? ', the strips in rows' : ''}; mark the first stitch of each round. Sizes are estimates.`, ''];
  const body: string[] = [];
  if (parts.length === 1) body.push(...parts[0].lines);
  else {
    for (const p of parts) body.push(`piece ${p.name}:`, ...p.lines, '');
    for (const p of parts) for (const m of p.make ?? [p.name]) body.push(`make ${m}: ${p.name}.`);
  }
  return { design: d, title, text: `${[...head, ...body].join('\n')}\n`, making, params, yarns };
}
/** The last round out of a run of equal ones and into a colour of its own (`edge`); `first`: what the line before it stays in. */
function splitLast(lines: string[], edge: string, first?: string): void {
  void first; const i = lines.length - 1; lines[i] = lines[i].replace(/^(Rnd \d+)(?: \(\w\))?:/, `$1 (${edge}):`);
}
