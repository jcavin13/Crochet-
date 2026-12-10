/**
 * Crosswise edgings (method 2 of docs/edging_designer.md): short rows worked across the width of the
 * edging, so the strip grows in length a few rows at a time and can be made as long as wanted
 * without counting a foundation chain.
 *
 *   Row 1      the band's first row on a short foundation chain (dc, or open mesh)
 *   Row 2      the band, then a chain loop at the free side
 *   odd rows   a fan of dc (or dc with picots) into that loop, then the band back to the straight side
 *   even rows  the band, a new loop, and "leave rem sts unworked": the fan of the row below is left
 *              (notation 3.15 short rows) and stands out at the free side
 *   last row   along the straight side: sc in each row end (3.15 row ends) — the heading, sewn on.
 *
 * Every band row is one of the lengthwise layers (solid dc, open mesh, V-stitch) worked over the band's
 * W columns, so its stitch count never changes. The length check of a lengthwise row does not apply
 * (the rows are short and run across); what is checked instead is that each fan fills the curve it
 * makes (a half circle on two rows) without ruffling, and that the row-end heading keeps the length.
 */
import { compilePattern } from '../notation';
import { estimateYarn } from '../yarn';
import { stitchParam, type ParamSet } from '../params';
import type { Terms } from '../graph';
import { LAYERS } from './layers';
import { countText, inTerms, word, writeRow } from './emit';
import { headingRow } from './generate';
import { SCALLOP_MAX, classify } from './check';
import type { CrossShape, CrosswiseParams, EdgingResult, EdgingRow, EdgingSpec, Entry, Item, Op } from './types';

export const CROSS_BANDS: { id: CrosswiseParams['band']; label: string }[] = [
  { id: 'solid', label: 'dc' },
  { id: 'mesh', label: 'Open mesh' },
  { id: 'vstitch', label: 'V-stitch' },
];

export const DEFAULT_CROSSWISE: CrosswiseParams = { band: 'solid', size: 5, fan: 7, loop: 5 };

const periodOf = (b: CrosswiseParams['band']) => (b === 'mesh' ? 3 : b === 'vstitch' ? 4 : 1);
/** Stitches across the band. */
export function bandWidth(c: CrosswiseParams): number {
  return c.band === 'solid' ? Math.max(3, Math.round(c.size)) : periodOf(c.band) * Math.max(1, Math.round(c.size)) + 1;
}

/** The fan's items: n dc, or with two picots parting it in three. */
export function fanItems(c: CrosswiseParams): Item[] {
  const n = c.fan;
  if (!c.picots) return [{ st: 'dc', n }];
  const a = Math.floor(n / 3), b = n - 2 * a;
  const dc = (k: number): Item => (k > 1 ? { st: 'dc', n: k } : { st: 'dc' });
  return [dc(a), { picot: 3 }, dc(b), { picot: 3 }, dc(a)];
}

/** Repeats (fans) for the spec's length: one fan per two rows of band. */
export function crossRepeats(spec: EdgingSpec, P: ParamSet): number {
  const L = spec.length;
  const pair = (spec.crosswise?.shape === 'fan2' ? 4 : 2) * stitchParam(P, 'dc').height;
  if (L.mode === 'repeats') return Math.max(1, Math.min(60, Math.round(L.repeats)));
  if (L.mode === 'cm') return Math.max(1, Math.min(60, Math.round((L.cm * 10) / pair)));
  return Math.max(1, Math.min(60, Math.round(((L.mode === 'square' ? L.sideCm : L.widthCm) * 10) / pair)));
}

/** generator 2's two-row fan: 'Q' the band back from the loop, 'P' the band out and the fan in the
 *  loop two rows down, 'R' (dc, ch 1) round the fan and the band back */
type RowKind = 'heading' | 'A' | 'A0' | 'B' | 'Bs' | 'C' | 'D' | 'Q' | 'P' | 'R' | 'Bw' | 'Aw' | 'finish';
interface CrossRow { label: string; text: string; out: Entry[]; kind: RowKind; corner?: number; k?: number }

/** The shapes of the free side; the loop shapes are worked into a chain loop made by the row before. */
export const CROSS_SHAPES: { id: CrossShape; label: string; blurb: string }[] = [
  { id: 'fan', label: 'Fan', blurb: 'A fan of dc in a chain loop every second row.' },
  { id: 'graduated', label: 'Graduated point', blurb: 'sc, hdc, dc…, hdc, sc in the loop: a soft point.' },
  { id: 'picot-point', label: 'Picot point', blurb: 'Stitches rising to a tr pair with a picot at the tip, in the loop.' },
  { id: 'shell', label: 'Shell', blurb: 'No loop: a shell worked into the band\'s end stitch every second row.' },
  { id: 'fan2', label: 'Two-row fan', blurb: 'A fan in the loop, then a row of (dc, ch 1) round it: a deeper scallop every four rows.' },
];
const loopShape = (sh: CrossShape) => sh === 'fan' || sh === 'graduated' || sh === 'picot-point';

