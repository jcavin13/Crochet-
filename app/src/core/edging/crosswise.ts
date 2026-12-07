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
import type { CrosswiseParams, EdgingResult, EdgingRow, EdgingSpec, Entry, Item, Op } from './types';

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
  const pair = 2 * stitchParam(P, 'dc').height;
  if (L.mode === 'repeats') return Math.max(1, Math.min(60, Math.round(L.repeats)));
  if (L.mode === 'cm') return Math.max(1, Math.min(60, Math.round((L.cm * 10) / pair)));
  return Math.max(1, Math.min(60, Math.round(((L.mode === 'square' ? L.sideCm : L.widthCm) * 10) / pair)));
}

interface CrossRow { label: string; text: string; out: Entry[]; kind: 'heading' | 'band' | 'fan' | 'finish' }

function bandOps(c: CrosswiseParams, W: number, forward: boolean, shift: number, counting: boolean): Op[] {
  const def = LAYERS[c.band === 'solid' ? 'solid' : c.band];
  const ops = def.ops({ N: W, params: { st: 'dc' }, period: periodOf(c.band), step: 0, forward });
  return ops.map((op): Op => {
    if (op.kind === 'tch') return counting ? op : { kind: 'work', col: shift, items: [{ st: 'dc' }] };
    if (op.kind === 'work') return { ...op, col: op.col + shift };
    return op;
  });
}

