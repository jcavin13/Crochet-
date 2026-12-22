// Plain drawings of named preset/corpus/fixture pieces: npx tsx draw.ts <outdir> name1 name2 ...
import { mkdirSync } from 'node:fs';
import { displayed, run, svg } from './lib'; import { sources } from './cache'; import { insidePins } from './pins';
const [dir, ...names] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
for (const s of sources()) if (names.includes(s.name)) { const { net, b } = run(s.load()); svg(net, b, `${s.name} -> ${displayed(b)}`, `${dir}/${s.name}.svg`); console.log(s.name, displayed(b), 'pins', b.pins.length, 'inside', insidePins(net, b.embedding.P, b.pins.map((p) => p.node)).length); }
