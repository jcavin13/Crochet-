/**
 * Exports all 19 frozen examples + 24 seeds per generator (rect & round) as JSON for the
 * Pillow contact-sheet renderer (`docs/pixel/render_contact_sheets.py`), and prints Q1
 * family-variety and Jaccard mask-similarity metrics.
 *
 * Run with:
 *   cd repo/app && npm run pixel:contacts
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paramSetById } from '../src/core/params';
import {
  PIXEL_EXAMPLES,
  checkPixelGrid,
  generatePixelDesign,
  gridMaskSimilarity,
  isPlainBullseye,
  type PixelGrid,
  type PixelTechnique,
} from '../src/core/pixel';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const outPath = fileURLToPath(new URL('../../docs/pixel/_contact_data.json', import.meta.url));
const SEED_COUNT = 24;

function summarizeVariety(tech: PixelTechnique, grids: PixelGrid[]) {
  const famCounts = new Map<string, number>();
  let bullseyes = 0;
  let okCount = 0;
  for (const g of grids) {
    const fam = (g.title ?? '').replace(/ #\d+$/, '');
    famCounts.set(fam, (famCounts.get(fam) ?? 0) + 1);
    if (isPlainBullseye(g)) bullseyes++;
    if (checkPixelGrid(g, WORSTED).ok) okCount++;
  }
  const maxFamCount = Math.max(...famCounts.values());
  let maxCluster = 1;
  let maxPairSim = 0;
  for (let i = 0; i < grids.length; i++) {
    let cluster = 1;
    for (let j = 0; j < grids.length; j++) {
      if (i === j) continue;
      const sim = gridMaskSimilarity(grids[i], grids[j]);
      if (sim > maxPairSim) maxPairSim = sim;
      if (sim >= 0.85) cluster++;
    }
    if (cluster > maxCluster) maxCluster = cluster;
  }
  return {
    technique: tech,
    seeds: grids.length,
    okCount,
    distinctFamilies: famCounts.size,
    maxFamilyCount: maxFamCount,
    maxFamilyPct: Number(((100 * maxFamCount) / grids.length).toFixed(1)),
    maxSimilarCluster85: maxCluster,
    maxSimilarCluster85Pct: Number(((100 * maxCluster) / grids.length).toFixed(1)),
    maxPairwiseJaccard: Number(maxPairSim.toFixed(3)),
    bullseyes,
  };
}

const examples = PIXEL_EXAMPLES.map((ex) => {
  const ps = paramSetById(ex.paramsId) ?? WORSTED;
  const grid = ex.build();
  const chk = checkPixelGrid(grid, ps);
  return { label: ex.title, sub: chk.ok ? 'OK - ' + ex.matrixCell : `${chk.warnings.length}w - ${ex.id}`, ok: chk.ok, grid };
});

const rectTechs: PixelTechnique[] = ['rect-tapestry', 'rect-c2c', 'rect-filet', 'rect-relief'];
const roundTechs: PixelTechnique[] = ['round-tapestry', 'round-filet', 'round-relief'];
const varietyStats: ReturnType<typeof summarizeVariety>[] = [];

const rectSeeds: Record<string, { label: string; sub: string; grid: unknown }[]> = {};
for (const tech of rectTechs) {
  rectSeeds[tech] = [];
  const grids: PixelGrid[] = [];
  for (let seed = 1; seed <= SEED_COUNT; seed++) {
    const grid = generatePixelDesign({ seed, technique: tech, params: WORSTED });
    grids.push(grid);
    const chk = checkPixelGrid(grid, WORSTED);
    rectSeeds[tech].push({
      label: `seed ${seed}: ${grid.title?.replace(/ #\d+$/, '') ?? tech}`,
      sub: chk.ok ? 'OK' : `${chk.warnings.length}w`,
      grid,
    });
  }
  varietyStats.push(summarizeVariety(tech, grids));
}

const roundSeeds: Record<string, { label: string; sub: string; grid: unknown }[]> = {};
for (const tech of roundTechs) {
  roundSeeds[tech] = [];
  const grids: PixelGrid[] = [];
  for (let seed = 1; seed <= SEED_COUNT; seed++) {
    const grid = generatePixelDesign({ seed, technique: tech, params: WORSTED });
    grids.push(grid);
    const chk = checkPixelGrid(grid, WORSTED);
    roundSeeds[tech].push({
      label: `seed ${seed}: ${grid.title?.replace(/ #\d+$/, '') ?? tech}`,
      sub: chk.ok ? 'OK' : `${chk.warnings.length}w`,
      grid,
    });
  }
  varietyStats.push(summarizeVariety(tech, grids));
}

fs.writeFileSync(outPath, JSON.stringify({ examples, rectSeeds, roundSeeds, varietyStats }), 'utf8');
console.log(
  'Exported contact data:',
  examples.length,
  'examples,',
  Object.values(rectSeeds).flat().length,
  'rect seeds,',
  Object.values(roundSeeds).flat().length,
  'round seeds.',
);
console.log('Q1 variety & similarity summary (24 seeds per technique, threshold <= 20%):');
console.log(JSON.stringify(varietyStats, null, 2));
