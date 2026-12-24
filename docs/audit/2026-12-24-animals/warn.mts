// plan and compile only, many sizes and yarns: every diagnostic
const A = process.env.APP!;
const { animal, planAnimal, SPECIES } = await import(`${A}/src/core/animal/index.ts`);
const { compilePattern } = await import(`${A}/src/core/notation/index.ts`);
let n = 0, bad = 0; const t0 = performance.now(), by = new Map<string, number>();
for (const s of SPECIES) for (const y of ['dk-3_4.0mm', 'worsted-4_5.0mm', 'fingering-1_2.75mm']) for (const f of [0.6, 0.8, 1, 1.25, 1.5, 2]) {
  const d = animal(s); d.yarnId = y; d.sizeCm = +(d.sizeCm * f * (y[0] === 'w' ? 1.2 : y[0] === 'f' ? 0.7 : 1)).toFixed(1); n++;
  try { const p = planAnimal(d), c = compilePattern(p.text); if (c.diagnostics.length) { bad++; for (const q of c.diagnostics) { const k = `${q.code} ${s}: ${q.message.replace(/[\d.]+/g, '#')}`; by.set(k, (by.get(k) ?? 0) + 1); if ((by.get(k) ?? 0) === 1) console.log(`${s} ${d.sizeCm} ${y}: ${q.severity} ${q.code} ${q.message}`); } } if (Math.abs(p.heightCm / d.sizeCm - 1) > 0.05) console.log(`${s} ${d.sizeCm} ${y}: planned ${p.heightCm}`); } catch (e) { bad++; console.log(s, d.sizeCm, y, 'ERROR', (e as Error).message); }
}
console.log(`${n} patterns, ${bad} with something to say, ${((performance.now() - t0) / n).toFixed(0)} ms each`);
