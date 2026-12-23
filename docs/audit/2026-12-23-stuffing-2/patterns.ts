// Writes this audit's patterns to a folder as .cro files, for the app's own pictures. From app/:
//   npx tsx ../docs/audit/2026-12-23-stuffing-2/patterns.ts <folder>
//   node ../docs/audit/2026-12-23-stuffing/yarn.cjs <folder> <out.jpg> mushroom toadstool ...
import { mkdirSync, writeFileSync } from 'node:fs';
import { all, FRILL, SKIRTS } from './lib';
import { OVALS } from './ovals';
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
for (const p of [...all(), ...SKIRTS, FRILL, ...OVALS]) writeFileSync(`${dir}/${p.name.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}.cro`, p.text);
