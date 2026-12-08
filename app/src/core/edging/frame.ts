/**
 * Mitred corners: an edging worked lengthwise round a rectangle (docs/edging_designer.md, "Corners").
 *
 * Row 1 is the ordinary heading, as long as the inner edge: 2·kW + 2·kH repeats + 1 stitch, every
 * side a whole number of repeats, so each corner falls on a block boundary — a stitch of every
 * layer. From Row 2 on a row is worked in segments: the four sides, which work their layer exactly
 * as a straight strip of kW (or kH) repeats does (their end stitches are the corners'), and the
 * corners between them, which increase. A corner is worked in the row's corner stitch: a stitch in
 * each stitch of the corner below and (a sts, ch 1, a sts) in its centre chain (in the corner stitch
 * itself on Row 2), so each row adds 2·a stitches at each corner. The strip begins and ends at the
 * fourth corner, split: the first and the last stitch of every row take a extra stitches, and the
 * two ends are sewn together into the fourth mitre.
 *
 * a mitred row whose centre is d from Row 1's centre is 2·d longer at each corner (8·d round the
 * four, 8·a stitches added per row), so a_j = round(d_j / stitch width) − (a of the rows before):
 * the running total of increases follows the distance, about 1 a row for sc, 2 for dc, 3 for tr.
 * The row check compares each row with that length.
 */
import type { Terms } from '../graph';
import { LAYERS, tchChains } from './layers';
import { compressSeq, skipWord, word, writeRow } from './emit';
import type { Entry, Height, Item, LayerKind, LayerParams, Op, StitchWord } from './types';

export interface Seg { kind: 'end' | 'side' | 'corner'; k: number; entries: Entry[] }

/** The stitch a layer's row turns its corners with: its main stitch. */
export function cornerStitch(kind: LayerKind, p: LayerParams, step: number): StitchWord {
  switch (kind) {
    case 'solid': return p.st ?? 'dc';
    case 'mesh': case 'vstitch': return p.st === 'tr' ? 'tr' : 'dc';
    case 'trefoil': return 'dc';
    case 'crab': return 'rsc';
    case 'arches': case 'fringe': case 'rings': case 'ring-band': case 'picot-arches': case 'knot-loops': return 'sc';
    case 'arch-fans': case 'graduated-fans': return step === 0 ? 'sc' : 'dc';
    default: return 'dc';
  }
}

/** Stitches added each side of a corner's centre for a row of this stitch over one as tall: its
 *  height in stitch widths, rounded (the generator rounds the running total instead). */
export function cornerArms(cs: StitchWord): number {
  return cs === 'tr' ? 3 : cs === 'dc' || cs === 'pc' || cs === 'cl' || cs === 'puff' ? 2 : 1;
}

const colsOf = (e: Entry) => (e.kind === 'st' ? 1 : e.len);

/** Row 1 (absolute order) cut at the corners: end, side, corner, side, corner, side, corner, side, end. */
export function frameSegments(row1: Entry[], width: number, sides: [number, number]): Seg[] {
  const [kW, kH] = sides;
  const ks = [kW, kH, kW, kH];
  const corners: number[] = [];
  let c = 0;
  for (let i = 0; i < 3; i++) { c += ks[i] * width; corners.push(c); }
  const last = c + kH * width;
  const segs: Seg[] = [{ kind: 'end', k: 0, entries: [] }];
  let col = 0, side = 0;
  for (const e of row1) {
    const cur = segs[segs.length - 1];
    if (col === 0) cur.entries.push(e);
    else if (col === last) segs.push({ kind: 'end', k: 0, entries: [e] });
    else if (corners.includes(col)) segs.push({ kind: 'corner', k: 0, entries: [e] });
    else {
      if (cur.kind !== 'side') segs.push({ kind: 'side', k: ks[side++], entries: [] });
      segs[segs.length - 1].entries.push(e);
    }
    if (col === 0 || col === last || corners.includes(col)) {
      if (e.kind !== 'st') throw new Error('a corner must fall on a stitch');
    }
    col += colsOf(e);
  }
  if (segs.length !== 9) throw new Error(`the frame did not divide into four sides (${segs.length} segments)`);
  return segs;
}

