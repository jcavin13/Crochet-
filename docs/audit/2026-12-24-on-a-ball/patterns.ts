// The test balls as .cro files, for page.cjs. tsx patterns.ts <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { TEXT } from './lib';
import { MESH, SOLID } from './balls';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
for (const [n, t] of [['star ball', TEXT], ...Object.entries(MESH), ...Object.entries(SOLID)]) writeFileSync(`${dir}/${n.replace(/[^a-z]+/g, '-')}.cro`, t);
