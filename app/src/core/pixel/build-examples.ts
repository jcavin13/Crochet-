/**
 * Authoring & freezing script for all 19 original Pixel Crochet example patterns (Phase 4 / C5 / D1).
 *
 * Run with:
 *   cd repo/app && npx tsx src/core/pixel/build-examples.ts
 *
 * Writes frozen `data/pixel/<id>.grid.json`, `data/pixel/<id>.cro`, and `data/pixel/MANIFEST_PROPOSED.csv`,
 * asserting for every single pattern:
 * - 0 compiler errors, 0 compiler warnings, 0 graph-validation errors;
 * - 0 wrong cells under cell-by-cell graph reconstruction (`verifyPixelGraph`);
 * - 0 cupping/ruffling rounds AND 0 taut-chain/loose-loop rounds under flatness v0.4.4;
 * - `checkPixelGrid().ok === true` with 0 warnings.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTES, paletteFrom } from '../blanket/colors';
import { analyzeFlatness } from '../flatness';
import { validateGraph } from '../graph';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import {
  checkPixelGrid,
  createRectGrid,
  createRoundGrid,
  serializeGrid,
  validSeamSpokes,
  writePixelPattern,
  type PixelGrid,
  type PixelTechnique,
  type RectGrid,
  type RoundGrid,
} from './index';
import { verifyPixelGraph } from './verify';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;
const FINGERING = paramSetById('fingering-1_2.75mm')!;
const THREAD = paramSetById('thread-10_1.5mm')!;

const PAL_OAT_SAGE = paletteFrom(PALETTES[0].colors); // Oatmeal, Sage, Moss, Terracotta, Charcoal
const PAL_SEA = paletteFrom(PALETTES[1].colors);
const PAL_SUNSET = paletteFrom(PALETTES[2].colors);
const PAL_BERRY = paletteFrom(PALETTES[3].colors);

export interface BuiltExampleMeta {
  id: string;
  title: string;
  technique: PixelTechnique;
  matrixCell: string;
  paramsId: string;
  summary: string;
  grid: PixelGrid;
}

function setBestSeam(grid: RoundGrid, paramsId: string): void {
  const ps = paramSetById(paramsId)!;
  const spokes = validSeamSpokes(grid.plan);
  let best = spokes[0] ?? 0;
  let bestCross = Infinity;
  for (const sp of spokes) {
    grid.seamSpoke = sp;
    const chk = checkPixelGrid(grid, ps);
    if (chk.metrics.seamMotifRings < bestCross) {
      bestCross = chk.metrics.seamMotifRings;
      best = sp;
    }
  }
  grid.seamSpoke = best;
}

function buildAllExamples(): BuiltExampleMeta[] {
  const list: BuiltExampleMeta[] = [];

  // 1. Rect tapestry: bold 2-wide nested diamond coaster (18x18, sc, 2-colour carried)
  {
    const pal = PAL_OAT_SAGE.slice(0, 2);
    const g = createRectGrid({
      width: 18, height: 18, mode: 'color', baseStitch: 'sc', palette: pal,
      yarnHandling: 'carried', title: 'Tapestry Diamond Coaster',
    });
    const cx = 8.5, cy = 8.5;
    for (let r = 0; r < 18; r++) {
      for (let c = 0; c < 18; c++) {
        const margin = Math.min(r, 17 - r, c, 17 - c);
        const md = Math.abs(c - cx) + Math.abs(r - cy);
        const isFrame = margin === 1 || margin === 2;
        const isDiamond = md <= 5.5 && md >= 3.2;
        const isCenter = md <= 1.6;
        const dark = isFrame || isDiamond || isCenter;
        g.cells[r][c] = { kind: 'color', key: dark ? pal[1].key : pal[0].key };
      }
    }
    list.push({
      id: 'rect-tapestry-diamond-coaster',
      title: 'Tapestry Diamond Coaster',
      technique: 'rect-tapestry',
      matrixCell: 'Rectangular × Colour (tapestry sc)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Two-colour sc tapestry coaster with a 2-stitch frame and nested centre diamond (carried yarn).',
      grid: g,
    });
  }

  // 2. Rect tapestry: crisp 2-colour chevron runner (24x16, sc, carried)
  {
    const pal = [PAL_SEA[0], PAL_SEA[2]];
    const g = createRectGrid({
      width: 24, height: 16, mode: 'color', baseStitch: 'sc', palette: pal,
      yarnHandling: 'carried', title: 'Sea Glass Chevron Panel',
    });
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 24; c++) {
        // Bold 2-wide stepped zigzag chevrons (every run on every row >= 2 cells wide!)
        const blockC = Math.floor(c / 2); // 0..11 (2-cell columns guarantee >= 2-wide runs!)
        const peak = Math.abs((blockC % 6) - 2.5);
        const band = (r + Math.floor(peak)) % 6;
        const dark = band < 3;
        g.cells[r][c] = { kind: 'color', key: dark ? pal[1].key : pal[0].key };
      }
    }
    list.push({
      id: 'rect-tapestry-chevron-runner',
      title: 'Sea Glass Chevron Panel',
      technique: 'rect-tapestry',
      matrixCell: 'Rectangular × Colour (tapestry sc)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Two-colour sc tapestry panel with bold 2-stitch-stepped zigzag chevrons (carried yarn, 4 ends).',
      grid: g,
    });
  }

  // 3. NEW (D1 >= 40 cells wide + silhouette built from primitives): Mountain & Sun Tapestry Panel (42x26, sc)
  // Uses 3 colours total (A = sky, B = pine mountains, C = sunset sun), with at most 2 colours on any single row!
  {
    const pal = [
      { key: 'A', name: 'Cream Sky', hex: '#f4efe6' },
      { key: 'B', name: 'Pine Ridge', hex: '#2d4739' },
      { key: 'C', name: 'Warm Sun', hex: '#d46a3a' },
    ];
    const g = createRectGrid({
      width: 42, height: 26, mode: 'color', baseStitch: 'sc', palette: pal,
      yarnHandling: 'carried', title: 'Mountain and Sun Tapestry Panel',
    });
    for (let r = 0; r < 26; r++) {
      for (let c = 0; c < 42; c++) {
        // Two bold triangular mountain peaks grounded at rows 0..14 (columns 2..25 and 18..40)
        const peak1H = 14 - Math.floor(Math.abs(c - 13) * 0.95);
        const peak2H = 12 - Math.floor(Math.abs(c - 29) * 0.9);
        const inMountain = r <= 1 || r <= Math.max(peak1H, peak2H);
        // Circular sun high in sky (rows 16..23, centred at col 28, row 19.5 — strictly above mountain rows!)
        const dx = c - 28;
        const dy = r - 19.5;
        const inSun = r >= 16 && dx * dx + dy * dy <= 14.5;
        const key = inMountain ? 'B' : inSun ? 'C' : 'A';
        g.cells[r][c] = { kind: 'color', key };
      }
    }
    list.push({
      id: 'rect-tapestry-mountain-sunset-42',
      title: 'Mountain and Sun Tapestry Panel',
      technique: 'rect-tapestry',
      matrixCell: 'Rectangular × Colour (large tapestry sc)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Large 42-stitch tapestry wall panel built from triangle and circle primitives: twin mountain peaks under a rising sun (at most 2 colours per row).',
      grid: g,
    });
  }

  // 4. Rect C2C: Nested concentric square medallion (12x12, dc tiles, 3 colours, bobbins)
  {
    const pal = PAL_SUNSET.slice(0, 3);
    const g = createRectGrid({
      width: 12, height: 12, mode: 'color', baseStitch: 'dc', c2c: true, palette: pal,
      yarnHandling: 'bobbins', title: 'Sunset C2C Nested Medallion',
    });
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        const margin = Math.min(r, 11 - r, c, 11 - c);
        const idx = margin < 2 ? 0 : margin < 4 ? 1 : 2;
        g.cells[r][c] = { kind: 'color', key: pal[idx].key };
      }
    }
    list.push({
      id: 'rect-c2c-nested-square',
      title: 'Sunset C2C Nested Medallion',
      technique: 'rect-c2c',
      matrixCell: 'Rectangular × Colour (C2C tiles)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Corner-to-corner dc tile square with three bold concentric square bands.',
      grid: g,
    });
  }

  // 5. Rect C2C: Hourglass geometric panel (12x12, dc tiles, 2 colours, bobbins)
  {
    const pal = [PAL_BERRY[0], PAL_BERRY[2]];
    const g = createRectGrid({
      width: 12, height: 12, mode: 'color', baseStitch: 'dc', c2c: true, palette: pal,
      yarnHandling: 'bobbins', title: 'Hourglass Tile C2C Panel',
    });
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        // Clean 2-tile-stepped hourglass: rows 0-1 & 10-11 full width, rows 2-3 & 8-9 width 8, rows 4-7 waist width 4!
        const dr = Math.abs(r - 5.5);
        const halfW = dr > 3.8 ? 6 : dr > 1.8 ? 4 : 2;
        const inGlass = Math.abs(c - 5.5) < halfW;
        g.cells[r][c] = { kind: 'color', key: inGlass ? pal[1].key : pal[0].key };
      }
    }
    list.push({
      id: 'rect-c2c-hourglass-panel',
      title: 'Hourglass Tile C2C Panel',
      technique: 'rect-c2c',
      matrixCell: 'Rectangular × Colour (C2C tiles)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Corner-to-corner dc tile panel forming a bold stepped two-colour hourglass.',
      grid: g,
    });
  }

  // 6. Rect filet (3-col): Orthogonally bridged twin-diamond insertion (16x10, even-centred -> >= 2 wide tips!)
  {
    const g = createRectGrid({
      width: 16, height: 10, mode: 'filet', baseStitch: 'dc', filetMeshWidth: 3,
      title: 'Filet Diamond Lattice Insertion',
    });
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 16; c++) {
        const border = r === 0 || r === 9;
        const d1 = Math.abs(c - 3.5) + Math.abs(r - 4.5);
        const d2 = Math.abs(c - 11.5) + Math.abs(r - 4.5);
        const filled = border || (d1 <= 3.1 && r >= 2 && r <= 7) || (d2 <= 3.1 && r >= 2 && r <= 7);
        g.cells[r][c] = { kind: 'filet', filled };
      }
    }
    list.push({
      id: 'rect-filet-diamond-insertion',
      title: 'Filet Diamond Lattice Insertion',
      technique: 'rect-filet',
      matrixCell: 'Rectangular × Stitch vs space (3-col dc filet)',
      paramsId: 'thread-10_1.5mm',
      summary: 'Classic 3-column dc filet lace insertion with twin solid diamonds framed by top and bottom solid borders.',
      grid: g,
    });
  }

  // 7. Rect filet (2-col): Compact Filet Stepped Arch (16x12, even-width keystone >= 2 cells wide!)
  {
    const g = createRectGrid({
      width: 16, height: 12, mode: 'filet', baseStitch: 'dc', filetMeshWidth: 2,
      title: 'Compact Filet Stepped Arch',
    });
    const cx = 7.5;
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 16; c++) {
        const nx = (c - cx) / 6.5;
        const ny = r / 11;
        const inOuter = Math.abs(nx) <= 0.86 && ny <= 0.92 - 0.52 * nx * nx;
        const inInner = Math.abs(nx) <= 0.36 && ny <= 0.52 - 0.32 * nx * nx && r >= 2;
        const filled = (inOuter && !inInner) || r === 0;
        g.cells[r][c] = { kind: 'filet', filled };
      }
    }
    list.push({
      id: 'rect-filet-stepped-arch',
      title: 'Compact Filet Stepped Arch',
      technique: 'rect-filet',
      matrixCell: 'Rectangular × Stitch vs space (2-col dc filet)',
      paramsId: 'fingering-1_2.75mm',
      summary: 'Compact 2-column dc filet stepped architectural archway grounded on a solid base row.',
      grid: g,
    });
  }

  // 8. NEW (D1 silhouette built from primitives): Filet Pine Tree Silhouette (17x15, 3-col dc filet)
  {
    const g = createRectGrid({
      width: 17, height: 15, mode: 'filet', baseStitch: 'dc', filetMeshWidth: 3,
      title: 'Filet Pine Tree Silhouette',
    });
    const cx = 8;
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 17; c++) {
        const dx = Math.abs(c - cx);
        // Solid ground row + rectangular trunk (rows 1..3, 3 cells wide) + 3 overlapping triangular bough tiers
        const ground = r === 0;
        const trunk = r >= 1 && r <= 3 && dx <= 1;
        const tier1 = r >= 4 && r <= 7 && dx <= 6 - (r - 4);
        const tier2 = r >= 7 && r <= 10 && dx <= 5 - (r - 7);
        const tier3 = r >= 10 && r <= 13 && dx <= 3 - (r - 10);
        // Widen the tip of tier3 (r=13) to 1 cell -> wait, r=13 dx=0 is 1 cell wide on top of r=12 (3 wide);
        // make tip 3 wide at r=12 and stop at r=12 (or 2-wide? odd grid => 3 wide at r=12, 1 wide at r=13 has narrowFeature=1!).
        // Even cleaner: 16x15 even-width tree so tip is 2 cells wide (dx <= 0.5 -> 2 cells wide!), ZERO 1-cell narrow runs!
        g.cells[r][c] = { kind: 'filet', filled: ground || trunk || tier1 || tier2 || tier3 };
      }
    }
    // Use 16x14 even-width tree so EVERY tier including trunk & top peak is >= 2 cells wide!
    const gTree = createRectGrid({
      width: 16, height: 14, mode: 'filet', baseStitch: 'dc', filetMeshWidth: 3,
      title: 'Filet Pine Tree Silhouette',
    });
    const cxE = 7.5;
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 16; c++) {
        const dx = Math.abs(c - cxE); // 0.5, 1.5, 2.5, ...
        const ground = r === 0;
        const trunk = r >= 1 && r <= 3 && dx <= 1.6; // 4 wide? dx <= 0.6 is 2 wide, dx <= 1.6 is 4 wide
        const trunk2 = r >= 1 && r <= 3 && dx <= 0.6; // crisp 2-cell-wide trunk
        const tier1 = r >= 4 && r <= 6 && dx <= 5.6 - (r - 4);
        const tier2 = r >= 7 && r <= 9 && dx <= 4.6 - (r - 7);
        const tier3 = r >= 10 && r <= 12 && dx <= 2.6 - (r - 10);
        gTree.cells[r][c] = { kind: 'filet', filled: ground || trunk2 || tier1 || tier2 || tier3 };
      }
    }
    void g;
    list.push({
      id: 'rect-filet-pine-silhouette',
      title: 'Filet Pine Tree Silhouette',
      technique: 'rect-filet',
      matrixCell: 'Rectangular × Stitch vs space (filet silhouette)',
      paramsId: 'thread-10_1.5mm',
      summary: 'Three-tier evergreen pine silhouette built from triangular and rectangular primitives in 3-column dc filet.',
      grid: gTree,
    });
  }

  // 9. Rect relief (1-row dc): Post-Stitch Relief Diamond Cloth (16x14, dc + fpdc)
  {
    const g = createRectGrid({
      width: 16, height: 14, mode: 'stitch', baseStitch: 'dc', reliefRowsPerCell: 1, rightSideAware: true,
      title: 'Post-Stitch Relief Diamond Cloth',
    });
    const cx = 7.5, cy = 6.5;
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 16; c++) {
        const margin = Math.min(r, 13 - r, c, 15 - c);
        const md = Math.abs(c - cx) + Math.abs(r - cy);
        const raised = margin === 1 || (md <= 5.2 && md >= 3.0) || md <= 1.5;
        g.cells[r][c] = { kind: 'stitch', stitch: raised ? 'fp' : 'plain' };
      }
    }
    list.push({
      id: 'rect-relief-fpdc-lattice',
      title: 'Post-Stitch Relief Diamond Cloth',
      technique: 'rect-relief',
      matrixCell: 'Rectangular × Stitch kind (1-row dc relief)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Monochrome dc cloth with right-side-aware front-post/back-post framed relief diamond.',
      grid: g,
    });
  }

  // 10. Rect relief (2-row sc bobble): Bobble Chevron Relief Swatch (16x10, 2-row sc bobble)
  {
    const g = createRectGrid({
      width: 16, height: 10, mode: 'stitch', baseStitch: 'sc', reliefRowsPerCell: 2, rightSideAware: true,
      title: 'Bobble Chevron Relief Swatch',
    });
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 16; c++) {
        // Bold 2-wide raised bobble diamond bars (every bobble has a neighbouring bobble -> 0 isolated cells)
        const cx = 7.5, cy = 4.5;
        const md = Math.abs(c - cx) + Math.abs(r - cy);
        const bob = (md >= 2.8 && md <= 4.6) || (Math.abs(c - cx) <= 0.6 && Math.abs(r - cy) <= 0.6);
        g.cells[r][c] = { kind: 'stitch', stitch: bob ? 'bobble' : 'plain' };
      }
    }
    list.push({
      id: 'rect-relief-sc-bobble-grid',
      title: 'Bobble Chevron Relief Swatch',
      technique: 'rect-relief',
      matrixCell: 'Rectangular × Stitch kind (2-row sc bobble relief)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Two-row sc bobble relief swatch (texture rows alternate with plain sc return rows) forming a framed centre diamond.',
      grid: g,
    });
  }

  // 11. Rect relief (1-row dc): Basketweave Relief Panel (16x12, fp + bp alternating 4x3 blocks)
  {
    const g = createRectGrid({
      width: 16, height: 12, mode: 'stitch', baseStitch: 'dc', reliefRowsPerCell: 1, rightSideAware: true,
      title: 'Basketweave Relief Panel',
    });
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 16; c++) {
        const bCol = Math.floor(c / 4);
        const bRow = Math.floor(r / 3);
        const isFP = (bCol + bRow) % 2 === 0;
        g.cells[r][c] = { kind: 'stitch', stitch: isFP ? 'fp' : 'bp' };
      }
    }
    list.push({
      id: 'rect-relief-basketweave',
      title: 'Basketweave Relief Panel',
      technique: 'rect-relief',
      matrixCell: 'Rectangular × Stitch kind (1-row dc basketweave)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Classic 4×3 alternating front-post and back-post double crochet basketweave cloth (right-side aware).',
      grid: g,
    });
  }

  // 12. Round tapestry (turned): 6-point Star Mat (7 rings, sc, turned, 2 colours, seam in background)
  {
    const pal = [PAL_OAT_SAGE[0], PAL_OAT_SAGE[2]];
    const g = createRoundGrid({
      rings: 7, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'turn',
      yarnHandling: 'carried', palette: pal, symmetryOrder: 6, title: 'Turned Round Tapestry Star Mat',
      params: WORSTED,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2; // 0 at wedge centre, 1 at seam spoke!
        const inStar = r === 0 || (rn <= 0.28 + 0.66 * (1 - mirrorPos) && mirrorPos < 0.72);
        g.cells[r][s] = { kind: 'color', key: inStar ? pal[1].key : pal[0].key };
      }
    }
    // Keep Ring 1 solid background at the seam? Wait: if Ring 1 is all foreground, seam crosses Rnd 1;
    // leaving Ring 1 background & Rings 2..6 bold star wedges makes seamCrossings = 0 on EVERY ring!
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2;
        const inStar = r >= 1 && rn <= 0.30 + 0.65 * (1 - mirrorPos) && mirrorPos < 0.68;
        g.cells[r][s] = { kind: 'color', key: inStar ? pal[1].key : pal[0].key };
      }
    }
    setBestSeam(g, 'worsted-4_5.0mm');
    list.push({
      id: 'round-tapestry-star-mat',
      title: 'Turned Round Tapestry Star Mat',
      technique: 'round-tapestry',
      matrixCell: 'In the round × Colour (tapestry sc, turned)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Six-fold mirror-symmetric star worked in joined turned sc rounds to cancel lean, with the join seam hidden in the background.',
      grid: g,
    });
  }

  // 13. Round tapestry (blo unturned): Back-Loop Pinwheel Mat (6 rings, sc blo, 2 colours)
  {
    const pal = [PAL_SEA[0], PAL_SEA[3]];
    const g = createRoundGrid({
      rings: 6, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'blo',
      yarnHandling: 'carried', palette: pal, symmetryOrder: 6, title: 'Back-Loop Round Pinwheel Mat',
      params: DK,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const shifted = (wedge - rn * 0.22 + 1) % 1;
        // Wide vanes (>= 2 cells on every motif ring r = 2..5) with clean background gap at spoke 0
        const inVane = r >= 2 && shifted >= 0.12 && shifted <= 0.80;
        g.cells[r][s] = { kind: 'color', key: inVane ? pal[1].key : pal[0].key };
      }
    }
    setBestSeam(g, 'dk-3_4.0mm');
    list.push({
      id: 'round-tapestry-blo-pinwheel',
      title: 'Back-Loop Round Pinwheel Mat',
      technique: 'round-tapestry',
      matrixCell: 'In the round × Colour (tapestry sc blo)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Six-fold rotational pinwheel worked unturned in back-loop-only sc rounds (right side always facing).',
      grid: g,
    });
  }

  // 14. NEW (D1 unturned round tapestry with pre-shift lean remedy): Pre-Shifted Compass Coaster (7 rings, sc)
  {
    const pal = [PAL_SUNSET[0], PAL_SUNSET[3]];
    const g = createRoundGrid({
      rings: 7, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'preshift',
      leanPerRoundStitches: 0.35, yarnHandling: 'carried', palette: pal, symmetryOrder: 6,
      title: 'Pre-Shifted Compass Coaster', params: WORSTED,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2;
        // Bold 6-petal rosette on rings 3..6 (>= 2 cells wide on every petal ring, seam clean in background)
        const inPetal = r >= 2 && r <= 5 && mirrorPos < (r === 2 ? 0.68 : r === 5 ? 0.55 : 0.72);
        g.cells[r][s] = { kind: 'color', key: inPetal ? pal[1].key : pal[0].key };
      }
    }
    setBestSeam(g, 'worsted-4_5.0mm');
    list.push({
      id: 'round-tapestry-preshift-compass',
      title: 'Pre-Shifted Compass Coaster',
      technique: 'round-tapestry',
      matrixCell: 'In the round × Colour (unturned preshift)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Unturned round sc tapestry rosette pre-shifted against stitch lean (assumed 0.35 sts/round, right side always facing).',
      grid: g,
    });
  }

  // 15. NEW (D1 round colour-by-ring design): Concentric Colour-by-Ring Mat (7 rings, sc, 4 colours, 0 carried yarn!)
  {
    const pal = PAL_SUNSET.slice(0, 4);
    const g = createRoundGrid({
      rings: 7, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'none',
      yarnHandling: 'carried', palette: pal, symmetryOrder: 6, title: 'Concentric Colour-by-Ring Mat',
      params: DK,
    });
    const ringOrder = [3, 2, 2, 1, 1, 0, 3];
    for (let r = 0; r < g.rings; r++) {
      const key = pal[ringOrder[r]].key;
      for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'color', key };
    }
    list.push({
      id: 'round-color-by-ring-bullseye',
      title: 'Concentric Colour-by-Ring Mat',
      technique: 'round-tapestry',
      matrixCell: 'In the round × Colour (colour by ring)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Seven-round concentric sc mat changing colour only between rounds (zero carried yarn, zero mid-round changes).',
      grid: g,
    });
  }

  // 16. Round filet: Compass Medallion (8 rings, dc + sc rim, 6-fold solid petals, seam in open background!)
  {
    const g = createRoundGrid({
      rings: 8, mode: 'filet', baseStitch: 'dc', startSectors: 6, finishingRound: true,
      symmetryOrder: 6, title: 'Radial Filet Compass Medallion', params: THREAD,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2; // 0 at wedge centre, 1 at spoke 0
        // Bold solid compass points leaving spoke 0 open on rings 1..7 (and ring 0 alternating 3-fold or open!)
        const filled = r >= 1 && rn <= 0.30 + 0.62 * (1 - mirrorPos) && mirrorPos < 0.68;
        g.cells[r][s] = { kind: 'filet', filled };
      }
    }
    setBestSeam(g, 'thread-10_1.5mm');
    list.push({
      id: 'round-filet-compass-medallion',
      title: 'Radial Filet Compass Medallion',
      technique: 'round-filet',
      matrixCell: 'In the round × Stitch vs space (radial filet)',
      paramsId: 'thread-10_1.5mm',
      summary: 'Eight-ring held-spoke radial filet (6 → 12 → 24 spokes) with six-fold compass points and an sc finishing rim.',
      grid: g,
    });
  }

  // 17. Round filet + colour by ring: Ring-Gradient Filet Diamond Wreath (8 rings, dc + sc rim)
  {
    const pal = PAL_BERRY.slice(0, 4);
    const ringColors = [pal[0].key, pal[0].key, pal[1].key, pal[1].key, pal[2].key, pal[2].key, pal[3].key, pal[3].key];
    const g = createRoundGrid({
      rings: 8, mode: 'filet', baseStitch: 'dc', startSectors: 6, finishingRound: true,
      palette: pal, ringColors, symmetryOrder: 6, title: 'Ring-Gradient Filet Diamond Wreath', params: FINGERING,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2;
        const dr = Math.abs(rn - 0.56) / 0.32;
        const filled = r >= 1 && dr + mirrorPos * 1.1 <= 1.02;
        g.cells[r][s] = { kind: 'filet', filled };
      }
    }
    setBestSeam(g, 'fingering-1_2.75mm');
    list.push({
      id: 'round-filet-ring-gradient-wreath',
      title: 'Ring-Gradient Filet Diamond Wreath',
      technique: 'round-filet',
      matrixCell: 'In the round × Stitch vs space + colour by ring',
      paramsId: 'fingering-1_2.75mm',
      summary: 'Eight-ring radial filet diamond wreath changing colour every two rounds (zero carried yarn) with an sc rim.',
      grid: g,
    });
  }

  // 18. Round relief: Ribbed Post-Stitch Wheel Mat (6 rings, dc; Ring 1 plain dc -> 0 A7 warnings!)
  {
    const g = createRoundGrid({
      rings: 6, mode: 'stitch', baseStitch: 'dc', startSectors: 12, symmetryOrder: 12,
      title: 'Ribbed Post-Stitch Wheel Mat', params: WORSTED,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      for (let s = 0; s < S; s++) {
        if (r === 0) {
          g.cells[r][s] = { kind: 'stitch', stitch: 'plain' };
        } else {
          // 12 bold radial fpdc ribs offset away from spoke 0 (at wedge centre), plus blo ring on Rnd 4
          const wedge = ((s + 0.5) / S * 12) % 1;
          const isRib = Math.abs(wedge - 0.5) < 0.24;
          const st = isRib ? 'fp' : r === 3 ? 'blo' : 'plain';
          g.cells[r][s] = { kind: 'stitch', stitch: st };
        }
      }
    }
    setBestSeam(g, 'worsted-4_5.0mm');
    list.push({
      id: 'round-relief-ribbed-wheel',
      title: 'Ribbed Post-Stitch Wheel Mat',
      technique: 'round-relief',
      matrixCell: 'In the round × Stitch kind (dc relief)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Six-ring flat dc wheel with 12 raised front-post radial ribs and a recessed back-loop ring (plain Ring 1).',
      grid: g,
    });
  }

  // 19. Round relief: Bobble Ring Relief Medallion (5 rings, dc + paired bobble clusters on Rings 3 & 5)
  {
    const g = createRoundGrid({
      rings: 5, mode: 'stitch', baseStitch: 'dc', startSectors: 12, symmetryOrder: 6,
      title: 'Bobble Ring Relief Medallion', params: DK,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const inCluster = Math.abs(wedge - 0.5) < 0.20;
        const bob = (r === 2 || r === 4) && inCluster;
        g.cells[r][s] = { kind: 'stitch', stitch: bob ? 'bobble' : 'plain' };
      }
    }
    setBestSeam(g, 'dk-3_4.0mm');
    list.push({
      id: 'round-relief-bobble-rosette',
      title: 'Bobble Ring Relief Medallion',
      technique: 'round-relief',
      matrixCell: 'In the round × Stitch kind (dc + bobble relief)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Five-ring flat dc medallion accented with six-fold bobble cluster arcs on Rounds 3 and 5.',
      grid: g,
    });
  }

  return list;
}

const DATA_DIR = fileURLToPath(new URL('../../../../data/pixel/', import.meta.url));
fs.mkdirSync(DATA_DIR, { recursive: true });
// Clean old files in data/pixel so no stale example remains
for (const f of fs.readdirSync(DATA_DIR)) {
  if (f.endsWith('.cro') || f.endsWith('.grid.json') || f === 'MANIFEST_PROPOSED.csv') {
    fs.unlinkSync(path.join(DATA_DIR, f));
  }
}

const examples = buildAllExamples();
const manifestRows: string[] = [
  'path,title,source_title,author,year,source_url,license,date_retrieved,purpose,notes',
];

let allOk = true;
for (const ex of examples) {
  const ps = paramSetById(ex.paramsId)!;
  const written = writePixelPattern(ex.grid, {
    params: ps,
    title: ex.title,
    source: 'Original geometric pixel crochet pattern',
    license: 'CC0-1.0',
  });
  const compiled = compilePattern(written.text);
  const errs = compiled.diagnostics.filter((d) => d.severity === 'error');
  const warns = compiled.diagnostics.filter((d) => d.severity === 'warning');
  const gIssues = compiled.pattern ? validateGraph(compiled.pattern.graph).filter((i) => i.severity === 'error') : [];
  const flat = compiled.pattern ? analyzeFlatness(compiled.pattern.graph, ps, { rule: 'v0.4.4' }) : undefined;
  const check = checkPixelGrid(ex.grid, ps, { flatness: flat, pattern: compiled.pattern });
  const rec = compiled.pattern ? verifyPixelGraph(compiled.pattern.graph, ex.grid, ps) : { totalCells: 0, wrongCells: 999, mismatches: [] };

  const badFlat = flat?.applicable ? flat.rounds.filter((r) => r.class !== 'flat') : [];
  const tautFlat = flat?.applicable ? flat.rounds.filter((r) => r.slackOnly) : [];

  const pass =
    errs.length === 0 &&
    warns.length === 0 &&
    gIssues.length === 0 &&
    rec.wrongCells === 0 &&
    badFlat.length === 0 &&
    tautFlat.length === 0 &&
    check.ok &&
    check.warnings.length === 0;

  if (!pass) {
    allOk = false;
    console.error(`FAIL ${ex.id}:`, {
      errs: errs.map((e) => e.message),
      warns: warns.map((w) => w.message),
      gIssues: gIssues.length,
      wrongCells: rec.wrongCells,
      firstMismatch: rec.mismatches[0],
      badFlat: badFlat.map((r) => r.label + ' ' + r.class),
      tautFlat: tautFlat.map((r) => r.label),
      checkWarnings: check.warnings.map((w) => w.code + ': ' + w.message),
    });
  } else {
    console.log(
      `OK   ${ex.id.padEnd(36)} | ${written.rowCount} rows/rnds | ${written.estimatedStitches} sts | ${rec.totalCells} cells (0 wrong) | 0 warnings | ${
        flat?.applicable ? `flat ${flat.rounds.length}/${flat.rounds.length} (0 taut)` : 'rows'
      }`,
    );
  }

  fs.writeFileSync(path.join(DATA_DIR, `${ex.id}.grid.json`), serializeGrid(ex.grid) + '\n', 'utf8');
  fs.writeFileSync(path.join(DATA_DIR, `${ex.id}.cro`), written.text + '\n', 'utf8');

  const sizeStr =
    written.diameterMm !== undefined
      ? `Estimated diameter ${(written.diameterMm / 10).toFixed(1)} cm (${ex.paramsId})`
      : `Estimated ${(written.widthMm / 10).toFixed(1)} x ${(written.heightMm / 10).toFixed(1)} cm (${ex.paramsId})`;
  const flatNote = flat?.applicable ? `flat v0.4.4 (${flat.rounds.length}/${flat.rounds.length} rounds, 0 taut)` : 'rows (n/a)';
  const csvEsc = (s: string) => (s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s);
  manifestRows.push(
    [
      `data/pixel/${ex.id}.cro`,
      ex.title,
      '',
      'project',
      '2026',
      'n/a (original)',
      'CC0-1.0',
      '2026-12-10',
      `pixel crochet example (${ex.matrixCell})`,
      `${ex.summary} ${sizeStr}; ${written.rowCount} rows/rounds, ${written.estimatedStitches} sts; 0 errors / 0 warnings; ${flatNote}.`,
    ]
      .map(csvEsc)
      .join(','),
  );
  manifestRows.push(
    [
      `data/pixel/${ex.id}.grid.json`,
      `${ex.title} (source grid JSON)`,
      '',
      'project',
      '2026',
      'n/a (original)',
      'CC0-1.0',
      '2026-12-10',
      'pixel crochet authoring grid',
      `Frozen source grid JSON for data/pixel/${ex.id}.cro.`,
    ]
      .map(csvEsc)
      .join(','),
  );
}

fs.writeFileSync(path.join(DATA_DIR, 'MANIFEST_PROPOSED.csv'), manifestRows.join('\n') + '\n', 'utf8');
console.log(`\nWrote ${examples.length} frozen examples to data/pixel/. All passed: ${allOk}`);
if (!allOk) process.exit(1);