export interface FrameRow { body: string; segs: Seg[]; out: Entry[] }

/** One row of a frame over the segments of the row below (absolute order). */
export function frameRow(segs: Seg[], kind: LayerKind, params: LayerParams, period: number, step: number, forward: boolean, width: number, terms: Terms, arms?: number, stitchMm?: number): FrameRow {
  const def = LAYERS[kind];
  const cs = cornerStitch(kind, params, step);
  const a = arms ?? cornerArms(cs);
  const work = forward ? segs : segs.slice().reverse().map((s) => ({ ...s, entries: s.entries.slice().reverse() }));
  const texts: string[] = [];
  const outs: Seg[] = [];
  work.forEach((sg, si) => {
    let ops: Op[];
    const cols: number[] = [];
    let c = 0;
    for (const e of sg.entries) { cols.push(c); c += colsOf(e); }
    if (sg.kind === 'side') {
      const Ns = width * sg.k + 1;
      ops = [];
      for (const op of def.ops({ N: Ns, params, period, step, forward, stitchMm })) {
        if (op.kind === 'tch') continue;
        if (op.kind === 'work') {
          if (op.col === 0 || op.col === Ns - 1) continue;
          ops.push({ ...op, col: op.col - 1 });
        } else ops.push(op);
      }
      // a side that starts with chains bridging from the corner: they are the side's own
    } else if (sg.kind === 'corner') {
      const centre = sg.entries.findIndex((e) => e.kind === 'sp');
      const mid = centre >= 0 ? centre : (sg.entries.length - 1) / 2;
      if (!Number.isInteger(mid)) throw new Error('a corner without a centre');
      ops = sg.entries.map((e, i) => ({ kind: 'work' as const, col: cols[i], items: i === mid ? group(cs, a) : [{ st: cs }] }));
    } else {
      // the split fourth corner: the outermost stitch takes a extra
      const first = si === 0;
      const outer = first ? 0 : sg.entries.length - 1;
      ops = sg.entries.map((_, i) => ({ kind: 'work' as const, col: cols[i], items: [i === outer ? { st: cs, n: a + 1 } : { st: cs }] }));
      if (first) ops.unshift({ kind: 'tch', st: tchOf(cs), counts: false });
    }
    const w = writeRow(sg.entries, ops, terms, { uniform: def.uniform && sg.kind === 'side', across: false });
    texts.push(w.body);
    outs.push({ kind: sg.kind, k: sg.k, entries: w.out });
  });
  const absSegs = forward ? outs : outs.slice().reverse().map((s) => ({ ...s, entries: s.entries.slice().reverse() }));
  const out = outs.flatMap((s) => s.entries);
  return { body: joinFrame(texts), segs: absSegs, out };
}

function group(cs: StitchWord, a: number): Item[] {
  return [{ st: cs, ...(a > 1 ? { n: a } : {}) }, { ch: 1 }, { st: cs, ...(a > 1 ? { n: a } : {}) }];
}

function tchOf(cs: StitchWord): Height {
  return cs === 'tr' ? 'tr' : cs === 'hdc' ? 'hdc' : cs === 'sc' || cs === 'rsc' ? 'sc' : 'dc';
}
export const frameTch = (cs: StitchWord) => tchChains(tchOf(cs));

/** end, S1, C, S2, C, S3, C, S4, end — a square's equal sides as "[S, C] x3, S". */
function joinFrame(t: string[]): string {
  const [e0, s1, c1, s2, c2, s3, c3, s4, e1] = t;
  if (s1 === s2 && s2 === s3 && s3 === s4 && c1 === c2 && c2 === c3) return mergeRuns([e0, `[${s1}, ${c1}] x3`, s4, e1].join(', '));
  return mergeRuns(t.join(', '));
}

