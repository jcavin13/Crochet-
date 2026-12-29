/** What the page shows of an edging: how many repeats its picture has, and which rows of the pattern each line of the settings stands for. */
import { LAYERS, generateEdging, planRows, type EdgingResult, type EdgingRow, type EdgingSpec, type LayerKind, type LengthSpec } from '@/core/edging';
import type { ParamSet } from '@/core/params';
import { getChartLayout } from '@/features/chart/ChartView';

/** The picture is about this many times as long as it is deep: long and low, and still large enough to tell a dc from a chain on a phone. */
const LONG = 2.1, LONG_ACROSS = 1.6, LOW = 1.3;
/** A narrow repeat is seen at least so often, so that one sees it repeat. */
const NARROW = 6, OFTEN = 3;

/**
 * The few repeats that stand for the whole strip in the picture, on the cards, in the chart to begin with and in the 3D view: a long strip
 * drawn whole is a thin line on a phone. A frame's is a small frame (three repeats by two), so that the corners show and the sides still
 * count for more.
 */
export function swatchLength(spec: EdgingSpec, { repeatMm, repeatWidth, repeats, depthMm, sides }: EdgingResult['stats']): LengthSpec {
  if (spec.length.mode === 'frame' && !spec.crosswise && repeatMm) {
    const [w, h] = sides && sides[1] > sides[0] ? [2, 3] : [3, 2];
    return { mode: 'frame', widthCm: (w * repeatMm) / 10, heightCm: (h * repeatMm) / 10 };
  }
  // (the chain and the space round the drawing count as well)
  const deep = depthMm + 4, n = repeatMm > 0 ? Math.round(((spec.crosswise ? LONG_ACROSS : LONG) * deep) / repeatMm) : 1;
  const least = spec.crosswise || repeatWidth <= NARROW ? OFTEN : 2 * repeatMm > 4 * deep ? 1 : 2;
  return { mode: 'repeats', repeats: Math.min(Math.max(n, least), repeats || 1) };
}
export function swatchOf(spec: EdgingSpec, stats: EdgingResult['stats'], params: ParamSet): EdgingResult {
  const of = (length: LengthSpec) => generateEdging({ ...spec, length }, params, { yarnPerRepeat: false }), length = swatchLength(spec, stats), s = of(length);
  if (length.mode !== 'repeats' || length.repeats >= (stats.repeats || 1) || !s.pattern) return s;
  // (some rows are drawn deeper than they lie, rings among them: a few more repeats, then, or the strip would stand on end)
  let b; try { b = getChartLayout(s.pattern, params).bounds; } catch { return s; }
  const w = b.maxX - b.minX, h = b.maxY - b.minY, long = spec.crosswise ? h / w : w / h;
  return long >= LOW ? s : of({ mode: 'repeats', repeats: Math.min(Math.ceil((length.repeats * LONG_ACROSS) / long), stats.repeats) });
}

/** The swatch is the whole edging. */
export const isWhole = (swatch: EdgingResult, whole: EdgingResult): boolean => swatch.stats.rows === whole.stats.rows && swatch.stats.repeats === whole.stats.repeats && swatch.stats.foundation === whole.stats.foundation;

/** The rows that one layer of the design is worked in. */
export interface LayerRows {
  /** its own */ rows: EdgingRow[];
  /** a row the planner put before it, because it needs stitches to stand on */ added: EdgingRow[];
  /** worked again on the way out of an insertion */ again: EdgingRow[];
}
/** Row 1, each body row of the design, and the last row, each with its rows in the pattern. Crosswise edgings are not made of such layers. */
export function rowsByLayer(result: EdgingResult): { heading?: EdgingRow; body: LayerRows[]; last: LayerRows } {
  const none = (): LayerRows => ({ rows: [], added: [], again: [] }), { spec, rows, chosen } = result;
  const body = spec.body.map(none), last = none();
  if (spec.crosswise || !rows.length) return { body, last };
  let at = 1;
  planRows(spec).rows.forEach((p, i) => {
    const to = p.role === 'body' ? body[p.layer] : last, many = chosen[i] ? layerRows(chosen[i].kind, chosen[i].params) : 1, first = !to.rows.length;
    while (rows[at]?.auto) { (first ? to.added : to.again).push(rows[at]); at++; }
    const mine = rows.slice(at, at + many); at += many;
    (first ? to.rows : to.again).push(...mine);
  });
  return { heading: rows[0], body, last };
}
const layerRows = (kind: LayerKind, params: EdgingResult['chosen'][number]['params']) => LAYERS[kind].rows?.(params) ?? 1;

/** "3", "2 to 6" */
export const numbers = (rows: readonly EdgingRow[]): string => (!rows.length ? '' : rows.length === 1 ? `${rows[0].number}` : `${rows[0].number} to ${rows[rows.length - 1].number}`);

/** How the whole strip lies: as its last row that does not keep the length; or its edge is too deep for the rows that carry it. */
export function lying({ rows, warnings }: Pick<EdgingResult, 'rows' | 'warnings'>): { words: string; bad: boolean } {
  const off = rows.filter((r) => r.class !== 'flat'), last = off[off.length - 1];
  if (last) return { words: last.class === 'ruffle' ? 'waves' : 'pulls in', bad: true };
  return warnings.some((w) => w.includes('it will flop over')) ? { words: 'flops over', bad: true } : { words: 'Lies flat', bad: false };
}
/** What there is to know that the warnings do not say already. */
export const notesOf = ({ notes, warnings }: Pick<EdgingResult, 'notes' | 'warnings'>): string[] => notes.filter((n) => !warnings.includes(n));
export const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
export const pct = (e: number) => `${e >= 0 ? '+' : '−'}${Math.abs(Math.round(e * 100))} %`;
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const titleOf = (text: string): string | undefined => /^title: (.*)$/m.exec(text)?.[1];
