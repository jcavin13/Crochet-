// Writes the audit's patterns to a folder as .cro files, for yarn.cjs. tsx patterns.ts <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { pieces } from './lib';
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
for (const p of pieces()) writeFileSync(`${dir}/${p.name.replace(/ /g, '-')}.cro`, p.text);
