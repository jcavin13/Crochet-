/**
 * Preset motifs as data: traditional, generic motifs (no published designer's pattern). Layers
 * left on auto are solved for flatness when the preset is generated.
 */
import { MOTIF_PALETTES } from './colors';
import type { MotifSpec } from './spec';

export interface MotifPreset {
  id: string;
  label: string;
  blurb: string;
  spec: MotifSpec;
  /** A preset meant to fill between others (the octagon's small square): solve it against this preset's edge. */
  fillerFor?: string;
}

const pal = (id: string, k = 4) => (MOTIF_PALETTES.find((p) => p.id === id) ?? MOTIF_PALETTES[0]).colors.slice(0, k);

export const MOTIF_PRESETS: MotifPreset[] = [
  {
    id: 'classic-granny', label: 'Classic granny square', blurb: '3-dc groups in a chain ring, (3 dc, ch 2, 3 dc) corners, one more group per side each round.',
    spec: { v: 1, shape: 'square', title: 'Classic granny square', palette: pal('sunset'), colorPlan: { kind: 'each' },
      layers: [{ kind: 'granny-start', params: { ring: 'chain', size: 3, ch: 2 } }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }] },
  },
  {
    id: 'solid-granny', label: 'Solid granny square', blurb: 'A granny start, then solid dc rounds with chain-space corners and a plain sc edge.',
    spec: { v: 1, shape: 'square', title: 'Solid granny square', palette: pal('oat'), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start', params: { ring: 'chain' } }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'sunburst-square', label: 'Sunburst granny square', blurb: 'Sixteen dc, 2-dc then 3-dc clusters, squared off with granny groups.',
    spec: { v: 1, shape: 'square', repeats: 16, title: 'Sunburst granny square', palette: pal('sunset', 5), colorPlan: { kind: 'each' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'starburst' }, { kind: 'starburst' }, { kind: 'shape-granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'circle-in-square', label: 'Circle in a square', blurb: 'A solid dc circle, a graded squaring round (sc mid-side to tr at the corners), then square rounds.',
    spec: { v: 1, shape: 'square', repeats: 12, title: 'Circle in a square', palette: pal('sea'), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'band', params: { st: 'dc' } }, { kind: 'band', params: { st: 'dc' } }, { kind: 'shape-graded' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'granny-hexagon', label: 'Granny hexagon', blurb: 'Six granny groups in the ring, granny rounds with (3 dc, ch 2, 3 dc) corners.',
    spec: { v: 1, shape: 'hexagon', title: 'Granny hexagon', palette: pal('nursery', 5), colorPlan: { kind: 'each' },
      layers: [{ kind: 'granny-start', params: { size: 3 } }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }] },
  },
  {
    id: 'solid-hexagon', label: 'Solid hexagon', blurb: 'Twelve dc in a magic ring, solid dc rounds with chain-space corners, a plain edge.',
    spec: { v: 1, shape: 'hexagon', title: 'Solid hexagon', palette: pal('oat'), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'solid-start', params: { st: 'dc', per: 2 } }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'flower-hexagon', label: 'Flower in a hexagon', blurb: 'A six-petal flower (spokes, then rounded petals), framed by granny corners.',
    spec: { v: 1, shape: 'hexagon', repeats: 6, title: 'Flower hexagon', palette: [...pal('sunset', 2), ...pal('oat', 3).slice(1)].map((c, i) => ({ ...c, key: 'ABCDEFGH'[i] })), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'spokes', params: { st: 'dc', ch: 4 } }, { kind: 'flower' }, { kind: 'loops' }, { kind: 'shape-granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'wagon-wheel-hexagon', label: 'Wagon-wheel hexagon', blurb: 'A dc hub, a wheel of dc and ch 1, clusters in the spokes, then granny corners.',
    spec: { v: 1, shape: 'hexagon', repeats: 12, title: 'Wagon-wheel hexagon', palette: pal('sea', 4), colorPlan: { kind: 'each' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'wheel' }, { kind: 'clusters' }, { kind: 'shape-granny' }, { kind: 'edge' }] },
  },
  {
    id: 'granny-triangle', label: 'Granny triangle', blurb: 'Three granny groups in the ring; big corners for the sharp points.',
    spec: { v: 1, shape: 'triangle', title: 'Granny triangle', palette: pal('rainbow', 4), colorPlan: { kind: 'each' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }] },
  },
  {
    id: 'solid-triangle', label: 'Solid triangle', blurb: 'Solid dc rounds with generous corners and a plain sc edge.',
    spec: { v: 1, shape: 'triangle', title: 'Solid triangle', palette: pal('mono'), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'solid-start', params: { per: 3 } }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'octagon', label: 'Octagon', blurb: 'A dc centre opened into eight corners; tiles with small squares between.',
    spec: { v: 1, shape: 'octagon', repeats: 8, title: 'Octagon', palette: pal('oat', 5), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'shape-pins' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'granny-octagon', label: 'Granny octagon', blurb: 'Granny groups in every space, ch 1 between, and small (dc, ch 2, dc) corners: every corner stays a space; the groups narrow to 2 dc where 3 would ruffle.',
    spec: { v: 1, gen: 2, shape: 'octagon', repeats: 8, title: 'Granny octagon', palette: pal('sunset', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'edge-granny' }] },
  },
  {
    id: 'octagon-square', label: 'Small square (octagon filler)', blurb: 'The small square that fills between octagons: solved so its sides match the octagon\'s stitch for stitch.',
    fillerFor: 'octagon',
    spec: { v: 1, shape: 'square', title: 'Small square for octagons', palette: pal('oat', 5), colorPlan: { kind: 'single' },
      layers: [{ kind: 'solid-start', params: { per: 2 } }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'coaster', label: 'Simple circle / coaster', blurb: 'Flat dc rounds with the increases spread, a firm edge.',
    spec: { v: 1, shape: 'circle', repeats: 12, title: 'Circle coaster', palette: pal('sea'), colorPlan: { kind: 'gradient' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'edge' }] },
  },
  {
    id: 'popcorn-square', label: 'Popcorn-flower square', blurb: 'A ring of popcorn petals, squared with granny corners.',
    spec: { v: 1, shape: 'square', repeats: 8, title: 'Popcorn flower square', palette: [...pal('sunset', 1), ...pal('nursery', 4)], colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'popcorns' }, { kind: 'shape-granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'lacy-square', label: 'Lacy square', blurb: 'A granny start, a round of chain arches, moss stitch, a plain edge.',
    spec: { v: 1, shape: 'square', title: 'Lacy square', palette: pal('mono', 3), colorPlan: { kind: 'single' },
      layers: [{ kind: 'granny-start', params: { ring: 'chain' } }, { kind: 'granny' }, { kind: 'lace' }, { kind: 'moss' }, { kind: 'edge' }] },
  },
  {
    id: 'rose-square', label: 'Layered rose square', blurb: 'Spokes, then a three-tier rose — each tier of petals on loops worked behind the one before — squared with graded corners.',
    spec: { v: 1, shape: 'square', repeats: 8, title: 'Layered rose square', palette: [...pal('sunset', 2), ...pal('oat', 2)], colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'spokes' }, { kind: 'rose', params: { petal: 'fan', tiers: 3 } }, { kind: 'shape-graded' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'rose-hexagon', label: 'Rose hexagon', blurb: 'Spokes and a three-tier rose of (sc, dc…, sc) petals on loops worked behind, framed by granny corners.',
    spec: { v: 1, shape: 'hexagon', repeats: 6, title: 'Rose hexagon', palette: pal('nursery', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'spokes' }, { kind: 'rose', params: { petal: 'fan', tiers: 3 } }, { kind: 'shape-granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'leaf-square', label: 'Leaf-ring square', blurb: 'Eight two-sided leaves on spokes with their tips joined, a round of loops, then graded corners.',
    spec: { v: 1, shape: 'square', repeats: 8, title: 'Leaf-ring square', palette: pal('oat', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'sc', per: 2 } }, { kind: 'spokes' }, { kind: 'leaves' }, { kind: 'loops' }, { kind: 'shape-graded' }, { kind: 'edge' }] },
  },
  {
    id: 'crab-square', label: 'Crab-edged granny', blurb: 'A granny square with a plain round and a corded crab-stitch (reverse sc) edge.',
    spec: { v: 1, shape: 'square', title: 'Crab-edged granny', palette: pal('oat', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'edge' }, { kind: 'edge-crab' }] },
  },
  // design elements, round three: techniques seen in the vintage corpus, put together by the planner
  {
    id: 'ridged-cross-square', label: 'Ridged cross square', blurb: 'A cross of tall trebles in a chain ring, covered in sc, two turned back-loop ridge rounds, a mesh border and a plain edge.',
    spec: { v: 1, shape: 'square', title: 'Ridged cross square', palette: pal('oat', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'cross-start' }, { kind: 'solid', params: { st: 'sc' } }, { kind: 'turned' }, { kind: 'turned' }, { kind: 'mesh-border' }, { kind: 'edge' }] },
  },
  {
    id: 'turned-hexagon', label: 'Turned hexagon', blurb: 'A solid hexagon worked in turned rounds (both loops), with a loop fringe.',
    spec: { v: 1, shape: 'hexagon', title: 'Turned hexagon', palette: pal('nursery', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'solid-start', params: { st: 'sc' } }, { kind: 'turned', params: { loop: 'both' } }, { kind: 'turned', params: { loop: 'both' } }, { kind: 'turned', params: { loop: 'both' } }, { kind: 'edge-fringe' }] },
  },
  {
    id: 'popcorn-row-square', label: 'Popcorn-row square', blurb: 'A granny start, a solid round, a round of popcorns with chains between and a plain edge.',
    spec: { v: 1, shape: 'square', title: 'Popcorn-row square', palette: pal('sunset', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'popcorn-row' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'scallop-square', label: 'Picot-scallop square', blurb: 'Granny rounds, a round of lace arches and every arch worked over in picot scallops.',
    spec: { v: 1, shape: 'square', title: 'Picot-scallop square', palette: pal('nursery', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'lace' }, { kind: 'edge-scallop' }] },
  },
  // generator 2, round three: flower centres (the corpus's popcorn and cluster rosettes)
  {
    id: 'popcorn-flower-square', label: 'Popcorn-flower granny', blurb: 'Four popcorns in the ring with ch 3 between — the spaces are the corners — then granny rounds and a plain edge.',
    spec: { v: 1, gen: 2, shape: 'square', title: 'Popcorn-flower granny', palette: pal('meadow', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'flower-start', params: { st: 'pc' } }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'cluster-flower-square', label: 'Eight-petal cluster square', blurb: 'Eight 3-dc clusters in the ring, corners in every other space, a granny round, solid round and plain edge.',
    spec: { v: 1, gen: 2, shape: 'square', title: 'Eight-petal cluster square', palette: pal('sunset', 4), colorPlan: { kind: 'each' },
      layers: [{ kind: 'flower-start', params: { st: 'cl', per: 2 } }, { kind: 'granny' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'puff-flower-hexagon', label: 'Puff-flower hexagon', blurb: 'Six puffs in the ring, granny rounds and a granny edge.',
    spec: { v: 1, gen: 2, shape: 'hexagon', title: 'Puff-flower hexagon', palette: pal('sea', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'flower-start', params: { st: 'puff' } }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'edge-granny' }] },
  },
  {
    id: 'bobble-flower-octagon', label: 'Bobble-flower octagon', blurb: 'Eight bobbles in the ring and granny rounds worked like a real granny (generator 2).',
    spec: { v: 1, gen: 2, shape: 'octagon', title: 'Bobble-flower octagon', palette: pal('berry', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'flower-start', params: { st: 'bobble' } }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  // generator 3, round four: the vintage elements of docs/round_catalogue.md (#25, #28, #33) and lacy corners
  {
    id: 'wheel-square', label: 'Wheel square (bridged corners)', blurb: 'Sixteen tall spokes in a chain ring, squared in one round — groups in three spaces per side, a chain bar over the fourth — then a solid round and a plain edge (after the Priscilla square medallion, 1915).',
    spec: { v: 1, gen: 3, shape: 'square', title: 'Wheel square', palette: pal('oat', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'wheel-start', params: { per: 4 } }, { kind: 'bridge' }, { kind: 'solid' }, { kind: 'edge' }] },
  },
  {
    id: 'fan-border-square', label: 'Wheel square with fan border', blurb: 'The wheel square, then blocks and bars and a deep border of treble fans (after the White tidy, 1888).',
    spec: { v: 1, gen: 3, shape: 'square', title: 'Fan-bordered wheel square', palette: pal('sunset', 4), colorPlan: { kind: 'each' },
      layers: [{ kind: 'wheel-start', params: { per: 4 } }, { kind: 'bridge' }, { kind: 'solid' }, { kind: 'block-bar' }, { kind: 'edge-fans' }] },
  },
  {
    id: 'spoke-hexagon', label: 'Spoke hexagon', blurb: 'Twelve treble spokes in a chain ring, the corners in every other space, then granny rounds.',
    spec: { v: 1, gen: 3, shape: 'hexagon', title: 'Spoke hexagon', palette: pal('sea', 4), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'wheel-start', params: { per: 2 } }, { kind: 'granny', params: { between: 1 } }, { kind: 'granny' }, { kind: 'edge' }] },
  },
  {
    id: 'lacy-corner-square', label: 'Lacy-corner square', blurb: 'A granny start and round, a round of arches with three loops round each corner point, and a plain edge.',
    spec: { v: 1, gen: 3, shape: 'square', title: 'Lacy-corner square', palette: pal('berry', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'lace', params: { corner: 'lp-2-3' } }, { kind: 'edge' }] },
  },
  {
    id: 'picot-join-square', label: 'Picot-edged granny (joins at picots)', blurb: 'A granny square with a picot edge; in a layout the squares join as you go at their picots only (generator 3).',
    spec: { v: 1, gen: 3, shape: 'square', title: 'Picot-edged granny', palette: pal('nursery', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'solid', params: { st: 'sc' } }, { kind: 'edge-picot' }] },
  },
  {
    id: 'lacy-mesh-square', label: 'Lacy mesh square', blurb: 'A solid square opened into a mesh border whose corners are three loops, then a plain edge.',
    spec: { v: 1, gen: 3, shape: 'square', title: 'Lacy mesh square', palette: pal('meadow', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'mesh-border', params: { corner: 'lp-2-3' } }, { kind: 'edge' }] },
  },
  // generator 3, round five (issue M14): picot circles and the small fillers that join between them at
  // picots only (layouts with `fillerJoins: 'picots'`: circles in square packing with a filler in each
  // star-shaped gap, or in hex packing with a tiny filler in each triangular gap)
  {
    id: 'picot-circle-8', label: 'Picot circle, 8 picots', blurb: 'A dc centre and two hdc rounds with a picot edge of eight picots, one every 45° — in square packing each circle joins its four neighbours and the four fillers between them at its picots.',
    spec: { v: 1, gen: 3, shape: 'circle', repeats: 8, title: 'Picot circle (8 picots)', palette: pal('meadow', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'band' }, { kind: 'band' }, { kind: 'edge-picot', params: { every: 4 } }] },
  },
  {
    id: 'picot-filler-4', label: 'Picot filler, 4 picots', blurb: 'A small sc ring with four picots, one every 90° — the filler for the star-shaped gap between four picot circles (8 picots), joined to each at a picot.',
    spec: { v: 1, gen: 3, shape: 'circle', repeats: 4, title: 'Picot filler (4 picots)', palette: pal('meadow', 1), colorPlan: { kind: 'single' },
      layers: [{ kind: 'ring', params: { st: 'sc' } }, { kind: 'edge-picot', params: { every: 3 } }] },
  },
  {
    id: 'picot-circle-24', label: 'Picot circle, 24 picots', blurb: 'A large dc circle (seven solid rounds) with a picot edge of twenty-four picots, one every 15° — in hex packing each circle joins its six neighbours and the six tiny fillers between them at every other picot; large enough that the smallest picot filler fits the gap its picots leave.',
    spec: { v: 1, gen: 3, shape: 'circle', repeats: 12, title: 'Picot circle (24 picots)', palette: pal('sea', 3), colorPlan: { kind: 'centre-rings-edge' },
      layers: [{ kind: 'ring', params: { st: 'dc' } }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'band' }, { kind: 'edge-picot', params: { every: 4 } }] },
  },
  {
    id: 'picot-filler-3', label: 'Picot filler, 6 picots (triangle gaps)', blurb: 'A tiny sc ring with six picots — the filler for the gap between three picot circles (24 picots): three of its picots, every other one, join the three circles.',
    spec: { v: 1, gen: 3, shape: 'circle', repeats: 3, title: 'Picot filler (triangle gap)', palette: pal('sea', 1), colorPlan: { kind: 'single' },
      layers: [{ kind: 'ring', params: { st: 'sc' } }, { kind: 'edge-picot', params: { every: 3 } }] },
  },
];

export const presetById = (id: string) => MOTIF_PRESETS.find((p) => p.id === id);
