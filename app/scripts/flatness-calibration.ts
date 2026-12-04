/**
 * npx tsx scripts/flatness-calibration.ts [--rows] [--holdout]
 *
 * Calibration table for the analytic flatness rule (spec/flatness.md v0.4, decision D2): every
 * circle round of every single-piece corpus pattern and of the canonical fixtures, judged by the
 * previous rule (v0.3) and the recalibrated one (v0.4), with the round's type and the ground truth:
 *   vintage-*            "works in practice (after blocking)" — real pieces made and blocked flat;
 *   teaching pieces      the CC0 teaching ruffle / cup and the fixtures hyperbolic plane, cone and
 *                        sphere: the rounds their notes say ruffle / cup are true non-flat;
 *   other CC0 / fixtures designed flat (not physically verified: secondary evidence).
 * The 7 newest vintage files (batch 3) are the hold-out set: the rule was calibrated on the other 20
 * and evaluated on these without re-tuning (docs/flatness_recalibration.md). Hold-out rows are
 * printed only with --holdout. Vintage files added after the calibration (batch 4 onwards) are a
 * second unseen set, "later", also evaluated without re-tuning.
 * Confounds: vintage text may contain transcription choices, and "blocked flat" is not "lies flat
 * unblocked". Writes nothing; prints markdown.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../src/core/notation/index';
import { analyzeFlatness, roundTypeOf, type RoundFlatness } from '../src/core/flatness/index';
import { paramsFor, simConfig } from '../src/core/params/index';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const HOLDOUT = new Set([
  'vintage-beeton-doyley-star-petals-8', 'vintage-beeton-doyley-loop-rose-5', 'vintage-beeton-doyley-layered-rose-6',
  'vintage-beeton-doyley-mesh-wheel-8', 'vintage-beeton-antimacassar-circle-8', 'vintage-clark-coaster-doily-11', 'vintage-white-wheel-12',
]);
/** The 20 vintage files the rule was calibrated on (the corpus as of the D2 recalibration, minus the hold-out). */
export const CALIBRATION = new Set([
  'vintage-beeton-doyley-fan-rosette-6', 'vintage-beeton-doyley-flower-4', 'vintage-beeton-doyley-petal-5', 'vintage-beeton-doyley-petal-rosette-6',
  'vintage-beeton-doyley-picot-rosette-6', 'vintage-beeton-doyley-rosette-11', 'vintage-beeton-doyley-rosette-4', 'vintage-beeton-doyley-rosette-6',
  'vintage-beeton-doyley-rosette-8', 'vintage-beeton-doyley-star-16', 'vintage-beeton-doyley-trefoil-3', 'vintage-beeton-doyley-wheel-10',
  'vintage-beeton-doyley-wheel-24', 'vintage-dillmont-coloured-star-6', 'vintage-kerzman-rosette-8', 'vintage-lambert-star-bottom-7',
  'vintage-priscilla-irish-doily-16', 'vintage-priscilla-plate-doily-15', 'vintage-priscilla-star-medallion-8', 'vintage-white-cosy-rosette-8',
]);
/** Teaching pieces: the rounds (numbers in their labels) that are truly non-flat, per their notes. */
const TEACHING: Record<string, { bad: number[]; kind: 'ruffle' | 'cup' }> = {
  'teaching-ruffle-shell-doily': { bad: [5, 6], kind: 'ruffle' },
  'teaching-cup-basket': { bad: [7, 8, 9, 10, 11, 12, 13], kind: 'cup' },
  hyperbolic_plane: { bad: [3, 4, 5, 6], kind: 'ruffle' },
  sc_cone: { bad: [2, 3, 4, 5, 6, 7, 8], kind: 'cup' },
  sc_sphere: { bad: [6, 7, 8, 9, 10, 11, 12, 13, 14], kind: 'cup' },
};

type Verdict = 'flat' | 'flat after blocking' | 'ruffle' | 'cup';
interface Judged { cls: Verdict; e: number; eMin: number; eMax: number; loose: boolean; ok: boolean }
export interface CalRow {
  file: string; set: 'vintage' | 'holdout' | 'later' | 'teaching' | 'cc0'; round: string; type: string;
  truth: 'flat' | 'ruffle' | 'cup'; v3: Judged; v4: Judged;
}

const verdictOf = (r: RoundFlatness): Verdict => (r.afterBlocking ? 'flat after blocking' : (r.class as Verdict));
function judged(r: RoundFlatness, truth: CalRow['truth']): Judged {
  const cls = verdictOf(r);
  return { cls, e: r.e, eMin: r.eMin, eMax: r.eMax, loose: r.slackOnly, ok: truth === 'flat' ? cls === 'flat' || cls === 'flat after blocking' : cls === truth };
}

