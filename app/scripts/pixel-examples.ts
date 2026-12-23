/**
 * Authoring & freezing script for all 25 original Pixel Crochet example patterns (Phase 4 / C5 / D1).
 *
 * Run with:
 *   cd repo/app && npm run pixel:examples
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
import { PALETTES, paletteFrom } from '../src/core/blanket/colors';
import { analyzeFlatness } from '../src/core/flatness';
import { validateGraph } from '../src/core/graph';
import { compilePattern } from '../src/core/notation';
import { paramSetById } from '../src/core/params';
import {
  checkPixelGrid,
  createRectGrid,
  createRoundGrid,
  deserializeGrid,
  serializeGrid,
  validSeamSpokes,
  writePixelPattern,
  type PixelGrid,
  type PixelTechnique,
  type RectGrid,
  type RoundGrid,
} from '../src/core/pixel';
import { verifyPixelGraph } from '../src/core/pixel/verify';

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

  // 5. Rect C2C: Hourglass geometric panel (12x12, dc tiles, 2 colours, bobbins) — crisp tapered hourglass (Q2)
  {
    const pal = [PAL_BERRY[0], PAL_BERRY[2]];
    const g = createRectGrid({
      width: 12, height: 12, mode: 'color', baseStitch: 'dc', c2c: true, palette: pal,
      yarnHandling: 'bobbins', title: 'Hourglass Tile C2C Panel',
    });
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        // Tapered diagonal hourglass: wide 12-tile caps tapering smoothly 10 -> 8 -> 6 -> 4 -> 2 waist
        const dr = Math.abs(r - 5.5);
        const dc = Math.abs(c - 5.5);
        const inGlass = dc <= dr + 0.6;
        g.cells[r][c] = { kind: 'color', key: inGlass ? pal[1].key : pal[0].key };
      }
    }
    list.push({
      id: 'rect-c2c-hourglass-panel',
      title: 'Hourglass Tile C2C Panel',
      technique: 'rect-c2c',
      matrixCell: 'Corner-to-corner tiles',
      paramsId: 'dk-3_4.0mm',
      summary: 'Corner-to-corner dc tile panel forming a crisp diagonally tapered two-colour hourglass.',
      grid: g,
    });
  }

  // 6. Rect filet (3-col): Crisp twin hollow diamond insertion (17x11, pointed diamonds with orthogonal bridges — Q2)
  {
    const g = createRectGrid({
      width: 17, height: 11, mode: 'filet', baseStitch: 'dc', filetMeshWidth: 3,
      title: 'Filet Diamond Lattice Insertion',
    });
    for (let r = 0; r < 11; r++) {
      for (let c = 0; c < 17; c++) {
        const border = r === 0 || r === 10;
        const d1 = Math.abs(c - 4) + Math.abs(r - 5);
        const d2 = Math.abs(c - 12) + Math.abs(r - 5);
        // Hollow pointed diamonds with 2-cell orthogonal wall thickness (zero corner-only cells, crisp points)
        const filled = border || (d1 >= 2 && d1 <= 3) || (d2 >= 2 && d2 <= 3);
        g.cells[r][c] = { kind: 'filet', filled };
      }
    }
    list.push({
      id: 'rect-filet-diamond-insertion',
      title: 'Filet Diamond Lattice Insertion',
      technique: 'rect-filet',
      matrixCell: 'Flat filet lace',
      paramsId: 'thread-10_1.5mm',
      summary: 'Classic 3-column dc filet lace insertion with twin open-centred pointed diamonds between solid borders.',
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

  // 9. Rect relief (1-row dc): Post-Stitch Relief Diamond Cloth (16x14, bold fp raised diamond on bp recessed field — Q2)
  {
    const g = createRectGrid({
      width: 16, height: 14, mode: 'stitch', baseStitch: 'dc', reliefRowsPerCell: 1, rightSideAware: true,
      title: 'Post-Stitch Relief Diamond Cloth',
    });
    const cx = 7.5, cy = 6.5;
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 16; c++) {
        const md = Math.abs(c - cx) + Math.abs(r - cy);
        const outerFrame = r === 0 || r === 13 || c === 0 || c === 15;
        const diamondWall = md >= 3.0 && md <= 5.2;
        const centrePip = md <= 1.6;
        const st = outerFrame || diamondWall || centrePip ? 'fp' : md < 3.0 ? 'plain' : 'bp';
        g.cells[r][c] = { kind: 'stitch', stitch: st };
      }
    }
    list.push({
      id: 'rect-relief-fpdc-lattice',
      title: 'Post-Stitch Relief Diamond Cloth',
      technique: 'rect-relief',
      matrixCell: 'Flat relief (post stitch)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'High-contrast dc relief cloth with a bold front-post diamond and frame over a recessed back-post field (right-side aware).',
      grid: g,
    });
  }

  // 10. Rect relief (2-row sc bobble): Bobble Diamond Relief Swatch (retitled honestly to match picture — Q2)
  {
    const g = createRectGrid({
      width: 16, height: 10, mode: 'stitch', baseStitch: 'sc', reliefRowsPerCell: 2, rightSideAware: true,
      title: 'Bobble Diamond Relief Swatch',
    });
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 16; c++) {
        const cx = 7.5, cy = 4.5;
        const md = Math.abs(c - cx) + Math.abs(r - cy);
        const bob = (md >= 2.8 && md <= 4.6) || (Math.abs(c - cx) <= 0.6 && Math.abs(r - cy) <= 0.6);
        g.cells[r][c] = { kind: 'stitch', stitch: bob ? 'bobble' : 'plain' };
      }
    }
    list.push({
      id: 'rect-relief-sc-bobble-grid',
      title: 'Bobble Diamond Relief Swatch',
      technique: 'rect-relief',
      matrixCell: 'Flat relief (bobbles)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Two-row sc bobble relief swatch (bobble rows alternate with plain sc return rows) forming a bold centre diamond.',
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

  // 12. Round tapestry (turned): 6-point Star Mat (8 rings, sc, turned, 2 colours). The star is drawn in the
  // background colour against six inward-pointing field triangles, so its points run along the spokes
  // and the join seam stays in the background (Q3) while the star's sides stay straight (round-3 fix 2:
  // the old star had to narrow at its base to keep the seam clear and read as six trees).
  {
    const pal = [PAL_OAT_SAGE[0], PAL_OAT_SAGE[2]];
    const g = createRoundGrid({
      rings: 8, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'turn',
      yarnHandling: 'carried', palette: pal, symmetryOrder: 6, title: 'Turned Round Tapestry Star Mat',
      params: WORSTED,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const perWedge = S / 6;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2; // 0 between two star points, 1 along a point (spoke)
        const t = (rn - 0.4) / 0.6; // field triangles start at 40% of the radius and widen to the rim
        const field = t > 0 && mirrorPos <= 1.1 * t && mirrorPos < 1 - 1.5 / perWedge;
        g.cells[r][s] = { kind: 'color', key: field ? pal[1].key : pal[0].key };
      }
    }
    setBestSeam(g, 'worsted-4_5.0mm');
    list.push({
      id: 'round-tapestry-star-mat',
      title: 'Turned Round Tapestry Star Mat',
      technique: 'round-tapestry',
      matrixCell: 'Round tapestry (turned)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Six-point oatmeal star on a moss ground, worked in joined turned sc rounds to cancel lean, with the join seam along a star point (0 motif crossings).',
      grid: g,
    });
  }

  // 13. Round tapestry (blo unturned): Back-Loop Pinwheel Mat (6 rings, sc blo, 2 colours, seam in background — Q3)
  {
    const pal = [PAL_SEA[0], PAL_SEA[3]];
    const g = createRoundGrid({
      rings: 6, mode: 'color', baseStitch: 'sc', startSectors: 6, leanRemedy: 'blo',
      yarnHandling: 'carried', palette: pal, symmetryOrder: 6, title: 'Back-Loop Round Pinwheel Mat',
      params: DK,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const perWedge = S / 6;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        // Vanes that lean further round each round outward (the twist that makes it a pinwheel),
        // never touching the wedge edges so the join seam stays in the background
        const t = (r - 2) / (g.rings - 3);
        const startA = 0.1 + 0.3 * t;
        const inVane = r >= 2 && wedge >= startA && wedge <= startA + 0.45 && wedge > 1 / perWedge && wedge < 1 - 1 / perWedge;
        g.cells[r][s] = { kind: 'color', key: inVane ? pal[1].key : pal[0].key };
      }
    }
    setBestSeam(g, 'dk-3_4.0mm');
    list.push({
      id: 'round-tapestry-blo-pinwheel',
      title: 'Back-Loop Round Pinwheel Mat',
      technique: 'round-tapestry',
      matrixCell: 'Round tapestry (back loop)',
      paramsId: 'dk-3_4.0mm',
      summary: 'Six curved pinwheel vanes that lean further round each round, worked unturned in back-loop-only sc rounds (right side always facing, join seam in background).',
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
        // Bold 6-petal rosette on rings 3..6 (join seam cleanly in background -> 0 crossings)
        const inPetal = r >= 2 && r <= 5 && mirrorPos < (r === 2 ? 0.58 : r === 5 ? 0.52 : 0.68);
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

  // 16. Round filet: Block Wheel (8 rings, 8-start dc + sc border, seam in background). Retitled from "Compass
  // Medallion" (round-3 fix 2): radial filet this coarse cannot taper a compass point, so it is a wheel of blocks.
  {
    const g = createRoundGrid({
      rings: 8, mode: 'filet', baseStitch: 'dc', startSectors: 8, finishingRound: true,
      symmetryOrder: 4, title: 'Radial Filet Block Wheel', params: THREAD,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        // 8 sub-wedges rotated so spoke 0 (s = 0) lies cleanly in an open valley on EVERY ring (seamCross = 0!)
        const shiftedAng = (((s + 0.5) / S) + 0.5 / 8) % 1;
        const subIdx = Math.floor(shiftedAng * 8);
        const subPos = (shiftedAng * 8) % 1;
        const mPos = Math.abs(subPos - 0.5) * 2;
        const isCardinal = subIdx % 2 === 1;
        const reach = isCardinal ? 0.96 : 0.64;
        const maxWidth = isCardinal ? 0.64 * (1 - 0.38 * rn) : 0.56 * (1 - 0.30 * rn);
        const filled = r >= 2 && rn <= reach && mPos < maxWidth && s !== 0;
        g.cells[r][s] = { kind: 'filet', filled };
      }
    }
    setBestSeam(g, 'thread-10_1.5mm');
    list.push({
      id: 'round-filet-compass-medallion',
      title: 'Radial Filet Block Wheel',
      technique: 'round-filet',
      matrixCell: 'Round filet lace',
      paramsId: 'thread-10_1.5mm',
      summary: 'Eight-ring held-spoke radial filet (8 → 16 → 32): a wheel of four long and four short solid blocks round an open centre, with a clean background join seam.',
      grid: g,
    });
  }

  // 17. Round filet + colour by ring: Ring-Gradient Filet Notched Wreath (retitled from "Petal Wreath", round-3 fix 2:
  // two spaces per wedge cannot draw a petal; the picture is a notched ring)
  {
    const pal = PAL_BERRY.slice(0, 4);
    const ringColors = [pal[0].key, pal[0].key, pal[1].key, pal[1].key, pal[2].key, pal[2].key, pal[3].key, pal[3].key];
    const g = createRoundGrid({
      rings: 8, mode: 'filet', baseStitch: 'dc', startSectors: 6, finishingRound: true,
      palette: pal, ringColors, symmetryOrder: 6, title: 'Ring-Gradient Filet Notched Wreath', params: FINGERING,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      const rn = (r + 0.5) / g.rings;
      for (let s = 0; s < S; s++) {
        const wedge = ((s + 0.5) / S * 6) % 1;
        const mirrorPos = Math.abs(wedge - 0.5) * 2;
        const dr = Math.abs(rn - 0.58) / 0.30;
        const filled = r >= 2 && dr + mirrorPos * 1.05 <= 0.95 && mirrorPos < 0.62 && s !== 0 && s !== S - 1;
        g.cells[r][s] = { kind: 'filet', filled };
      }
    }
    setBestSeam(g, 'fingering-1_2.75mm');
    list.push({
      id: 'round-filet-ring-gradient-wreath',
      title: 'Ring-Gradient Filet Notched Wreath',
      technique: 'round-filet',
      matrixCell: 'Round filet lace (colour by ring)',
      paramsId: 'fingering-1_2.75mm',
      summary: 'Eight-ring radial filet wreath: a solid ring notched six times, changing colour every two rounds (zero carried yarn, join seam in open background).',
      grid: g,
    });
  }

  // 18. Round relief: Ribbed Post-Stitch Wheel Mat (6 bold fp spokes + bp outer ring, high legibility & 0 seam crossings — Q2/Q3)
  {
    const g = createRoundGrid({
      rings: 6, mode: 'stitch', baseStitch: 'dc', startSectors: 12, symmetryOrder: 6,
      title: 'Ribbed Post-Stitch Wheel Mat', params: WORSTED,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      for (let s = 0; s < S; s++) {
        if (r <= 1) {
          // Rounds 1-2 plain: Round 2 is "2 dc in each st", so no increase ever doubles a post stitch
          g.cells[r][s] = { kind: 'stitch', stitch: 'plain' };
        } else {
          // 6 bold, unmistakable fpdc wheel spokes centred in each 1/6 wedge (spoke 0 stays plain!).
          // Plain stitches either side of each spoke and rim band leave room for the increases, which
          // are worked as plain dc so every post stitch stays single (round-3 fix 3).
          const wedge = ((s + 0.5) / S * 6) % 1;
          const mirrorPos = Math.abs(wedge - 0.5) * 2;
          const isSpoke = mirrorPos < 0.36;
          const isRimBand = r === 5 && mirrorPos < 0.62;
          const st = isSpoke ? 'fp' : isRimBand ? 'bp' : 'plain';
          g.cells[r][s] = { kind: 'stitch', stitch: st };
        }
      }
    }
    setBestSeam(g, 'worsted-4_5.0mm');
    list.push({
      id: 'round-relief-ribbed-wheel',
      title: 'Ribbed Post-Stitch Wheel Mat',
      technique: 'round-relief',
      matrixCell: 'Round relief (post stitch)',
      paramsId: 'worsted-4_5.0mm',
      summary: 'Six-ring flat dc wheel with 6 bold front-post spokes and a back-post rim band (plain Rounds 1-2, increases worked as plain dc, join seam in plain background).',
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

const DATA_DIR = fileURLToPath(new URL('../../data/pixel/', import.meta.url));
fs.mkdirSync(DATA_DIR, { recursive: true });

/**
 * 20 to 25. Overlay mosaic. These were drawn and picked in the designer (drafts of its own mosaic
 * families), so their grid files are the source: they are read here, checked and written back.
 */
