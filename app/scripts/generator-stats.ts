/**
 * Measure the random designers over a fixed seed set: how many designs that asked for a mirror come
 * out mirror-symmetric, how close they land to the size asked, how many lie flat under the displayed
 * flatness rule (v0.4.4), how many charts the chart check flags as tangled, and how long each takes.
 * Every design is made the way the designer page makes it (its own state → spec functions).
 *
 *   npx tsx scripts/generator-stats.ts --designer doily|mandala|snowflake [--version N]
 *        [--seeds 1-200] [--size 30] [--out file.json]
 *
 * Prints one summary line; `--out` keeps one row per seed. `hash` (per row, and over all rows in the
 * summary) is a SHA-256 of the spec and the pattern text: equal hashes before and after a change
 * prove the change kept every seed's design (issues G8).
 */
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { analyzeFlatness } from '../src/core/flatness';
import { analyzeSymmetry } from '../src/core/symmetry';
import { chartVerdict, layoutChart } from '../src/core/chart';
import { generateDoily, planDoily, type Plan } from '../src/core/generate';
import { plansMade } from '../src/core/generate/generate';
import { mirrorStatus } from '../src/core/generate/mirror';
import { generateMandala, planMandala } from '../src/core/generate/mandala';
import { compilePattern } from '../src/core/notation';
import type { ParamSet } from '../src/core/params';
import { initialState, paramsOf, specOf } from '../src/features/designer/state';
import { initialMandala, mandalaParams, surpriseSpec } from '../src/features/designer/mandala/state';
import { initialSnow } from '../src/features/designer/state';
import { snowParams } from '../src/features/designer/snowflake/params';
import { generateSnowflake, randomSnowflake } from '../src/core/generate/snowflake';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const designer = arg('--designer') ?? 'doily';
const version = arg('--version') ? Number(arg('--version')) : undefined;
const [s0, s1] = (arg('--seeds') ?? '1-200').split('-').map(Number);
const size = arg('--size') ? Number(arg('--size')) : 0;
const out = arg('--out');

interface Row {
  seed: number; mirrorAsked: boolean | null; group: string; declared: string; dn: boolean;
  cm: number; target: number; err: number | null; flat: boolean; flatRounds: number; rounds: number;
  faithful: boolean; tangled: number[]; ms: number; errors: number; plans?: number;
  /** SHA-256 (first 16 hex digits) of the spec and the pattern text */
  hash?: string;
  /** first planned round whose mirror model is not `kept` (asked for a mirror, came out C) */
  loss?: string;
  /** snowflake: the designer's own check (body flat by the default rule, bridges, arms, crisp) */
  checkOk?: boolean;
}

function lossOf(plan: Plan): string {
  const i = plan.planned.findIndex((p) => mirrorStatus(p.mirror) !== 'kept');
  if (i < 0) return plan.planned.some((p) => p.mirror === undefined) ? 'untracked' : 'kept-by-plan';
  return `${plan.planned[i].motif}@${i + 1}:${mirrorStatus(plan.planned[i].mirror)}${plan.planned[i].step ? '/' + plan.planned[i].step : ''}`;
}

function judge(seed: number, text: string, mirror: boolean | undefined, params: ParamSet, target: number, ms: number, cm: number, plan?: () => Plan): Row {
  const c = compilePattern(text);
  const g = c.pattern!.graph;
  const sym = analyzeSymmetry(g);
  const flat = analyzeFlatness(g, params, { rule: 'v0.4.4' });
  const aims = flat.rounds.filter((r) => r.class !== 'n/a');
  const bad = aims.filter((r) => r.class !== 'flat');
  const v = chartVerdict(layoutChart(g, params), g);
  return {
    seed, mirrorAsked: mirror ?? null, group: sym.group, declared: text.match(/^symmetry: (\S+)/m)?.[1] ?? '', dn: /^D/.test(sym.group),
    cm, target, err: target ? (cm - target) / target : null, flat: bad.length === 0, flatRounds: aims.length - bad.length, rounds: aims.length,
    faithful: v.faithful, tangled: v.failing.map((t) => t.round + 1), ms, errors: c.diagnostics.filter((d) => d.severity === 'error').length,
    ...(mirror && !/^D/.test(sym.group) && plan ? { loss: lossOf(plan()) } : {}),
  };
}

const withPlans = (plans: number, row: Row): Row => ({ ...row, plans });
const hashOf = (spec: unknown, text: string) => createHash('sha256').update(JSON.stringify(spec)).update('\n').update(text).digest('hex').slice(0, 16);

function doily(seed: number): Row {
  const st = { ...initialState, mode: 'random' as const, targetCm: size, random: { ...initialState.random, seed, ...(version ? { version: version as never } : {}) } };
  const t = performance.now(), p0 = plansMade();
  const spec = specOf(st);
  const params = paramsOf(st);
  const r = generateDoily(spec, params);
  const ms = performance.now() - t, plans = plansMade() - p0;
  return { ...withPlans(plans, judge(seed, r.text, spec.mirror, params, size, ms, r.stats.diameterMm / 10, () => planDoily(spec, params))), hash: hashOf(spec, r.text) };
}