export function calibrationRows(): CalRow[] {
  const files: { path: string; name: string }[] = [];
  for (const f of readdirSync(root + 'data/corpus').sort()) if (f.endsWith('.cro')) files.push({ path: root + 'data/corpus/' + f, name: f.replace(/\.cro$/, '') });
  for (const f of readdirSync(root + 'spec/fixtures').sort()) if (f.endsWith('.cro')) files.push({ path: root + 'spec/fixtures/' + f, name: f.replace(/\.cro$/, '') });
  const rows: CalRow[] = [];
  for (const { path, name } of files) {
    if (!existsSync(path)) continue;
    const p = compilePattern(readFileSync(path, 'utf8')).pattern;
    if (!p || p.graph.pieces?.length) continue;
    const v3 = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.3' });
    const v4 = analyzeFlatness(p.graph, paramsFor(p));
    const set: CalRow['set'] = name.startsWith('vintage-') ? (HOLDOUT.has(name) ? 'holdout' : CALIBRATION.has(name) ? 'vintage' : 'later') : TEACHING[name] ? 'teaching' : 'cc0';
    v4.rounds.forEach((r, i) => {
      if (r.class === 'n/a' || r.shape !== 'circle') return;
      const num = Number(/(\d+)/.exec(r.label)?.[1] ?? r.round + 1);
      const t = TEACHING[name];
      const truth: CalRow['truth'] = t && t.bad.includes(num) ? t.kind : 'flat';
      rows.push({ file: name, set, round: r.label, type: roundTypeOf(p.graph, r.round), truth, v3: judged(v3.rounds[i], truth), v4: judged(r, truth) });
    });
  }
  return rows;
}

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))} %`;
const short = (v: Verdict) => (v === 'flat after blocking' ? 'after blocking' : v);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = calibrationRows();
  const tol = simConfig.flatness.tol, tolB = simConfig.flatness.block_tol;
  const showHold = process.argv.includes('--holdout');
  if (process.argv.includes('--rows')) {
    console.log('| set | piece | round | type | v0.3 | e (v0.3) | v0.4 | e_min / e_max (v0.4) | truth |');
    console.log('|---|---|---|---|---|---:|---|---:|---|');
    for (const r of rows) {
      if ((r.set === 'holdout' || r.set === 'later') && !showHold) continue;
      if (r.set === 'cc0') continue;
      const mark = (j: Judged) => `${short(j.cls)}${j.loose ? ' (loose)' : ''}${j.ok ? '' : ' ✗'}`;
      console.log(`| ${r.set} | ${r.file.replace(/^vintage-/, '')} | ${r.round} | ${r.type} | ${mark(r.v3)} | ${pct(r.v3.e)} | ${mark(r.v4)} | ${pct(r.v4.eMin)} / ${pct(r.v4.eMax)} | ${r.truth} |`);
    }
    console.log('');
  }
  const sets = ['vintage', ...(showHold ? ['holdout', 'later'] : []), 'teaching', 'cc0'];
  const types = [...new Set(rows.map((r) => r.type))].sort();
  console.log('| set | round type | rounds | wrong v0.3 | wrong v0.4 | v0.4: flat / after blocking / ruffle / cup |');
  console.log('|---|---|---:|---:|---:|---|');
  for (const s of sets) {
    for (const t of [...types, '(all)']) {
      const xs = rows.filter((r) => r.set === s && (t === '(all)' || r.type === t));
      if (!xs.length) continue;
      const c = (k: Verdict) => xs.filter((r) => r.v4.cls === k).length;
      const b = t === '(all)' ? '**' : '';
      console.log(`| ${b}${s}${b} | ${b}${t}${b} | ${xs.length} | ${xs.filter((r) => !r.v3.ok).length} | ${xs.filter((r) => !r.v4.ok).length} | ${c('flat')} / ${c('flat after blocking')} / ${c('ruffle')} / ${c('cup')} |`);
    }
  }
  console.log('');
  // margins (v0.4): the passing vintage round closest to failing on each side; the true non-flat
  // teaching round closest to passing on each side
  const ms = showHold ? ['vintage', 'holdout'] : ['vintage'];
  const vin = rows.filter((r) => ms.includes(r.set) && r.v4.ok);
  const nearRuffle = [...vin].sort((a, b) => b.v4.eMin - a.v4.eMin)[0];
  const nearCup = [...vin].sort((a, b) => a.v4.eMax - b.v4.eMax)[0];
  const tr = rows.filter((r) => r.set === 'teaching' && r.truth === 'ruffle').sort((a, b) => a.v4.eMin - b.v4.eMin)[0];
  const tc = rows.filter((r) => r.set === 'teaching' && r.truth === 'cup').sort((a, b) => b.v4.eMax - a.v4.eMax)[0];
  const line = (what: string, r: CalRow, x: number, lim: number) => console.log(`- ${what}: ${r.file} ${r.round} (${r.type}) ${pct(x)} against ${pct(lim)} → ${r.v4.cls} (margin ${Math.abs(Math.round((x - lim) * 100))} points)`);
  line('passing vintage round closest to ruffle', nearRuffle, nearRuffle.v4.eMin, tolB);
  line('passing vintage round closest to cup', nearCup, nearCup.v4.eMax, -tol);
  line('true ruffle closest to passing', tr, tr.v4.eMin, tolB);
  line('true cup closest to passing', tc, tc.v4.eMax, -tol);
}
