/**
 * Exports all 19 frozen examples + 20 seeds per generator (rect & round) as JSON for the
 * Pillow contact-sheet renderer (`docs/pixel/render_contact_sheets.py`).
 *
 * Run with:
 *   cd repo/app && npx tsx src/core/pixel/export-contact-data.ts
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paramSetById } from '../params';
import {
  PIXEL_EXAMPLES,
  checkPixelGrid,
  generatePixelDesign,
  type PixelTechnique,
} from './index';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const outPath = fileURLToPath(new URL('../../../../docs/pixel/_contact_data.json', import.meta.url));

const examples = PIXEL_EXAMPLES.map((ex) => {
  const ps = paramSetById(ex.paramsId) ?? WORSTED;
  const grid = ex.build();
  const chk = checkPixelGrid(grid, ps);
  return { label: ex.title, sub: chk.ok ? 'OK - ' + ex.matrixCell : `${chk.warnings.length}w - ${ex.id}`, ok: chk.ok, grid };
});

const rectTechs: PixelTechnique[] = ['rect-tapestry', 'rect-c2c', 'rect-filet', 'rect-relief'];
const roundTechs: PixelTechnique[] = ['round-tapestry', 'round-filet', 'round-relief'];

const rectSeeds: Record<string, { label: string; sub: string; grid: unknown }[]> = {};
for (const tech of rectTechs) {
  rectSeeds[tech] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const grid = generatePixelDesign({ seed, technique: tech, params: WORSTED });
    const chk = checkPixelGrid(grid, WORSTED);
    rectSeeds[tech].push({
      label: `seed ${seed}: ${grid.title?.replace(/ #\d+$/, '') ?? tech}`,
      sub: chk.ok ? 'OK' : `${chk.warnings.length}w`,
      grid,
    });
  }
}

const roundSeeds: Record<string, { label: string; sub: string; grid: unknown }[]> = {};
for (const tech of roundTechs) {
  roundSeeds[tech] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const grid = generatePixelDesign({ seed, technique: tech, params: WORSTED });
    const chk = checkPixelGrid(grid, WORSTED);
    roundSeeds[tech].push({
      label: `seed ${seed}: ${grid.title?.replace(/ #\d+$/, '') ?? tech}`,
      sub: chk.ok ? 'OK' : `${chk.warnings.length}w`,
      grid,
    });
  }
}

fs.writeFileSync(outPath, JSON.stringify({ examples, rectSeeds, roundSeeds }), 'utf8');
console.log(
  'Exported contact data:',
  examples.length,
  'examples,',
  Object.values(rectSeeds).flat().length,
  'rect seeds,',
  Object.values(roundSeeds).flat().length,
  'round seeds.',
);
