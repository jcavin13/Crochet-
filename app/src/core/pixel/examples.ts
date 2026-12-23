/**
 * Curated frozen example patterns spanning all 6 cells of the 2×3 Pixel Crochet matrix (Phase 4 / C5 / D1).
 *
 * Every example loads directly from its frozen JSON snapshot under `data/pixel/<id>.grid.json`
 * (never generated from a seed at runtime) so generator changes can never alter curated examples.
 * All 25 examples are original geometry/silhouettes with 0 compiler errors/warnings, 0 wrong cells,
 * 0 checker warnings, and 0 taut-chain or non-flat rounds under v0.4.4.
 */
import rectTapestryDiamond from '../../../../data/pixel/rect-tapestry-diamond-coaster.grid.json';
import rectTapestryChevron from '../../../../data/pixel/rect-tapestry-chevron-runner.grid.json';
import rectTapestryMountain from '../../../../data/pixel/rect-tapestry-mountain-sunset-42.grid.json';
import rectC2cNested from '../../../../data/pixel/rect-c2c-nested-square.grid.json';
import rectC2cHourglass from '../../../../data/pixel/rect-c2c-hourglass-panel.grid.json';
import rectFiletDiamond from '../../../../data/pixel/rect-filet-diamond-insertion.grid.json';
import rectFiletArch from '../../../../data/pixel/rect-filet-stepped-arch.grid.json';
import rectFiletPine from '../../../../data/pixel/rect-filet-pine-silhouette.grid.json';
import rectReliefFpdc from '../../../../data/pixel/rect-relief-fpdc-lattice.grid.json';
import rectReliefBobble from '../../../../data/pixel/rect-relief-sc-bobble-grid.grid.json';
import rectReliefBasket from '../../../../data/pixel/rect-relief-basketweave.grid.json';
import roundTapestryStar from '../../../../data/pixel/round-tapestry-star-mat.grid.json';
import roundTapestryPinwheel from '../../../../data/pixel/round-tapestry-blo-pinwheel.grid.json';
import roundTapestryPreshift from '../../../../data/pixel/round-tapestry-preshift-compass.grid.json';
import roundColorByRing from '../../../../data/pixel/round-color-by-ring-bullseye.grid.json';
import roundFiletCompass from '../../../../data/pixel/round-filet-compass-medallion.grid.json';
import roundFiletWreath from '../../../../data/pixel/round-filet-ring-gradient-wreath.grid.json';
import roundReliefWheel from '../../../../data/pixel/round-relief-ribbed-wheel.grid.json';
import roundReliefBobble from '../../../../data/pixel/round-relief-bobble-rosette.grid.json';
import rectMosaicTide from '../../../../data/pixel/rect-mosaic-tide-lines.grid.json';
import rectMosaicDiamonds from '../../../../data/pixel/rect-mosaic-linked-diamonds.grid.json';
import rectMosaicBoxes from '../../../../data/pixel/rect-mosaic-nested-boxes.grid.json';
import rectMosaicLantern from '../../../../data/pixel/rect-mosaic-lantern-labyrinth.grid.json';
import rectMosaicChevrons from '../../../../data/pixel/rect-mosaic-stepped-chevrons.grid.json';
import rectMosaicPyramids from '../../../../data/pixel/rect-mosaic-little-pyramids.grid.json';
import { cloneGrid, type PixelGrid, type PixelTechnique } from './types';

export interface PixelExampleSpec {
  id: string;
  title: string;
  technique: PixelTechnique;
  matrixCell: string;
  paramsId: string;
  summary: string;
  /** Returns a fresh deep clone of the frozen authoring grid (never regenerated from a seed). */
  build: () => PixelGrid;
}

const FROZEN = (raw: unknown): (() => PixelGrid) => () => cloneGrid(raw as PixelGrid);