/** The stitches of the shape's (first) row. */
export function shapeItems(c: CrosswiseParams): Item[] {
  const F = c.fan, sh = c.shape ?? 'fan';
  const dc = (k: number): Item[] => (k <= 0 ? [] : [k > 1 ? { st: 'dc', n: k } : { st: 'dc' }]);
  if (sh === 'graduated') return [{ st: 'sc' }, { st: 'hdc' }, ...dc(Math.max(1, F - 4)), { st: 'hdc' }, { st: 'sc' }];
  if (sh === 'picot-point') {
    const k = Math.max(0, Math.floor((F - 6) / 2));
    return [{ st: 'sc' }, { st: 'hdc' }, ...dc(k), { st: 'tr' }, { picot: 3 }, { st: 'tr' }, ...dc(k), { st: 'hdc' }, { st: 'sc' }];
  }
  return fanItems(c);
}
const itemCount = (its: Item[]) => its.reduce((n, it) => n + ('st' in it ? it.n ?? 1 : 0), 0);

function bandOps(c: CrosswiseParams, W: number, forward: boolean, shift: number, counting: boolean): Op[] {
  const def = LAYERS[c.band === 'solid' ? 'solid' : c.band];
  const ops = def.ops({ N: W, params: { st: 'dc' }, period: periodOf(c.band), step: 0, forward });
  return ops.map((op): Op => {
    if (op.kind === 'tch') return counting ? op : { kind: 'work', col: shift, items: [{ st: 'dc' }] };
    if (op.kind === 'work') return { ...op, col: op.col + shift };
    return op;
  });
}

/** Entries of `input` covering its first `cols` columns. */
function take(input: Entry[], cols: number): number {
  let k = 0, c = 0;
  while (c < cols && k < input.length) { const e = input[k++]; c += e.kind === 'st' ? 1 : e.len; }
  if (c !== cols) throw new Error('the band does not divide at the corner');
  return k;
}

/** `ks` (generator 2): the outer stitches each pair of short rows works, in order, when they differ */
export interface CornerPlan { s: number; m: number; angle: number; ks?: number[] }
/**
 * A corner turned with short rows: m pairs of rows worked over the outer W − s band stitches only,
 * pivoting on the s inner stitches (held, picked up by the row after). The wedge opens the outer
 * edge by 2·m row heights at W − s stitch widths from the pivot: an angle of 2·m·h / ((W − s)·w).
 * The plan closest to 90°.
 */
export function cornerPlan(W: number, P: ParamSet): CornerPlan {
  const h = stitchParam(P, 'dc').height, w = stitchParam(P, 'dc').width;
  let best: CornerPlan = { s: 1, m: 1, angle: 0 };
  for (let s = 1; s <= W - 2; s++) for (let m = 1; m <= 4; m++) {
    const angle = (2 * m * h) / ((W - s) * w);
    if (!best.angle || Math.abs(angle - Math.PI / 2) < Math.abs(best.angle - Math.PI / 2)) best = { s, m, angle };
  }
  return best;
}

/** Generator 2: how far a turned corner may miss a right angle (each of the four; the frame closes
 *  within four times this). */
export const CROSS_CORNER_TOL_DEG = 1.5;

/**
 * Generator 2's corner: pairs of short rows of mixed widths. A pair worked over the outer k band
 * stitches opens the outer edge by its two rows' height at k stitch widths from its pivot, 2h/(k·w);
 * pairs add (each pivots where its own short rows stop). Up to `maxPairs` pairs, widest first (each
 * pair works over the one before: nested short rows), the sum closest to 90°, then the fewest pairs.
 * A 5-stitch dc band has only 73° (one pair over 3) or 109° (one over 2, or two over 4); 6 gives 87°
 * (two over 5); 7 gives 91° (over 6, then over 4).
 */
