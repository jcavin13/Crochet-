/**
 * Pattern writers and row-by-row counting guide for pixel crochet grids.
 *
 * Turns any `RectGrid` or `RoundGrid` (colour, C2C, filet, or relief stitch-kind) into
 * clean, readable `notation: 2` `.cro` text that compiles with zero errors and zero warnings
 * on the real compiler (`core/notation`).
 *
 * Reuses `c2cBodyLines` / `c2cCell` from `core/blanket/c2c.ts` (without modifying it) and
 * `writeSegs` / `colorsHeader` from `core/blanket/write.ts` & `colors.ts`.
 */
import { C2C_TEXT, c2cBodyLines, c2cCell, c2cRows } from '../blanket/c2c';
import { colorsHeader } from '../blanket/colors';
import { mergeRuns, type RowLine, type Seg } from '../blanket/write';
import { analyzeFlatness } from '../flatness';
import { compilePattern, parse, print } from '../notation';
import { copyIn } from '../notation/copyTerms';
import { simConfig, stitchParam, type ParamSet } from '../params';
import {
  DEFAULT_LEAN_PER_ROUND_STITCHES,
  effectiveYarnHandling,
  gridDimensionsMm,
  normalizeSeamSpoke,
  type BaseStitch,
  type CellValue,
  type LeanRemedy,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
  type RoundRingPlan,
} from './types';
import { isDropStitch, mosaicProblems, mosaicRowKey } from './mosaic';

const TAU = 2 * Math.PI;

/**
 * Assumed threshold for preferring open-chain adjustment over filled-interior adjustment on
 * mixed radial filet rounds (`|delta| < nFilled * w * FILET_SOLVER_OPEN_SWITCH`).
 */
export const FILET_SOLVER_OPEN_SWITCH = 0.7;

export interface WritePixelOptions {
  /** Override pattern title (defaults to grid.title or technique name). */
  title?: string;
  /** Parameter set used for size comments and header `params:`. */
  params: ParamSet;
  /** Pattern dialect written out (`'US'` default, or `'UK'` via the lossless AST printer). */
  terms?: 'US' | 'UK';
  /** Include source & license headers (useful for example patterns). */
  source?: string;
  license?: string;
  /** Extra notes header line. */
  notes?: string;
  /** Compress intra-row/round periodic patterns into `*…* xN` (default true). */
  compressRepeats?: boolean;
  /**
   * Refine per-ring `(filledInterior, openChains)` on radial filet grids against `analyzeFlatness`
   * v0.4.4 so actual painted grids pass without cupping, ruffling, or taut chains (default true).
   */
  adaptFlatness?: boolean;
}

export interface WrittenPixelPattern {
  text: string;
  title: string;
  terms: 'US' | 'UK';
  widthMm: number;
  heightMm: number;
  diameterMm?: number;
  rowCount: number;
  estimatedStitches: number;
  /** Effective radial filet plan after flatness refinement (present for `round-filet`). */
  effectivePlan?: RoundRingPlan[];
  /** True when the radial filet flatness solver achieved all-flat, non-slack rounds (present for `round-filet`). */
  flatnessConverged?: boolean;
  /** Count of Ring 1 post/loop relief cells that fell back to plain stitches (`round-relief`). */
  ring1FallbackCount?: number;
}