export const PIXEL_EXAMPLES: readonly PixelExampleSpec[] = [
  {
    id: 'rect-tapestry-diamond-coaster',
    title: 'Tapestry Diamond Coaster',
    technique: 'rect-tapestry',
    matrixCell: 'Flat colour (tapestry)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Two-colour sc tapestry coaster with a 2-stitch frame and nested centre diamond (carried yarn).',
    build: FROZEN(rectTapestryDiamond),
  },
  {
    id: 'rect-tapestry-chevron-runner',
    title: 'Sea Glass Chevron Panel',
    technique: 'rect-tapestry',
    matrixCell: 'Flat colour (tapestry)',
    paramsId: 'dk-3_4.0mm',
    summary: 'Two-colour sc tapestry panel with bold 2-stitch-stepped zigzag chevrons (carried yarn, 4 ends).',
    build: FROZEN(rectTapestryChevron),
  },
  {
    id: 'rect-tapestry-mountain-sunset-42',
    title: 'Mountain and Sun Tapestry Panel',
    technique: 'rect-tapestry',
    matrixCell: 'Flat colour (large tapestry)',
    paramsId: 'dk-3_4.0mm',
    summary: 'Large 42-stitch tapestry wall panel: twin mountain peaks under a rising sun (at most 2 colours per row).',
    build: FROZEN(rectTapestryMountain),
  },
  {
    id: 'rect-c2c-nested-square',
    title: 'Sunset C2C Nested Medallion',
    technique: 'rect-c2c',
    matrixCell: 'Corner-to-corner tiles',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Corner-to-corner dc tile square with three bold concentric square bands.',
    build: FROZEN(rectC2cNested),
  },
  {
    id: 'rect-c2c-hourglass-panel',
    title: 'Hourglass Tile C2C Panel',
    technique: 'rect-c2c',
    matrixCell: 'Corner-to-corner tiles',
    paramsId: 'dk-3_4.0mm',
    summary: 'Corner-to-corner dc tile panel forming a bold stepped two-colour hourglass.',
    build: FROZEN(rectC2cHourglass),
  },
  {
    id: 'rect-filet-diamond-insertion',
    title: 'Filet Diamond Lattice Insertion',
    technique: 'rect-filet',
    matrixCell: 'Flat filet lace',
    paramsId: 'thread-10_1.5mm',
    summary: 'Classic 3-column dc filet lace insertion with twin solid diamonds framed by solid borders.',
    build: FROZEN(rectFiletDiamond),
  },
  {
    id: 'rect-filet-stepped-arch',
    title: 'Compact Filet Stepped Arch',
    technique: 'rect-filet',
    matrixCell: 'Flat filet lace',
    paramsId: 'fingering-1_2.75mm',
    summary: 'Compact 2-column dc filet stepped architectural archway grounded on a solid base row.',
    build: FROZEN(rectFiletArch),
  },
  {
    id: 'rect-filet-pine-silhouette',
    title: 'Filet Pine Tree Silhouette',
    technique: 'rect-filet',
    matrixCell: 'Flat filet silhouette',
    paramsId: 'thread-10_1.5mm',
    summary: 'Three-tier evergreen pine silhouette built from triangular and rectangular primitives in 3-column dc filet.',
    build: FROZEN(rectFiletPine),
  },
  {
    id: 'rect-relief-fpdc-lattice',
    title: 'Post-Stitch Relief Diamond Cloth',
    technique: 'rect-relief',
    matrixCell: 'Flat surface texture',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Monochrome dc cloth with right-side-aware front-post/back-post framed relief diamond.',
    build: FROZEN(rectReliefFpdc),
  },
  {
    id: 'rect-relief-sc-bobble-grid',
    title: 'Bobble Diamond Relief Swatch',
    technique: 'rect-relief',
    matrixCell: 'Flat surface texture',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Two-row sc bobble relief swatch (bobble rows alternate with plain sc return rows) forming a bold centre diamond.',
    build: FROZEN(rectReliefBobble),
  },
  {
    id: 'rect-relief-basketweave',
    title: 'Basketweave Relief Panel',
    technique: 'rect-relief',
    matrixCell: 'Flat surface texture',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Classic 4×3 alternating front-post and back-post double crochet basketweave cloth (right-side aware).',
    build: FROZEN(rectReliefBasket),
  },
  {
    id: 'round-tapestry-star-mat',
    title: 'Turned Round Tapestry Star Mat',
    technique: 'round-tapestry',
    matrixCell: 'Round colour (turned)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Six-point oatmeal star on a moss ground, worked in joined turned sc rounds to cancel lean, with the join seam along a star point.',
    build: FROZEN(roundTapestryStar),
  },
  {
    id: 'round-tapestry-blo-pinwheel',
    title: 'Back-Loop Round Pinwheel Mat',
    technique: 'round-tapestry',
    matrixCell: 'Round colour (back loop)',
    paramsId: 'dk-3_4.0mm',
    summary: 'Six curved pinwheel vanes that lean further round each round, worked unturned in back-loop-only sc rounds (right side always facing).',
    build: FROZEN(roundTapestryPinwheel),
  },
  {
    id: 'round-tapestry-preshift-compass',
    title: 'Pre-Shifted Compass Coaster',
    technique: 'round-tapestry',
    matrixCell: 'Round colour (pre-shifted)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Unturned round sc tapestry rosette pre-shifted against stitch lean (assumed 0.35 sts/round, right side always facing).',
    build: FROZEN(roundTapestryPreshift),
  },
  {
    id: 'round-color-by-ring-bullseye',
    title: 'Concentric Colour-by-Ring Mat',
    technique: 'round-tapestry',
    matrixCell: 'Round colour by ring',
    paramsId: 'dk-3_4.0mm',
    summary: 'Seven-round concentric sc mat changing colour only between rounds (zero carried yarn, zero mid-round changes).',
    build: FROZEN(roundColorByRing),
  },
  {
    id: 'round-filet-compass-medallion',
    title: 'Radial Filet Block Wheel',
    technique: 'round-filet',
    matrixCell: 'Round filet lace',
    paramsId: 'thread-10_1.5mm',
    summary: 'Eight-ring held-spoke radial filet (8 → 16 → 32): a wheel of four long and four short solid blocks round an open centre, with a clean background join seam.',
    build: FROZEN(roundFiletCompass),
  },
  {
    id: 'round-filet-ring-gradient-wreath',
    title: 'Ring-Gradient Filet Notched Wreath',
    technique: 'round-filet',
    matrixCell: 'Round filet + colour by ring',
    paramsId: 'fingering-1_2.75mm',
    summary: 'Eight-ring radial filet wreath: a solid ring notched six times, changing colour every two rounds (zero carried yarn, join seam in open background).',
    build: FROZEN(roundFiletWreath),
  },
  {
    id: 'round-relief-ribbed-wheel',
    title: 'Ribbed Post-Stitch Wheel Mat',
    technique: 'round-relief',
    matrixCell: 'Round surface texture',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Six-ring flat dc wheel with 6 bold front-post spokes and a back-post rim band (plain Rounds 1-2, increases worked as plain dc, join seam in plain background).',
    build: FROZEN(roundReliefWheel),
  },
  {
    id: 'round-relief-bobble-rosette',
    title: 'Bobble Ring Relief Medallion',
    technique: 'round-relief',
    matrixCell: 'Round surface texture',
    paramsId: 'dk-3_4.0mm',
    summary: 'Five-ring flat dc medallion accented with six-fold bobble cluster arcs on Rounds 3 and 5.',
    build: FROZEN(roundReliefBobble),
  },
  {
    id: 'rect-mosaic-tide-lines',
    title: 'Tide Lines',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Broad waves with a thin line running along each of them.',
    build: FROZEN(rectMosaicTide),
  },
  {
    id: 'rect-mosaic-linked-diamonds',
    title: 'Linked Diamonds',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Four stepped diamonds, each with a solid one inside, joined corner to corner.',
    build: FROZEN(rectMosaicDiamonds),
  },
  {
    id: 'rect-mosaic-nested-boxes',
    title: 'Nested Boxes',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Three columns of boxes in boxes between two borders of teeth.',
    build: FROZEN(rectMosaicBoxes),
  },
  {
    id: 'rect-mosaic-lantern-labyrinth',
    title: 'Lantern Labyrinth',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Rows of lanterns joined by one running line, between two borders of teeth.',
    build: FROZEN(rectMosaicLantern),
  },
  {
    id: 'rect-mosaic-stepped-chevrons',
    title: 'Stepped Chevrons',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'Upright blocks that step up to a point in the middle.',
    build: FROZEN(rectMosaicChevrons),
  },
  {
    id: 'rect-mosaic-little-pyramids',
    title: 'Little Pyramids Cloth',
    technique: 'rect-mosaic',
    matrixCell: 'Mosaic (two colours, row by row)',
    paramsId: 'worsted-4_5.0mm',
    summary: 'A small first piece: two rows of stepped pyramids, the upper ones standing between the lower ones.',
    build: FROZEN(rectMosaicPyramids),
  },
];

export function buildPixelExample(id: string): PixelGrid | undefined {
  return PIXEL_EXAMPLES.find((e) => e.id === id)?.build();
}