export function cornerPlan2(W: number, P: ParamSet, maxPairs = 4): CornerPlan & { ks: number[] } {
  const r = stitchParam(P, 'dc').height / stitchParam(P, 'dc').width;
  let best: (CornerPlan & { ks: number[] }) | undefined;
  const walk = (ks: number[], maxK: number, sum: number) => {
    if (ks.length) {
      const angle = 2 * r * sum;
      const d = Math.abs(angle - Math.PI / 2), bd = best ? Math.abs(best.angle - Math.PI / 2) : Infinity;
      if (d < bd - 1e-12 || (Math.abs(d - bd) <= 1e-12 && ks.length < best!.ks.length)) best = { s: W - ks[ks.length - 1], m: ks.length, angle, ks: ks.slice() };
    }
    if (ks.length >= maxPairs) return;
    for (let k = maxK; k >= 2; k--) walk([...ks, k], k, sum + 1 / k);
  };
  walk([], W - 1, 0);
  return best ?? { s: 1, m: 1, angle: 0, ks: [Math.max(2, W - 1)] };
}
/** The outer stitches each pair of a corner works. */
const pairsOf = (p: CornerPlan, W: number): number[] => p.ks ?? Array.from({ length: p.m }, () => W - p.s);
/** "6, then 4" (mixed pairs) or "5" (as generator 1 wrote it) */
const mixed = (p: CornerPlan) => !!p.ks && p.ks.some((k) => k !== p.ks![0]);

/** Fans along the sides of a frame (crosswise: one fan per repeat of rows). */
function frameFans(spec: EdgingSpec, P: ParamSet): [number, number] | undefined {
  const L = spec.length;
  if (L.mode !== 'frame') return undefined;
  const c = spec.crosswise!;
  const per = (c.shape === 'fan2' ? 4 : 2) * stitchParam(P, 'dc').height;
  return [Math.max(1, Math.round((L.widthCm * 10) / per)), Math.max(1, Math.round((L.heightCm * 10) / per))];
}
export const crossCornersFor = (spec: EdgingSpec) => spec.kind === 'edging' && spec.length.mode === 'frame' && !!spec.crosswise
  && spec.crosswise.band === 'solid' && loopShape(spec.crosswise.shape ?? 'fan');