const MOSAICS: Omit<BuiltExampleMeta, 'grid' | 'technique' | 'matrixCell' | 'paramsId'>[] = [
  { id: 'rect-mosaic-tide-lines', title: 'Tide Lines', summary: 'Broad waves with a thin line running along each of them.' },
  { id: 'rect-mosaic-linked-diamonds', title: 'Linked Diamonds', summary: 'Four stepped diamonds, each with a solid one inside, joined corner to corner.' },
  { id: 'rect-mosaic-nested-boxes', title: 'Nested Boxes', summary: 'Three columns of boxes in boxes between two borders of teeth.' },
  { id: 'rect-mosaic-lantern-labyrinth', title: 'Lantern Labyrinth', summary: 'Rows of lanterns joined by one running line, between two borders of teeth.' },
  { id: 'rect-mosaic-stepped-chevrons', title: 'Stepped Chevrons', summary: 'Upright blocks that step up to a point in the middle.' },
  { id: 'rect-mosaic-little-pyramids', title: 'Little Pyramids Cloth', summary: 'A small first piece: two rows of stepped pyramids, the upper ones standing between the lower ones.' },
];
const mosaics: BuiltExampleMeta[] = MOSAICS.map((m) => ({
  ...m,
  technique: 'rect-mosaic',
  matrixCell: 'Overlay mosaic (two colours, row by row)',
  paramsId: 'worsted-4_5.0mm',
  grid: deserializeGrid(fs.readFileSync(path.join(DATA_DIR, `${m.id}.grid.json`), 'utf8')),
}));
// Clean old files in data/pixel so no stale example remains
for (const f of fs.readdirSync(DATA_DIR)) {
  if (f.endsWith('.cro') || f.endsWith('.grid.json') || f === 'MANIFEST_PROPOSED.csv') {
    fs.unlinkSync(path.join(DATA_DIR, f));
  }
}

