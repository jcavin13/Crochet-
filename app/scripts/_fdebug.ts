import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { analyzeFlatness } from '../src/core/flatness/index';
import { paramsFor } from '../src/core/params/index';
const f = process.argv[2];
const p = compilePattern(readFileSync(f, 'utf8')).pattern!;
const rep = analyzeFlatness(p.graph, paramsFor(p));
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
for (const r of rep.rounds) {
  const ft = r.fit;
  console.log(r.label, r.class, r.afterBlocking ? 'AB' : '', 'c', f2(r.c), 'e', f2(r.e * 100), 'eMin', f2(r.eMin * 100), 'eMax', f2(r.eMax * 100), ft ? `kind ${ft.kind} base ${f2(ft.base)} rho ${f2(ft.rho)} need ${f2(ft.need)} max ${f2(ft.needMax)} top ${f2(ft.top)}` : '', 'v3rho', f2(r.rho), 'v3r', f2(r.r));
}