function buildCross(spec: EdgingSpec, P: ParamSet, repeats: number): { text: string; rows: CrossRow[]; W: number; chains: number; perRowEnd: number; corner?: CornerPlan; sides?: [number, number]; missed?: CornerPlan } {
  const c = spec.crosswise!;
  const sh: CrossShape = c.shape ?? 'fan';
  const insertion = spec.kind === 'insertion';
  const terms: Terms = spec.terms ?? 'US';
  const W = bandWidth(c);
  const uniform = c.band === 'solid';
  const head = headingRow(c.band === 'mesh' ? 'mesh' : 'dc', W, terms);
  const gen2 = (spec.gen ?? 1) >= 2;
  const plan = crossCornersFor(spec) ? (gen2 ? cornerPlan2(W, P) : cornerPlan(W, P)) : undefined;
  // generator 2 turns a corner only when it comes within CROSS_CORNER_TOL_DEG of a right angle: a
  // frame whose corners do not add to 360° does not close
  const missed = gen2 && plan && Math.abs(plan.angle - Math.PI / 2) > (CROSS_CORNER_TOL_DEG * Math.PI) / 180 ? plan : undefined;
  const corner = missed ? undefined : plan;
  const sides = corner ? frameFans(spec, P) : undefined;

  // the sequence of rows
  const seq: { kind: RowKind; corner?: number; k?: number }[] = [];
  if (insertion) for (let i = 0; i < 2 * repeats; i++) seq.push({ kind: 'A0' });
  else if (sh === 'shell') { seq.push({ kind: 'A0' }); for (let i = 0; i < repeats; i++) { if (i) seq.push({ kind: 'A0' }); seq.push({ kind: 'Bs' }); } }
  else if (sh === 'fan2' && gen2) for (let i = 0; i < repeats; i++) seq.push({ kind: 'A' }, { kind: 'Q' }, { kind: 'P' }, { kind: 'R' });
  else if (sh === 'fan2') { seq.push({ kind: 'A' }); for (let i = 0; i < repeats; i++) { if (i) seq.push({ kind: 'A' }); seq.push({ kind: 'B' }, { kind: 'C' }, { kind: 'D' }); } }
  else if (corner && sides) {
    seq.push({ kind: 'A' });
    const ks = [sides[0], sides[1], sides[0], sides[1]];
    ks.forEach((k, side) => {
      for (let i = 0; i < k; i++) seq.push({ kind: 'B' }, { kind: 'A' });
      // pairs of different widths are parted by one full pair of rows (a shape between them): nested
      // short rows of different widths would be a bump, not a wedge (the blocked view's reading too)
      pairsOf(corner, W).forEach((kk, j, all) => {
        if (j && kk !== all[j - 1]) seq.push({ kind: 'B' }, { kind: 'A' });
        seq.push({ kind: 'Bw', corner: side + 1, k: kk }, { kind: 'Aw', corner: side + 1, k: kk });
      });
    });
    seq.push({ kind: 'B' });
  } else { seq.push({ kind: 'A' }); for (let i = 0; i < repeats; i++) { if (i) seq.push({ kind: 'A' }); seq.push({ kind: 'B' }); } }

  const rows: CrossRow[] = [{ label: 'Row 1', text: `Row 1: ${head.text}. ${countText(head.out)}`, out: head.out, kind: 'heading' }];
  let prev = head.out;
  let forward = true;
  let held: Entry[] = [];
  seq.forEach((step, si) => {
    forward = !forward;
    let input = prev.slice().reverse();
    let body: string, out: Entry[];
    const n = rows.length + 1;
    switch (step.kind) {
      case 'A': case 'A0': case 'Aw': {
        const cols = step.kind === 'Aw' ? step.k! : W;
        const k = take(input, cols);
        const w = writeRow(input.slice(0, k), bandOps(c, cols, forward, 0, true), terms, { uniform, across: false });
        const loop = step.kind !== 'A0';
        body = `${w.body}${loop ? `, ch ${c.loop}` : ''}${k < input.length ? ', leave rem sts unworked' : ''}`;
        out = loop ? [...w.out, { kind: 'sp', len: c.loop }] : w.out;
        break;
      }
      case 'B': case 'Bw': {
        // after a corner the band picks up the stitches held at the pivot
        const resume = step.kind === 'B' && held.length > 0;
        if (resume) { input = [...input, ...held]; held = []; }
        const cols = step.kind === 'Bw' ? step.k! : W;
        // a short row: what it leaves is held at the pivot (with what the pairs before it left) until
        // the next full row picks it up
        if (step.kind === 'Bw') {
          if (seq[si - 1]?.kind === 'Aw') input = [...input, ...held];
          held = input.slice(take(input, c.loop + cols));
        }
        const k = take(input, c.loop + cols);
        const ops: Op[] = [{ kind: 'tch', st: 'sc', counts: false }, { kind: 'work', col: 0, items: shapeItems(c) }, ...bandOps(c, cols, forward, c.loop, false)];
        const w = writeRow(input.slice(0, k), ops, terms, { uniform, across: false });
        body = `${w.body}${step.kind === 'Bw' ? ', leave rem sts unworked' : ''}`;
        out = w.out;
        break;
      }
      case 'Bs': {
        const k = take(input, W);
        const ops: Op[] = [{ kind: 'tch', st: 'dc', counts: false }, { kind: 'work', col: 0, items: [{ st: 'dc', n: c.fan }] },
          ...bandOps(c, W, forward, 0, true).filter((op) => op.kind !== 'tch' && !(op.kind === 'work' && op.col === 0))];
        const w = writeRow(input.slice(0, k), ops, terms, { uniform, across: false });
        body = w.body;
        out = w.out;
        break;
      }
      case 'C': {
        const k = take(input, W);
        const w = writeRow(input.slice(0, k), bandOps(c, W, forward, 0, true), terms, { uniform, across: false });
        const fan = input.slice(k).filter((e) => e.kind === 'st').length;
        body = `${w.body}, ch 1, (${word('dc', terms)}, ch 1) in each st across`;
        out = [...w.out, { kind: 'sp', len: 1 }];
        for (let i = 0; i < fan; i++) out.push({ kind: 'st', st: 'dc' }, { kind: 'sp', len: 1 });
        break;
      }
      case 'Q': { // generator 2: back from the free side, the loop passed (the fan goes into it next row)
        const k = take(input, c.loop + W);
        const w = writeRow(input.slice(0, k), [{ kind: 'tch', st: 'sc', counts: false }, ...bandOps(c, W, forward, c.loop, false)], terms, { uniform, across: false });
        body = w.body;
        out = w.out;
        break;
      }
      case 'P': { // generator 2: the band out, then the fan in the loop two rows down (Row n − 2)
        const k = take(input, W);
        const w = writeRow(input.slice(0, k), bandOps(c, W, forward, 0, true), terms, { uniform, across: false });
        const f = writeRow([{ kind: 'sp', len: c.loop }], [{ kind: 'work', col: 0, items: shapeItems(c) }], terms);
        body = `${w.body}, ${f.body} of Row ${n - 2}${n > 4 ? ', leave rem sts unworked' : ''}`;
        out = [...w.out, ...f.out];
        break;
      }
      case 'R': { // generator 2: (dc, ch 1) in each stitch of the fan, then the band back to the straight side
        const kb = take(input.slice().reverse(), W);
        const fan = input.slice(0, input.length - kb);
        if (fan.some((e) => e.kind !== 'st')) throw new Error('the fan is not stitches only');
        const w = writeRow(input.slice(input.length - kb), bandOps(c, W, forward, 0, false), terms, { uniform, across: false });
        body = `ch 1, (${word('dc', terms)}, ch 1) in each of next ${fan.length} sts, ${w.body}`;
        out = [];
        for (let i = 0; i < fan.length; i++) out.push({ kind: 'st', st: 'dc' }, { kind: 'sp', len: 1 });
        out.push(...w.out);
        break;
      }
      default: { // 'D': slip back over the fan's second row, then the band
        const kb = take(prev, W);
        const fan = prev.slice(kb).filter((e) => e.kind === 'st').length;
        const band = input.slice(input.length - kb);
        const w = writeRow(band, bandOps(c, W, forward, 0, true), terms, { uniform, across: false });
        // slip over the fan's F stitches and into the band's edge stitch: the counting chain stands there,
        // so the band keeps its place (F slip stitches would leave the chain on the fan: a staircase)
        body = `${terms === 'UK' ? 'ss' : 'sl st'} in next ${fan + 1} sts, ${w.body}`;
        out = w.out;
      }
    }
    rows.push({ label: `Row ${n}`, text: `Row ${n}: ${body}. ${countText(out)}`, out, kind: step.kind, ...(step.corner ? { corner: step.corner, k: step.k } : {}) });
    prev = out;
  });
  const total = rows.length;
  // the heading: sc along the row ends of the straight side, as many to a row end as a row is tall;
  // a corner's short rows end at the pivot, not on the straight side: passed
  const perRowEnd = Math.max(1, Math.round(stitchParam(P, 'dc').height / stitchParam(P, 'sc').width));
  const scw = `${perRowEnd > 1 ? `${perRowEnd} ` : ''}${word('sc', terms)}`;
  let fin: string, finCount = perRowEnd * total;
  if (!corner) fin = `ch 1, ${scw} in each row end across`;
  else {
    const runs: [boolean, number][] = [];
    for (let i = total - 1; i >= 0; i--) {
      const wedge = rows[i].kind === 'Bw' || rows[i].kind === 'Aw';
      if (runs.length && runs[runs.length - 1][0] === wedge) runs[runs.length - 1][1]++;
      else runs.push([wedge, 1]);
    }
    const sk = terms === 'UK' ? 'miss' : 'sk';
    // generator 3 (v7): more than one sc into each of several row ends is `M sc in each of next N row
    // ends` (notation open question 1-C, decision 69: `M sc in next N row ends` is warned W_COUNT_PLACE
    // as ambiguous, though it compiles to the same stitches); generators 1 and 2 keep their text
    const each = (spec.gen ?? 1) >= 3 && perRowEnd > 1;
    fin = `ch 1, ${runs.map(([w, k]) => `${w ? sk : `${scw} in${k > 1 && each ? ' each of' : ''}`} next ${k > 1 ? `${k} row ends` : 'row end'}`).join(', ')}`;
    finCount = perRowEnd * runs.filter(([w]) => !w).reduce((a, [, k]) => a + k, 0);
  }
  rows.push({ label: `Row ${total + 1}`, text: `Row ${total + 1}: ${fin}. (${finCount})`, out: [], kind: 'finish' });

  // range lines when the rows from Row 3 on alternate two texts (the fan shapes and the shell)
  const lines: string[] = [];
  const body = (r: CrossRow) => r.text.replace(/^Row \d+: /, '');
  const mid = rows.slice(2, total);
  const alternates = mid.length >= 3 && mid.every((r, i) => body(r) === body(mid[i % 2]));
  lines.push(rows[0].text, rows[1].text);
  if (!alternates) lines.push(...mid.map((r) => r.text));
  else {
    const last = total; // the last worked row's number
    const oddLast = last % 2 ? last : last - 1, evenLast = last % 2 ? last - 1 : last;
    lines.push(`Rows 3-${oddLast} (odd): ${body(mid[0])}`, `Rows 4-${evenLast} (even): ${body(mid[1])}`);
  }
  lines.push(rows[total].text);

  const shapeWord = insertion ? 'insertion' : sh === 'fan' ? `${c.picots ? 'picot fan' : 'fan'} edging` : `${CROSS_SHAPES.find((x) => x.id === sh)!.label.toLowerCase()} edging`;
  const title = spec.title?.trim() || `Crosswise ${shapeWord}`;
  const bandWord = inTerms(c.band === 'solid' ? 'dc' : c.band === 'mesh' ? 'open mesh' : 'V-stitch', terms);
  const what = insertion
    ? `An insertion worked crosswise: rows across a band of ${W} stitches (${bandWord}), ${2 * repeats + 1} rows; both long sides are row ends, straight. The last row runs along one side into the row ends; the other side is sewn through its row ends (or worked the same way after joining the thread there).`
    : sh === 'fan'
      ? `An edging worked crosswise: short rows across a band of ${W} stitches (${bandWord}), a ${c.fan}-${inTerms('dc', terms)} fan${c.picots ? ' with picots' : ''} in a ch-${c.loop} loop every second row, the fan left out of the row after it; ${repeats} fans. The last row runs along the straight side, into the row ends: the edge you sew on. Work more fans for a longer edging.`
      : sh === 'fan2' && gen2
        ? `An edging worked crosswise: short rows across a band of ${W} stitches (${bandWord}), four rows to a repeat: the band out with a ch-${c.loop} loop at the free side; back, passing the loop; out again with a ${c.fan}-${inTerms('dc', terms)} fan in the loop; back with (${inTerms('dc', terms)}, ch 1) in each stitch of the fan, its second row, worked straight on. The next repeat's band leaves the fan out (a short row); ${repeats} repeats. The last row runs along the straight side, into the row ends: the edge you sew on.`
      : `An edging worked crosswise: short rows across a band of ${W} stitches (${bandWord}), ${inTerms(CROSS_SHAPES.find((x) => x.id === sh)!.blurb.toLowerCase(), terms)} The shape is left out of the row after it (a short row); ${corner && sides ? `${sides[0]} and ${sides[1]} shapes along the sides of a frame, each corner turned with ${corner.m} pair${corner.m > 1 ? 's' : ''} of short rows over the outer ${mixed(corner) ? `${corner.ks!.join(', then ')} stitches (a whole shape between pairs of different widths)` : `${W - corner.s} stitches`} (about ${Math.round((corner.angle * 180) / Math.PI)}°), the two ends sewn together at the fourth corner` : `${repeats} repeats`}. The last row runs along the straight side, into the row ends: the edge you sew on.`;
  const header = [
    '# Generated by the edging designer. Edit freely: it is ordinary notation.',
    `title: ${title}`,
    `terms: ${terms}`,
    `hook: ${P.hook_mm}mm`,
    `params: ${P.id}`,
    `source: generated by the edging designer (${spec.seed !== undefined ? `seed ${spec.seed}${spec.seedVersion && spec.seedVersion > 1 ? `, surprise v${spec.seedVersion}` : ''}` : 'guided'})`,
    'license: CC0-1.0',
    `notes: ${what}`,
    'notation: 2',
    '',
  ];
  return { text: [...header, ...lines, 'Fasten off.', ''].join('\n'), rows, W, chains: head.chains, perRowEnd, corner, sides, missed };
}

