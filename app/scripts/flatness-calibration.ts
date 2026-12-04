/**
 * npx tsx scripts/flatness-calibration.ts [--md] [--split]
 *
 * Calibration table for the analytic flatness rule (spec/flatness.md, decision D2): every round of
 * every single-piece corpus pattern and of the canonical fixtures, with the rule's verdict, its
 * nominal mismatch, the round's type and the ground truth:
 *   vintage-*            "works in practice (after blocking)" — real pieces made and blocked flat;
 *   teaching pieces      the CC0 teaching ruffle / cup and the fixtures hyperbolic plane, cone and
 *                        sphere: the rounds their notes say ruffle / cup are true non-flat;
 *   other CC0 / fixtures designed flat (not physically verified: secondary evidence).
 * The 7 newest vintage files (batch 3) are the hold-out set: the rule was calibrated on the other 20
 * and evaluated on these without re-tuning (docs/flatness_recalibration.md).
 * Confound: vintage text may contain transcription choices, and "blocked flat" is not "lies flat
 * unblocked". Writes nothing; prints the table (markdown with --md) and a summary.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../src/core/notation/index';
import { analyzeFlatness, roundTypeOf, type RoundFlatness } from '../src/core/flatness/index';
import { paramsFor } from '../src/core/params/index';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const HOLDOUT = new Set([
  'vintage-beeton-doyley-star-petals-8', 'vintage-beeton-doyley-loop-rose-5', 'vintage-beeton-doyley-layered-rose-6',
  'vintage-beeton-doyley-mesh-wheel-8', 'vintage-beeton-antimacassar-circle-8', 'vintage-clark-coaster-doily-11', 'vintage-white-wheel-12',
]);
/** Teaching pieces: the rounds (1-based labels) that are truly non-flat, per their notes. */
const TEACHING: Record<string, { bad: number[]; kind: 'ruffle' | 'cup' }> = {
  'teaching-ruffle-shell-doily': { bad: [5, 6], kind: 'ruffle' },
  'teaching-cup-basket': { bad: [7, 8, 9, 10, 11, 12, 13], kind: 'cup' },
  hyperbolic_plane: { bad: [3, 4, 5, 6], kind: 'ruffle' },
  sc_cone: { bad: [2, 3, 4, 5, 6, 7, 8], kind: 'cup' },
  sc_sphere: { bad: [6, 7, 8, 9, 10, 11, 12, 13, 14], kind: 'cup' },
};

export interface CalRow {
  file: string; set: 'vintage' | 'holdout' | 'teaching' | 'cc0'; round: string; n: number;
  type: string; cls: string; e: number; eMin: number; eMax: number; slackOnly: boolean;
  truth: 'flat' | 'ruffle' | 'cup'; ok: boolean;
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
    const rep = analyzeFlatness(p.graph, paramsFor(p));
    const set: CalRow['set'] = name.startsWith('vintage-') ? (HOLDOUT.has(name) ? 'holdout' : 'vintage') : TEACHING[name] ? 'teaching' : 'cc0';
    for (const r of rep.rounds) {
      if (r.class === 'n/a' || r.shape !== 'circle') continue;
      const num = Number(/(\d+)/.exec(r.label)?.[1] ?? r.round + 1);
      const t = TEACHING[name];
      const truth: CalRow['truth'] = t && t.bad.includes(num) ? t.kind : 'flat';
      const cls = verdictClass(r);
      rows.push({
        file: name, set, round: r.label, n: num, type: roundTypeOf(p.graph, r.round), cls, e: r.e, eMin: r.eMin, eMax: r.eMax, slackOnly: r.slackOnly,
        truth, ok: truth === 'flat' ? cls !== 'ruffle' && cls !== 'cup' : cls === truth,
      });
    }
  }
  return rows;
}

/** flat / flat after blocking / ruffle / cup (v0.4 `verdict`; v0.3 has class only). */
function verdictClass(r: RoundFlatness): string {
  const v = (r as RoundFlatness & { verdict?: string }).verdict;
  return v ?? r.class;
}

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = calibrationRows();
  const md = process.argv.includes('--md');
  if (process.argv.includes('--rows')) {
    for (const r of rows) console.log([r.set, r.file, r.round, r.type, r.cls, pct(r.e), pct(r.eMin), pct(r.eMax), r.slackOnly ? 'loose' : '', r.truth, r.ok ? '' : 'WRONG'].join('\t'));
  }
  const sets = ['vintage', 'holdout', 'teaching', 'cc0'] as const;
  const types = [...new Set(rows.map((r) => r.type))].sort();
  const line = (cells: (string | number)[]) => (md ? `| ${cells.join(' | ')} |` : cells.join('\t'));
  console.log(line(['set', 'type', 'rounds', 'flat', 'after blocking', 'ruffle', 'cup', 'wrong']));
  if (md) console.log('|---|---|---:|---:|---:|---:|---:|---:|');
  for (const s of sets) {
    for (const t of [...types, '(all)']) {
      const xs = rows.filter((r) => r.set === s && (t === '(all)' || r.type === t));
      if (!xs.length) continue;
      const c = (k: string) => xs.filter((r) => r.cls === k).length;
      console.log(line([s, t, xs.length, c('flat'), c('flat after blocking'), c('ruffle'), c('cup'), xs.filter((r) => !r.ok).length]));
    }
  }
  // margins
  const vin = rows.filter((r) => r.set === 'vintage' || r.set === 'holdout');
  const worstV = [...vin].sort((a, b) => b.eMin - a.eMin)[0];
  const teach = rows.filter((r) => r.set === 'teaching' && r.truth === 'ruffle').sort((a, b) => a.eMin - b.eMin)[0];
  console.log(`closest vintage round to ruffle: ${worstV.file} ${worstV.round} (${worstV.type}) eMin ${pct(worstV.eMin)} → ${worstV.cls}`);
  console.log(`closest true ruffle to passing: ${teach.file} ${teach.round} eMin ${pct(teach.eMin)} → ${teach.cls}`);
}
