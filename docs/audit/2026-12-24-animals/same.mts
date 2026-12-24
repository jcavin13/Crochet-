// The Stuffed, free, blocked and table states of existing patterns, old code against new: identical to the last bit?
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const A = process.env.APP!, ROOT = process.env.ROOT!;
const { compilePattern } = await import(`${A}/src/core/notation/index.ts`);
const { buildNetwork, closedParts, createSim } = await import(`${A}/src/core/sim/index.ts`) as any;
const { simConfig, paramsFor, paramSetById, paramsFile } = await import(`${A}/src/core/params/index.ts`);
const { revolve, PRESETS, presetProfile } = await import(`${A}/src/core/amigurumi/index.ts`);
const { HAT_STYLES, planHat } = await import(`${A}/src/core/hat/index.ts`);
const { layoutChart } = await import(`${A}/src/core/chart/index.ts`);
const { estimateYarn } = await import(`${A}/src/core/yarn/index.ts`);
const { buildSteps } = await import(`${A}/src/core/counter/index.ts`);
const texts: [string, string][] = [];
const P0 = paramSetById(paramsFile.default_set);
for (const p of PRESETS) texts.push([`shape ${p.id}`, revolve({ profile: presetProfile(p.id), params: P0 }).text]);
texts.push(['shape headbody with skirt', revolve({ profile: presetProfile('headbody'), params: P0, loops: [{ from: 10, loop: 'blo', use: 'ridge', for: 'a skirt', part: { lengthMm: 30, flareDeg: 40, down: true } }] as any }).text]);
for (const h of HAT_STYLES.slice(0, 6)) texts.push([`hat ${h.id}`, planHat(h.design).text]);
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(d, f.name)) : f.name.endsWith('.cro') ? [join(d, f.name)] : []));
for (const f of [...walk(join(ROOT, 'spec/fixtures')), ...walk(join(ROOT, 'data/presets')).filter((_, k) => k % 25 === 0)]) texts.push([f.slice(ROOT.length), readFileSync(f, 'utf8')]);
const h = (x: ArrayLike<number>) => createHash('sha256').update(Buffer.from(Float32Array.from(x).buffer)).digest('hex').slice(0, 12);
const out: string[] = []; const t0 = Date.now();
for (const [name, t] of texts) {
  const c = compilePattern(t); if (!c.pattern) { out.push(`${name}\t-`); continue; }
  const g = c.pattern.graph, params = paramsFor(c.pattern), js = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 12);
  const row = [js(g), js(layoutChart(g, params)), js(estimateYarn(c.pattern, params)), js(buildSteps(c.pattern).steps)];
  if (g.nodes.length < 700) {
    const net = buildNetwork(g, params, simConfig);
    const run = (o: any) => { try { const s = createSim(g, params, { config: simConfig, ...o }); let st = s.step(1e6); while (!st.done) st = s.step(1e6); const r = s.stuffed?.(); return h(s.positions) + (r ? js(r) : ''); } catch (e) { return `error ${(e as Error).message.slice(0, 40)}`; } };
    if (closedParts(net, true).ok) row.push(`stuffed ${run({ stuff: { stretch: 0.08, sewn: true } })}`);
    if (g.nodes.length < 160) row.push(`free ${run({ start: 'form' })}`, `table ${run({ table: true })}`);
  }
  out.push(`${name}\t${row.join('\t')}`);
}
writeFileSync(process.env.OUT!, out.join('\n') + '\n');
console.log(texts.length, 'patterns,', out.filter((l) => l.includes('stuffed')).length, 'stuffed,', out.filter((l) => l.includes('free')).length, 'free and on a table,', ((Date.now() - t0) / 1000).toFixed(0), 's');