/** A crosswise edging, compiled and checked. */
export function generateCrosswise(spec: EdgingSpec, P: ParamSet, opts: { yarnPerRepeat?: boolean } = {}): EdgingResult {
  const c = spec.crosswise!;
  const repeats = crossRepeats(spec, P);
  const warnings: string[] = [];
  let b: ReturnType<typeof buildCross>;
  try { b = buildCross(spec, P, repeats); } catch (e) {
    return {
      spec, text: '', rows: [], warnings: [`This combination could not be written (${(e as Error).message}).`], notes: [], diagnostics: [], chosen: [],
      stats: { repeatWidth: 0, repeats: 0, foundation: 0, chains: 0, rows: 0, lengthMm: 0, depthMm: 0, repeatMm: 0, yarnM: 0, yarnG: 0, yarnPerRepeatM: 0 },
    };
  }
  const compiled = compilePattern(b.text);
  const diagnostics = compiled.diagnostics.filter((d) => d.severity !== 'info').map((d) => ({ severity: d.severity, code: d.code, message: d.message }));
  for (const d of diagnostics) warnings.push(`Compiler ${d.severity}: ${d.message}`);
  const pattern = compiled.pattern;

  const dc = stitchParam(P, 'dc'), sc = stitchParam(P, 'sc'), ch = stitchParam(P, 'ch');
  const sh: CrossShape = c.shape ?? 'fan';
  const insertion = spec.kind === 'insertion';
  // a shape standing on its rows (2h, or 4h for the two-row fan) rounds as a half circle: its outer
  // edge should be about π·h (2π·h) long — more frills, much less pulls flat and tight
  const n = sh === 'shell' ? c.fan : itemCount(shapeItems(c));
  const shapeE = sh === 'fan2' ? (c.fan * (dc.width + ch.width) + ch.width) / (2 * Math.PI * dc.height) - 1 : (n * dc.width) / (Math.PI * dc.height) - 1;
  const finE = (b.perRowEnd * sc.width) / dc.height - 1;
  const cornerE = b.corner ? b.corner.angle / (Math.PI / 2) - 1 : 0;
  const terms = spec.terms ?? 'US';
  const shapeName = sh === 'fan' ? `${c.fan}-dc fan${c.picots ? ' with picots' : ''}` : CROSS_SHAPES.find((x) => x.id === sh)!.label.toLowerCase();
  const edgeRow = (k: RowKind) => (sh === 'fan2' ? k === 'C' || k === 'R' : k === 'B' || k === 'Bs' || k === 'Bw');
  const firstWedge = new Set<number>();
  b.rows.forEach((r, i) => { if (r.kind === 'Bw' && !b.rows.slice(0, i).some((x) => x.corner === r.corner)) firstWedge.add(i); });
  const rows: EdgingRow[] = b.rows.map((r, i) => {
    const isEdge = !insertion && edgeRow(r.kind);
    const isCorner = firstWedge.has(i);
    const e = isCorner ? cornerE : isEdge ? shapeE : r.kind === 'finish' ? finE : 0;
    const cls = isCorner ? (Math.abs(cornerE) <= 0.25 ? 'flat' : cornerE > 0 ? 'ruffle' : 'cup')
      : isEdge ? (shapeE < -0.1 ? 'cup' : shapeE > SCALLOP_MAX ? 'ruffle' : 'flat') : classify(e, false);
    const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))} %`;
    const explain = r.kind === 'heading' ? `Row 1 — the band's first row: ${b.W} stitches on a chain of ${b.chains}.`
      : r.kind === 'finish' ? `${r.label} — along the straight side: ${b.perRowEnd} sc in each row end (${Math.round(finE * 100)} %), the heading you sew on${b.corner ? '; the corners\' short rows end at the pivot, not on this side, and are passed' : ''}.`
        : r.kind === 'A0' ? `${r.label} — the band${sh === 'shell' && i > 1 ? ', the shell below left unworked (a short row)' : ''}.`
          : r.kind === 'A' || r.kind === 'Aw' ? `${r.label} — the band${r.kind === 'Aw' ? ` (the outer ${r.k} stitches: corner ${r.corner})` : ''} back to the free side, a ch-${c.loop} loop there${i > 1 ? ', and the shape below left unworked (a short row): it stands out at the side' : ''}.`
            : r.kind === 'C' ? `${r.label} — the band, then (dc, ch 1) in each stitch of the fan: its second row.${isEdge ? ` Its edge is ${pct(shapeE)} of a half circle on the four rows${cls !== 'flat' ? (cls === 'ruffle' ? ': too full, it will frill' : ': too short, it will pull tight') : ''}.` : ''}`
              : r.kind === 'Q' ? `${r.label} — the loop passed (the fan goes into it on the next row), then the band back to the straight side.`
              : r.kind === 'P' ? `${r.label} — the band to the free side, then the fan in the loop of the row two below${i > 4 ? '; the fan of the repeat before is left unworked (a short row)' : ''}.`
              : r.kind === 'R' ? `${r.label} — (dc, ch 1) in each stitch of the fan: its second row, worked straight on, then the band back to the straight side.${isEdge ? ` Its edge is ${pct(shapeE)} of a half circle on the four rows${cls !== 'flat' ? (cls === 'ruffle' ? ': too full, it will frill' : ': too short, it will pull tight') : ''}.` : ''}`
              : r.kind === 'D' ? `${r.label} — slip stitches back along the fan's second row and into the band's edge stitch, where the counting chain stands; then the band to the straight side.`
                : `${r.label} — ${r.kind === 'Bs' ? `a ${c.fan}-dc shell in the band's end stitch` : `the ${shapeName} in the loop`}, then the band ${r.kind === 'Bw' ? `over the outer ${r.k} stitches only, leaving the inner ${b.W - r.k!} (a short row: corner ${r.corner})` : 'to the straight side'}.${isCorner ? ` The corner: ${b.corner!.m} pair${b.corner!.m > 1 ? 's' : ''} of short rows open the outer edge by about ${Math.round((b.corner!.angle * 180) / Math.PI)}° (${pct(cornerE)} of a right angle)${cls !== 'flat' ? ' — the band is too narrow or too wide to turn a right angle cleanly' : ''}.` : ''}${isEdge && !isCorner ? ` Its edge is ${pct(shapeE)} of a half circle on its two rows${cls === 'ruffle' ? ': too full, it will frill' : cls === 'cup' ? ': too few stitches, it will pull flat and tight' : ''}.` : ''}`;
    return {
      number: i + 1, layer: r.kind === 'heading' ? 'heading' : isEdge ? 'scallops' : r.kind === 'finish' ? 'solid' : c.band === 'solid' ? 'solid' : c.band,
      role: r.kind === 'heading' ? 'heading' : isEdge ? 'edge' : r.kind === 'finish' ? 'closing' : 'body',
      label: r.label, text: r.text, explain: inTerms(explain, terms),
      stitches: r.kind === 'finish' ? Number(/\((\d+)\)\s*$/.exec(r.text)?.[1] ?? 0) : r.out.filter((x) => x.kind === 'st').length,
      spaces: r.out.filter((x) => x.kind === 'sp').length, e, class: cls, heightMm: dc.height,
      summary: inTerms(isCorner ? `corner ${r.corner}` : isEdge ? shapeName : r.kind === 'finish' ? 'sc in row ends' : r.kind === 'heading' ? 'band (Row 1)' : r.kind === 'A0' ? 'band' : 'band + loop', terms),
    };
  });
  for (const r of rows) {
    if (r.class === 'flat') continue;
    if (/^corner/.test(r.summary)) warnings.push(`${r.label} (${r.summary}) turns ${r.e > 0 ? 'more' : 'less'} than a right angle (${Math.round(r.e * 100)} %): try a wider or narrower band.`);
    else warnings.push(`${r.label} (${r.summary}) ${r.class === 'ruffle' ? 'is too full: it will frill' : 'is too short: it will pull in'} (${Math.round(r.e * 100)} %).`);
  }

  let yarnM = 0, yarnG = 0, perRep = 0;
  if (pattern) {
    try {
      const est = estimateYarn(pattern, P);
      yarnM = est.net.meters; yarnG = est.net.grams ?? 0;
      if (opts.yarnPerRepeat !== false) {
        const straight: EdgingSpec = { ...spec, length: { mode: 'repeats', repeats: 2 } };
        const a = compilePattern(buildCross(straight, P, 2).text).pattern, z = compilePattern(buildCross(straight, P, 3).text).pattern;
        if (a && z) perRep = estimateYarn(z, P).net.meters - estimateYarn(a, P).net.meters;
      }
    } catch { /* no estimate */ }
  }
  const worked = b.rows.filter((r) => r.kind !== 'finish' && r.kind !== 'Bw' && r.kind !== 'Aw').length;
  const lengthMm = worked * dc.height;
  const fanDepth = insertion ? 0 : (c.loop * ch.width) / Math.PI + dc.height;
  const bandMm = b.W * dc.width;
  const fans = b.rows.filter((r) => edgeRow(r.kind)).length;
  const notes = [insertion
    ? 'Worked crosswise: the rows run across the insertion, so it grows a row at a time; both long sides are row ends.'
    : 'Worked crosswise: the rows run across the edging, so it grows a repeat at a time — stop when it is long enough (end after a row that reaches the straight side), then work the heading row along the straight side.'];
  if (b.corner && b.sides) notes.push(`Corners: ${b.sides[0]} repeats along each long side and ${b.sides[1]} along each short one; each corner is ${b.corner.m} pair${b.corner.m > 1 ? 's' : ''} of short rows over the outer ${mixed(b.corner) ? `${b.corner.ks!.join(', then ')}` : b.W - b.corner.s} stitches, pivoting on the inner ${mixed(b.corner) ? `${b.corner.ks!.map((k) => b.W - k).join(', then ')} (a whole shape between pairs of different widths)` : b.corner.s}, which the next row picks up (about ${Math.round((b.corner.angle * 180) / Math.PI)}°, by the row heights and the band width; not measured on a sample). The ends meet at the fourth corner: sew them together.`);
  else if (b.missed) {
    const deg = (a: number) => Math.round((a * 180) / Math.PI);
    const tol = (CROSS_CORNER_TOL_DEG * Math.PI) / 180;
    let ok: number | undefined;
    for (let w2 = b.W + 1; w2 <= 20 && ok === undefined; w2++) if (Math.abs(cornerPlan2(w2, P).angle - Math.PI / 2) <= tol) ok = w2;
    const msg = `A band of ${b.W} stitches cannot turn a right angle with short rows: the nearest corner turns about ${deg(b.missed.angle)}°, so four of them turn ${deg(4 * b.missed.angle)}° and the frame would not close. The strip is worked straight, to be eased round the corners${ok ? `; a band of ${ok} stitches turns its corners (about ${deg(cornerPlan2(ok, P).angle)}°)` : ''}.`;
    warnings.push(msg);
    notes.push(msg);
  } else if (spec.length.mode === 'square' || spec.length.mode === 'frame') notes.push(`Corners are turned only for a dc band with a loop shape (fan, graduated or picot point); this one is worked straight and eased round the corners.`);
  return {
    spec, text: b.text, pattern, rows, warnings, notes, diagnostics,
    chosen: [{ kind: c.band === 'solid' ? 'solid' : c.band, params: { st: 'dc' }, period: periodOf(c.band) }],
    stats: {
      repeatWidth: sh === 'fan2' ? 4 : 2, repeats: insertion ? repeats : fans, foundation: b.W, chains: b.chains, rows: rows.length, lengthMm, depthMm: bandMm + fanDepth,
      repeatMm: (sh === 'fan2' ? 4 : 2) * dc.height, yarnM, yarnG, yarnPerRepeatM: perRep, ...(b.sides ? { sides: b.sides } : {}),
    },
  };
}
