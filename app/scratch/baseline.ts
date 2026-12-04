// Baseline harness: collects texts from every source (fixtures, corpus, generators at their
// current version), compiles them and records graph / flatness / detector results.
// Usage: tsx scratch/baseline.ts collect <out.json>   (texts + results)
//        tsx scratch/baseline.ts check <in.json>      (recompile stored texts, compare)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { compilePattern } from '../src/core/notation';
import { analyzeFlatness } from '../src/core/flatness';
import { detectPolygon, detectStadiumRectangle } from '../src/core/flatness/corners';
import { paramsFor, paramSetById } from '../src/core/params';
import { stableJson } from '../src/core/graph/json';

const mode = process.argv[2];
const file = process.argv[3];
const h = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 16);

function record(text: string) {
  const r = compilePattern(text);
  if (!r.pattern) return { err: r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message).slice(0, 2) };
  const g = r.pattern.graph;
  const P = paramsFor(r.pattern);
  const f = analyzeFlatness(g, P);
  const poly = detectPolygon(g);
  const st = detectStadiumRectangle(g);
  const fl = f.rounds.map((x) => `${x.class}/${x.shape}`).join(',');
  const fnum = h(JSON.stringify(f.rounds.map((x) => [x.class, x.shape, x.e, x.eMin, x.eMax, x.rho, x.r, x.message])));
  return {
    graph: h(stableJson(g)), meta: h(JSON.stringify(r.pattern.meta)), fl, fnum,
    poly: poly ? `${poly.n}@${poly.from}:${[...poly.groups.keys()].join('.')}` : null,
    stadium: st ? `${st.n}@${st.from}` : null,
    diags: r.diagnostics.map((d) => d.code).join(','),
  };
}

if (mode === 'collect') {
  const texts: { id: string; text: string; flat?: boolean }[] = [];
  const add = (id: string, text: string, flat?: boolean) => texts.push({ id, text, flat });
  const spec = join(process.cwd(), '../spec/fixtures');
  for (const f of readdirSync(spec)) if (f.endsWith('.cro')) add(`fx/${f}`, readFileSync(join(spec, f), 'utf8'));
  for (const f of readdirSync(join(spec, 'extra'))) if (f.endsWith('.cro')) add(`fx/extra/${f}`, readFileSync(join(spec, 'extra', f), 'utf8'));
  const corpus = join(process.cwd(), '../data/corpus');
  for (const f of readdirSync(corpus)) if (f.endsWith('.cro')) add(`corpus/${f}`, readFileSync(join(corpus, f), 'utf8'));
  const motif = await import('../src/core/motif');
  const W = paramSetById('worsted-4_5.0mm')!, DK = paramSetById('dk-3_4.0mm')!;
  for (const P of [W, DK]) for (let seed = 1; seed <= 150; seed++) { const d = motif.designMotif(motif.randomMotif(seed, { rounds: [2, 8] }), P); add(`motif/${P.id}/${seed}`, d.text, d.flat); }
  for (const p of motif.MOTIF_PRESETS) { const d = motif.designMotif(p.spec, W); add(`motifpreset/${p.id}`, d.text, d.flat); }
  const bl = await import('../src/core/blanket');
  for (const st of bl.ROUND_STYLES) for (const size of [{ preset: 'baby', widthCm: 76, heightCm: 102 }]) {
    for (const textures of [st.defaultTextures, ...st.textures.map((t) => [t])]) {
      const s = { ...bl.DEFAULT_SPEC, construction: 'round' as const, size, round: { style: st.id, textures, corner: 'auto' as const }, stripes: { kind: 'even' as const, rows: 2, colors: ['A', 'B', 'C'] } };
      const d = bl.designBlanket(s);
      add(`blanket/${st.id}/${textures.join('+')}`, d.text); add(`blanketsw/${st.id}/${textures.join('+')}`, d.swatchText);
    }
  }
  for (let seed = 1; seed <= 30; seed++) { const d = bl.designBlanket({ ...bl.randomBlanket(seed), size: { preset: 'baby', widthCm: 76, heightCm: 102 } }); if (d.pattern) add(`blanketrnd/${seed}`, d.text); add(`blanketrndsw/${seed}`, d.swatchText); }
  const gen = await import('../src/core/generate');
  for (let seed = 1; seed <= 40; seed++) { const d = gen.generateDoily(gen.randomSpec(seed), W); add(`doily/${seed}`, d.text); }
  for (const p of gen.PRESETS) { const d = gen.generateDoily(p.spec, W); add(`doilypreset/${p.id}`, d.text); }
  const sn = await import('../src/core/generate/snowflake');
  const TH = paramSetById('thread-10_1.5mm') ?? W;
  for (let seed = 1; seed <= 20; seed++) { const d = sn.generateSnowflake(sn.randomSnowflake(seed), TH); add(`snow/${seed}`, d.text); }
  const out = texts.map((t) => ({ ...t, rec: record(t.text) }));
  writeFileSync(file, JSON.stringify(out));
  const m = out.filter((x) => x.id.startsWith('motif/'));
  console.log(`collected ${out.length}; motif flat ${m.filter((x) => x.flat).length}/${m.length}; polygons ${out.filter((x) => (x.rec as any).poly).length}`);
} else {
  const base = JSON.parse(readFileSync(file, 'utf8')) as { id: string; text: string; rec: any }[];
  let bad = 0;
  const keys = (process.argv[4] ?? 'graph,meta,fl,fnum,poly,stadium,diags').split(',');
  for (const b of base) {
    const r: any = record(b.text);
    const diff = keys.filter((k) => JSON.stringify(r[k]) !== JSON.stringify(b.rec[k]));
    if (diff.length) { bad++; if (bad <= 40) console.log(`DIFF ${b.id}: ${diff.map((k) => `${k}: ${JSON.stringify(b.rec[k])} -> ${JSON.stringify(r[k])}`).join(' | ')}`); }
  }
  console.log(`${base.length - bad}/${base.length} identical`);
}
