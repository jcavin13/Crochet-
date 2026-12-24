import { writeFileSync, mkdirSync } from 'node:fs';
const A = process.env.APP!, { animal, planAnimal, SPECIES } = await import(`${A}/src/core/animal/index.ts`), { compilePattern } = await import(`${A}/src/core/notation/index.ts`), { estimateYarn } = await import(`${A}/src/core/yarn/index.ts`);
const out: string[] = [];
for (const s of SPECIES) {
  const p = planAnimal(animal(s)), c = compilePattern(p.text), y = estimateYarn(c.pattern!, p.params), last = p.makes.length;
  writeFileSync(`${process.env.OUT}/${s}.cro`, p.text);
  const col = Object.entries(y.byColor ?? {}).map(([k, v]: any) => `${k} ${Math.round(v.meters)}`).join(', ');
  out.push(`${s}\t${p.design.title}: ${p.design.sizeCm} cm, ${last} pieces, ${p.stitches} stitches, about ${Math.round(y.total.meters)} m / ${Math.round(y.total.grams)} g of DK`);
  console.log(out.at(-1), '|', col, '|', c.diagnostics.length);
}
writeFileSync(process.env.LABELS!, out.join('\n') + '\n');
