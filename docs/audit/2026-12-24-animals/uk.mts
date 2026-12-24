import { readFileSync } from 'node:fs';
const A = process.env.APP!, N = await import(`${A}/src/core/notation/index.ts`) as any;
for (const a of ['bear', 'sheep', 'penguin', 'dragon', 'whale']) {
  const t = readFileSync(`${process.env.S}/cro/${a}.cro`, 'utf8'), c = N.compilePattern(t), uk = N.print(c.ast ?? N.parse(t).ast, { terms: "UK" }), d = N.compilePattern(uk), us = N.print(d.ast ?? N.parse(uk).ast, { terms: "US" });
  const w = (p: any) => JSON.stringify(p.graph.sewing);
  console.log(a, 'uk', d.diagnostics.length, 'same sewing', w(c.pattern) === w(d.pattern), 'US again compiles', N.compilePattern(us).diagnostics.length, 'sew lines', (uk.match(/^(sew|eyes?|hold|nose|mouth) /gm) ?? []).length);
  if (a === 'sheep') console.log(uk.split('\n').filter((l: string) => /Rnd [46] |Rnd 4|bobble|sew Left ear/.test(l)).slice(0, 8).join('\n'));
}
