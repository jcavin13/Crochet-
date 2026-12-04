import { readFileSync, readdirSync } from 'node:fs';
import { compilePattern, parse, print } from '../../src/core/notation/index';
const dir = '../spec/fixtures/extra/projects/';
const strip = (g: any) => JSON.stringify(g, (k, v) => (k === 'src' ? undefined : v));
for (const f of readdirSync(dir).filter((x) => x.endsWith('.cro'))) {
  const t = readFileSync(dir + f, 'utf8');
  const a = compilePattern(t);
  for (const terms of ['US', 'UK'] as const) {
    const p = print(parse(t).ast, { terms });
    const b = compilePattern(p);
    const ok = b.pattern && strip(a.pattern!.graph) === strip(b.pattern.graph);
    console.log(f, terms, ok ? 'ok' : 'DIFF', b.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message).slice(0, 2));
    if (f.includes('2x2_sc') && terms === 'UK') console.log(p.split('\n').slice(-4).join('\n'));
  }
}
