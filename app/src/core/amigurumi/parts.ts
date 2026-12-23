/**
 * Parts crocheted into the free loops a ridge leaves (loops.ts): for now a skirt or brim. Pure; no DOM.
 *
 * A ridge round worked in back loops only leaves the front loops of the round below it free, N of
 * them (the stitch count of that round). The skirt is worked later into those loops: join new yarn
 * in one of them, one stitch in each, round and round. So its first round has exactly N stitches
 * and starts on a circle of radius ρ0 = N·w/2π, the body's radius there.
 *
 * Its shape is its own small profile, a straight line from the ridge: `lengthMm` long, at
 * `flareDeg` from the axis (0: a straight tube hanging along the body; 90: a flat disc sticking
 * straight out, a brim), pointing down or up in the drawing. Round 1 goes into the loops and keeps
 * the count; round k ≥ 2 sits (k − 1) round heights along the line and takes round(2π·r/w)
 * stitches, with the generator's usual limits (at most ≈1.2 × the flat rate more per round, at most
 * doubling or halving, at least 4). An optional last round of reverse sc gives a corded edge.
 *
 * The part is its own piece, worked straight into the body (notation.md 3.13, spec/project.md
 * "Working into a round of another piece"): its Rnd 1 is `sc in flo of each st of Rnd 12 of Body`
 * (`blo` when the free loop is the back one), and the pattern makes both pieces (`make Body: Body.`,
 * `make Skirt: Skirt.`). The compiler anchors each stitch of that round in the body's stitch, so the
 * attachment is in the graph. (Until 2026-12-08 the notation could not say this, and the part
 * started from a stand-in chain ring with a comment.)
 */
import { compressUnits, spreadEvenly, type AmiStitch, type EmitRound } from './rounds';
import type { LoopChoice, PartSpec } from './loops';
import { realiseCounts } from './revolve';

const TAU = 2 * Math.PI;

export interface PartRound { n: number; count: number; change: number; text: string }

export interface PartResult {
  /** Piece name in the pattern ("Skirt"). */
  name: string;
  spec: PartSpec;
  /** The body round whose free loops it is worked into, and the ridge round that left them. */
  of: number;
  ridge: number;
  loop: LoopChoice;
  /** Stitches of round 1 = free loops of round `of`. */
  loops: number;
  rounds: PartRound[];
  /** Drawn line of the part and what its counts make (mm, the body's frame). */
  target: { r: number; z: number }[];
  realised: { r: number; z: number }[];
  /** Pattern lines of the piece (comments, rounds). */
  before: string[];
  emit: EmitRound[];
  notes: string[];
}

/** A piece name the notation accepts: letters, digits and spaces, capitalised; never the body's. */
export function partPieceName(label: string | undefined, taken: string[]): string {
  // cut to 24 characters first, then trim: a cut can end on a space (no space before the colon)
  let base = (label ?? '').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24).trim();
  if (!base || /^a later part$/i.test(base)) base = 'Skirt';
  base = base.charAt(0).toUpperCase() + base.slice(1);
  let name = base, k = 2;
  while (taken.some((t) => t.toLowerCase() === name.toLowerCase())) name = `${base} ${k++}`;
  return name;
}