/** "dc in next 4 sts, dc in next st" where a side meets a corner → "dc in next 5 sts". */
export function mergeRuns(text: string): string {
  const re = /(^|, |\[)([a-z]+) in next (\d+ sts|st), \2 in next (\d+ sts|st)(?=,|\]|$)/;
  const n = (x: string) => (x === 'st' ? 1 : parseInt(x, 10));
  let s = text, m: RegExpExecArray | null;
  while ((m = re.exec(s))) s = s.slice(0, m.index) + `${m[1]}${m[2]} in next ${n(m[3]) + n(m[4])} sts` + s.slice(m.index + m[0].length);
  return s;
}

// ---- generator 2 (round 5): Row 1 turns the corners; increases sized from the foundation ----

/**
 * Generator 2's mitre. The inner edge is the foundation chain, sharp at the corners; a row whose top
 * stands Y above it is 2·Y longer at each corner (8·Y round the four). A row's course is its top
 * (the loops the next row works into), so the corner increases follow the running height of the row
 * tops, Row 1 included:
 *
 *   Row 1        (2a + 1) sts in each corner chain, a + 1 in the first and the last chain: 2a more
 *                at each corner (no chain: the chart reads the frame's corner columns from Row 2)
 *   Row 2        (a sts, ch 1, a sts) in each corner's centre stitch: 2a − 1 more stitches and a
 *                chain, which is a chain's width (not a stitch's)
 *   later rows   (a sts, ch 1, a sts) in the corner chain: 2a more stitches
 *   ends         a more each in every row (the split corner: 2a, no chain)
 *
 * a is chosen by the running total: the corner's gain so far (in mm, from the stitch and chain
 * widths) against 2·Y. (Generator 1 sized the increases from Row 1's centre line, gave Row 1 none,
 * took Row 2's corner as 2a and the corner chain as a stitch: Row 2 came out about 9 % short of its
 * place round the corners, and the inner corner could not be sharp.)
 */
export const MITRE_GEN = 2;

/** A heading row worked round the frame's inner corners (generator 2). */
export function frameHeading(h: 'sc' | 'dc' | 'mesh' | 'arches', straight: Entry[], width: number, sides: [number, number], a: number, terms: Terms): { text: string; out: Entry[]; segs: Seg[]; chains: number } {
  const segs0 = frameSegments(straight, width, sides);
  const st: StitchWord = h === 'sc' || h === 'arches' ? 'sc' : 'dc';
  const w = word(st, terms), sk = skipWord(terms);
  const skipped = st === 'sc' ? 1 : 3;
  let chains = skipped;
  // phrases per segment: a run of one stitch per chain, a group in one chain, or a chain bar
  const segText = (entries: Entry[], mult: (i: number) => number, first: boolean): string => {
    const ph: string[] = [];
    let run = 0;
    const flush = () => { if (run) ph.push(`${w} in next ${run > 1 ? `${run} ch` : 'ch'}`); run = 0; };
    entries.forEach((e, i) => {
      if (e.kind === 'sp') { flush(); ph.push(`ch ${e.len}, ${sk} next ${e.len} ch`); chains += e.len; return; }
      chains++;
      const m = mult(i);
      if (first && i === 0) { ph.push(`${m > 1 ? `${m} ` : ''}${w} in ${skipped === 1 ? '2nd' : '4th'} ch from hook`); return; }
      if (m === 1) { run++; return; }
      flush(); ph.push(`${m} ${w} in next ch`);
    });
    flush();
    return compressSeq(ph).join(', ');
  };
  const out: Seg[] = segs0.map((sg) => {
    if (sg.kind === 'side') return { ...sg, entries: sg.entries.slice() };
    const n = sg.kind === 'corner' ? 2 * a + 1 : a + 1;
    return { ...sg, entries: Array.from({ length: n }, () => ({ kind: 'st' as const, st })) };
  });
  const texts = segs0.map((sg, si) => segText(sg.entries, () => (sg.kind === 'corner' ? 2 * a + 1 : sg.kind === 'end' ? a + 1 : 1), si === 0));
  return { text: `ch ${chains}, ${joinFrame(texts)}`, out: out.flatMap((s) => s.entries), segs: out, chains };
}