export interface RowGuideEntry {
  /** Written pattern row/round number (matches `.cro` text). */
  rowNumber: number;
  /** Display label, e.g. "Row 1", "Rnd 4". */
  label: string;
  /**
   * Working direction arrow as seen from the right side (as on the chart) & side hint, e.g.
   * "← (RS)" (right-handed RS rows run right to left), "→ (WS)", "↖ (RS)" / "↘ (WS)" (C2C),
   * "↺ (RS)" (counter-clockwise rounds), "↻ (WS, turned)".
   */
  direction: string;
  /** Concise run-length summary in working order, e.g. "3 Oatmeal, 4 Sage, 3 Oatmeal" or "2 open, 3 filled, 2 open". */
  runs: string;
  /** Total cells / blocks / stitches on this row or round. */
  totalLabel: string;
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th'];

function fmtCm(mm: number): string {
  return `${(mm / 10).toFixed(1)} cm`;
}

/**
 * Safe row/round range formatter (replaces `core/blanket/write.ts`'s `rowRanges` for pixel grids
 * without touching `blanket/write.ts`).
 *
 * Guarantees the final emitted line ALWAYS ends on the highest row number so `Fasten off.` never
 * attaches to an earlier odd/even line (fixing `E_AFTER_FASTEN_OFF` on alternating stretches like
 * `Rows 2-8 (even)` followed by `Rows 3-7 (odd)`).
 */
export function formatRowRanges(rows: RowLine[], word: 'Row' | 'Rnd'): string[] {
  const out: string[] = [];
  const plural = word === 'Row' ? 'Rows' : 'Rnds';
  const body = (r: RowLine) => `${r.text}.${r.count ? ` ${r.count}` : ''}`;
  let i = 0;
  const starts = (r: RowLine) => !!(r.comments && r.comments.length) || r.color !== undefined;

  while (i < rows.length) {
    for (const c of rows[i].comments ?? []) out.push(`# ${c}`);
    let j = i + 1;
    while (j < rows.length && !starts(rows[j])) j++;
    const block = rows.slice(i, j);
    const first = out.length;
    let k = 0;

    while (k < block.length) {
      const a = block[k];
      // Identical consecutive run
      let e = k + 1;
      while (e < block.length && body(block[e]) === body(a)) e++;
      if (e - k >= 2 || k + 1 >= block.length) {
        out.push(e - k === 1 ? `${word} ${a.n}: ${body(a)}` : `${plural} ${a.n}-${block[e - 1].n}: ${body(a)}`);
        k = e;
        continue;
      }
      // Alternating run a, b, a, b, ...
      const b = block[k + 1];
      let f = k + 2;
      while (f < block.length && body(block[f]) === body(block[f - 2])) f++;
      let len = f - k;
      // Keep alternating range length EVEN so the second line ends strictly AFTER the first line
      // (lastB.n === lastA.n + 1), ensuring Fasten off. attaches to the true final row.
      if (len >= 5 && len % 2 === 1) {
        len -= 1;
        f -= 1;
      }
      if (len >= 4 && len % 2 === 0 && body(a) !== body(b)) {
        const lastA = block[f - 2];
        const lastB = block[f - 1];
        const par = (n: number) => (n % 2 === 0 ? 'even' : 'odd');
        out.push(`${plural} ${a.n}-${lastA.n} (${par(a.n)}): ${body(a)}`);
        out.push(`${plural} ${b.n}-${lastB.n} (${par(b.n)}): ${body(b)}`);
        k = f;
        continue;
      }
      out.push(`${word} ${a.n}: ${body(a)}`);
      k++;
    }

    const col = rows[i].color;
    if (col !== undefined && out.length > first) {
      out[first] = out[first].replace(/^([^:]*?):/, `$1 (${col}):`);
    }
    i = j;
  }

  return out;
}

/** Convert a canonical US `.cro` pattern to UK terms via the real parser + lossless AST printer. */
function maybeConvertToUK(usText: string, terms: 'US' | 'UK'): string {
  if (terms === 'US') return usText;
  const parsed = parse(usText);
  if (!parsed.ast || parsed.diagnostics.some((d) => d.severity === 'error')) return usText;
  // Convert any stitch abbreviations inside header notes cleanly too
  const ast = {
    ...parsed.ast,
    headers: parsed.ast.headers.map((h) =>
      h.key === 'notes' ? { ...h, value: copyIn(h.value, 'UK') } : h,
    ),
  };
  let uk = print(ast, { terms: 'UK' }).trimEnd();
  if (!/fasten off\b/i.test(uk) && /fasten off\b/i.test(usText)) {
    uk += '\nFasten off.';
  }
  return uk;
}

/**
 * Full multi-repeat segment compressor for pixel crochet rows and rounds (W2).
 *
 * Unlike `blanket/write.ts`'s `writeSegs` (which skips `fixed` segments in grouping and emits at
 * most one `*…* xN` per row), this helper compresses EVERY non-overlapping periodic stretch
 * (including filet open/filled groups like `ch 2, sk next 2 sts, dc in next st`) using uniform
 * `*…* xN` syntax across all techniques. Nested stars are never emitted (`.cro` v2 rule).
 */
/**
 * Merge consecutive identical instructions however they were produced (round-3 fix 4): runs of one
 * stitch from different code paths ("sc in next 2 sts, sc in next st" -> "sc in next 3 sts"), and
 * repeated fixed steps into one place-by-place instruction ("2 dc in next st, 2 dc in next st" ->
 * "2 dc in each of next 2 sts", "3 sc in next ch-4 sp" twice -> "3 sc in each of next 2 ch-4 sps").
 */
function canonicalSegs(segs: Seg[]): Seg[] {
  return segs.map((sg) => {
    if (!sg.fixed) return { ...sg, key: `run:${sg.phrase(1)}|${sg.phrase(2)}` };
    const text = sg.phrase(1);
    const m = /^(\d+ )?(.+?) in next (st|ch-\d+ sp)$/.exec(text);
    if (!m || !m[1]) return sg;
    const lead = `${m[1]}${m[2]}`;
    const unit = m[3];
    return {
      key: `each:${lead}:${unit}`,
      n: 1,
      phrase: (n: number) => (n === 1 ? text : `${lead} in each of next ${n} ${unit}s`),
    };
  });
}

function writeSegs(segs: Seg[], allowRepeat = true): string {
  let runs = mergeRuns(canonicalSegs(segs));
  if (!allowRepeat) return runs.map((s) => s.phrase(s.n)).join(', ');

  const isStar = (s: Seg) => s.key.startsWith('star:');
  const sameRun = (a: Seg, b: Seg) =>
    !isStar(a) && !isStar(b) && a.key === b.key && a.n === b.n && a.phrase(a.n) === b.phrase(b.n);

  for (let guard = 0; guard < 32; guard++) {
    let best: { start: number; period: number; reps: number; save: number } | undefined;
    for (let p = 1; p <= 16; p++) {
      for (let start = 0; start + 2 * p <= runs.length; start++) {
        // Never wrap an existing star repeat inside another star repeat
        let hasStar = false;
        for (let k = 0; k < p; k++) {
          if (isStar(runs[start + k])) {
            hasStar = true;
            break;
          }
        }
        if (hasStar) continue;
        // Skip period 1 for non-fixed runs (already merged by mergeRuns)
        if (p === 1 && !runs[start].fixed) continue;

        let reps = 1;
        while (start + (reps + 1) * p <= runs.length) {
          let ok = true;
          for (let k = 0; k < p; k++) {
            if (!sameRun(runs[start + k], runs[start + reps * p + k])) {
              ok = false;
              break;
            }
          }
          if (!ok) break;
          reps++;
        }
        if (reps < 2) continue;
        const save = (reps - 1) * p;
        if (!best || save > best.save) best = { start, period: p, reps, save };
      }
    }
    if (!best) break;
    const body = runs
      .slice(best.start, best.start + best.period)
      .map((s) => s.phrase(s.n))
      .join(', ');
    const starSeg: Seg = {
      key: `star:${body}:${best.reps}`,
      n: 1,
      fixed: true,
      phrase: () => `*${body}* x${best.reps}`,
    };
    runs = [...runs.slice(0, best.start), starSeg, ...runs.slice(best.start + best.period * best.reps)];
  }

  return runs.map((s) => s.phrase(s.n)).join(', ');
}

const listOf = (xs: number[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * Which side the raised stitches show on. A bobble stands out on the side away from the maker, a
 * popcorn on the side facing the maker, so in a piece whose right side is the picture some rows bring
 * them out on the wrong side unless the maker pushes them through. `rowOf` gives the written row of a
 * chart row; `round`: every round is worked with the right side facing.
 */
function raisedSideNote(grid: PixelGrid, rowOf: (r: number) => number, round: boolean): string {
  if (grid.mode !== 'stitch') return '';
  const rowsWith = (kind: PixelStitchKind) => grid.cells.flatMap((row, r) => (row.some((c) => c.kind === 'stitch' && c.stitch === kind) ? [rowOf(r)] : []));
  const isRS = (row: number) => round || row % 2 === 1;
  const say = (many: string, rows: number[], pushOn: 'right' | 'wrong', why: string): string => {
    if (!rows.length) return '';
    const push = rows.filter((n) => isRS(n) === (pushOn === 'right'));
    const show = `The ${many} should stand out on the right side.`;
    if (!push.length) return `${show} They do so by themselves here, as they are all worked with the ${pushOn === 'right' ? 'wrong' : 'right'} side facing you.`;
    if (round) return `${show} ${why}, and every round is worked with the right side facing, so push each one through to the front as you make it.`;
    const which = push.length === rows.length ? `all the rows with ${many} here are worked with the ${pushOn} side facing you: push each one through to the right side as you make it`
      : `push each one through to the right side in ${push.length === 1 ? 'Row' : 'Rows'} ${listOf(push)}, worked with the ${pushOn} side facing you; in the other rows they stand out there by themselves`;
    return `${show} ${why}, so ${which}.`;
  };
  return [
    say('bobbles', rowsWith('bobble'), 'right', 'A bobble pops out on the side away from you'),
    round ? '' : say('popcorns', rowsWith('popcorn'), 'wrong', 'A popcorn pops out on the side facing you'),
  ].filter(Boolean).join(' ');
}

/** Build special-stitch notes (in US terms; auto-converted to UK by `maybeConvertToUK`) when relief stitches are used (W2). */
function specialStitchNote(grid: PixelGrid): string {
  if (grid.mode !== 'stitch') return '';
  const used = new Set<PixelStitchKind>();
  for (const row of grid.cells) {
    for (const c of row) {
      if (c.kind === 'stitch') used.add(c.stitch);
    }
  }
  const parts: string[] = [];
  if (used.has('bobble')) {
    parts.push('Special stitch — bobble: 5-dc cluster in one stitch (work 5 incomplete dc in the same stitch, yarn over and draw through all 6 loops).');
  }
  if (used.has('popcorn')) {
    parts.push('Special stitch — pc (popcorn): work 5 dc in the same stitch, drop loop from hook, insert hook in 1st dc and pull dropped loop through.');
  }
  if (used.has('puff')) {
    parts.push('Special stitch — puff: yarn over and pull up a tall loop 4 times in the same stitch, yarn over and draw through all loops.');
  }
  return parts.join(' ');
}

function makeHeaders(
  grid: PixelGrid,
  opts: WritePixelOptions,
  usedColors: Set<string>,
  dims: { widthMm: number; heightMm: number; diameterMm?: number },
  extra: string[] = [],
): string[] {
  const title = opts.title ?? grid.title ?? 'Pixel crochet pattern';
  const lines: string[] = [
    `title: ${title}`,
    `terms: US`,
    `notation: 2`,
    `params: ${opts.params.id}`,
  ];
  if (usedColors.size > 0) {
    const hdr = colorsHeader(grid.palette, usedColors);
    if (hdr) lines.push(`colors: ${hdr}`);
  }
  if (grid.shape === 'round') {
    lines.push('shape: circle');
  }
  if (opts.source) lines.push(`source: ${opts.source}`);
  if (opts.license) lines.push(`license: ${opts.license}`);
  const sizeNote =
    dims.diameterMm !== undefined
      ? `Estimated diameter ${fmtCm(dims.diameterMm)} (${opts.params.label}; estimated gauge, not measured).`
      : `Estimated size ${fmtCm(dims.widthMm)} x ${fmtCm(dims.heightMm)} (${opts.params.label}; estimated gauge, not measured).`;
  lines.push(`notes: ${opts.notes ? `${opts.notes} ${sizeNote}` : sizeNote}`);
  for (const e of extra) lines.push(e);
  return lines;
}

function stInNextSeg(stitchPhrase: string, countKey: string, unitOne = 'st', unitMany = 'sts'): Seg {
  return {
    key: `st:${countKey}:${unitOne}`,
    n: 1,
    phrase: (n) => (n === 1 ? `${stitchPhrase} in next ${unitOne}` : `${stitchPhrase} in next ${n} ${unitMany}`),
  };
}

function fixedSeg(key: string, text: string): Seg {
  return { key, n: 1, fixed: true, phrase: () => text };
}

function colorKeyOf(cell: CellValue, fallback: string): string {
  return cell.kind === 'color' ? cell.key : fallback;
}

function filledOf(cell: CellValue): boolean {
  return cell.kind === 'filet' ? cell.filled : false;
}

function stitchKindOf(cell: CellValue): PixelStitchKind {
  return cell.kind === 'stitch' ? cell.stitch : 'plain';
}

/**
 * Map a logical relief stitch kind to `.cro` stitch wording for a given ground stitch & side.
 * When `rightSideAware` is true on wrong-side (WS) rows, BOTH post stitches (`fp` <-> `bp`) AND
 * loop-only stitches (`blo` <-> `flo`) swap so surface ridges stay consistently on the right side.
 */
export function reliefWord(kind: PixelStitchKind, base: BaseStitch, isWS: boolean, rightSideAware: boolean): string {
  const flip = rightSideAware && isWS;
  switch (kind) {
    case 'plain':
      return base;
    case 'fp':
      return base === 'sc' ? (flip ? 'bpsc' : 'fpsc') : base === 'hdc' ? (flip ? 'bphdc' : 'fphdc') : (flip ? 'bpdc' : 'fpdc');
    case 'bp':
      return base === 'sc' ? (flip ? 'fpsc' : 'bpsc') : base === 'hdc' ? (flip ? 'fphdc' : 'bphdc') : (flip ? 'fpdc' : 'bpdc');
    case 'blo':
      return flip ? `${base} flo` : `${base} blo`;
    case 'flo':
      return flip ? `${base} blo` : `${base} flo`;
    case 'bobble':
      return 'bobble';
    case 'popcorn':
      return 'pc';
    case 'puff':
      return 'puff';
    case 'short':
      return 'sc';
    case 'tall':
      return base === 'dc' ? 'tr' : 'dc';
  }
}

/** Distribute `count` identical stitches across `targets` consecutive stitches of the round below. */
function distributeStitches(segs: Seg[], st: string, count: number, targets: number): void {
  if (targets <= 0) {
    if (count > 0) segs.push(fixedSeg(`same:${st}:${count}`, count === 1 ? `${st} in same st` : `${count} ${st} in same st`));
    return;
  }
  if (count <= 0) {
    segs.push(fixedSeg(`sk:${targets}`, targets === 1 ? 'sk next st' : `sk next ${targets} sts`));
    return;
  }
  if (count === targets) {
    for (let i = 0; i < targets; i++) segs.push(stInNextSeg(st, st));
    return;
  }
  if (count > targets) {
    const base = Math.floor(count / targets);
    const rem = count % targets;
    const extraSet = new Set<number>();
    for (let q = 0; q < rem; q++) {
      extraSet.add(Math.floor(((q + 0.5) * targets) / rem));
    }
    for (let i = 0; i < targets; i++) {
      const m = base + (extraSet.has(i) ? 1 : 0);
      if (m === 1) segs.push(stInNextSeg(st, st));
      else segs.push(fixedSeg(`inc:${m}:${st}`, `${m} ${st} in next st`));
    }
    return;
  }
  const skipCount = targets - count;
  const skipSet = new Set<number>();
  for (let q = 0; q < skipCount; q++) {
    skipSet.add(Math.floor(((q + 0.5) * targets) / skipCount));
  }
  for (let i = 0; i < targets; i++) {
    if (skipSet.has(i)) segs.push(fixedSeg('sk:1', 'sk next st'));
    else segs.push(stInNextSeg(st, st));
  }
}

/** Format a human-readable filet block/space summary for a row or round in working order. */
function filetRunSummary(filledFlags: boolean[]): string {
  if (!filledFlags.length) return '';
  const parts: string[] = [];
  let cur = filledFlags[0];
  let cnt = 1;
  for (let i = 1; i < filledFlags.length; i++) {
    if (filledFlags[i] === cur) cnt++;
    else {
      parts.push(`${cnt} ${cur ? 'filled' : 'open'}`);
      cur = filledFlags[i];
      cnt = 1;
    }
  }
  parts.push(`${cnt} ${cur ? 'filled' : 'open'}`);
  return parts.join(', ');
}

/** Working direction of flat rows (right-handed), stated in every flat pattern's notes. */
const ROW_DIRECTION_NOTE =
  'Row 1 is the right side: read odd (RS) rows of the chart from right to left and even (WS) rows from left to right.';
/** Working direction of joined rounds (right-handed), stated in every round pattern's notes. */
const ROUND_DIRECTION_NOTE = 'Rounds are worked counter-clockwise with the right side facing.';

const COLOR_CHANGE_NOTE =
  'Change colour on the last yarn-over and pull-through of the stitch immediately before the new colour.';

/**
 * Grid column of the `i`-th stitch worked in a flat row. Right-handed crochet works every row
 * right to left as the maker sees it, so right-side (RS) rows run from the grid's right edge to its
 * left (`col = W-1 .. 0`) and wrong-side (WS) rows, seen from the RS, from left to right
 * (`col = 0 .. W-1`). The finished fabric seen from the RS then matches the grid as drawn.
 */
export function rsColumn(isRS: boolean, i: number, W: number): number {
  return isRS ? W - 1 - i : i;
}

/** Guide arrows for flat rows, as seen on the chart (the RS). */
const RS_ARROW = '← (RS)';
const WS_ARROW = '→ (WS)';

/* ------------------------------------------------------------------ 1. Rect tapestry */

export function writeRectTapestry(grid: RectGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const W = grid.width;
  const H = grid.height;
  const st = grid.baseStitch;
  const fallback = grid.palette[0]?.key ?? 'A';
  const compress = opts.compressRepeats ?? true;
  const terms = opts.terms ?? 'US';

  const used = new Set<string>();
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) used.add(colorKeyOf(grid.cells[r][c], fallback));
  }

  const skip = st === 'sc' ? 1 : st === 'hdc' ? 2 : 3;
  // Row 1 is the right side (RS) and, worked right-handed, runs right to left: it starts at the
  // grid's right edge. WS rows run left to right as seen from the RS (see docs/pixel/principles.md).
  const startColor = colorKeyOf(grid.cells[0][W - 1], fallback);
  const rows: RowLine[] = [];
  let yarn = startColor;

  for (let r = 0; r < H; r++) {
    const rowNum = r + 1;
    const seq: string[] = [];
    for (let i = 0; i < W; i++) {
      const col = rsColumn(r % 2 === 0, i, W);
      seq.push(colorKeyOf(grid.cells[r][col], fallback));
    }

    const rowStartColor = seq[0];
    const labelColor = rowNum === 1 ? undefined : rowStartColor !== yarn ? rowStartColor : undefined;
    yarn = rowStartColor;

    const segs: Seg[] = [];
    if (rowNum === 1) {
      if (st === 'dc') {
        segs.push(fixedSeg('r1:tch', 'ch 3 (counts as dc)'));
        for (let i = 1; i < W; i++) {
          if (seq[i] !== yarn) {
            segs.push(fixedSeg(`col:${seq[i]}`, `change to ${seq[i]}`));
            yarn = seq[i];
          }
          segs.push(stInNextSeg('dc', `dc:${yarn}`, 'ch', 'ch'));
        }
      } else {
        const ord = ORDINAL[skip + 1];
        segs.push(fixedSeg('r1:first', `${st} in ${ord} ch from hook`));
        for (let i = 1; i < W; i++) {
          if (seq[i] !== yarn) {
            segs.push(fixedSeg(`col:${seq[i]}`, `change to ${seq[i]}`));
            yarn = seq[i];
          }
          segs.push(stInNextSeg(st, `${st}:${yarn}`, 'ch', 'ch'));
        }
      }
    } else {
      if (st === 'dc') {
        segs.push(fixedSeg('tch:dc', 'ch 3 (counts as dc)'));
        for (let i = 1; i < W; i++) {
          if (seq[i] !== yarn) {
            segs.push(fixedSeg(`col:${seq[i]}`, `change to ${seq[i]}`));
            yarn = seq[i];
          }
          segs.push(stInNextSeg('dc', `dc:${yarn}`));
        }
      } else {
        segs.push(fixedSeg(`tch:${st}`, `ch ${skip}`));
        for (let i = 0; i < W; i++) {
          if (seq[i] !== yarn) {
            segs.push(fixedSeg(`col:${seq[i]}`, `change to ${seq[i]}`));
            yarn = seq[i];
          }
          segs.push(stInNextSeg(st, `${st}:${yarn}`));
        }
      }
    }

    rows.push({
      n: rowNum,
      text: writeSegs(segs, compress),
      count: `(${W})`,
      ...(labelColor ? { color: labelColor } : {}),
    });
  }

  const dims = gridDimensionsMm(grid, opts.params);
  const foundChains = st === 'dc' ? W : W + skip;
  const handling = effectiveYarnHandling(grid);
  const handlingNote =
    handling === 'carried'
      ? `Tapestry colourwork (unused yarn carried inside stitches). ${COLOR_CHANGE_NOTE}`
      : handling === 'bobbins'
        ? `Intarsia colourwork (separate bobbins per colour area). ${COLOR_CHANGE_NOTE}`
        : `Stranded colourwork (unused yarn floated across the wrong side). ${COLOR_CHANGE_NOTE}`;
  const noteText = [opts.notes, ROW_DIRECTION_NOTE, handlingNote].filter(Boolean).join(' ');
  const headers = makeHeaders(grid, { ...opts, notes: noteText }, used, dims);
  const body = formatRowRanges(rows, 'Row');
  const usText = [...headers, '', `Foundation (${startColor}): ch ${foundChains}.`, ...body, 'Fasten off.'].join('\n');
  const text = maybeConvertToUK(usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Tapestry crochet pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    rowCount: H,
    estimatedStitches: W * H,
  };
}

/* ------------------------------------------------------------------ 2. Rect C2C */

/**
 * One worked C2C tile, written as one bracket into the next tile's space (round-3 fix 4). The only
 * spaces of a C2C row are its tiles' ch-3 sps, so "next sp" says enough. The notation has no way to
 * name a stitch of the pattern's own ("tile in next sp" is E_UNKNOWN_STITCH), so the bracket must be
 * written out once per run of one colour.
 */
const C2C_TILE = '(sl st, ch 3 (counts as dc, sp), 3 dc)';
const C2C_TILE_ONE = `${C2C_TILE} in next sp`;
const C2C_TILE_MANY = (n: number) => `${C2C_TILE} in each of next ${n} sps`;
const C2C_NEW_TILE = 'ch 6, dc in 4th ch from hook (sk ch count as dc, sp), dc in next 2 ch';
const C2C_SKIP = 'sk next sp';

/**
 * Shorten a C2C body row: every worked tile becomes the one-bracket form above (a run of one colour
 * becomes "... in each of next N sps") and repeating colour sequences become "*...* xN", so a
 * row of alternating colours no longer spells out "sl st in next ch-3 sp, ch 3 (counts as dc, sp),
 * 3 dc in same sp" for every tile. Same stitches, same order.
 */
export function compactC2cRowText(text: string): string {
  const NEW = '\u0001N';
  let t = text.split(C2C_TEXT.newTile).join(NEW);
  t = t.replace(new RegExp(`\\*${C2C_TEXT.tile.replace(/[()]/g, '\\$&')}\\* x(\\d+)`, 'g'), '\u0001T$1');
  t = t.split(C2C_TEXT.tile).join('\u0001T1');
  const segs: Seg[] = t.split(', ').map((part) => {
    if (part === NEW) return fixedSeg('c2c:new', C2C_NEW_TILE);
    if (part === C2C_TEXT.skip) return fixedSeg('c2c:skip', C2C_SKIP);
    const tile = /^\u0001T(\d+)$/.exec(part);
    if (tile) return { key: 'c2c:tile', n: Number(tile[1]), phrase: (n: number) => (n === 1 ? C2C_TILE_ONE : C2C_TILE_MANY(n)) };
    return fixedSeg(`c2c:${part}`, part);
  });
  return writeSegs(segs, true);
}

/**
 * Lay out the finished text of a C2C piece, in US or UK terms: each colour of a row on a line of its
 * own (a round's text may wrap across lines, notation.md section 1). The UK printer writes every
 * row on one line, "next 2 sp" and without comments: the plural and the "Row N tiles" lines of
 * `usText` are put back.
 */
function layOutC2cRows(text: string, usText: string): string {
  const tiles = new Map([...usText.matchAll(/^# Row (\d+) tiles: .*$/gm)].map((m) => [m[1], m[0]]));
  const hasTiles = /^# Row \d+ tiles: /m.test(text);
  return text.replace(/^Row (\d+)\b.*$/gm, (row, n: string) => {
    const lines = row
      .replace(/ in each of next (\d+) sp\b/g, ' in each of next $1 sps')
      .replace(/, (\*?change to )/g, ',\n  $1')
      .replace(/( in next 2 chs?), (\*?\()/, '$1,\n  $2');
    return !hasTiles && tiles.has(n) ? `${tiles.get(n)}\n${lines}` : lines;
  });
}

export function writeRectC2C(grid: RectGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const W = grid.width;
  const H = grid.height;
  const fallback = grid.palette[0]?.key ?? 'A';
  const terms = opts.terms ?? 'US';
  const used = new Set<string>();
  const tileColors: string[][] = Array.from({ length: W }, (_, i) =>
    Array.from({ length: H }, (_, j) => {
      const key = colorKeyOf(grid.cells[j][i], fallback);
      used.add(key);
      return key;
    }),
  );

  const cell = c2cCell(opts.params);
  const c2cLines = c2cBodyLines(W, H, tileColors, cell, true);
  const diagRows = c2cRows(W, H);
  const colorLabel = (key: string) => {
    const p = grid.palette.find((c) => c.key === key);
    return p ? `${p.name} (${p.key})` : key;
  };
  let prevColor: string | undefined;
  const rows: RowLine[] = c2cLines.map((line, idx) => {
    const labelColor = line.color !== prevColor ? line.color : undefined;
    prevColor = line.endColor ?? line.color;
    const dr = diagRows[idx];
    const runText = dr ? summarizeRuns(dr.cells.map(([i, j]) => colorLabel(tileColors[i][j]))) : '';
    return {
      n: line.n,
      text: compactC2cRowText(line.text),
      count: line.count,
      ...(runText ? { comments: [`Row ${line.n} tiles: ${runText}.`] } : {}),
      ...(labelColor ? { color: labelColor } : {}),
    };
  });

  const dims = gridDimensionsMm(grid, opts.params);
  const c2cNote = `Corner-to-corner tiles worked diagonally from bottom-left to top-right, seen from the right side (the side facing you on Row 1). Row 1 starts in the bottom-left corner; odd rows are worked up and to the left, even rows down and to the right. Special stitch — tile: ${C2C_TILE} in the ch-3 sp of a tile of the row before; "in each of next 3 sps" makes 3 tiles. Special stitch — new tile, at the start of a row: ch 6, dc in 4th ch from hook, dc in next 2 ch. A row that gets no new tile starts with sl st in next 3 sts, over the last tile made. The line above each row counts its tiles by colour, and each new colour starts a new line. ${COLOR_CHANGE_NOTE}`;
  const headers = makeHeaders(grid, { ...opts, notes: opts.notes ? `${opts.notes} ${c2cNote}` : c2cNote }, used, dims);
  const body = formatRowRanges(rows, 'Row');
  const usText = [...headers, '', ...body, 'Fasten off.'].join('\n');
  const text = layOutC2cRows(maybeConvertToUK(usText, terms), usText);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Corner-to-corner picture',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    rowCount: W + H - 1,
    estimatedStitches: W * H * 4,
  };
}

/* ------------------------------------------------------------------ 2b. Rect overlay mosaic */

const MOSAIC_ENDS_NOTE = 'Weave in both ends of every row, each along its own row.';
const MOSAIC_FRINGE_NOTE = 'Fringe: when the last row is done, knot the ends at each side together in twos or threes, close to the edge, and trim them to one length.';

const MOSAIC_NOTE =
  'Overlay mosaic: one colour per row, and every row is worked with the right side facing, from right to left. At the end of each row cut the yarn and pull it through; start the next row at the right edge with the other colour (a slip knot on the hook, then the first sc). Leave 15 cm of yarn at both ends of a row. Special stitch, drop-down dc: dc in the front loop of the stitch 2 rows below, in front of the row between; leave the stitch behind it unworked. The first and last sc of a row go through both loops.';

/**
 * The shortest text for the inner stitches of a mosaic row. Besides whole runs that repeat, it finds
 * a repeat that starts or ends in the middle of a run, as a picture of mirrored tiles has.
 */
function writeMosaicStitches(stitches: Seg[], compress: boolean): string {
  let best = writeSegs(stitches, compress);
  const n = stitches.length;
  for (let p = 2; compress && 2 * p <= n; p++) {
    // [from, to): the longest stretch in which every stitch equals the one p before it
    for (let from = 0; from + 2 * p <= n; from++) {
      let to = from + p;
      while (to < n && stitches[to].key === stitches[to - p].key) to++;
      const reps = Math.floor((to - from) / p);
      if (reps >= 2) {
        const part = (a: number, b: number) => (b > a ? [writeSegs(stitches.slice(a, b), false)] : []);
        for (let s = from; s <= Math.min(from + p - 1, to - 2 * p); s++) {
          const k = Math.floor((to - s) / p);
          const text = [...part(0, s), `*${part(s, s + p)[0]}* x${k}`, ...part(s + k * p, n)].join(', ');
          if (text.length < best.length) best = text;
        }
      }
      from = Math.max(from, to - p);
    }
  }
  return best;
}

/**
 * Rows of alternating yarn: `Rows 2-8 (even) (B): …` and `Rows 3-9 (odd) (A): …` where each row is
 * the same as two rows before. The last line always holds the last row (`Fasten off.` follows it).
 */
function mosaicRowLines(rows: { n: number; text: string; color: string; count: string }[]): string[] {
  const out: string[] = [];
  const line = (label: string, r: (typeof rows)[number]) => `${label} (${r.color}): ${r.text}. ${r.count}`;
  for (let k = 0; k < rows.length; ) {
    let f = k + 2;
    while (f < rows.length && rows[f].text === rows[f - 2].text) f++;
    const len = 2 * Math.floor((Math.min(f, rows.length) - k) / 2);
    if (len >= 6) {
      for (const j of [k, k + 1]) out.push(line(`Rows ${rows[j].n}-${rows[j + len - 2].n} (${rows[j].n % 2 ? 'odd' : 'even'})`, rows[j]));
      k += len;
    } else {
      out.push(line(`Row ${rows[k].n}`, rows[k]));
      k++;
    }
  }
  return out;
}

export function writeRectMosaic(grid: RectGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const { width: W, height: H, palette } = grid;
  const terms = opts.terms ?? 'US';
  const problems = mosaicProblems(grid);
  if (problems.length) throw new Error(`This mosaic picture cannot be crocheted: ${problems.length} squares break its rules (first at row ${problems[0].row + 1}, column ${problems[0].col + 1}).`);
  const rows = [];
  for (let r = 1; r < H; r++) {
    const segs: Seg[] = [];
    for (let i = 1; i < W - 1; i++) {
      const c = W - 1 - i; // every row runs right to left
      if (isDropStitch(grid, r, c)) segs.push({ key: 'drop', n: 1, phrase: (n) => `dc in flo of next ${n === 1 ? 'st' : `${n} sts`} 2 rows below` });
      else segs.push({ key: 'blo', n: 1, phrase: (n) => `sc in blo of next ${n === 1 ? 'st' : `${n} sts`}` });
    }
    const inner = segs.length ? [writeMosaicStitches(segs, opts.compressRepeats ?? true)] : [];
    const text = ['do not turn', 'sc in next st', ...inner, ...(W > 1 ? ['sc in next st'] : [])].join(', ');
    rows.push({ n: r + 1, text, color: mosaicRowKey(palette, r), count: `(${W})` });
  }
  const first = mosaicRowKey(palette, 0);
  const used = new Set([first, ...(H > 1 ? [mosaicRowKey(palette, 1)] : [])]);
  const dims = gridDimensionsMm(grid, opts.params);
  const headers = makeHeaders(grid, { ...opts, notes: [opts.notes, MOSAIC_NOTE, grid.fringe ? MOSAIC_FRINGE_NOTE : MOSAIC_ENDS_NOTE].filter(Boolean).join(' ') }, used, dims);
  const row1 = W > 1 ? `Row 1: sc in 2nd ch from hook, sc in next ${W === 2 ? 'ch' : `${W - 1} ch`}. (${W})` : 'Row 1: sc in 2nd ch from hook. (1)';
  const usText = [...headers, '', `Foundation (${first}): ch ${W + 1}.`, row1, ...mosaicRowLines(rows), 'Fasten off.'].join('\n');
  return {
    text: maybeConvertToUK(usText, terms),
    title: opts.title ?? grid.title ?? 'Mosaic crochet pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    rowCount: H,
    estimatedStitches: W * H,
  };
}

/* ------------------------------------------------------------------ 3. Rect Filet */

export function writeRectFilet(grid: RectGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const M = grid.width;
  const H = grid.height;
  const step = grid.filetMeshWidth ?? 3;
  const inner = step - 1;
  const W = step * M + 1;
  const compress = opts.compressRepeats ?? true;
  const terms = opts.terms ?? 'US';

  const rows: RowLine[] = [];
  let totalSts = 0;

  for (let r = 0; r < H; r++) {
    const rowNum = r + 1;
    const isRS = r % 2 === 0;
    const curRow = Array.from({ length: M }, (_, i) => filledOf(grid.cells[r][rsColumn(isRS, i, M)]));
    const prevRow =
      r > 0 ? Array.from({ length: M }, (_, i) => filledOf(grid.cells[r - 1][rsColumn(isRS, i, M)])) : null;

    const filledCount = curRow.filter(Boolean).length;
    const rowSts = M + 1 + filledCount * inner;
    totalSts += rowSts;

    const segs: Seg[] = [fixedSeg('tch', 'ch 3 (counts as dc)')];

    if (rowNum === 1) {
      for (let j = 0; j < M; j++) {
        if (curRow[j]) {
          for (let q = 0; q < step; q++) segs.push(stInNextSeg('dc', 'dc:ch', 'ch', 'ch'));
        } else {
          segs.push(fixedSeg(`open1:${inner}`, `ch ${inner}, sk next ${inner === 1 ? 'ch' : `${inner} ch`}`));
          segs.push(stInNextSeg('dc', 'dc:ch', 'ch', 'ch'));
        }
      }
    } else {
      for (let j = 0; j < M; j++) {
        const cur = curRow[j];
        const below = prevRow![j];
        if (cur && below) {
          for (let q = 0; q < step; q++) segs.push(stInNextSeg('dc', 'dc:st'));
        } else if (cur && !below) {
          segs.push(
            fixedSeg(
              `fillsp:${inner}`,
              inner === 1 ? `dc in next ch-1 sp` : `${inner} dc in next ch-${inner} sp`,
            ),
          );
          segs.push(stInNextSeg('dc', 'dc:st'));
        } else if (!cur && below) {
          segs.push(
            fixedSeg(
              `openf:${inner}`,
              `ch ${inner}, sk next ${inner === 1 ? 'st' : `${inner} sts`}`,
            ),
          );
          segs.push(stInNextSeg('dc', 'dc:st'));
        } else {
          segs.push(fixedSeg(`openo:${inner}`, `ch ${inner}`));
          segs.push(stInNextSeg('dc', 'dc:st'));
        }
      }
    }

    rows.push({
      n: rowNum,
      text: writeSegs(segs, compress),
      count: `(${rowSts})`,
      comments: [`Row ${rowNum} meshes (${isRS ? 'RS, right to left' : 'WS, left to right'}): ${filetRunSummary(curRow)}.`],
    });
  }

  const dims = gridDimensionsMm(grid, opts.params);
  const headers = makeHeaders(grid, { ...opts, notes: [opts.notes, ROW_DIRECTION_NOTE].filter(Boolean).join(' ') }, new Set(), dims);
  const body = formatRowRanges(rows, 'Row');
  // The compiler (and the yarn) put Row 1's ch 3 on the last foundation ch, so the row uses all W
  // chains; say so, because "ch 3 ... dc in next ch" is easy to read as leaving one ch over.
  const foundationNote = `# Row 1's ch 3 rises from the last foundation ch and counts as the first dc, so the rest of the row works into (or skips) the other ${W - 1} ch: no ch is left over.`;
  const usText = [...headers, '', `Foundation: ch ${W}.`, foundationNote, ...body, 'Fasten off.'].join('\n');
  const text = maybeConvertToUK(usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Filet crochet pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    rowCount: H,
    estimatedStitches: totalSts,
  };
}

/* ------------------------------------------------------------------ 4. Rect Relief */

/**
 * Compute whether a rectangular relief grid prepends a plain Row 1 foundation before visual row 0,
 * and return the written pattern row number for each visual grid row `r` (0-based from bottom).
 */
export function rectReliefRowMap(grid: RectGrid): { hasSetupRow: boolean; visualToPatternRow: number[] } {
  const rowsPerCell = grid.reliefRowsPerCell ?? (grid.baseStitch === 'sc' ? 2 : 1);
  const hasSetupRow =
    rowsPerCell === 2 ||
    grid.cells[0].some((c) => {
      const k = stitchKindOf(c);
      return k === 'fp' || k === 'bp';
    });
  const visualToPatternRow: number[] = [];
  let rowNum = hasSetupRow ? 1 : 0;
  for (let r = 0; r < grid.height; r++) {
    rowNum++;
    visualToPatternRow.push(rowNum);
    if (rowsPerCell === 2) rowNum++;
  }
  return { hasSetupRow, visualToPatternRow };
}

export function writeRectRelief(grid: RectGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const W = grid.width;
  const H = grid.height;
  const base = grid.baseStitch;
  const rowsPerCell = grid.reliefRowsPerCell ?? (base === 'sc' ? 2 : 1);
  const rsAware = grid.rightSideAware ?? true;
  const compress = opts.compressRepeats ?? true;
  const terms = opts.terms ?? 'US';

  const rows: RowLine[] = [];
  let rowNum = 0;

  // Non-counting turning chain on dc relief (`ch 2`, Foundation `ch (W + 2)`) ensures EVERY cell
  // 0..W-1 keeps its exact relief stitch kind (fixing A2: dc turning chain losing cell 0).
  const skip = base === 'sc' ? 1 : 2;
  const foundChains = W + skip;
  const { hasSetupRow } = rectReliefRowMap(grid);

  if (hasSetupRow) {
    rowNum++;
    const setupText =
      W === 1
        ? `${base} in ${ORDINAL[skip + 1]} ch from hook`
        : `${base} in ${ORDINAL[skip + 1]} ch from hook, ${base} in each ch across`;
    rows.push({ n: rowNum, text: setupText, count: `(${W})` });
  }

  for (let r = 0; r < H; r++) {
    rowNum++;
    const isWS = rowNum % 2 === 0;

    const segs: Seg[] = [];
    let rowText: string;
    if (rowNum === 1) {
      const w0 = reliefWord(stitchKindOf(grid.cells[r][W - 1]), base, false, rsAware);
      segs.push(fixedSeg('r1:first', `${w0} in ${ORDINAL[skip + 1]} ch from hook`));
      for (let i = 1; i < W; i++) {
        const w = reliefWord(stitchKindOf(grid.cells[r][rsColumn(true, i, W)]), base, false, rsAware);
        segs.push(stInNextSeg(w, `r1:${w}`, 'ch', 'ch'));
      }
      rowText = writeSegs(segs, compress);
    } else {
      const words: string[] = [];
      for (let i = 0; i < W; i++) {
        const col = rsColumn(!isWS, i, W);
        words.push(reliefWord(stitchKindOf(grid.cells[r][col]), base, isWS, rsAware));
      }
      if (W > 1 && words.every((w) => w === base)) {
        // Consistent wording with plain return rows (W2)
        rowText = `ch ${skip}, ${base} in each st across`;
      } else {
        segs.push(fixedSeg(`tch:${base}`, `ch ${skip}`));
        for (const w of words) segs.push(stInNextSeg(w, `st:${w}`));
        rowText = writeSegs(segs, compress);
      }
    }

    rows.push({ n: rowNum, text: rowText, count: `(${W})` });

    if (rowsPerCell === 2) {
      rowNum++;
      const retText = W === 1 ? `ch ${skip}, ${base} in next st` : `ch ${skip}, ${base} in each st across`;
      rows.push({ n: rowNum, text: retText, count: `(${W})` });
    }
  }

  const dims = gridDimensionsMm(grid, opts.params);
  const { visualToPatternRow } = rectReliefRowMap(grid);
  const specNote = [specialStitchNote(grid), raisedSideNote(grid, (r) => visualToPatternRow[r], false)].filter(Boolean).join(' ');
  const squaresNote =
    rowsPerCell === 2
      ? `Each chart square takes two rows: a bobble row, then a plain row back. Row 1 is a plain base row, so the ${H} squares up the chart are Rows 2-${2 * H + 1}.`
      : '';
  const headers = makeHeaders(
    grid,
    { ...opts, notes: [opts.notes, ROW_DIRECTION_NOTE, specNote, squaresNote].filter(Boolean).join(' ') },
    new Set(),
    dims,
  );
  const body = formatRowRanges(rows, 'Row');
  const usText = [...headers, '', `Foundation: ch ${foundChains}.`, ...body, 'Fasten off.'].join('\n');
  const text = maybeConvertToUK(usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Relief stitch pixel pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    rowCount: rows.length,
    estimatedStitches: rows.length * W,
  };
}

/* ------------------------------------------------------------------ Round Registration Helpers */

/**
 * Pick `delta` distinct target indices in working order `0..prevN-1`, staggered by ring parity.
 * Uses phase 0.5 (even) / 0.75 (odd) so target 0 (the seam join stitch) only doubles when
 * `nextN === 2 * prevN` (e.g. Ring 2), keeping the seam stitch anchored without drift on Rings 3+.
 */
export function increaseTargets(prevN: number, nextN: number, ringNum: number): Set<number> {
  const delta = Math.max(0, nextN - prevN);
  const set = new Set<number>();
  if (delta <= 0 || prevN <= 0) return set;
  // Centred sector increases (phase = 0.5): never doubles target 0 (the seam join stitch) for k >= 3,
  // stays symmetric around the circle, and naturally shifts as prevN/delta grows each round.
  const phase = 0.5;
  for (let q = 0; q < delta; q++) {
    let idx = Math.floor(((q + phase) * prevN) / delta) % prevN;
    while (set.has(idx)) idx = (idx + 1) % prevN;
    set.add(idx);
  }
  return set;
}

/**
 * Round relief increases (round-3 fix 3): choose which stitches of the previous round take an
 * increase so that no increase makes two textured stitches in one stitch ("2 bpdc in next st",
 * "fpdc in same st"). The stitches of the new round are fixed by the picture (in order); only the
 * grouping into "2 in next st" moves. Each increase stays near its evenly spread position and picks,
 * in order of preference, a pair of plain stitches, then one textured stitch followed by a plain one
 * worked into the top of the same stitch (so a post stitch stays single), and only if
 * nothing else is in reach two textured stitches.
 */
export function reliefIncreaseTargets(kinds: readonly PixelStitchKind[], prevN: number, nextN: number, ringNum: number): Set<number> {
  const base = [...increaseTargets(prevN, nextN, ringNum)].sort((a, b) => a - b);
  const delta = base.length;
  if (!delta) return new Set();
  // plain + plain 0; textured then plain 1 ("fpdc in next st, dc in same st"); plain then textured 2; two textured 10
  const cost = (a: PixelStitchKind, b: PixelStitchKind) =>
    a === 'plain' ? (b === 'plain' ? 0 : 2) : b === 'plain' ? 1 : 10;
  const spacing = prevN / delta;
  const reach = Math.max(2, Math.ceil(spacing) - 1);
  // Dynamic programme over the increases in order: each picks a step within `reach` of its evenly
  // spread position, steps strictly increasing, minimising (pair cost x 100 + distance moved).
  // The first increase may also move onto the join stitch (step 0: "ch 2, 2 dc in same st"): the
  // join seam sits in plain stitches, so this keeps the seam wedge's increase plain too. Stitch order
  // round the circle (and so the picture) is unchanged by where the increases fall.
  const cands: number[][] = base.map((want, q) => {
    if (want === 0) return [0];
    const out: number[] = [];
    // never newly onto the last stitch before the join: the seam would drift (the picture would shear)
    const last = base.includes(prevN - 1) ? prevN - 1 : prevN - 2;
    for (let t = Math.max(q === 0 ? 0 : 1, want - reach); t <= Math.min(last, want + reach); t++) out.push(t);
    return out;
  });
  const score = (q: number, t: number) => {
    const e = t + q; // emitted index of the first stitch of this increase
    return cost(kinds[e] ?? 'plain', kinds[e + 1] ?? 'plain') * 100 + Math.abs(t - base[q]);
  };
  // Keep neighbouring increases at least about half the even spacing apart, so moving them off
  // textured stitches never bunches them into one plain gap (a local bulge, and the picture drifts).
  const solve = (minGap: number): number[] | null => {
  const best: number[][] = [];
  const from: number[][] = [];
  for (let q = 0; q < delta; q++) {
    best.push(cands[q].map(() => Infinity));
    from.push(cands[q].map(() => -1));
    cands[q].forEach((t, i) => {
      const own = score(q, t);
      if (q === 0) {
        best[q][i] = own;
        return;
      }
      cands[q - 1].forEach((tp, j) => {
        if (t - tp >= minGap && best[q - 1][j] + own < best[q][i]) {
          best[q][i] = best[q - 1][j] + own;
          from[q][i] = j;
        }
      });
    });
  }
  let i = best[delta - 1].indexOf(Math.min(...best[delta - 1]));
  if (!Number.isFinite(best[delta - 1][i])) return null;
  const chosen: number[] = new Array(delta);
  for (let q = delta - 1; q >= 0; q--) {
    chosen[q] = cands[q][i];
    i = from[q][i];
  }
  return chosen;
  };
  // A post stitch worked into a stitch already used ("dc in next st, fpdc in same st") or doubled
  // ("2 fpdc in next st") is what the spacing must never add: keep the spaced placement only when it
  // has no more of those than the unspaced one ("fpdc in next st, dc in same st" is fine).
  const awkward = (ts: number[]) => ts.filter((t, q) => cost(kinds[t + q] ?? 'plain', kinds[t + q + 1] ?? 'plain') >= 2).length;
  const free = solve(1);
  const spaced = solve(Math.max(1, Math.ceil(spacing / 2)));
  const chosen = spaced && (!free || awkward(spaced) <= awkward(free)) ? spaced : free;
  return new Set(chosen ?? base);
}

/**
 * Rotate a ring's cells by an EXACT aligned common spoke so EVERY ring rotates by the identical
 * physical angle (zero inter-ring rounding shear, fixing A4).
 */
export function rotatedRing<T>(
  ring: readonly T[],
  seamSpoke: number | undefined,
  plan: readonly RoundRingPlan[],
): T[] {
  if (!ring.length || !plan.length) return [...ring];
  const outerSectors = plan[plan.length - 1].sectors;
  const normSeam = normalizeSeamSpoke(plan, seamSpoke);
  if (!normSeam || outerSectors <= 0) return [...ring];
  const shift = Math.round((normSeam * ring.length) / outerSectors) % ring.length;
  const k = ((shift % ring.length) + ring.length) % ring.length;
  if (k === 0) return [...ring];
  return [...ring.slice(k), ...ring.slice(0, k)];
}

/** Circularly shift a ring clockwise by `shift` cells (for pre-shifting against unturned lean, D3). */
function preshiftRing<T>(ring: readonly T[], shiftCW: number): T[] {
  const N = ring.length;
  if (N === 0 || shiftCW === 0) return [...ring];
  const k = ((shiftCW % N) + N) % N;
  if (k === 0) return [...ring];
  return [...ring.slice(k), ...ring.slice(0, k)];
}

/**
 * Track physical CCW angles (in `[0, 1)` turns from the seam ray) of every emitted stitch across
 * solid rounds (both unturned and turned) and return the mapping `emittedIndex -> cellIndex`.
 *
 * Guarantees exact angular registration on turned rounds (fixing A5 off-by-one from Rnd 2) and
 * unturned rounds alike, even when `2 sc in same st` straddles the join stitch.
 */
export function computeSolidRoundRegistration(
  plan: readonly RoundRingPlan[],
  turned: boolean,
): { emittedToCell: number[][]; angles: number[][] } {
  const emittedToCell: number[][] = [];
  const angles: number[][] = [];

  for (let r = 0; r < plan.length; r++) {
    const N = plan[r].sectors;
    if (r === 0) {
      const a0 = Array.from({ length: N }, (_, i) => (i + 0.5) / N);
      angles.push(a0);
      emittedToCell.push(Array.from({ length: N }, (_, i) => i));
      continue;
    }
    const prevAngles = angles[r - 1];
    const prevN = prevAngles.length;
    const incs = increaseTargets(prevN, N, r + 1);
    const isEven = (r + 1) % 2 === 0;
    const dir = turned && isEven ? -1 : 1; // +1 CCW, -1 CW
    const stepEps = 0.25 / N;

    const ringAngles: number[] = [];
    for (let step = 0; step < prevN; step++) {
      // Turned rounds always reverse direction from the previous round starting at J (prev index 0)
      const t = turned ? (step === 0 ? 0 : prevN - step) : step;
      const base = prevAngles[t];
      const countHere = incs.has(step) ? 2 : 1;
      if (countHere === 1) {
        ringAngles.push(base);
      } else if (dir === 1) {
        ringAngles.push(base - stepEps);
        ringAngles.push(base + stepEps);
      } else {
        ringAngles.push(base + stepEps);
        ringAngles.push(base - stepEps);
      }
    }

    // Wrap into [0, 1) cleanly and rank in CCW order 0..N-1
    const wrapped = ringAngles.map((a) => ((a % 1) + 1) % 1);
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => wrapped[a] - wrapped[b]);
    const map = new Array<number>(N);
    for (let rank = 0; rank < N; rank++) {
      map[order[rank]] = rank;
    }
    angles.push(wrapped);
    emittedToCell.push(map);
  }

  return { emittedToCell, angles };
}

/* ------------------------------------------------------------------ 5. Round Tapestry */

export function writeRoundTapestry(grid: RoundGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const st = grid.baseStitch;
  const remedy: LeanRemedy = grid.leanRemedy ?? 'turn';
  const leanRate = grid.leanPerRoundStitches ?? DEFAULT_LEAN_PER_ROUND_STITCHES;
  const fallback = grid.palette[0]?.key ?? 'A';
  const compress = opts.compressRepeats ?? true;
  const terms = opts.terms ?? 'US';

  const used = new Set<string>();
  for (let r = 0; r < grid.rings; r++) {
    for (const cell of grid.cells[r]) used.add(colorKeyOf(cell, fallback));
  }

  const stWord = remedy === 'blo' ? `${st} blo` : st;
  const skip = st === 'sc' ? 1 : st === 'hdc' ? 2 : 2;
  const { emittedToCell } = computeSolidRoundRegistration(grid.plan, remedy === 'turn');

  const lines: RowLine[] = [];
  let yarn = '';
  let totalSts = 0;

  for (let r = 0; r < grid.rings; r++) {
    const ringNum = r + 1;
    let rawColors = rotatedRing(
      grid.cells[r].map((c) => colorKeyOf(c, fallback)),
      grid.seamSpoke,
      grid.plan,
    );
    if (remedy === 'preshift' && r > 0) {
      rawColors = preshiftRing(rawColors, Math.round(r * leanRate));
    }
    const N = rawColors.length;
    totalSts += N;

    const map = emittedToCell[r];
    const seq = Array.from({ length: N }, (_, idx) => rawColors[map[idx]]);

    const ringStartColor = seq[0];
    const labelColor = ringStartColor !== yarn ? ringStartColor : undefined;
    yarn = ringStartColor;

    const segs: Seg[] = [];
    const isTurned = remedy === 'turn' && ringNum >= 2;

    if (ringNum === 1) {
      segs.push(fixedSeg('mr', 'mr'));
      // Use non-counting ch 2 for dc as well so all N stitches carry explicit colour changes cleanly
      segs.push(fixedSeg('tch', `ch ${skip}`));
      for (let i = 0; i < N; i++) {
        if (seq[i] !== yarn) {
          segs.push(fixedSeg(`col:${seq[i]}`, `change to ${seq[i]}`));
          yarn = seq[i];
        }
        segs.push({
          key: `ring:${st}:${yarn}`,
          n: 1,
          phrase: (n) => (n === 1 ? `${st} in ring` : `${n} ${st} in ring`),
        });
      }
      segs.push(fixedSeg('join', 'join'));
    } else {
      const prevN = grid.plan[r - 1].sectors;
      const incs = increaseTargets(prevN, N, ringNum);
      segs.push(fixedSeg('tch', isTurned ? `ch ${skip}, turn` : `ch ${skip}`));

      let cellIdx = 0;
      for (let step = 0; step < prevN; step++) {
        const countHere = incs.has(step) ? 2 : 1;
        if (step === 0) {
          const c0 = seq[cellIdx++];
          if (c0 !== yarn) {
            segs.push(fixedSeg(`col:${c0}`, `change to ${c0}`));
            yarn = c0;
          }
          if (countHere === 2) {
            const c1 = seq[cellIdx++];
            if (c1 === yarn) {
              segs.push(fixedSeg(`same2:${stWord}:${yarn}`, `2 ${stWord} in same st`));
            } else {
              segs.push(fixedSeg(`same1a:${stWord}:${yarn}`, `${stWord} in same st`));
              segs.push(fixedSeg(`col:${c1}`, `change to ${c1}`));
              yarn = c1;
              segs.push(fixedSeg(`same1b:${stWord}:${yarn}`, `${stWord} in same st`));
            }
          } else {
            segs.push(fixedSeg(`same1:${stWord}:${yarn}`, `${stWord} in same st`));
          }
        } else if (countHere === 1) {
          const c0 = seq[cellIdx++];
          if (c0 !== yarn) {
            segs.push(fixedSeg(`col:${c0}`, `change to ${c0}`));
            yarn = c0;
          }
          segs.push(stInNextSeg(stWord, `${stWord}:${yarn}`));
        } else {
          const c0 = seq[cellIdx++];
          const c1 = seq[cellIdx++];
          if (c0 !== yarn) {
            segs.push(fixedSeg(`col:${c0}`, `change to ${c0}`));
            yarn = c0;
          }
          if (c1 === yarn) {
            segs.push(fixedSeg(`inc2:${stWord}:${yarn}`, `2 ${stWord} in next st`));
          } else {
            segs.push(stInNextSeg(stWord, `${stWord}:${yarn}`));
            segs.push(fixedSeg(`col:${c1}`, `change to ${c1}`));
            yarn = c1;
            segs.push(fixedSeg(`sameb:${stWord}:${yarn}`, `${stWord} in same st`));
          }
        }
      }
      segs.push(fixedSeg('join', 'join'));
    }

    lines.push({
      n: ringNum,
      text: writeSegs(segs, compress),
      count: `(${N})`,
      ...(labelColor ? { color: labelColor } : {}),
    });
  }

  const dims = gridDimensionsMm(grid, opts.params);
  const remedyNote =
    remedy === 'turn'
      ? `Joined turned rounds (alternating direction cancels stitch lean; rounds show alternate right and wrong sides of the stitch): odd rounds are worked counter-clockwise with the right side facing, even rounds clockwise as seen from the right side. ${COLOR_CHANGE_NOTE}`
      : remedy === 'blo'
        ? `Worked in back loop only to reduce stitch lean (unverified assumption). ${ROUND_DIRECTION_NOTE} ${COLOR_CHANGE_NOTE}`
        : remedy === 'preshift'
          ? `Unturned rounds pre-shifted against stitch lean (assumed ${leanRate.toFixed(2)} sts/round, unverified). ${ROUND_DIRECTION_NOTE} ${COLOR_CHANGE_NOTE}`
          : `Worked in unturned joined rounds. ${ROUND_DIRECTION_NOTE} ${COLOR_CHANGE_NOTE}`;
  const headers = makeHeaders(grid, { ...opts, notes: opts.notes ? `${opts.notes} ${remedyNote}` : remedyNote }, used, dims);
  const body = formatRowRanges(lines, 'Rnd');
  const usText = [...headers, '', ...body, 'Fasten off.'].join('\n');
  const text = maybeConvertToUK(usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Round tapestry pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    diameterMm: dims.diameterMm,
    rowCount: grid.rings,
    estimatedStitches: totalSts,
  };
}

/* ------------------------------------------------------------------ 6. Round Filet */

function emitRoundFiletUs(
  grid: RoundGrid,
  plan: RoundRingPlan[],
  opts: WritePixelOptions,
  rimExtraOffset = 0,
): { usText: string; rowCount: number; estimatedStitches: number } {
  const st: 'dc' | 'hdc' = grid.baseStitch === 'hdc' ? 'hdc' : 'dc';
  const compress = opts.compressRepeats ?? true;

  const used = new Set<string>();
  if (grid.ringColors?.length) {
    for (let r = 0; r < grid.rings; r++) {
      const k = grid.ringColors[r];
      if (k) used.add(k);
    }
  }

  const lines: RowLine[] = [];
  let prevColor: string | undefined;
  let totalSts = 0;
  let prevCells: boolean[] = [];

  for (let r = 0; r < grid.rings; r++) {
    const p = plan[r];
    const ringNum = p.ring;
    const S = p.sectors;
    const f = p.filledInterior;
    const c = p.openChains;

    const curCells = rotatedRing(
      grid.cells[r].map((v) => filledOf(v)),
      grid.seamSpoke,
      plan,
    );
    const filledCount = curCells.filter(Boolean).length;
    const ringSts = S + filledCount * f;
    totalSts += ringSts;

    const ringCol = grid.ringColors?.[r];
    const labelColor = ringCol && ringCol !== prevColor ? ringCol : undefined;
    if (ringCol) prevColor = ringCol;

    const segs: Seg[] = [];

    if (ringNum === 1) {
      segs.push(fixedSeg('mr', 'mr'));
      segs.push(fixedSeg('tch', st === 'dc' ? 'ch 3 (counts as dc)' : 'ch 2 (counts as hdc)'));
      for (let j = 0; j < S; j++) {
        const isLast = j === S - 1;
        if (curCells[j]) {
          for (let q = 0; q < f; q++) {
            segs.push({ key: `ring:${st}`, n: 1, phrase: (n) => (n === 1 ? `${st} in ring` : `${n} ${st} in ring`) });
          }
        } else {
          segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
        }
        if (!isLast) {
          segs.push({ key: `ring:${st}`, n: 1, phrase: (n) => (n === 1 ? `${st} in ring` : `${n} ${st} in ring`) });
        }
      }
      segs.push(fixedSeg('join', 'join'));
    } else {
      const prevPlan = plan[r - 1];
      const prevF = prevPlan.filledInterior;
      const prevC = prevPlan.openChains;

      segs.push(fixedSeg('tch', st === 'dc' ? 'ch 3 (counts as dc)' : 'ch 2 (counts as hdc)'));

      if (!p.splitFromPrev) {
        for (let j = 0; j < S; j++) {
          const isLast = j === S - 1;
          const isFilled = curCells[j];
          const wasFilled = prevCells[j];

          if (isFilled && !wasFilled) {
            segs.push(fixedSeg(`fsp:${f}:${prevC}`, f === 1 ? `${st} in next ch-${prevC} sp` : `${f} ${st} in next ch-${prevC} sp`));
          } else if (isFilled && wasFilled) {
            distributeStitches(segs, st, f, prevF);
          } else if (!isFilled && !wasFilled) {
            segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
          } else {
            segs.push(fixedSeg(`openf:${c}:${prevF}`, `ch ${c}, sk next ${prevF === 1 ? 'st' : `${prevF} sts`}`));
          }

          if (!isLast) {
            segs.push(stInNextSeg(st, st));
          }
        }
      } else {
        const prevS = prevPlan.sectors;
        for (let q = 0; q < prevS; q++) {
          const isLastParent = q === prevS - 1;
          const wasFilled = prevCells[q];
          const leftFilled = curCells[2 * q];
          const rightFilled = curCells[2 * q + 1];

          if (!wasFilled) {
            if (leftFilled && rightFilled) {
              const cnt = 2 * f + 1;
              segs.push(fixedSeg(`sfB:${cnt}:${prevC}`, `${cnt} ${st} in next ch-${prevC} sp`));
            } else if (leftFilled) {
              const cnt = f + 1;
              segs.push(fixedSeg(`sfL:${cnt}:${prevC}`, `${cnt} ${st} in next ch-${prevC} sp`));
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
            } else if (rightFilled) {
              const cnt = f + 1;
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
              segs.push(fixedSeg(`sfR:${cnt}:${prevC}`, `${cnt} ${st} in next ch-${prevC} sp`));
            } else {
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
              segs.push(fixedSeg(`midSp:${prevC}`, `${st} in next ch-${prevC} sp`));
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
            }
          } else if (prevF === 1) {
            if (leftFilled) {
              segs.push(fixedSeg(`s1L:${f}`, f === 1 ? `${st} in same st` : `${f} ${st} in same st`));
            } else {
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
            }
            segs.push(stInNextSeg(st, st));
            if (rightFilled) {
              segs.push(fixedSeg(`s1R:${f}`, f === 1 ? `${st} in same st` : `${f} ${st} in same st`));
            } else {
              segs.push(fixedSeg(`ch:${c}`, `ch ${c}`));
            }
          } else {
            const L = Math.floor(prevF / 2);
            const R = prevF - 1 - L;
            if (leftFilled) distributeStitches(segs, st, f, L);
            else segs.push(fixedSeg(`sopenL:${c}:${L}`, L === 0 ? `ch ${c}` : `ch ${c}, sk next ${L === 1 ? 'st' : `${L} sts`}`));
            segs.push(stInNextSeg(st, st));
            if (rightFilled) distributeStitches(segs, st, f, R);
            else segs.push(fixedSeg(`sopenR:${c}:${R}`, R === 0 ? `ch ${c}` : `ch ${c}, sk next ${R === 1 ? 'st' : `${R} sts`}`));
          }

          if (!isLastParent) {
            segs.push(stInNextSeg(st, st));
          }
        }
      }

      segs.push(fixedSeg('join', 'join'));
    }

    lines.push({
      n: ringNum,
      text: writeSegs(segs, compress),
      count: `(${ringSts})`,
      ...(labelColor ? { color: labelColor } : {}),
    });
    prevCells = curCells;
  }

  if (grid.finishingRound && grid.rings > 0) {
    const lastPlan = plan[grid.rings - 1];
    const S = lastPlan.sectors;
    const f = lastPlan.filledInterior;
    const c = lastPlan.openChains;
    const rimRadius = lastPlan.radiusMm + stitchParam(opts.params, 'sc').height;
    const idealRim = Math.round((TAU * rimRadius) / stitchParam(opts.params, 'sc').width) + rimExtraOffset;
    // The rim aims at the stitch count a flat sc round needs at this radius (round-3 fix 4: the old
    // rim capped its extra stitches at one per spoke and came out ~10% short). One sc on every spoke,
    // one sc in every stitch of a filled block, and the rest shared evenly between the open spaces
    // (their counts differ by at most one, spread evenly round the circle).
    const nFilledSectors = prevCells.slice(0, S).filter(Boolean).length;
    const nOpen = S - nFilledSectors;
    const fixedPart = S + nFilledSectors * f;
    const spaceTotal = nOpen > 0 ? Math.max(nOpen, idealRim - fixedPart) : 0;
    const perSpace = nOpen > 0 ? Math.floor(spaceTotal / nOpen) : 0;
    // On a k-fold symmetric round the extra stitches repeat in every wedge (rounded to a multiple
    // of k, a difference of under k/2 sts), so the round reads as one repeat
    const k = grid.symmetryOrder && grid.symmetryOrder > 1 && S % grid.symmetryOrder === 0 ? grid.symmetryOrder : 1;
    const wedge = S / k;
    const periodic = k > 1 && prevCells.slice(0, S).every((v, j) => v === prevCells[j % wedge]);
    let rem = nOpen > 0 ? spaceTotal - perSpace * nOpen : 0;
    const extraSpaces = new Set<number>();
    if (periodic && nOpen % k === 0) {
      const openPerWedge = nOpen / k;
      const perWedge = Math.min(openPerWedge, Math.round(rem / k));
      rem = perWedge * k;
      for (let w = 0; w < k; w++) {
        for (let q = 0; q < perWedge; q++) extraSpaces.add(w * openPerWedge + Math.floor(((q + 0.5) * openPerWedge) / perWedge));
      }
    } else {
      for (let q = 0; q < rem; q++) extraSpaces.add(Math.floor(((q + 0.5) * nOpen) / rem));
    }
    // with no open space at all, the filled blocks take the difference
    const filledTarget = nOpen === 0 && nFilledSectors > 0 ? Math.max(nFilledSectors, idealRim - S) : nFilledSectors * f;
    const perFilled = nFilledSectors > 0 ? Math.floor(filledTarget / nFilledSectors) : 0;
    const extraFilled = nFilledSectors > 0 ? filledTarget - perFilled * nFilledSectors : 0;
    const extraFilledAt = new Set<number>();
    for (let q = 0; q < extraFilled; q++) extraFilledAt.add(Math.floor(((q + 0.5) * nFilledSectors) / extraFilled));

    const segs: Seg[] = [fixedSeg('tch', 'ch 1')];
    let rimSts = 0;
    let openIdx = 0;
    let filledIdx = 0;
    for (let j = 0; j < S; j++) {
      segs.push(j === 0 ? fixedSeg('rim0:1', 'sc in same st') : stInNextSeg('sc', 'rim:sc'));
      rimSts += 1;
      if (prevCells[j]) {
        const fillRim = perFilled + (extraFilledAt.has(filledIdx++) ? 1 : 0);
        distributeStitches(segs, 'sc', fillRim, f);
        rimSts += fillRim;
      } else {
        const scInSp = perSpace + (extraSpaces.has(openIdx++) ? 1 : 0);
        segs.push(fixedSeg(`rimsp:${scInSp}:${c}`, scInSp === 1 ? `sc in next ch-${c} sp` : `${scInSp} sc in next ch-${c} sp`));
        rimSts += scInSp;
      }
    }
    segs.push(fixedSeg('join', 'join'));
    totalSts += rimSts;

    lines.push({
      n: grid.rings + 1,
      text: writeSegs(segs, compress),
      count: `(${rimSts})`,
      ...(grid.hoopNote ? { comments: [`Hoop mounting: work this final round over a ${fmtCm(2 * rimRadius)} metal hoop.`] } : {}),
    });
  }

  const dims = gridDimensionsMm({ ...grid, plan }, opts.params);
  const hoopComment =
    grid.hoopNote && !grid.finishingRound
      ? [`# Hoop mounting: work an optional final sc round over a ${fmtCm(dims.diameterMm ?? dims.widthMm)} metal hoop.`]
      : [];
  const headers = makeHeaders(grid, { ...opts, notes: [opts.notes, ROUND_DIRECTION_NOTE].filter(Boolean).join(' ') }, used, dims);
  const body = formatRowRanges(lines, 'Rnd');
  const usText = [...headers, ...hoopComment, '', ...body, 'Fasten off.'].join('\n');
  return { usText, rowCount: lines.length, estimatedStitches: totalSts };
}

export function writeRoundFilet(grid: RoundGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const terms = opts.terms ?? 'US';
  const adapt = opts.adaptFlatness ?? true;
  const st: 'dc' | 'hdc' = grid.baseStitch === 'hdc' ? 'hdc' : 'dc';
  const plan = grid.plan.map((p) => ({ ...p }));
  let rimExtraOffset = 0;

  let built = emitRoundFiletUs(grid, plan, opts, rimExtraOffset);

  if (adapt && grid.rings > 0) {
    const w = stitchParam(opts.params, st).width;
    const wch = stitchParam(opts.params, 'ch').width;
    const wsc = stitchParam(opts.params, 'sc').width;
    const chNom = simConfig.flatness.chain_nominal;

    for (let pass = 0; pass < grid.rings + 8; pass++) {
      const compiled = compilePattern(built.usText);
      if (!compiled.pattern) break;
      const rep = analyzeFlatness(compiled.pattern.graph, opts.params, { rule: 'v0.4.4' });
      const idx = rep.rounds.findIndex((r) => r.class !== 'flat' || r.slackOnly);
      if (idx < 0) break;

      const r = rep.rounds[idx];
      const need = r.fit?.need ?? TAU * r.rho;
      const delta = need - r.c;

      if (idx >= grid.rings) {
        // Finishing sc rim round
        const step = Math.round(delta / wsc);
        const adj = step === 0 ? (delta > 0 ? 1 : -1) : step;
        if (adj === 0) break;
        rimExtraOffset += adj;
        built = emitRoundFiletUs(grid, plan, opts, rimExtraOffset);
        continue;
      }

      const p = plan[idx];
      const curCells = rotatedRing(
        grid.cells[idx].map((v) => filledOf(v)),
        grid.seamSpoke,
        plan,
      );
      const nFilled = curCells.filter(Boolean).length;
      const nOpen = p.sectors - nFilled;
      let changed = false;

      if (nOpen > 0 && (r.slackOnly || nFilled === 0 || Math.abs(delta) < nFilled * w * FILET_SOLVER_OPEN_SWITCH)) {
        const step = nOpen * chNom * wch;
        let dc = Math.round(delta / step);
        if (dc === 0) dc = delta > 0 ? 1 : -1;
        const nextC = Math.max(1, p.openChains + dc);
        if (nextC !== p.openChains) {
          p.openChains = nextC;
          changed = true;
        }
      }
      if (!changed && nFilled > 0) {
        const step = nFilled * w;
        let df = Math.round(delta / step);
        if (df === 0) df = delta > 0 ? 1 : -1;
        const nextF = Math.max(1, p.filledInterior + df);
        if (nextF !== p.filledInterior) {
          p.filledInterior = nextF;
          changed = true;
        }
      }
      if (!changed && nOpen > 0) {
        const nextC = Math.max(1, p.openChains + (delta > 0 ? 1 : -1));
        if (nextC !== p.openChains) {
          p.openChains = nextC;
          changed = true;
        }
      }
      if (!changed) break;
      built = emitRoundFiletUs(grid, plan, opts, rimExtraOffset);
    }
  }

  // The finishing sc round: aim at the count the flatness check itself asks for, not just "within
  // tolerance" (round-3 fix 4: a 106-st rim was 11 sts short yet reported as lying flat).
  if (adapt && grid.finishingRound && grid.rings > 0) {
    const wsc = stitchParam(opts.params, 'sc').width;
    for (let pass = 0; pass < 3; pass++) {
      const compiled = compilePattern(built.usText);
      if (!compiled.pattern) break;
      const rep = analyzeFlatness(compiled.pattern.graph, opts.params, { rule: 'v0.4.4' });
      const rim = rep.rounds[grid.rings];
      if (!rim) break;
      const need = rim.fit?.need ?? TAU * rim.rho;
      const step = Math.round((need - rim.c) / wsc);
      if (Math.abs(step) < 2) break;
      const trial = emitRoundFiletUs(grid, plan, opts, rimExtraOffset + step);
      const trialCompiled = compilePattern(trial.usText);
      if (!trialCompiled.pattern) break;
      const trialRep = analyzeFlatness(trialCompiled.pattern.graph, opts.params, { rule: 'v0.4.4' });
      if (!trialRep.rounds.every((r) => r.class === 'flat' && !r.slackOnly)) break;
      rimExtraOffset += step;
      built = trial;
    }
  }

  // Explicitly report whether the final written pattern satisfies v0.4.4 flatness with no slackOnly rounds (R3)
  let flatnessConverged = true;
  if (grid.rings > 0) {
    const finalCompiled = compilePattern(built.usText);
    if (!finalCompiled.pattern) {
      flatnessConverged = false;
    } else {
      const finalRep = analyzeFlatness(finalCompiled.pattern.graph, opts.params, { rule: 'v0.4.4' });
      flatnessConverged = finalRep.rounds.every((r) => r.class === 'flat' && !r.slackOnly);
    }
  }

  const dims = gridDimensionsMm({ ...grid, plan }, opts.params);
  const text = maybeConvertToUK(built.usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Radial filet pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    diameterMm: dims.diameterMm,
    rowCount: built.rowCount,
    estimatedStitches: built.estimatedStitches,
    effectivePlan: plan,
    flatnessConverged,
  };
}

/* ------------------------------------------------------------------ 7. Round Relief */

export function writeRoundRelief(grid: RoundGrid, opts: WritePixelOptions): WrittenPixelPattern {
  const base = grid.baseStitch;
  const compress = opts.compressRepeats ?? true;
  const terms = opts.terms ?? 'US';
  // Non-counting ch 2 on dc rounds ensures cell 0 keeps its exact relief stitch kind (fixing A2).
  const skip = base === 'sc' ? 1 : 2;
  const { emittedToCell } = computeSolidRoundRegistration(grid.plan, false);

  const lines: RowLine[] = [];
  let totalSts = 0;
  let ring1FallbackCount = 0;

  for (let r = 0; r < grid.rings; r++) {
    const ringNum = r + 1;
    const rawKinds = rotatedRing(
      grid.cells[r].map((c) => stitchKindOf(c)),
      grid.seamSpoke,
      grid.plan,
    );
    const N = rawKinds.length;
    totalSts += N;

    const map = emittedToCell[r];
    const kinds = Array.from({ length: N }, (_, idx) => rawKinds[map[idx]]);

    const segs: Seg[] = [];

    if (ringNum === 1) {
      // Ring 1 works into a magic ring, which has no stitch posts or top loops yet.
      // Post/loop cells fall back to plain stitches and are counted & reported in notes + checks (A7).
      segs.push(fixedSeg('mr', 'mr'));
      segs.push(fixedSeg('tch', `ch ${skip}`));
      for (let i = 0; i < N; i++) {
        const k = kinds[i];
        const unsupported = k === 'fp' || k === 'bp' || k === 'flo' || k === 'blo';
        if (unsupported) ring1FallbackCount++;
        const w = unsupported ? base : reliefWord(k, base, false, false);
        segs.push({ key: `ring:${w}`, n: 1, phrase: (n) => (n === 1 ? `${w} in ring` : `${n} ${w} in ring`) });
      }
      segs.push(fixedSeg('join', 'join'));
    } else {
      const prevN = grid.plan[r - 1].sectors;
      const incs = reliefIncreaseTargets(kinds, prevN, N, ringNum);
      segs.push(fixedSeg('tch', `ch ${skip}`));

      let idx = 0;
      for (let step = 0; step < prevN; step++) {
        const countHere = incs.has(step) ? 2 : 1;
        if (step === 0) {
          const w0 = reliefWord(kinds[idx++], base, false, false);
          if (countHere === 2) {
            const w1 = reliefWord(kinds[idx++], base, false, false);
            if (w0 === w1) segs.push(fixedSeg(`s02:${w0}`, `2 ${w0} in same st`));
            else {
              segs.push(fixedSeg(`s0a:${w0}`, `${w0} in same st`));
              segs.push(fixedSeg(`s0b:${w1}`, `${w1} in same st`));
            }
          } else {
            segs.push(fixedSeg(`s01:${w0}`, `${w0} in same st`));
          }
        } else if (countHere === 1) {
          const w0 = reliefWord(kinds[idx++], base, false, false);
          segs.push(stInNextSeg(w0, `st:${w0}`));
        } else {
          const w0 = reliefWord(kinds[idx++], base, false, false);
          const w1 = reliefWord(kinds[idx++], base, false, false);
          if (w0 === w1) segs.push(fixedSeg(`inc:${w0}`, `2 ${w0} in next st`));
          else {
            segs.push(stInNextSeg(w0, `st:${w0}`));
            segs.push(fixedSeg(`same:${w1}`, `${w1} in same st`));
          }
        }
      }
      segs.push(fixedSeg('join', 'join'));
    }

    lines.push({ n: ringNum, text: writeSegs(segs, compress), count: `(${N})` });
  }

  const dims = gridDimensionsMm(grid, opts.params);
  const fallbackNote =
    ring1FallbackCount > 0
      ? `Note: ${ring1FallbackCount} post/loop stitch${ring1FallbackCount === 1 ? '' : 'es'} on Round 1 worked as plain ${base} because Round 1 works into a magic ring.`
      : '';
  const specNote = [specialStitchNote(grid), raisedSideNote(grid, (r) => r + 1, true)].filter(Boolean).join(' ');
  const notes = [opts.notes, ROUND_DIRECTION_NOTE, specNote, fallbackNote].filter(Boolean).join(' ');
  const headers = makeHeaders(grid, { ...opts, notes }, new Set(), dims);
  const body = formatRowRanges(lines, 'Rnd');
  const usText = [...headers, '', ...body, 'Fasten off.'].join('\n');
  const text = maybeConvertToUK(usText, terms);

  return {
    text,
    title: opts.title ?? grid.title ?? 'Round relief stitch pattern',
    terms,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    diameterMm: dims.diameterMm,
    rowCount: grid.rings,
    estimatedStitches: totalSts,
    ring1FallbackCount,
  };
}

/* ------------------------------------------------------------------ Dispatch */

export function writePixelPattern(grid: PixelGrid, opts: WritePixelOptions): WrittenPixelPattern {
  if (grid.shape === 'rect') {
    if (grid.mode === 'color') return grid.mosaic ? writeRectMosaic(grid, opts) : grid.c2c ? writeRectC2C(grid, opts) : writeRectTapestry(grid, opts);
    if (grid.mode === 'filet') return writeRectFilet(grid, opts);
    return writeRectRelief(grid, opts);
  }
  if (grid.mode === 'color') return writeRoundTapestry(grid, opts);
  if (grid.mode === 'filet') return writeRoundFilet(grid, opts);
  return writeRoundRelief(grid, opts);
}

/* ------------------------------------------------------------------ Row-by-Row Counting View (E9) */

function summarizeRuns(labels: string[]): string {
  if (!labels.length) return '';
  const parts: string[] = [];
  let cur = labels[0];
  let cnt = 1;
  for (let i = 1; i < labels.length; i++) {
    if (labels[i] === cur) cnt++;
    else {
      parts.push(`${cnt} ${cur}`);
      cur = labels[i];
      cnt = 1;
    }
  }
  parts.push(`${cnt} ${cur}`);
  return parts.join(', ');
}

/**
 * Build a row-by-row / round-by-round counting guide in exact working direction (E9).
 * Returns colour runs, filet blocks & spaces, or relief runs matching the written pattern's row numbers.
 */
export function buildRowByRowGuide(grid: PixelGrid, terms: 'US' | 'UK' = 'US'): RowGuideEntry[] {
  const colorName = (key: string) => {
    const p = grid.palette.find((c) => c.key === key);
    return p ? `${p.name} (${p.key})` : key;
  };
  const fallback = grid.palette[0]?.key ?? 'A';

  if (grid.shape === 'rect') {
    if (grid.mode === 'color' && grid.c2c) {
      const diagRows = c2cRows(grid.width, grid.height);
      return diagRows.map((dr) => {
        const labels = dr.cells.map(([i, j]) => colorName(colorKeyOf(grid.cells[j][i], fallback)));
        return {
          rowNumber: dr.r,
          label: `Row ${dr.r}`,
          direction:
            dr.r === 1
              ? '↖ (RS) · start in the bottom-left corner'
              : dr.r % 2 === 1
                ? '↖ (RS)'
                : '↘ (WS)',
          runs: summarizeRuns(labels),
          totalLabel: `${dr.cells.length} ${dr.cells.length === 1 ? 'tile' : 'tiles'}`,
        };
      });
    }

    if (grid.mode === 'color' && grid.mosaic) {
      return grid.cells.map((_, r) => {
        const labels = Array.from({ length: grid.width }, (_, i) => copyIn(isDropStitch(grid, r, grid.width - 1 - i) ? 'drop-down dc' : 'sc', terms));
        return {
          rowNumber: r + 1,
          label: `Row ${r + 1}`,
          direction: RS_ARROW,
          runs: `${colorName(mosaicRowKey(grid.palette, r))}: ${summarizeRuns(labels)}`,
          totalLabel: `${grid.width} ${grid.width === 1 ? 'stitch' : 'stitches'}`,
        };
      });
    }

    if (grid.mode === 'color') {
      const out: RowGuideEntry[] = [];
      for (let r = 0; r < grid.height; r++) {
        const isRS = r % 2 === 0;
        const labels: string[] = [];
        for (let i = 0; i < grid.width; i++) {
          const col = rsColumn(isRS, i, grid.width);
          labels.push(colorName(colorKeyOf(grid.cells[r][col], fallback)));
        }
        out.push({
          rowNumber: r + 1,
          label: `Row ${r + 1}`,
          direction: isRS ? RS_ARROW : WS_ARROW,
          runs: summarizeRuns(labels),
          totalLabel: `${grid.width} ${grid.width === 1 ? 'stitch' : 'stitches'}`,
        });
      }
      return out;
    }

    if (grid.mode === 'filet') {
      const out: RowGuideEntry[] = [];
      for (let r = 0; r < grid.height; r++) {
        const isRS = r % 2 === 0;
        const flags: boolean[] = [];
        for (let i = 0; i < grid.width; i++) {
          const col = rsColumn(isRS, i, grid.width);
          flags.push(filledOf(grid.cells[r][col]));
        }
        out.push({
          rowNumber: r + 1,
          label: `Row ${r + 1}`,
          direction: isRS ? RS_ARROW : WS_ARROW,
          runs: filetRunSummary(flags),
          totalLabel: `${grid.width} ${grid.width === 1 ? 'mesh' : 'meshes'}`,
        });
      }
      return out;
    }

    // Rect relief
    const { hasSetupRow, visualToPatternRow } = rectReliefRowMap(grid);
    const rowsPerCell = grid.reliefRowsPerCell ?? (grid.baseStitch === 'sc' ? 2 : 1);
    const rsAware = grid.rightSideAware ?? true;
    const out: RowGuideEntry[] = [];
    if (hasSetupRow) {
      out.push({
        rowNumber: 1,
        label: 'Row 1',
        direction: '← (RS, setup)',
        runs: `${grid.width} plain ${copyIn(grid.baseStitch, terms)}`,
        totalLabel: `${grid.width} ${grid.width === 1 ? 'stitch' : 'stitches'}`,
      });
    }
    for (let r = 0; r < grid.height; r++) {
      const patRow = visualToPatternRow[r];
      const isWS = patRow % 2 === 0;
      const labels: string[] = [];
      for (let i = 0; i < grid.width; i++) {
        const col = rsColumn(!isWS, i, grid.width);
        const k = stitchKindOf(grid.cells[r][col]);
        labels.push(copyIn(reliefWord(k, grid.baseStitch, isWS, rsAware), terms));
      }
      out.push({
        rowNumber: patRow,
        label: `Row ${patRow}`,
        direction: isWS ? WS_ARROW : RS_ARROW,
        runs: summarizeRuns(labels),
        totalLabel: `${grid.width} ${grid.width === 1 ? 'stitch' : 'stitches'}`,
      });
      if (rowsPerCell === 2) {
        const retRow = patRow + 1;
        out.push({
          rowNumber: retRow,
          label: `Row ${retRow}`,
          direction: retRow % 2 === 0 ? '→ (WS, return)' : '← (RS, return)',
          runs: `${grid.width} plain ${copyIn(grid.baseStitch, terms)}`,
          totalLabel: `${grid.width} ${grid.width === 1 ? 'stitch' : 'stitches'}`,
        });
      }
    }
    return out;
  }

  // Round grids
  const out: RowGuideEntry[] = [];
  if (grid.mode === 'color') {
    const remedy = grid.leanRemedy ?? 'turn';
    const leanRate = grid.leanPerRoundStitches ?? DEFAULT_LEAN_PER_ROUND_STITCHES;
    const { emittedToCell } = computeSolidRoundRegistration(grid.plan, remedy === 'turn');
    for (let r = 0; r < grid.rings; r++) {
      let raw = rotatedRing(
        grid.cells[r].map((c) => colorKeyOf(c, fallback)),
        grid.seamSpoke,
        grid.plan,
      );
      if (remedy === 'preshift' && r > 0) raw = preshiftRing(raw, Math.round(r * leanRate));
      const seq = emittedToCell[r].map((cellIdx) => colorName(raw[cellIdx]));
      const isCW = remedy === 'turn' && (r + 1) % 2 === 0;
      out.push({
        rowNumber: r + 1,
        label: `Rnd ${r + 1}`,
        direction: isCW ? '↻ (WS, turned)' : '↺ (RS)',
        runs: summarizeRuns(seq),
        totalLabel: `${seq.length} ${seq.length === 1 ? 'stitch' : 'stitches'}`,
      });
    }
    return out;
  }

  if (grid.mode === 'filet') {
    for (let r = 0; r < grid.rings; r++) {
      const flags = rotatedRing(
        grid.cells[r].map((v) => filledOf(v)),
        grid.seamSpoke,
        grid.plan,
      );
      const colPrefix = grid.ringColors?.[r] ? `${colorName(grid.ringColors[r])}: ` : '';
      out.push({
        rowNumber: r + 1,
        label: `Rnd ${r + 1}`,
        direction: '↺ (RS)',
        runs: `${colPrefix}${filetRunSummary(flags)}`,
        totalLabel: `${flags.length} ${flags.length === 1 ? 'mesh' : 'meshes'}`,
      });
    }
    if (grid.finishingRound) {
      out.push({
        rowNumber: grid.rings + 1,
        label: `Rnd ${grid.rings + 1}`,
        direction: '↺ (RS, border)',
        runs: `Solid ${copyIn('sc', terms)} finishing border`,
        totalLabel: 'border',
      });
    }
    return out;
  }

  // Round relief — use the same stitch-name wording as flat relief, in the pattern's own terms (W1)
  const { emittedToCell } = computeSolidRoundRegistration(grid.plan, false);
  for (let r = 0; r < grid.rings; r++) {
    const raw = rotatedRing(
      grid.cells[r].map((c) => stitchKindOf(c)),
      grid.seamSpoke,
      grid.plan,
    );
    const seq = emittedToCell[r].map((cellIdx) => {
      const k = raw[cellIdx];
      const eff: PixelStitchKind =
        r === 0 && (k === 'fp' || k === 'bp' || k === 'flo' || k === 'blo') ? 'plain' : k;
      return copyIn(reliefWord(eff, grid.baseStitch, false, false), terms);
    });
    out.push({
      rowNumber: r + 1,
      label: `Rnd ${r + 1}`,
      direction: '↺ (RS)',
      runs: summarizeRuns(seq),
      totalLabel: `${seq.length} ${seq.length === 1 ? 'stitch' : 'stitches'}`,
    });
  }
  return out;
}