function buildCross(spec: EdgingSpec, P: ParamSet, repeats: number): { text: string; rows: CrossRow[]; W: number; chains: number; perRowEnd: number } {
  const c = spec.crosswise!;
  const terms: Terms = spec.terms ?? 'US';
  const W = bandWidth(c);
  const uniform = c.band === 'solid';
  const head = headingRow(c.band === 'mesh' ? 'mesh' : 'dc', W, terms);
  const rows: CrossRow[] = [{ label: 'Row 1', text: `Row 1: ${head.text}. ${countText(head.out)}`, out: head.out, kind: 'heading' }];
  let prev = head.out;
  let forward = true;
  const total = 2 * repeats + 1;
  for (let n = 2; n <= total; n++) {
    forward = !forward;
    const input = prev.slice().reverse();
    let body: string, out: Entry[];
    if (n % 2 === 0) {
      // the band, a loop at the free side, the fan below (if any) left
      let k = 0, cols = 0;
      while (cols < W) { const e = input[k++]; cols += e.kind === 'st' ? 1 : e.len; }
      const w = writeRow(input.slice(0, k), bandOps(c, W, forward, 0, true), terms, { uniform, across: false });
      body = `${w.body}, ch ${c.loop}${k < input.length ? ', leave rem sts unworked' : ''}`;
      out = [...w.out, { kind: 'sp', len: c.loop }];
    } else {
      const ops: Op[] = [{ kind: 'tch', st: 'sc', counts: false }, { kind: 'work', col: 0, items: fanItems(c) }, ...bandOps(c, W, forward, c.loop, false)];
      const w = writeRow(input, ops, terms, { uniform, across: false });
      body = w.body;
      out = w.out;
    }
    rows.push({ label: `Row ${n}`, text: `Row ${n}: ${body}. ${countText(out)}`, out, kind: n % 2 === 0 ? 'band' : 'fan' });
    prev = out;
  }
  // the heading: sc along the row ends of the straight side, as many to a row end as a row is tall
  const perRowEnd = Math.max(1, Math.round(stitchParam(P, 'dc').height / stitchParam(P, 'sc').width));
  const fin = `ch 1, ${perRowEnd > 1 ? `${perRowEnd} ` : ''}${word('sc', terms)} in each row end across`;
  rows.push({ label: `Row ${total + 1}`, text: `Row ${total + 1}: ${fin}. (${perRowEnd * total})`, out: [], kind: 'finish' });

  // range lines: the odd fan rows and the even band rows from Row 4 on repeat exactly
  const lines: string[] = [];
  const body = (r: CrossRow) => r.text.replace(/^Row \d+: /, '');
  lines.push(rows[0].text, rows[1].text);
  if (repeats === 1) lines.push(rows[2].text);
  else lines.push(`Rows 3-${total} (odd): ${body(rows[2])}`, `Rows 4-${total - 1} (even): ${body(rows[3])}`);
  lines.push(rows[total].text);

  const title = spec.title?.trim() || `Crosswise ${c.picots ? 'picot fan' : 'fan'} edging`;
  const header = [
    '# Generated by the edging designer. Edit freely: it is ordinary notation.',
    `title: ${title}`,
    `terms: ${terms}`,
    `hook: ${P.hook_mm}mm`,
    `params: ${P.id}`,
    `source: generated by the edging designer (${spec.seed !== undefined ? `seed ${spec.seed}` : 'guided'})`,
    'license: CC0-1.0',
    `notes: An edging worked crosswise: short rows across a band of ${W} stitches (${inTerms(c.band === 'solid' ? 'dc' : c.band === 'mesh' ? 'open mesh' : 'V-stitch', terms)}), a ${c.fan}-${inTerms('dc', terms)} fan${c.picots ? ' with picots' : ''} in a ch-${c.loop} loop every second row, the fan left out of the row after it; ${repeats} fans. The last row runs along the straight side, into the row ends: the edge you sew on. Work more fans for a longer edging.`,
    'notation: 2',
    '',
  ];
  return { text: [...header, ...lines, 'Fasten off.', ''].join('\n'), rows, W, chains: head.chains, perRowEnd };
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
  // a fan of n dc stands on two rows (2h): round as a half circle, its outer edge is π·h long
  const fanE = (c.fan * dc.width) / (Math.PI * dc.height) - 1;
  const finE = (b.perRowEnd * sc.width) / dc.height - 1;
  const terms = spec.terms ?? 'US';
  const rows: EdgingRow[] = b.rows.map((r, i) => {
    const e = r.kind === 'fan' ? fanE : r.kind === 'finish' ? finE : 0;
    const cls = r.kind === 'fan' ? (fanE < -0.1 ? 'cup' : fanE > SCALLOP_MAX ? 'ruffle' : 'flat') : classify(e, false);
    const explain = r.kind === 'heading' ? `Row 1 — the band's first row: ${b.W} stitches on a chain of ${b.chains}.`
      : r.kind === 'band' ? `${r.label} — the band back to the free side, a ch-${c.loop} loop there${i > 1 ? ', and the fan below left unworked (a short row): it stands out at the side' : ''}.`
        : r.kind === 'fan' ? `${r.label} — a ${c.fan}-dc fan${c.picots ? ' with picots' : ''} in the loop, then the band to the straight side. The fan's edge is ${fanE >= 0 ? '+' : '−'}${Math.abs(Math.round(fanE * 100))} % of a half circle on its two rows${cls === 'ruffle' ? ': too full, it will frill' : cls === 'cup' ? ': too few stitches, it will pull flat and tight' : ''}.`
          : `${r.label} — along the straight side: ${b.perRowEnd} sc in each row end (${Math.round(finE * 100)} %), the heading you sew on.`;
    return {
      number: i + 1, layer: r.kind === 'heading' ? 'heading' : r.kind === 'fan' ? 'scallops' : r.kind === 'finish' ? 'solid' : c.band === 'solid' ? 'solid' : c.band,
      role: r.kind === 'heading' ? 'heading' : r.kind === 'fan' ? 'edge' : r.kind === 'finish' ? 'closing' : 'body',
      label: r.label, text: r.text, explain: inTerms(explain, terms),
      stitches: r.kind === 'finish' ? b.perRowEnd * (b.rows.length - 1) : r.out.filter((x) => x.kind === 'st').length,
      spaces: r.out.filter((x) => x.kind === 'sp').length, e, class: cls, heightMm: dc.height,
      summary: inTerms(r.kind === 'fan' ? `${c.fan}-dc fan` : r.kind === 'finish' ? 'sc in row ends' : r.kind === 'heading' ? 'band (Row 1)' : 'band + loop', terms),
    };
  });
  for (const r of rows) if (r.class !== 'flat') warnings.push(`${r.label} (${r.summary}) ${r.class === 'ruffle' ? 'is too full: the fan will frill' : 'is too short: it will pull in'} (${Math.round(r.e * 100)} %).`);

  let yarnM = 0, yarnG = 0, perRep = 0;
  if (pattern) {
    try {
      const est = estimateYarn(pattern, P);
      yarnM = est.net.meters; yarnG = est.net.grams ?? 0;
      if (opts.yarnPerRepeat !== false) {
        const more = compilePattern(buildCross(spec, P, repeats + 1).text).pattern;
        if (more) perRep = estimateYarn(more, P).net.meters - yarnM;
      }
    } catch { /* no estimate */ }
  }
  const lengthMm = (2 * repeats + 1) * dc.height;
  const fanDepth = (c.loop * ch.width) / Math.PI + dc.height;
  const bandMm = b.W * dc.width;
  const notes = ['Worked crosswise: the rows run across the edging, so it grows a fan at a time — stop when it is long enough (end after a fan row), then work the heading row along the straight side.'];
  if (spec.length.mode === 'square' || spec.length.mode === 'frame') notes.push('A crosswise edging is not mitred here: worked straight and eased round the corners (two extra fans at each corner help).');
  return {
    spec, text: b.text, pattern, rows, warnings, notes, diagnostics,
    chosen: [{ kind: c.band === 'solid' ? 'solid' : c.band, params: { st: 'dc' }, period: periodOf(c.band) }],
    stats: {
      repeatWidth: 2, repeats, foundation: b.W, chains: b.chains, rows: rows.length, lengthMm, depthMm: bandMm + fanDepth,
      repeatMm: 2 * dc.height, yarnM, yarnG, yarnPerRepeatM: perRep,
    },
  };
}
