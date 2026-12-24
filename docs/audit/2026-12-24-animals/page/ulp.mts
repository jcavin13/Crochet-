// OFF=n: every n-th sine, power, logarithm … off in its last digit, from the start (nothing cached). Prints every pattern's hash.
import { createHash } from 'node:crypto'; import { writeFileSync } from 'node:fs';
const A = process.env.APP!, T = await import(`${A}/src/core/animal/index.ts`) as any, every = Number(process.env.OFF ?? 0);
let k = 0, changed = 0;
if (every) for (const n of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'log', 'cbrt', 'hypot', 'pow']) { const real = (Math as any)[n]; (Math as any)[n] = (...x: number[]) => { const v = real(...x); if (++k % every) return v; changed++; return v * (1 + (k % 2 ? 1 : -1) * 2 ** -52); }; }
const out: string[] = [];
for (const s of T.SPECIES) for (const f of [1, 0.71, 1.43]) for (const yarnId of ['dk-3_4.0mm', 'worsted-4_5.0mm']) { const d = T.animal(s, { yarnId }), p = T.planAnimal({ ...d, sizeCm: +(d.sizeCm * f).toFixed(1) }); out.push(`${s} ${f} ${yarnId}\t${createHash('sha256').update(JSON.stringify([p.text, p.heightCm])).digest('hex').slice(0, 12)}`); }
writeFileSync(process.env.OUT!, out.join('\n') + '\n'); console.log(out.length, 'designs', changed, 'values off');
