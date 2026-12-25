const A = process.env.APP!;
const { animal, planAnimal, SPECIES } = await import(`${A}/src/core/animal/index.ts`);
const { compilePattern } = await import(`${A}/src/core/notation/index.ts`);
const { buildNetwork, setupToy } = await import(`${A}/src/core/sim/index.ts`) as any;
const { setupStuffing } = await import(`${A}/src/core/sim/stuff.ts`);
const { simConfig, paramsFor } = await import(`${A}/src/core/params/index.ts`);
const over = process.env.OVER ? JSON.parse(process.env.OVER) : {};
for (const s of process.argv.slice(2).length ? process.argv.slice(2) : SPECIES) for (const [cm, yarn] of (process.env.CASES ?? '0:dk-3_4.0mm').split(',').map((x) => x.split(':'))) {
  const d = animal(s as any, { yarnId: yarn, ...over }); if (Number(cm)) d.sizeCm = Number(cm);
  try {
  const p = planAnimal(d), c = compilePattern(p.text);
  for (const q of c.diagnostics) console.log('   ', q.severity, q.code, q.message);
  const net = buildNetwork(c.pattern!.graph, paramsFor(c.pattern), simConfig), j = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing); j.run(Infinity);
  const X = j.positions(), P = c.pattern!.graph.pieces!, r = j.report();
  const main = P.filter((q: any) => ['Head', 'Body'].includes(q.name)), top = Math.max(...main.map((q: any) => { let m = 0; for (let i = q.firstNode; i <= q.lastNode; i++) m = Math.max(m, X[3 * i + 2]); return m; })) + 2;
  const bottoms = P.map((q: any) => { let m = Infinity; for (let i = q.firstNode; i <= q.lastNode; i++) m = Math.min(m, X[3 * i + 2]); return [q.name, m] as const; }).filter((x: any) => /leg|Leg|foot|Body|^Arm/.test(x[0])).map((x: any) => `${x[0].replace(/(Left|Right) /, (m: string) => m[0])} ${x[1].toFixed(0)}`);
  console.log(`${s} ${d.sizeCm} cm ${yarn.slice(0, 4)}: planned ${p.heightCm} | head top ${(top / 10).toFixed(1)} cm (${(100 * (top / 10 / d.sizeCm - 1)).toFixed(0)} %) | ${p.stitches} sts | lowest: ${bottoms.join(', ')} | buried ${r.toy.buried.map((b: any) => `${b.name} in ${b.into} ${b.mm.toFixed(1)}`).join('; ') || '-'}`);
  } catch (e) { console.log(s, cm, 'ERROR', e); }
}
