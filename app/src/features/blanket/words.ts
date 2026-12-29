// The words and the figures of a blanket, said the same way wherever they stand: under the picture, in the pattern, on paper.
import { useMemo } from 'react';
import { ballsNeeded, estimateYarnFromCounts, formatLength, formatMass, rescaleEstimate, resolveYarn, yarnAmount, type YarnEstimate, type YarnUnits } from '@/core/yarn';
import { ROUND_STYLE_BY_ID, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { sizeBy } from '@/features/shared/sizeWords';
import { useYarnFor } from '@/features/yarn/useYarn';
import type { Units } from './state';
import { stitchCounts } from './withProject';

/**
 * Over this many nodes the stitch-by-stitch counter (which compiles the pattern on this device) is
 * not offered: the compiler's own cap. Measured 2026-12-05 on a phone viewport with the CPU slowed
 * 4× (dev build, issue B3): compiling 20 k / 35 k / 49 k nodes took 0.14 / 0.19 / 0.35 s; opening
 * the counter 1.9 / 2.7 / 1.3 s warm (3–5.6 s cold); a tap 0.43 / 0.53 / 0.45 s (0.17 s for a
 * small doily) — no worse at 49 k than at the old 20 k limit.
 */
export const COUNTER_MAX = 50_000;
/** What can still be done with a blanket too big for the stitch-by-stitch counter. */
export const TOO_BIG_TEXT = `Over ${COUNTER_MAX.toLocaleString('en')} stitches and chains, the stitch-by-stitch counter is not offered (it builds the whole pattern on this device). Size, counts, yarn and the written pattern stay exact; count rows and repeats with the tally counter, and use the chart of the small piece for the stitch and the corners.`;
export const isTooBig = (d: BlanketDesign) => (d.project?.status === 'ok' ? !!d.project.scaled || (d.project.totals?.nodes ?? 0) > COUNTER_MAX : d.compiled !== 'full' || d.counts.nodes > COUNTER_MAX);

export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
export const finished = (d: BlanketDesign, u: Units) => `${sizeBy(d.size.achieved, u)} ${u}`;
/** What it is worked in: "249 rows and 4 rounds", "37 rounds", "80 squares". */
export function madeOf(d: BlanketDesign, spec: BlanketSpec): string {
  if (d.motif) return many(d.motif.grid.reduce((n, r) => n + r.length, 0), d.motif.shape);
  return spec.construction === 'rect' ? `${many(d.counts.rows, 'row')}${d.counts.rounds ? ` and ${many(d.counts.rounds, 'round')} of border` : ''}` : many(d.counts.rounds, 'round');
}
/** The size asked for, where one was. */
export const askedFor = (d: BlanketDesign, spec: BlanketSpec, u: Units) => sizeBy(spec.construction === 'round' && ROUND_STYLE_BY_ID[spec.round.style].squareOnly ? { widthCm: d.size.target.widthCm, heightCm: d.size.target.widthCm } : d.size.target, u);
export function timeWords(d: BlanketDesign): string {
  const min = stitchCounts(d).timeMin, h = min / 60;
  return h < 1 ? `${Math.round(min)} minutes` : `about ${h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString('en')} hours`;
}
/** Warnings about the blanket itself, and that it is too large to be built whole, which is no fault. */
const LARGE = /^This blanket has about .* more than the/;
export const largeWarning = (d: BlanketDesign) => d.warnings.find((w) => LARGE.test(w));
export function faults(d: BlanketDesign): string[] {
  const all = d.warnings.filter((w) => !LARGE.test(w)).map((w) => w.replace(/^Pattern check: /, 'The pattern does not add up: '));
  // the two sides of a blanket in rows are the same, and so is what is wrong with them: said once
  const left = all.find((w) => w.startsWith('Left side: ')), right = left && left.replace('Left', 'Right');
  return right && all.includes(right) ? all.filter((w) => w !== right).map((w) => (w === left ? w.replace('Left side', 'Left and right side') : w)) : all;
}

/* ---- yarn ---- */
export function perColourEstimate(design: BlanketDesign): YarnEstimate | undefined {
  const t = design.project?.status === 'ok' ? design.project.totals : undefined;
  if (t) {
    // the compiled project: every motif stitch, join stitch and seam, through the colourways
    const ry = resolveYarn(design.params);
    const byColor = Object.fromEntries(Object.entries(t.byColor).map(([k, m]) => [k === 'main' ? design.motif?.joinColor ?? k : k, yarnAmount(m, ry)]));
    return {
      total: yarnAmount(t.meters.total * (1 + ry.allowance), ry), net: yarnAmount(t.meters.total, ry), perRound: [],
      byStitch: Object.fromEntries(Object.entries({ motifs: t.meters.motifs, seams: t.meters.seams }).filter(([, m]) => m > 0)),
      byColor, status: ry.status, yarn: ry, stitches: t.nodes,
      notes: [`From the compiled project: ${t.pieces} motifs${t.seams ? ` and ${t.seams} seams` : ' with their join stitches'}${design.project!.scaled ? ' (scaled exactly from a representative patch)' : ''}.`, `Allowance of ${Math.round(ry.allowance * 100)} % on top.`],
    };
  }
  try {
    const total = estimateYarnFromCounts(design.counts.keys, design.params);
    const byColor: Record<string, YarnEstimate['net']> = {};
    for (const [c, keys] of Object.entries(design.counts.byColor)) byColor[c] = estimateYarnFromCounts(keys, design.params).net;
    return { ...total, byColor };
  } catch {
    return undefined;
  }
}
export interface BlanketYarn {
  /** the estimate the yarn panel begins from */ est?: YarnEstimate;
  /** "about 1,234 m, 640 g" */ value: string; /** balls to buy, with the allowance */ balls: number;
  byColor: { key: string; length: string; weight: string; balls: number }[];
}
/** The same figures as the yarn panel shows, in the yarn that is chosen there. */
export function useBlanketYarn(design: BlanketDesign | undefined): BlanketYarn {
  const est = useMemo(() => design && perColourEstimate(design), [design]), y = useYarnFor(design?.params ?? { yarn_weight: 'medium-4' }), units = y.units as YarnUnits;
  return useMemo(() => {
    let mine: YarnEstimate | undefined;
    try { mine = est && design ? rescaleEstimate(est, design.params, y.spec) : undefined; } catch { mine = undefined; }
    if (!mine?.yarn) return { est, value: 'no estimate', balls: 0, byColor: [] };
    const yarn = mine.yarn, balls = (grams: number) => ballsNeeded(grams, yarn.ballGrams).balls;
    return {
      est, value: `about ${formatLength(mine.net.meters, units)}, ${formatMass(mine.net.grams ?? 0, units)}`, balls: balls(mine.total.grams ?? 0),
      byColor: Object.entries(mine.byColor ?? {}).map(([key, a]) => ({ key, length: formatLength(a.meters, units), weight: formatMass(a.grams ?? 0, units), balls: balls((a.grams ?? 0) * (1 + yarn.allowance)) })),
    };
  }, [est, design, y.spec, units]);
}