function mandala(seed: number): Row {
  const st = { ...initialMandala, mode: 'random' as const, seed, targetCm: size || 30, ...(version ? { surprise: version as never } : {}) };
  const t = performance.now(), p0 = plansMade();
  const spec = surpriseSpec(st);
  const params = mandalaParams(st);
  const plan = planMandala(spec, params);
  const r = generateMandala(spec, params, plan);
  const ms = performance.now() - t, plans = plansMade() - p0;
  return { ...withPlans(plans, judge(seed, r.text, spec.mirror, params, size || 30, ms, r.stats.diameterMm / 10, () => plan)), hash: hashOf(spec, r.text) };
}

/**
 * Snowflakes are mirror-symmetric by construction (every one "asks"); only the body rounds (not
 * the pointed arm round or the frame) are judged by the flatness rule, as the page does.
 */
function snowflake(seed: number): Row {
  const st = { ...initialSnow, sizeCm: size || initialSnow.sizeCm };
  const params = snowParams(st.paramsId);
  const t = performance.now();
  const spec = randomSnowflake(seed, { bold: st.bold, spiky: st.spiky, ornate: st.ornate, sizeCm: [Math.max(3, st.sizeCm - 1), st.sizeCm + 1], params, version: (version ?? 2) as never });
  const r = generateSnowflake(spec, params);
  const ms = performance.now() - t;
  const row = judge(seed, r.text, true, params, st.sizeCm, ms, r.stats.diameterMm / 10);
  const g = r.pattern!.graph;
  const flat = analyzeFlatness(g, params, { rule: 'v0.4.4' });
  const body = r.rounds.map((x, i) => ({ x, f: flat.rounds[i] })).filter(({ x }) => x.kind !== 'arms' && x.kind !== 'frame' && x.class !== 'pointed');
  const bad = body.filter(({ f }) => f && f.class !== 'n/a' && f.class !== 'flat');
  return { ...row, flat: bad.length === 0, checkOk: r.check.ok, flatRounds: body.length - bad.length, rounds: body.length, hash: hashOf(spec, r.text) };
}

const run = designer === 'mandala' ? mandala : designer === 'snowflake' ? snowflake : doily;
const rows: Row[] = [];
for (let s = s0; s <= s1; s++) {
  try { rows.push(run(s)); } catch (e) { console.error(`seed ${s}: ${(e as Error).message}`); }
}
const pct = (a: number, b: number) => `${a}/${b} (${b ? ((100 * a) / b).toFixed(0) : '–'} %)`;
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const asked = rows.filter((r) => r.mirrorAsked === true);
const errs = rows.filter((r) => r.err !== null).map((r) => r.err!);
const abs = errs.map(Math.abs);
const ms = rows.map((r) => r.ms);
console.log(JSON.stringify({
  designer, version: version ?? 'page default', seeds: `${s0}-${s1}`, size: size || (designer === 'mandala' ? 30 : 0), n: rows.length,
  mirrorAsked: asked.length, dnOfAsked: pct(asked.filter((r) => r.dn).length, asked.length), dnAll: pct(rows.filter((r) => r.dn).length, rows.length),
  declaredMismatch: rows.filter((r) => r.declared && r.declared !== r.group).length,
  sizeErr: errs.length ? { p10: q(errs, 0.1).toFixed(3), p50: q(errs, 0.5).toFixed(3), p90: q(errs, 0.9).toFixed(3), absP50: q(abs, 0.5).toFixed(3), absP90: q(abs, 0.9).toFixed(3), within10: pct(abs.filter((e) => e <= 0.1).length, abs.length), within5: pct(abs.filter((e) => e <= 0.05).length, abs.length) } : null,
  cm: { p10: q(rows.map((r) => r.cm), 0.1).toFixed(1), p50: q(rows.map((r) => r.cm), 0.5).toFixed(1), p90: q(rows.map((r) => r.cm), 0.9).toFixed(1) },
  flat044: pct(rows.filter((r) => r.flat).length, rows.length),
  chartTangled: pct(rows.filter((r) => !r.faithful).length, rows.length), tangledSeeds: rows.filter((r) => !r.faithful).map((r) => r.seed),
  losses: Object.entries(rows.reduce((m, r) => { if (r.loss) { const k = r.loss.replace(/@\d+/, '').replace(/\/\d+/, ''); m[k] = (m[k] ?? 0) + 1; } return m; }, {} as Record<string, number>)).sort((a, b) => b[1] - a[1]),
  ...(designer === 'snowflake' ? { snowCheckOk: pct(rows.filter((r) => r.checkOk).length, rows.length) } : {}),
  compileErrors: rows.filter((r) => r.errors).length,
  plansP50: q(rows.map((r) => r.plans ?? 0), 0.5), plansP90: q(rows.map((r) => r.plans ?? 0), 0.9),
  hash: createHash('sha256').update(rows.map((r) => `${r.seed}:${r.hash}`).join('\n')).digest('hex').slice(0, 16),
  msP50: Math.round(q(ms, 0.5)), msP90: Math.round(q(ms, 0.9)), msMax: Math.round(Math.max(...ms)), msTotal: Math.round(ms.reduce((a, b) => a + b, 0)),
}));
if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