export function generatePart(o: {
  spec: PartSpec; name: string; of: number; ridge: number; loop: LoopChoice; loops: number;
  attach: { r: number; z: number }; w: number; h: number; stitch: AmiStitch; stagger: boolean;
  /** The make name of the body piece (the name after "of Rnd n of"). Default 'Body'. */
  body?: string;
  /** The part points back towards the body's Rnd 1 (a skirt on a body worked from the feet up). */
  back?: boolean;
}): PartResult {
  const { spec, w, h, stitch } = o;
  const body = o.body ?? 'Body';
  // round 1 has one stitch in each free loop: exactly the count of the body's round
  const N0 = o.loops;
  const r0 = (N0 * w) / TAU;
  const a = (Math.max(0, Math.min(120, spec.flareDeg)) * Math.PI) / 180;
  const dz = spec.down ? -1 : 1;
  const len = Math.max(h, spec.lengthMm);
  const u = { r: Math.sin(a), z: dz * Math.cos(a) };
  const rate = (TAU * h) / w;
  const cap = Math.max(1, Math.round(rate * 1.2));
  // Round 1 has one stitch in each free loop, so it cannot widen: it is a collar of N0 stitches whose
  // tops lie straight above (or below) its bases, h along the body's axis. Along the drawn line that
  // collar covers h·|cos a| (all of it for a straight skirt, none for a flat brim); round k ≥ 2 sits
  // (k − 1)·h further on, and there are as many rounds as reach the end of the line nearest. (Audit 2:
  // round k was placed at (k − 1)·h whatever the angle, so a skirt stopped one round short and a brim
  // got its counts one round late.)
  const s1 = h * Math.abs(Math.cos(a));
  const K = Math.max(1, 1 + Math.round((len - s1) / h));
  const notes: string[] = [];

  const counts = [N0];
  let capped = false;
  for (let k = 2; k <= K; k++) {
    const s = s1 + (k - 1) * h;
    const r = Math.max(0, r0 + u.r * s);
    const prev = counts[counts.length - 1];
    let n = Math.round((TAU * r) / w);
    if (n - prev > cap) { n = prev + cap; capped = true; }
    if (prev - n > cap) { n = prev - cap; capped = true; }
    n = Math.min(n, 2 * prev);
    n = Math.max(n, Math.ceil(prev / 2), 4);
    counts.push(n);
  }
  if (capped) notes.push(`The ${o.name.toLowerCase()} flares faster than a flat disc can grow; its counts are capped, so it ruffles less than drawn.`);
  if (a > Math.PI / 2 + 1e-9) notes.push(`At more than 90° the ${o.name.toLowerCase()} turns back on itself; it needs blocking or a stiff edge to hold that shape.`);

  const history: number[][] = [];
  const rounds: PartRound[] = [];
  const free = o.loop === 'flo' ? 'blo' : 'flo'; // the loop the ridge round left free
  const emit: EmitRound[] = [];
  for (let i = 0; i < counts.length; i++) {
    let text: string;
    if (i === 0) text = `${stitch} in ${free} of each st of Rnd ${o.of} of ${body}`;
    else {
      const res = spreadEvenly(counts[i - 1], counts[i], { stagger: o.stagger, history });
      if (res.angles.length) history.unshift(res.angles);
      text = compressUnits(res.units, stitch);
    }
    rounds.push({ n: i + 1, count: counts[i], change: i ? counts[i] - counts[i - 1] : counts[i], text });
    emit.push({ count: counts[i], text });
  }
  if (spec.edge === 'rsc') {
    const n = counts[counts.length - 1];
    rounds.push({ n: rounds.length + 1, count: n, change: 0, text: 'rsc in each st around' });
    emit.push({ count: n, text: 'rsc in each st around', before: ['Edge: reverse sc (worked left to right if you crochet right-handed) gives a corded edge.'] });
  }
  emit[emit.length - 1].trailing = 'fasten off';

  const lp = o.loop === 'flo' ? 'back' : 'front';
  const before = [
    `${o.name}: worked into the ${N0} free ${lp} loops of Rnd ${o.of} of the Body (left free by Rnd ${o.ridge}, worked in ${o.loop === 'flo' ? 'front' : 'back'} loops only).`,
    `Join new yarn in any free ${lp} loop of Rnd ${o.of} of the ${body} and work Rnd 1 into those loops, one ${stitch} in each (${N0}).`,
    `${spec.flareDeg <= 5 ? 'It hangs straight' : spec.flareDeg >= 85 && spec.flareDeg <= 95 ? 'It sticks straight out, like a brim' : `It flares out at about ${Math.round(spec.flareDeg)}° from the body's axis`}, ${(len / 10).toFixed(1)} cm long, pointing ${spec.down ? 'down' : 'up'} in the drawing.`,
  ];
  // New rounds grow away from the loops with the right side facing you. For a part that points back towards Rnd 1
  // that is the body's outside only with the body held the other way up. (Free back loops lie inside the body.)
  if (o.back && o.loop === 'blo') before.push(`Hold the ${body} upside down for this, its Rnd 1 at the top: then the right side of the ${o.name.toLowerCase()} ends up on the outside.`);
  if (emit.length) emit[0].before = [...before.slice(2)];
  const target = [{ r: r0, z: o.attach.z }, { r: Math.max(0, r0 + u.r * len), z: o.attach.z + u.z * len }];
  // the side of the attachment the part goes to: down or up, and past 90° back the other way
  const side = Math.abs(u.z) > 1e-9 ? Math.sign(u.z) : dz;
  const realised = realiseCounts({
    counts: counts.slice(), w, h, closedStart: false, closedEnd: false,
    startRadius: r0, z0: o.attach.z, dirs: counts.map(() => side),
  });
  if (spec.edge === 'rsc') {
    // reverse sc is a cord along the edge, about half a round thick, not another band a round tall:
    // drawn as the edge carried on by h/2 in the direction of the last band
    const e = realised[realised.length - 1], q = realised[realised.length - 2];
    const d = Math.hypot(e.r - q.r, e.z - q.z) || 1;
    realised.push({ r: Math.max(0, e.r + ((e.r - q.r) / d) * 0.5 * h), z: e.z + ((e.z - q.z) / d) * 0.5 * h });
  }
  return {
    name: o.name, spec, of: o.of, ridge: o.ridge, loop: o.loop, loops: N0, rounds, target, realised,
    before: before.slice(0, 2), emit, notes,
  };
}

/**
 * Where a part has to pass over a wider place of its body: the body's radius over the part's at the same height,
 * at the height where that is largest. Null when the part is nowhere beside the body.
 */
export function tightest(part: { r: number; z: number }[], body: { r: number; z: number }[]): { ratio: number; part: number; body: number } | null {
  let worst: { ratio: number; part: number; body: number } | null = null;
  for (const q of part.slice(1)) {
    let r = 0;
    for (let k = 0; k + 1 < body.length; k++) {
      const a = body[k], b = body[k + 1];
      if ((a.z - q.z) * (b.z - q.z) <= 0 && a.z !== b.z) r = Math.max(r, a.r + ((q.z - a.z) / (b.z - a.z)) * (b.r - a.r));
    }
    if (r > 0 && q.r > 0 && r / q.r > (worst?.ratio ?? 0)) worst = { ratio: r / q.r, part: q.r, body: r };
  }
  return worst;
}
/**
 * From this ratio on a part may bunch up at its join instead of hanging. Measured with the Stuffed view on 200
 * skirts (5 bodies, 4 places, 5 flares, 2 lengths): none below it bunches up, about half of those above do.
 */
export const NARROW = 1.15;