const examples = [...buildAllExamples(), ...mosaics];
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
  const check = checkPixelGrid(ex.grid, ps, {
    flatness: flat,
    pattern: compiled.pattern,
    effectivePlan: written.effectivePlan,
    flatnessConverged: written.flatnessConverged,
  });
  const rec = compiled.pattern ? verifyPixelGraph(compiled.pattern.graph, ex.grid, ps) : { totalCells: 0, wrongCells: 999, mismatches: [] };

  const badFlat = flat?.applicable ? flat.rounds.filter((r) => r.class !== 'flat') : [];
  const tautFlat = flat?.applicable ? flat.rounds.filter((r) => r.slackOnly) : [];
  const hardWarns = check.warnings.filter((w) => w.severity === 'warning');
  const infos = check.warnings.filter((w) => w.severity === 'info');

  const pass =
    errs.length === 0 &&
    warns.length === 0 &&
    gIssues.length === 0 &&
    rec.wrongCells === 0 &&
    badFlat.length === 0 &&
    tautFlat.length === 0 &&
    written.flatnessConverged !== false &&
    check.ok &&
    hardWarns.length === 0;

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
      checkWarnings: hardWarns.map((w) => w.code + ': ' + w.message),
    });
  } else {
    const seamTag = ex.grid.shape === 'round' ? ` | seamCross=${check.metrics.seamMotifRings}` : '';
    const infoTag = infos.length ? ` (${infos.map((i) => i.code).join(',')})` : '';
    console.log(
      `OK   ${ex.id.padEnd(36)} | ${written.rowCount} rows/rnds | ${written.estimatedStitches} sts | ${rec.totalCells} cells (0 wrong) | 0 warnings${infoTag}${seamTag} | ${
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
  const made = ex.technique === 'rect-mosaic' ? '2026-12-23' : '2026-12-10';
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
      made,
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
      made,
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
