// Q1: the snowflake designer's template pins (their own solve, core/sim/blocking.ts): template scaled to 60-160 %,
// which is a piece with that much too much / too little thread.   npx tsx template.ts
import { createSim } from '../../../../app/src/core/sim/index';
import { generateSnowflake, SNOWFLAKE_PRESETS, snowflakePins } from '../../../../app/src/core/generate/snowflake/index';
import { paramSetById } from '../../../../app/src/core/params/index';
const P = paramSetById('thread-10_1.5mm')!;
for (const p of SNOWFLAKE_PRESETS.slice(0, 3)) { const res: any = generateSnowflake(p.spec, P), pins = snowflakePins(res);
  for (const k of [0.6, 0.8, 1, 1.2, 1.6]) { const sim: any = createSim(res.pattern, P, { table: true, blocked: true, accuracy: 'fast', pins: pins.map((q) => ({ ...q, x: q.x * k, y: q.y * k })) } as any); while (!sim.step(1000).done) { /* */ } const b = sim.block(); console.log(`${p.id} template x${k}: ${b.verdict}, mean strain ${(100 * b.meanAbsStrain).toFixed(0)} %, slack course ${(100 * b.compressedFraction).toFixed(0)} % | ${b.message}`); } }
