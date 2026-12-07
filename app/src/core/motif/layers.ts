/**
 * The motif layer library. Every layer is a rule that reads the target list left by the round
 * below (`Tok[]`, corners marked once the motif has them) and makes one round; its free
 * parameters are enumerated as candidates and the solver (design.ts) keeps the one the flatness
 * predictor likes best.
 *
 *   centre  — circle rounds with m-fold symmetry, made by the doily designer's motif library
 *             (core/generate/motifs.ts): rings, spokes, clusters, puffs, popcorns, petals, loops…
 *   shape   — the round that turns the circle into an n-gon (granny groups, graded heights,
 *             corner pins, cluster corners), or a polygon straight from the ring (granny start)
 *   body    — cornered rounds: a corner group at each corner (solved by the polygon rule) and a
 *             side program for the stitches between corners
 *   edge    — the last round, what neighbouring motifs are joined to
 */
import { stitchParam, type ParamSet } from '../params';
import { MOTIFS, anchorOps, type Candidate as DoilyCandidate, type MotifCtx } from '../generate/motifs';
import type { Hist } from '../generate/motifkit';
import type { Entry, Height as DHeight, Iface, Op, Plain, RoundParams, Stitch } from '../generate/types';
import { sectorEntries as sectorEntriesOf } from '../generate/emit';
import { MotifRound, type EngineRound, type MItem, type NodeRec, type Tok } from './engine';
import type { Height, LayerKind, LayerParams, ParamValue, Stage } from './spec';
import type { MotifBand } from './types';

/* ------------------------------------------------------------------ info */

export interface ParamDef {
  key: string;
  label: string;
  values: ParamValue[];
  format?: (v: ParamValue) => string;
  /** The usual value: the solver moves off it only when it buys flatness (cost `dcost`, default 0.4). */
  dflt?: ParamValue;
  dcost?: number;
}

export interface LayerInfo {
  kind: LayerKind;
  label: string;
  blurb: string;
  stage: Stage;
  /** For a circle motif (rounds stay round) / for polygons. */
  circle: boolean;
  polygon: boolean;
  texture: MotifBand['texture'];
  params: ParamDef[];
  /** Joining: a plain, countable edge (true) or decorative (warn). */
  joinable?: boolean;
  /** The round has groups with a chain inside along its sides (V-stitches): the corner detector cannot see its corners. */
  hidesCorners?: boolean;
  /** Polygons it can be made flat on (sides); absent = all. */
  sides?: number[];
  /**
   * The layer can work its corners every other round (spec/flatness.md "Windows"): on an octagon
   * (which needs only about 0.83 × the round height of new edge per corner per round, less than one
   * granny, moss, V-stitch, crunch or arch corner adds) it offers plain rounds — the corner entry
   * worked like the side, no corner increase — and the solver alternates them with corner rounds.
   */
  alternate?: boolean;
}

/** Plain words for an alternate-round scheme (layer lists, explanations). */
export const ALTERNATE_WORDS = 'corners increase every other round';

const H = (values: Height[] = ['sc', 'hdc', 'dc', 'tr'], label = 'Stitch', dflt: Height = values.includes('dc') ? 'dc' : values[0]): ParamDef => ({ key: 'st', label, values, dflt });
const D = (d: ParamDef, dflt: ParamValue, dcost?: number): ParamDef => ({ ...d, dflt, ...(dcost !== undefined ? { dcost } : {}) });
const fmtCorner = (st: string) => (v: ParamValue) => cornerLabel(String(v), st);
/** Lacy corners (`lp-…`) are generator 3 only, so every design made before keeps its candidates. */
const lacyOk = (ctx: Ctx, v: ParamValue | undefined) => !String(v ?? '').startsWith('lp-') || (ctx.gen ?? 1) >= 3;

/** "2-2" → "(2 dc, ch 2, 2 dc)"; "k3" → "3 dc in the corner st"; "cl-3" → "(cl, ch 3, cl)". */
export function cornerLabel(v: string, st = 'dc'): string {
  if (v.startsWith('k')) return `${v.slice(1)} ${st} in corner`;
  if (v.startsWith('cl-')) return `(cl, ch ${v.slice(3)}, cl)`;
  if (v.startsWith('pc-')) return `(pc, ch ${v.slice(3)}, pc)`;
  if (v.startsWith('lp-')) { const [, a, b] = v.split('-'); return `lacy (${st}, ch ${a}, ${st}, ch ${b}, ${st}, ch ${a}, ${st})`; }
  const [a, c] = v.split('-');
  return `(${a === '1' ? st : `${a} ${st}`}, ch ${c}, ${a === '1' ? st : `${a} ${st}`})`;
}

/** Alternate-round corners (octagons): 'every' round, or a 'plain' round with no corner increase. */
const CORNERS: ParamDef = { key: 'corners', label: 'Corner scheme', values: ['every', 'plain', 'split'], format: (v) => (v === 'plain' ? `plain round (${ALTERNATE_WORDS})` : v === 'split' ? 'small corner: one group split round the corner chain' : 'corners increase this round') };

const CHSP = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3', '3-4', '4-2', '4-3', '4-4', '5-2', '5-3', '6-2', '6-3'];
const STC = ['k3', 'k5', 'k7'];

export const LAYERS: Record<LayerKind, LayerInfo> = {
  ring: { kind: 'ring', label: 'Ring of stitches', blurb: 'sc, hdc, dc or tr into a magic ring or chain ring.', stage: 'centre', circle: true, polygon: true, texture: 'solid',
    params: [H(), { key: 'per', label: 'Stitches per repeat', values: [1, 2, 3, 4] }, D({ key: 'ring', label: 'Ring', values: ['mr', 'chain'], format: (v) => (v === 'mr' ? 'magic ring' : 'chain ring') }, 'mr', 0.05)] },
  band: { kind: 'band', label: 'Solid round', blurb: 'A closed round with the increases spread evenly.', stage: 'centre', circle: true, polygon: true, texture: 'solid',
    params: [H(), { key: 'inc', label: 'Increases per repeat', values: [0, 1, 2, 3, 4] }] },
  spokes: { kind: 'spokes', label: 'Spokes', blurb: '`dc, ch k` all round — open spokes.', stage: 'centre', circle: true, polygon: true, texture: 'lace',
    params: [H(['dc', 'tr']), { key: 'ch', label: 'Chains between', values: [1, 2, 3, 4], format: (v) => `ch ${v}` }] },
  wheel: { kind: 'wheel', label: 'Wheel', blurb: '`dc, ch 1` in every stitch — the wagon wheel.', stage: 'centre', circle: true, polygon: true, texture: 'lace',
    params: [H(['dc', 'tr']), D({ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }, 1, 0.3)] },
  clusters: { kind: 'clusters', label: 'Clusters', blurb: '`3-dc cl, ch k` — a ring of gathered clusters.', stage: 'centre', circle: true, polygon: true, texture: 'cluster',
    params: [D({ key: 'base', label: 'Cluster of', values: ['dc', 'tr'] }, 'dc', 0.15), { key: 'ch', label: 'Chains between', values: [1, 2, 3, 4], format: (v) => `ch ${v}` }] },
  bobbles: { kind: 'bobbles', label: 'Bobbles', blurb: '`bobble, ch k` — five-leg clusters that stand out.', stage: 'centre', circle: true, polygon: true, texture: 'cluster',
    params: [{ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }] },
  puffs: { kind: 'puffs', label: 'Puffs', blurb: '`puff, ch k` — soft puffs.', stage: 'centre', circle: true, polygon: true, texture: 'cluster',
    params: [{ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }] },
  popcorns: { kind: 'popcorns', label: 'Popcorns', blurb: '`pc, ch k` — popcorns that pop forward.', stage: 'centre', circle: true, polygon: true, texture: 'cluster',
    params: [{ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }] },
  petals: { kind: 'petals', label: 'Petals', blurb: '`(cl, ch b, cl)` in a space — cluster petals within one round.', stage: 'centre', circle: true, polygon: true, texture: 'petal',
    params: [D({ key: 'base', label: 'Cluster of', values: ['dc', 'tr'] }, 'dc', 0.1), { key: 'gap', label: 'Chains in the petal', values: [2, 3, 4], format: (v) => `ch ${v} inside` }, { key: 'ch', label: 'Chains between', values: [1, 2, 3, 4], format: (v) => `ch ${v}` }] },
  loops: { kind: 'loops', label: 'Chain loops', blurb: '`sc, ch k` — an open net of loops.', stage: 'centre', circle: true, polygon: true, texture: 'mesh',
    params: [{ key: 'ch', label: 'Loop', values: [2, 3, 4, 5, 6], format: (v) => `ch ${v}` }] },
  starburst: { kind: 'starburst', label: 'Starburst', blurb: '2-dc clusters in every stitch (on stitches) or 3-dc clusters in every space — the sunburst build.', stage: 'centre', circle: true, polygon: true, texture: 'cluster',
    params: [{ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }] },
  flower: { kind: 'flower', label: 'Flower petals', blurb: '`(sc, hdc, 3 dc, hdc, sc)` in each space — rounded petals.', stage: 'centre', circle: true, polygon: true, texture: 'petal',
    params: [{ key: 'size', label: 'Stitches per petal', values: [5, 6, 7, 8, 9], format: (v) => `${v} sts` }] },
  rose: { kind: 'rose', label: 'Layered rose', blurb: 'Tiers of petals, each tier on loops worked behind the one before into the round under it — the Irish rose (several rounds).', stage: 'centre', circle: true, polygon: true, texture: 'petal',
    params: [
      { key: 'petal', label: 'Petals', values: ['fan', 'irish', 'tall', 'loops'], format: (v) => ({ fan: '(sc, dc…, sc)', irish: '(sc, hdc, dc…, hdc, sc)', tall: '(dc, tr…, dc)', loops: '(sc, ch…, sc) loops' } as Record<string, string>)[String(v)] ?? String(v) },
      { key: 'tiers', label: 'Tiers', values: [2, 3, 4], format: (v) => `${v} tiers (${2 * Number(v)} rounds)` },
    ] },
  leaves: { kind: 'leaves', label: 'Leaf round', blurb: 'A ring of two-sided leaves — a chain worked back from the hook, finished up its other side next round — with their tips joined by chains (several rounds).', stage: 'centre', circle: true, polygon: true, texture: 'petal',
    params: [
      { key: 'tiers', label: 'Rings of leaves', values: [1, 2], format: (v) => (Number(v) === 2 ? 'two (a second ring between)' : 'one') },
      { key: 'finish', label: 'Second side', values: ['sc', 'slst'], format: (v) => (v === 'slst' ? 'sl st down the back loops' : 'sc back down') },
    ] },

  'granny-start': { kind: 'granny-start', label: 'Granny start', blurb: '`(3 dc, ch 2)` × corners in the ring — a polygon from the first round.', stage: 'shape', circle: false, polygon: true, texture: 'cluster',
    params: [H(['hdc', 'dc', 'tr']), D({ key: 'size', label: 'Stitches per group', values: [2, 3, 4] }, 3), D({ key: 'ch', label: 'Corner chains', values: [1, 2, 3], format: (v) => `ch ${v}` }, 2, 0.2), D({ key: 'ring', label: 'Ring', values: ['mr', 'chain'], format: (v) => (v === 'mr' ? 'magic ring' : 'chain ring') }, 'chain', 0.05)] },
  'flower-start': { kind: 'flower-start', label: 'Flower centre', blurb: 'Popcorns, clusters, puffs or bobbles into the ring with chains between — `ch 3, 4-dc pc in ring, *ch 3, 5-dc pc in ring*` — the chain spaces are the corners (or every other one): a flower that is already the polygon (after the popcorn and cluster rosettes of Clark, 1915, and Dillmont, 1890).', stage: 'shape', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'st', label: 'Petals', values: ['pc', 'cl', 'puff', 'bobble'], format: (v) => ({ pc: 'popcorns', cl: '3-dc clusters', puff: 'puffs', bobble: '5-dc bobbles' } as Record<string, string>)[String(v)] ?? String(v) }, 'pc', 0.05), D({ key: 'per', label: 'Petals per side', values: [1, 2], format: (v) => (Number(v) === 1 ? 'one (a petal at each corner gap)' : 'two (corners in every other space)') }, 1, 0.1), D({ key: 'ch', label: 'Chains between', values: [2, 3, 4], format: (v) => `ch ${v}` }, 3, 0.05), D({ key: 'ring', label: 'Ring', values: ['mr', 'chain'], format: (v) => (v === 'mr' ? 'magic ring' : 'chain ring') }, 'chain', 0.05)] },
  'wheel-start': { kind: 'wheel-start', label: 'Spoke wheel', blurb: 'Tall spokes into a chain ring with chains between — `ch 5 (counts as tr, ch 1), *tr in ring, ch 1*` — two to four spokes per side, a corner every few spaces (the vintage wheels: Beeton\'s 24-spoke d\'oyley, the Priscilla square medallion; spokes come early, principle P11).', stage: 'shape', circle: false, polygon: true, texture: 'lace',
    params: [D({ key: 'st', label: 'Spoke', values: ['dc', 'tr', 'dtr'] }, 'tr', 0.05), D({ key: 'per', label: 'Spokes per side', values: [2, 3, 4] }, 2, 0.05), D({ key: 'ch', label: 'Chains between', values: [1, 2, 3, 4, 5], format: (v) => `ch ${v}` }, 2, 0.04)] },
  'solid-start': { kind: 'solid-start', label: 'Solid start', blurb: 'Stitches into the ring, then corners from round 2 — a solid polygon from the centre.', stage: 'shape', circle: false, polygon: true, texture: 'solid',
    params: [H(['sc', 'hdc', 'dc']), { key: 'per', label: 'Stitches per side', values: [1, 2, 3, 4] }] },
  'shape-granny': { kind: 'shape-granny', label: 'Granny corners', blurb: 'Squares the circle with 3-dc groups in the spaces and `(3 dc, ch 2, 3 dc)` corners.', stage: 'shape', circle: false, polygon: true, texture: 'cluster',
    params: [H(['hdc', 'dc', 'tr']), D({ key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3', '3-4', '4-2', '4-3'], format: fmtCorner('dc') }, '3-2', 0.15), D({ key: 'between', label: 'Chains between groups', values: [0, 1, 2], format: (v) => (v ? `ch ${v}` : 'none') }, 1, 0.2), D({ key: 'per', label: 'Spaces per group', values: [1, 2, 3], format: (v) => (Number(v) === 1 ? 'a group in every space' : `a group in every ${v === 2 ? 'other' : 'third'} space`) }, 1, 0.3)] },
  'shape-graded': { kind: 'shape-graded', label: 'Graded corners', blurb: 'sc at the middle of each side, hdc → dc → tr towards the corners: the tops lie on a straight line.', stage: 'shape', circle: false, polygon: true, texture: 'solid',
    params: [D({ key: 'cst', label: 'Corner stitch', values: ['dc', 'tr', 'dtr'] }, 'tr', 0.1), D({ key: 'mid', label: 'Middle of the side', values: ['sc', 'hdc', 'dc'] }, 'sc', 0.1), { key: 'corner', label: 'Corner', values: ['1-2', '2-2', '3-2', '2-3'], format: fmtCorner('tr') }, D({ key: 'fill', label: 'Stitches per stitch', values: [1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2)] },
  'shape-pins': { kind: 'shape-pins', label: 'Corner pins', blurb: '`(tr, ch 2, tr)` pins at the corners, dc along the sides.', stage: 'shape', circle: false, polygon: true, texture: 'solid',
    params: [H(['hdc', 'dc']), D({ key: 'cst', label: 'Pin stitch', values: ['tr', 'dtr'] }, 'tr', 0.1), { key: 'corner', label: 'Corner', values: ['1-2', '1-3', '2-2', '2-3', '3-2'], format: fmtCorner('tr') }, D({ key: 'fill', label: 'Stitches per stitch', values: [1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2)] },
  'shape-clusters': { kind: 'shape-clusters', label: 'Cluster corners', blurb: '`(3-dc cl, ch 3, 3-dc cl)` corners with solid sides.', stage: 'shape', circle: false, polygon: true, texture: 'cluster',
    params: [H(['hdc', 'dc']), { key: 'corner', label: 'Corner', values: ['cl-2', 'cl-3', 'cl-4', 'cl-5'], format: fmtCorner('cl') }, D({ key: 'fill', label: 'Stitches per stitch', values: [1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2)] },

  granny: { kind: 'granny', sides: [3, 4, 5, 6, 8], alternate: true, label: 'Granny clusters', blurb: '3-dc groups in the spaces, `(3 dc, ch 2, 3 dc)` corners — one more group per side each round (on an octagon the corners increase every other round).', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [H(['hdc', 'dc', 'tr']), D({ key: 'size', label: 'Stitches per group', values: [2, 3, 4] }, 3, 0.6), D({ key: 'between', label: 'Chains between groups', values: [0, 1, 2], format: (v) => (v ? `ch ${v}` : 'none') }, 1, 0.3), D({ key: 'corner', label: 'Corner chains', values: [1, 2, 3, 4, 5], format: (v) => `ch ${v}` }, 2, 0.2), D({ key: 'per', label: 'Spaces per group', values: [1, 2, 3], format: (v) => (Number(v) === 1 ? 'a group in every space' : `a group in every ${v === 2 ? 'other' : 'third'} space`) }, 1, 0.3), CORNERS] },
  solid: { kind: 'solid', label: 'Solid', blurb: 'One stitch in every stitch, the increases in the corners.', stage: 'body', circle: false, polygon: true, texture: 'solid',
    params: [H(), { key: 'corner', label: 'Corner', values: [...CHSP, ...STC], format: fmtCorner('st') }, D({ key: 'fill', label: 'Stitches per chain', values: [0, 0.5, 1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2), D({ key: 'adj', label: 'Adjust per side', values: [-1, 0], format: (v) => (Number(v) ? `${v} per side (worked together)` : 'none') }, 0, 0.35)] },
  ridge: { kind: 'ridge', label: 'Back-loop ridge', blurb: 'Solid, worked in back loops: a ridge on the right side.', stage: 'body', circle: false, polygon: true, texture: 'ridge',
    params: [H(['sc', 'hdc', 'dc'], 'Stitch', 'sc'), { key: 'corner', label: 'Corner', values: [...CHSP, ...STC], format: fmtCorner('st') }, D({ key: 'fill', label: 'Stitches per chain', values: [0, 0.5, 1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2), D({ key: 'adj', label: 'Adjust per side', values: [-1, 0], format: (v) => (Number(v) ? `${v} per side (worked together)` : 'none') }, 0, 0.35)] },
  crunch: { kind: 'crunch', sides: [3, 4, 5, 6, 8], alternate: true, label: 'Alternating texture', blurb: 'sc and a taller stitch alternating along the sides (crunch stitch; on an octagon the corners increase every other round).', stage: 'body', circle: false, polygon: true, texture: 'solid',
    params: [D({ key: 'tall', label: 'Tall stitch', values: ['hdc', 'dc'] }, 'hdc'), { key: 'corner', label: 'Corner', values: CHSP, format: fmtCorner('hdc') }, D({ key: 'fill', label: 'Stitches per chain', values: [0, 1, 2], format: (v) => `${v}×` }, 1, 0.2), D({ key: 'adj', label: 'Adjust per side', values: [-1, 0], format: (v) => (Number(v) ? `${v} per side (worked together)` : 'none') }, 0, 0.35), CORNERS] },
  moss: { kind: 'moss', sides: [3, 4, 5, 6, 8], alternate: true, label: 'Moss', blurb: '`sc, ch 1` with each sc in a ch-1 space — the linen / moss stitch (on an octagon the corners increase every other round).', stage: 'body', circle: false, polygon: true, texture: 'mesh',
    params: [{ key: 'corner', label: 'Corner', values: ['1-1', '1-2', '1-3', '2-2', '2-3', '3-3', '3-4'], format: fmtCorner('sc') }, D({ key: 'ch', label: 'Chains between', values: [1, 2], format: (v) => `ch ${v}` }, 1, 0.3), CORNERS] },
  mesh: { kind: 'mesh', label: 'Filet mesh', blurb: '`dc, ch 1, sk 1` — an open grid.', stage: 'body', circle: false, polygon: true, texture: 'mesh',
    params: [H(['dc', 'tr']), D({ key: 'ch', label: 'Chains between', values: [1, 2], format: (v) => `ch ${v}` }, 1, 0.2), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '1-3', '2-2', '2-3', '3-2', '3-3', '4-3'], format: fmtCorner('dc') }] },
  vstitch: { kind: 'vstitch', sides: [3, 4, 5, 6, 8], alternate: true, label: 'V-stitches', blurb: '`(dc, ch 1, dc)` along the sides (on an octagon the corners increase every other round).', stage: 'body', circle: false, polygon: true, texture: 'lace', hidesCorners: true,
    params: [D({ key: 'gap', label: 'Chains inside the V', values: [1, 2], format: (v) => `ch ${v} inside` }, 1, 0.2), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-2', '2-3', '3-2', '3-3', '4-3'], format: fmtCorner('dc') }, D({ key: 'every', label: 'A V every', values: [2, 3], format: (v) => `${v} sts` }, 2, 0.3), CORNERS] },
  shells: { kind: 'shells', label: 'Shells', blurb: 'Shells of dc with sc between along the sides.', stage: 'body', circle: false, polygon: true, texture: 'lace',
    params: [D({ key: 'size', label: 'dc per shell', values: [3, 5, 7], format: (v) => `${v} dc` }, 5, 0.2), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-2', '3-2', '3-3', '4-2', '4-3', '5-3'], format: fmtCorner('dc') }] },
  'cluster-row': { kind: 'cluster-row', label: 'Cluster row', blurb: '`3-dc cl, ch 1` along the sides.', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'ch', label: 'Chains between', values: [1, 2], format: (v) => `ch ${v}` }, 1, 0.2), { key: 'corner', label: 'Corner', values: ['cl-1', 'cl-2', 'cl-3', 'cl-4', 'cl-5', '1-1', '1-2', '2-2', '3-2', '3-3', '4-3', '5-3', '6-3', '7-3'], format: fmtCorner('dc') }] },
  'puff-row': { kind: 'puff-row', label: 'Puff row', blurb: '`puff, ch 1` along the sides.', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'ch', label: 'Chains between', values: [1, 2], format: (v) => `ch ${v}` }, 1, 0.2), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-1', '2-2', '3-2', '3-3', '4-2', '4-3'], format: fmtCorner('dc') }] },
  'bobble-row': { kind: 'bobble-row', sides: [3, 4, 6], label: 'Bobble row', blurb: 'Bobbles set into a solid sc round.', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'every', label: 'Bobble every', values: [2, 3, 4], format: (v) => `${v} sts` }, 3, 0.2), { key: 'corner', label: 'Corner', values: ['1-2', '2-2', '1-3', '2-3', 'k3', 'k5'], format: fmtCorner('sc') }] },
  lace: { kind: 'lace', sides: [3, 4, 5, 6, 8], alternate: true, label: 'Lace arches', blurb: '`sc, ch 3` arches along the sides — a lace round (on an octagon the corners increase every other round).', stage: 'body', circle: false, polygon: true, texture: 'lace',
    params: [D({ key: 'ch', label: 'Arch', values: [3, 4, 5], format: (v) => `ch ${v}` }, 3, 0.1), { key: 'corner', label: 'Corner', values: ['1-3', '1-5', '1-7', '2-5', '2-7', 'lp-2-3', 'lp-3-5'], format: fmtCorner('sc') }, CORNERS] },

  edge: { kind: 'edge', alternate: true, label: 'Plain edge', blurb: 'sc, hdc or dc in every stitch with ch-2 or ch-1 corners — the best edge for joining.', stage: 'edge', circle: true, polygon: true, texture: 'solid', joinable: true,
    params: [H(['sc', 'hdc', 'dc'], 'Stitch', 'sc'), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-2', '3-3', '4-2', '4-3', 'k3', 'k5'], format: fmtCorner('sc') }, D({ key: 'fill', label: 'Stitches per chain', values: [0, 0.5, 1, 1.5, 2], format: (v) => `${v}×` }, 1, 0.2), D({ key: 'adj', label: 'Adjust per side', values: [-2, -1, 0, 1, 2], format: (v) => (Number(v) ? `${Number(v) > 0 ? '+' : ''}${v} per side` : 'none') }, 0, 0.35), CORNERS] },
  'edge-granny': { kind: 'edge-granny', sides: [3, 4, 5, 6, 8], alternate: true, label: 'Granny edge', blurb: 'A last granny round: groups in the spaces — joins well group to group.', stage: 'edge', circle: false, polygon: true, texture: 'cluster', joinable: true,
    params: [H(['hdc', 'dc', 'tr']), D({ key: 'size', label: 'Stitches per group', values: [2, 3, 4] }, 3, 0.6), D({ key: 'between', label: 'Chains between groups', values: [0, 1, 2], format: (v) => (v ? `ch ${v}` : 'none') }, 1, 0.3), D({ key: 'corner', label: 'Corner chains', values: [1, 2, 3, 4, 5], format: (v) => `ch ${v}` }, 2, 0.2), D({ key: 'per', label: 'Spaces per group', values: [1, 2, 3], format: (v) => (Number(v) === 1 ? 'a group in every space' : `a group in every ${v === 2 ? 'other' : 'third'} space`) }, 1, 0.3), CORNERS] },
  'edge-picot': { kind: 'edge-picot', sides: [3, 4, 5, 6], label: 'Picot edge', blurb: 'sc with a picot every few stitches — decorative; awkward to join.', stage: 'edge', circle: true, polygon: true, texture: 'lace',
    params: [D({ key: 'every', label: 'Picot every', values: [2, 3, 4, 5], format: (v) => `${v} sts` }, 3, 0.1), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-2', '1-3', '2-3', '3-3', '4-3'], format: fmtCorner('sc') }] },
  'edge-shell': { kind: 'edge-shell', label: 'Shell edge', blurb: 'Shells along the sides — decorative; awkward to join.', stage: 'edge', circle: true, polygon: true, texture: 'lace',
    params: [D({ key: 'size', label: 'dc per shell', values: [3, 5, 7], format: (v) => `${v} dc` }, 5, 0.2), { key: 'corner', label: 'Corner', values: ['1-1', '1-2', '2-2', '3-2', '3-3', '4-2', '4-3', '5-3'], format: fmtCorner('dc') }] },
  'edge-crab': { kind: 'edge-crab', label: 'Crab-stitch edge', blurb: 'Reverse sc (crab stitch) worked backwards round the motif without turning — a firm, corded edge. Always the last round; join the motifs before it.', stage: 'edge', circle: true, polygon: true, texture: 'solid',
    params: [D({ key: 'corner', label: 'Corner', values: [1, 2, 3, 5], format: (v) => `${v} rsc in the corner` }, 3, 0.2), D({ key: 'fill', label: 'rsc per chain', values: [0.5, 1, 1.5, 2], format: (v) => `${v} per chain` }, 1, 0.2)] },
  // design elements, round three (corpus batch 5)
  'cross-start': { kind: 'cross-start', label: 'Tall-stitch cross', blurb: 'Groups of double or treble trebles into a chain ring with long chain arcs between — `ch 14 (counts as dtr, ch 9), *6 dtr in ring, ch 9*` — the cross that starts Kerzman\'s ridged square (1883); the next round covers the arcs.', stage: 'shape', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'st', label: 'Stitch', values: ['tr', 'dtr'] }, 'dtr', 0.1), D({ key: 'size', label: 'Stitches per arm', values: [3, 4, 5, 6] }, 4, 0.1), D({ key: 'ch', label: 'Arc chains', values: [3, 4, 5, 6, 7, 8, 9], format: (v) => `ch ${v}` }, 5, 0.05), D({ key: 'ringCh', label: 'Ring', values: [6, 7, 8, 9, 10, 12], format: (v) => `ch ${v} ring` }, 8, 0.05)] },
  turned: { kind: 'turned', sides: [3, 4, 5, 6], label: 'Turned ridges', blurb: 'Rounds worked to and fro — `turn, ch 1, sc blo in each st, 3 sc blo in each corner st, join` — in the back loop a ridge shows on both sides (Kerzman\'s No. I Square, 1883); in both loops a firm, turned plain round (Dillmont\'s hexagon). For solid rounds with stitch corners.', stage: 'body', circle: false, polygon: true, texture: 'ridge',
    params: [H(['sc', 'hdc', 'dc'], 'Stitch', 'sc'), D({ key: 'loop', label: 'Worked into', values: ['blo', 'both'], format: (v) => (v === 'both' ? 'both loops' : 'the back loop (ridges)') }, 'blo', 0.1), { key: 'corner', label: 'Corner', values: ['k3', 'k5'], format: fmtCorner('sc') }] },
  'mesh-border': { kind: 'mesh-border', label: 'Mesh border', blurb: '`dc, ch 2, sk 2` along the sides with wide `(dc, ch 5, dc)` corners — the open border rounds between Kerzman\'s ridges (1883).', stage: 'body', circle: false, polygon: true, texture: 'mesh',
    params: [H(['dc', 'tr']), D({ key: 'ch', label: 'Chains between', values: [1, 2, 3], format: (v) => `ch ${v}` }, 2, 0.1), D({ key: 'corner', label: 'Corner', values: ['1-3', '1-5', '1-7', '1-9', 'lp-2-3', 'lp-3-5'], format: fmtCorner('dc') }, '1-5', 0.1)] },
  bridge: { kind: 'bridge', sides: [3, 4, 5, 6, 8], label: 'Bridged corners', blurb: 'Circle to square in one round: dc groups fill the spaces along each side and a long chain bridges the corner space — `5 dc in next sp, 4 dc in next sp, 5 dc in next sp, ch 8, sk next sp` (Priscilla square medallion, 1915; catalogue #25). Needs three or more spaces per side below, the corner space second; the chain bar is the next corner and the joining point.', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [H(['hdc', 'dc', 'tr']), D({ key: 'a', label: 'Next to the corner', values: [3, 4, 5, 6, 7], format: (v) => `${v} per space` }, 5, 0.03), D({ key: 'b', label: 'Mid-side', values: [3, 4, 5, 6, 7], format: (v) => `${v} per space` }, 4, 0.03), D({ key: 'bar', label: 'Corner bar', values: [5, 6, 7, 8, 9, 10, 12], format: (v) => `ch ${v}` }, 8, 0.02)] },
  'block-bar': { kind: 'block-bar', label: 'Blocks and bars', blurb: 'Blocks of trebles with chain bars over skipped stitches — `tr in next 4 sts, ch 3, sk 2` — and `(tr, ch 5, tr)` corners (the White tidy, 1888, Rnd 8; catalogue #28): the ground for a deep fan border. Needs stitches below.', stage: 'body', circle: false, polygon: true, texture: 'mesh',
    params: [H(['dc', 'tr']), D({ key: 'block', label: 'Block', values: [2, 3, 4, 5], format: (v) => `${v} sts` }, 4, 0.03), D({ key: 'ch', label: 'Bar', values: [2, 3, 4], format: (v) => `ch ${v}` }, 3, 0.03), D({ key: 'skip', label: 'Skipped under the bar', values: [1, 2, 3], format: (v) => `sk ${v}` }, 2, 0.03), D({ key: 'corner', label: 'Corner', values: ['1-3', '1-5', '1-7', '2-3', '2-5'], format: fmtCorner('tr') }, '1-5', 0.03)] },
  'popcorn-row': { kind: 'popcorn-row', label: 'Popcorn row', blurb: '`pc, ch 1` along the sides with `(pc, ch 2, pc)` corners — popcorns that pop forward (after Clark\'s belt, 1915).', stage: 'body', circle: false, polygon: true, texture: 'cluster',
    params: [D({ key: 'ch', label: 'Chains between', values: [1, 2], format: (v) => `ch ${v}` }, 1, 0.2), { key: 'corner', label: 'Corner', values: ['pc-1', 'pc-2', 'pc-3', '1-2', '2-2', '3-2', '4-2', '5-2'], format: (v) => (String(v).startsWith('pc-') ? `(pc, ch ${String(v).slice(3)}, pc)` : cornerLabel(String(v), 'dc')) }] },
  'edge-fringe': { kind: 'edge-fringe', label: 'Loop fringe', blurb: 'sc all round with a chain loop `(sc, ch 5, sc)` every few stitches — a soft fringe (after the 1888 tea-cosy rosette); decorative, awkward to join.', stage: 'edge', circle: true, polygon: true, texture: 'lace',
    params: [D({ key: 'ch', label: 'Loop', values: [3, 4, 5, 6, 7, 8], format: (v) => `ch ${v}` }, 5, 0.05), D({ key: 'every', label: 'A loop every', values: [1, 2, 3, 4], format: (v) => (Number(v) === 1 ? 'stitch' : `${v} sts`) }, 2, 0.1), D({ key: 'corner', label: 'Corner', values: ['loop', 'k3', 'k2'], format: (v) => (v === 'loop' ? '(sc, loop, sc) in the corner' : v === 'k3' ? '3 sc in the corner' : '2 sc in the corner') }, 'loop', 0.05), D({ key: 'fill', label: 'sc per chain', values: [0.5, 1, 1.5], format: (v) => `${v}×` }, 1, 0.1), D({ key: 'loop', label: 'Loops', values: ['chain', 'picot'], format: (v) => (v === 'picot' ? 'closed at the base (ch-L picot): the edge keeps its length' : 'open chain between sc') }, 'chain', 0.05)] },
  'edge-fans': { kind: 'edge-fans', label: 'Deep fan border', blurb: 'A fan of tall stitches in every space with chain bars between — `6 dtr in next ch-3 sp, ch 5` — and a `(dtr, ch 3, dtr)` V in each corner (the White tidy, 1888, Rnd 9; catalogue #28). Needs a round of spaces below (blocks and bars); decorative, awkward to join.', stage: 'edge', circle: false, polygon: true, texture: 'lace',
    params: [D({ key: 'st', label: 'Fan stitch', values: ['dc', 'tr', 'dtr'] }, 'tr', 0.05), D({ key: 'size', label: 'Stitches per fan', values: [3, 4, 5, 6, 7], format: (v) => `${v} per fan` }, 5, 0.03), D({ key: 'ch', label: 'Bar', values: [1, 2, 3, 4, 5], format: (v) => `ch ${v}` }, 3, 0.03), D({ key: 'corner', label: 'Corner', values: ['1-3', '1-5', '2-3', '3-3', '3-5'], format: fmtCorner('tr') }, '1-3', 0.03)] },
  'edge-scallop': { kind: 'edge-scallop', label: 'Picot scallops', blurb: 'Every loop of the round below worked over with sc and studded with picots — `(3 sc, picot, 3 sc, picot, 3 sc)` (after Beeton\'s d\'oyley flower, 1870). Needs a round of loops or spaces below; decorative, awkward to join.', stage: 'edge', circle: true, polygon: true, texture: 'lace',
    params: [D({ key: 'picots', label: 'Picots per scallop', values: [1, 2, 3] }, 2, 0.1), D({ key: 'fill', label: 'sc between picots', values: [1, 2, 3, 4], format: (v) => `${v} sc` }, 2, 0.1)] },
};

export const LAYER_ORDER: LayerKind[] = Object.keys(LAYERS) as LayerKind[];

/* ------------------------------------------------------------------ candidates */

export interface Ctx {
  prev: Tok[];
  /** polygon sides (0: circle) */
  n: number;
  /** repeats of the centre */
  m: number;
  P: ParamSet;
  heights: Height[];
  lacy: number;
  /** 0-based round index */
  index: number;
  /** stage of the round below */
  prevStage?: Stage;
  /** Worked in rows (half / quarter motifs): the list is the previous row's, walked back. */
  rows?: boolean;
  /** The polygon's first round (no plain round there: its corners start the polygon). */
  firstPoly?: boolean;
  /** Layers of several rounds (rose, leaves): which round of the layer, of how many. */
  step?: number;
  span?: number;
  /** The rounds planned so far, for layers that work into earlier rounds. */
  history?: Hist[];
  /** Generator version of the spec (MotifSpec.gen; absent = 1). */
  gen?: number;
}

export interface Cand {
  params: LayerParams;
  round: EngineRound;
  cost: number;
  /** centre rounds: the doily writer's input (the text is written by the doily emitter) */
  doily?: { ops: Op[]; repeats: number; ringChains?: number; entries: Entry[] };
  /** stitch of the sides (for edge reporting) */
  sideStitch?: string;
  /** a plain round of an alternate-round corner scheme: no corner increase by design (octagons) */
  plainRound?: boolean;
}

const num = (v: ParamValue | undefined, d = 0) => (typeof v === 'number' ? v : v === undefined ? d : Number(v));
const P_ = (t: Plain): Stitch => ({ t });
const st = (s: Stitch, n = 1): MItem => ({ st: s, n });

function grid(defs: ParamDef[], fixed: LayerParams, keys?: string[]): LayerParams[] {
  let out: LayerParams[] = [{}];
  for (const d of defs) {
    if (keys && !keys.includes(d.key)) continue;
    const vals = d.key in fixed ? [fixed[d.key]] : d.values;
    const next: LayerParams[] = [];
    for (const o of out) for (const v of vals) next.push({ ...o, [d.key]: v });
    out = next;
  }
  return out;
}

const allowed = (ctx: Ctx, among: Height[]) => {
  const ok = among.filter((h) => ctx.heights.includes(h));
  return ok.length ? ok : among.includes('dc') ? ['dc' as Height] : [among[0]];
};

/* ---------------- centre layers: the doily motif library */

/** Doily motif and pinned parameters for a centre layer kind on an interface. */
function doilyFor(kind: LayerKind, iface: Iface, p: LayerParams): { motif: keyof typeof MOTIFS; fixed: RoundParams; custom?: 'popcorn' } | null {
  const ring = iface.kind === 'ring';
  switch (kind) {
    case 'ring': return ring ? { motif: 'centre', fixed: { style: 'solid', ...pick(p, ['st', 'per', 'ring']) } } : null;
    case 'band': return ring ? null : { motif: 'solid', fixed: pick(p, ['st', 'inc']) };
    case 'spokes': return ring ? { motif: 'centre', fixed: { style: 'spoked', ...pick(p, ['st', 'ch']) } } : { motif: 'spokes', fixed: pick(p, ['st', 'ch']) };
    case 'wheel': return ring ? { motif: 'centre', fixed: { style: 'spoked', ...pick(p, ['st', 'ch']) } } : { motif: 'spokes', fixed: pick(p, ['st', 'ch']) };
    case 'clusters': return ring ? null : { motif: 'clusters', fixed: { legs: 3, ...pick(p, ['base', 'ch']) } };
    case 'bobbles': return ring ? null : { motif: 'clusters', fixed: { legs: 5, base: 'dc', ...pick(p, ['ch']) } };
    case 'puffs': return ring ? null : { motif: 'puffs', fixed: { pair: 1, ...pick(p, ['ch']) } };
    case 'popcorns': return ring ? null : { motif: 'clusters', fixed: pick(p, ['ch']), custom: 'popcorn' };
    case 'petals': return iface.kind === 'lace' ? { motif: 'petals', fixed: pick(p, ['base', 'gap', 'ch']) } : null;
    case 'loops': return ring ? null : { motif: 'mesh', fixed: pick(p, ['ch']) };
    case 'starburst': return ring ? null : { motif: 'clusters', fixed: { legs: iface.kind === 'solid' ? 2 : 3, base: 'dc', ...pick(p, ['ch']) } };
    case 'flower': return iface.kind === 'lace' ? { motif: 'fans', fixed: { form: 'scallop', ...pick(p, ['size']), ch: 0 } } : null;
    case 'rose': return ring ? null : { motif: 'rose', fixed: pick(p, ['petal', 'tiers', 'back', 'gap']) };
    case 'leaves': return ring ? null : { motif: 'leaves', fixed: pick(p, ['tiers', 'finish', 'ch', 'shape', 'join']) };
    case 'edge': return ring ? null : { motif: 'filler', fixed: pick(p, ['st']) };
    case 'edge-picot': return ring ? null : { motif: 'picot', fixed: {} };
    case 'edge-shell': return ring ? null : { motif: 'fans', fixed: { form: 'shell' } };
    case 'edge-crab': return ring ? null : { motif: 'crab', fixed: pick(p, ['fill']) };
    case 'edge-fringe': return ring ? null : { motif: 'fringe', fixed: { ...pick(p, ['ch']), ...('every' in p && iface.kind === 'solid' ? { every: Math.min(3, Number(p.every)) } : {}) } };
    case 'edge-scallop': return iface.kind === 'lace' ? { motif: 'picotarch', fixed: { ...pick(p, ['picots', 'fill']), bar: 0 } } : null;
    default: return null;
  }
}
const pick = (p: LayerParams, keys: string[]): RoundParams => Object.fromEntries(Object.entries(p).filter(([k]) => keys.includes(k)));

/** Multi-round layers: the doily context's step, span and history. */
export const doilySteps = (ctx: Ctx): Partial<MotifCtx> => (ctx.span ? { step: ctx.step ?? 0, span: ctx.span, history: ctx.history } : {});

/** Layer kinds made of several rounds (one planned step each). */
export const MULTI_ROUND: Partial<Record<LayerKind, 'rose' | 'leaves'>> = { rose: 'rose', leaves: 'leaves' };

/** Interface of a circle list for the doily library: one sector's entries. */
export function sectorIface(list: Tok[], m: number): Iface {
  if (!list.length) return { kind: 'ring', entries: [] };
  const per = list.length / m;
  const entries = list.slice(0, per).map(({ corner: _c, ...e }) => e as Entry);
  return { kind: entries.some((e) => e.kind === 'sp') ? 'lace' : 'solid', entries };
}

/** Does a centre layer kind work on this list? (the planner inserts a ring / loops / filler otherwise) */
export function centreFits(kind: LayerKind, list: Tok[], m: number): boolean {
  return !!doilyFor(kind, sectorIface(list, m), {});
}

/** The doily motif ops of a sector → engine-style node records (for the predictor), × repeats. */
export function opsToNodes(ops: Op[], repeats: number, prev: Tok[]): NodeRec[] {
  const nodes: NodeRec[] = [];
  let cur = 0, last = -1, made = false, sp = -1, inChain = false;
  const find = (pred: (t: Tok) => boolean) => {
    for (let k = cur; k < prev.length; k++) if (pred(prev[k])) { cur = k + 1; return k; }
    return -1;
  };
  const push = (n: NodeRec) => {
    if (n.kind === 'ch' && n.chain) { if (!inChain) { sp++; inChain = true; } n.sp = sp; } else inChain = false;
    nodes.push(n);
  };
  const items = (its: import('../generate/types').Item[], into: number) => {
    for (const it of its) {
      if (it.k === 'ch') { for (let i = 0; i < it.n; i++) push({ kind: 'ch', into: -1, chain: made }); continue; }
      if (it.k === 'picot') { push({ kind: 'picot', into: -1 }); continue; }
      // worked back along a chain from the hook (a leaf): stitches into this round's chains
      if (it.k === 'hook' || it.k === 'along') {
        if (it.s.t !== 'slst') for (let i = 0; i < (it.k === 'along' ? it.count : 1); i++) push({ kind: 'st', type: it.s.t === 'cl' ? it.s.base : it.s.t, into: -1 });
        continue;
      }
      if (it.k !== 'st') continue;
      made = true;
      const s = it.s;
      const type = s.t === 'cl' ? s.base : s.t === 'puff' ? 'puff' : s.t === 'pc' ? 'popcorn' : s.t;
      for (let i = 0; i < it.n; i++) push({ kind: 'st', type, cl: s.t === 'cl', into });
    }
  };
  for (let r = 0; r < repeats; r++) {
    for (const op of ops) {
      switch (op.k) {
        case 'into': {
          let k: number;
          if (op.place.to === 'ring') k = -2;
          else if (op.place.to === 'same') k = last;
          else if (op.place.to === 'st') k = find((t) => t.kind === 'st');
          else { const len = op.place.len; k = find((t) => t.kind === 'sp' && t.len === len); if (k < 0) k = find((t) => t.kind === 'sp'); }
          last = k;
          items(op.items, k);
          break;
        }
        case 'each': for (let i = 0; i < op.count; i++) { const k = find((t) => t.kind === 'st'); last = k; items([{ k: 'st', s: op.s, n: 1 }], k); } break;
        case 'ch': for (let i = 0; i < op.n; i++) push({ kind: 'ch', into: -1, chain: made }); break;
        case 'picot': push({ kind: 'picot', into: -1 }); break;
        case 'skipSt': for (let i = 0; i < op.n; i++) find((t) => t.kind === 'st'); break;
        case 'skipSp': find((t) => t.kind === 'sp'); break;
        case 'hook': case 'along': items([op], -1); break;
        // along the other side of a chain (a leaf's second side, a join at its tip)
        case 'other': if (op.s.t !== 'slst') for (let i = 0; i < op.count; i++) push({ kind: 'st', type: op.s.t === 'cl' ? op.s.base : op.s.t, into: -1 }); break;
        default: break;
      }
    }
  }
  return nodes;
}

/** Candidates for a centre layer (and the circle edges) on a circle list with m repeats. */
export function centreCandidates(kind: LayerKind, ctx: Ctx, fixed: LayerParams): Cand[] {
  const iface = sectorIface(ctx.prev, ctx.m);
  const d = doilyFor(kind, iface, fixed);
  if (!d) return [];
  const dctx: MotifCtx = { prev: iface, repeats: ctx.m, index: ctx.index, heights: ctx.heights as DHeight[], lacy: ctx.lacy, params: ctx.P, ...doilySteps(ctx) };
  let cands: DoilyCandidate[];
  if (d.custom === 'popcorn') {
    cands = [];
    const chs = 'ch' in fixed ? [num(fixed.ch)] : [1, 2, 3];
    const slots = iface.kind === 'lace' ? iface.entries.filter((e) => e.kind === 'sp').length : iface.entries.length;
    for (const ch of chs) {
      for (let m = Math.max(1, Math.ceil(slots / 2)); m <= slots; m++) {
        const r = anchorOps(iface, { m, group: () => [{ k: 'st', s: { t: 'pc', legs: 5 }, n: 1 }], chain: ch, maxSkip: 2 });
        if (r) cands.push({ params: { ch, per: m }, ops: r.ops, cost: r.cost + 0.05 * Math.abs(m - slots) });
      }
    }
  } else {
    cands = MOTIFS[d.motif].candidates(dctx, d.fixed);
  }
  // starburst / wheel: one per stitch or space
  if (kind === 'starburst' || kind === 'wheel') {
    const full = iface.kind === 'lace' ? iface.entries.filter((e) => e.kind === 'sp').length : iface.entries.length;
    const f = cands.filter((c) => num(c.params.per, full) === full);
    if (f.length) cands = f;
  }
  const out: Cand[] = [];
  for (const c of cands) {
    const entries = sectorEntriesOf(c.ops);
    if (!entries.some((e) => e.kind === 'st')) continue;
    const nodes = opsToNodes(c.ops, ctx.m, ctx.prev);
    const next: Tok[] = [];
    for (let r = 0; r < ctx.m; r++) for (const e of entries) next.push({ ...e });
    const stitches = next.filter((t) => t.kind === 'st').length;
    const round: EngineRound = { text: '', count: '', nodes, next, stitches, spaces: {}, ring: iface.kind === 'ring' ? c.ringChains ?? 0 : undefined };
    const params: LayerParams = { ...c.params };
    out.push({ params, round, cost: c.cost, doily: { ops: c.ops, repeats: ctx.m, ringChains: c.ringChains, entries } });
  }
  return out;
}

/* ---------------- polygon rounds */

/** Per entry of a side: what is worked into it. */
interface Act { work?: MItem[]; after?: MItem[]; skip?: boolean; tog?: number }
interface SideProgram { lead: MItem[]; acts: Act[] }
type SideFn = (side: Tok[]) => SideProgram | null;

/** Corner value → corner items. */
function cornerItems(v: string, s: Stitch): MItem[] | null {
  if (v.startsWith('k')) return [st(s, Number(v.slice(1)))];
  if (v.startsWith('cl-')) { const cl: Stitch = { t: 'cl', base: 'dc', legs: 3 }; return [st(cl), { ch: Number(v.slice(3)) }, st(cl)]; }
  if (v.startsWith('pc-')) { const pc: Stitch = { t: 'pc', legs: 5 }; return [st(pc), { ch: Number(v.slice(3)) }, st(pc)]; }
  if (v.startsWith('lp-')) { const [, a, b] = v.split('-').map(Number); return [st(s), { ch: a }, st(s), { ch: b }, st(s), { ch: a }, st(s)]; }
  const [a, c] = v.split('-').map(Number);
  if (!a || !c) return null;
  return [st(s, a), { ch: c }, st(s, a)];
}

/**
 * The travel retry of buildPolyRound: off on the designer's first pass; designMotif turns it on for a
 * second pass only when the first pass's text did not compile cleanly.
 */
export const TRAVEL_RETRY = { on: false };

/** Positions (indices into 0..s-1) of q anchors spread evenly and symmetrically. */
export function spreadPositions(s: number, q: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < q; j++) out.push(Math.min(s - 1, Math.max(0, Math.round(((j + 0.5) * s) / q - 0.5))));
  return [...new Set(out)];
}

/** Sides between corners: side j runs from corner j to corner j+1; the last wraps round the end of the list. */
export function sidesOf(list: Tok[]): { corners: number[]; sides: number[][] } | null {
  const corners = list.map((t, i) => (t.corner ? i : -1)).filter((i) => i >= 0);
  if (!corners.length) return null;
  const sides: number[][] = [];
  for (let j = 0; j < corners.length; j++) {
    const a = corners[j], b = j + 1 < corners.length ? corners[j + 1] : corners[0] + list.length;
    const idx: number[] = [];
    for (let x = a + 1; x < b; x++) idx.push(x % list.length);
    sides.push(idx);
  }
  return { corners, sides };
}

/**
 * Build one cornered round: `corner` items into every corner entry, `sideFn` along every side.
 * Starts at the first corner by slip-stitch travel when nothing is worked before it (granny
 * style), else at the start of the list with a turning chain that does not count.
 */
export function buildPolyRound(prev: Tok[], P: ParamSet, corner0: MItem[], sideFn: SideFn, mainStitch: Plain, opts: { forceTch?: boolean; plainCorner?: (t: Tok) => MItem[]; walkTravel?: boolean } = {}): EngineRound | null {
  const sd = sidesOf(prev);
  if (!sd) return null;
  // a plain round (alternate-round corners): each corner entry is worked like the side
  const cornerFor = (i: number): MItem[] => (opts.plainCorner ? opts.plainCorner(prev[i]) : corner0);
  const corner = cornerFor(sd.corners[0]);
  const progs = sd.sides.map((ix) => sideFn(ix.map((i) => prev[i])));
  if (progs.some((p) => !p)) return null;
  const n = sd.corners.length;
  // the wrap side's entries before corner 0 (list start)
  const wrap = sd.sides[n - 1];
  const headLen = wrap.findIndex((i) => i < sd.corners[0]);
  const tailCount = headLen < 0 ? 0 : wrap.length - headLen; // entries at the list start
  const wrapProg = progs[n - 1]!;
  const startActs = headLen < 0 ? [] : wrapProg.acts.slice(headLen);
  // travel to the first corner and start there with a counting turning chain (the declared shape's
  // guided detector counts the turning chain in the corner group it starts)
  const first = corner[0] as { st?: Stitch; n?: number };
  const travel = !opts.forceTch && startActs.every((a) => !a.work && !a.tog) && prev[sd.corners[0]].kind === 'sp' && !!first.st;
  const R = new MotifRound(prev, P);
  let pendingSt = 0;
  let pendingSp: number[] = [];
  const workInto = (i: number, items: MItem[]) => {
    const t = prev[i];
    if (t.kind === 'st' && pendingSt) { for (let k = 0; k < pendingSt; k++) R.skip('st'); }
    // a space passed before working into a space is skipped in words ("next ch-1 sp" would find it)
    if (t.kind === 'sp') for (const len of pendingSp) R.skip({ sp: len });
    pendingSt = 0;
    pendingSp = [];
    R.into(t.kind === 'st' ? 'st' : { sp: t.len }, items);
  };
  const doActs = (ix: number[], acts: Act[]) => {
    for (let q = 0; q < ix.length; q++) {
      const a = acts[q];
      const t = prev[ix[q]];
      if (a.tog) {
        if (pendingSt) { for (let k = 0; k < pendingSt; k++) R.skip('st'); pendingSt = 0; }
        pendingSp = [];
        R.tog(mainStitch, a.tog);
        q += a.tog - 1;
      } else if (a.work) workInto(ix[q], a.work);
      else if (t.kind === 'st') { if (a.skip) { R.skip('st'); } else pendingSt++; }
      else pendingSp.push(t.len);
      if (a.after) for (const m of a.after) { if ('ch' in m) R.chain(m.ch); else if ('picot' in m) R.picot(m.picot); }
    }
  };
  const doCorner = (j: number, first: boolean) => {
    R.mark();
    R.beginCorner();
    if (first && travel) {
      const before = sd.corners[0];
      const cornerLen = (prev[before] as { len: number }).len;
      const head = prev.slice(0, before);
      if (opts.walkTravel) {
        // every entry up to the corner slip-stitched over in turn (see the retry below)
        for (const t of head) R.slst(t.kind === 'st' ? 'st' : { sp: t.len });
      } else {
        const lead = head.filter((t) => t.kind === 'st').length;
        if (lead >= 2) for (let k = 0; k < lead - 1; k++) R.slst('st');
      }
      R.slst({ sp: cornerLen });
      const f = corner[0] as { st: Stitch; n?: number };
      const rest = writeFirst(R, f, corner.slice(1));
      if (rest.length) R.same(rest);
    } else {
      workInto(sd.corners[j], cornerFor(sd.corners[j]));
    }
    R.endCorner();
    for (const m of progs[j]!.lead) { if ('ch' in m) R.chain(m.ch); else if ('picot' in m) R.picot(m.picot); }
  };
  if (!travel) {
    R.tch(mainStitch);
    if (tailCount) doActs(wrap.slice(headLen), startActs);
  }
  for (let j = 0; j < n; j++) {
    doCorner(j, j === 0);
    const ix = sd.sides[j];
    if (j < n - 1) doActs(ix, progs[j]!.acts);
    else doActs(headLen < 0 ? ix : ix.slice(0, headLen), headLen < 0 ? progs[j]!.acts : progs[j]!.acts.slice(0, headLen));
  }
  R.mark();
  // stitches passed at the very end of the round are skipped in words (else they read as unworked)
  for (let k = 0; k < pendingSt; k++) R.skip('st');
  // spaces passed at the very end of the round are skipped in words (else they read as unworked)
  for (const len of pendingSp) R.skip({ sp: len });
  // A space as long as the corner's before the first corner (a moss round's ch-1 sps before a ch-1
  // corner): "sl st in next ch-1 sp" lands in it and the round starts one space early. When that
  // leaves entries of the round below unworked at the end, the travel is redone over every entry up to
  // the corner. Only on the designer's second pass over a design that did not compile cleanly
  // (TRAVEL_RETRY.on, set by designMotif), so every design that compiled cleanly is written as before.
  if (TRAVEL_RETRY.on && travel && !opts.walkTravel && R.remaining('st') + R.remaining('sp') > 0) return buildPolyRound(prev, P, corner0, sideFn, mainStitch, { ...opts, walkTravel: true });
  R.join();
  return R.finish();
}

/**
 * A crab-stitch (reverse sc) round on a cornered list (notation 3.14): it walks the round below
 * backwards from the stitch next to the join, `ch 1, do not turn`, an rsc in every stitch, `fill`
 * rsc per chain, `corner` rsc into each corner entry. Node targets are given as indices of `prev`.
 */
export function buildCrabRound(prev: Tok[], P: ParamSet, corner: number, fill: number): EngineRound | null {
  if (!prev.length || !prev.some((t) => t.corner)) return null;
  const rev = prev.slice().reverse();
  const R = new MotifRound(rev, P);
  const rsc: Stitch = { t: 'rsc' };
  R.tch('sc');
  R.text('do not turn');
  for (const t of rev) {
    const q = t.kind === 'st' ? 1 : Math.max(1, Math.round(fill * t.len));
    if (t.corner) {
      R.mark();
      R.beginCorner();
      R.into(t.kind === 'st' ? 'st' : { sp: t.len }, [st(rsc, t.kind === 'st' ? corner : Math.max(corner, q))]);
      R.endCorner();
    } else R.into(t.kind === 'st' ? 'st' : { sp: t.len }, [st(rsc, q)]);
  }
  R.mark();
  R.join();
  const out = R.finish();
  for (const nd of out.nodes) if (nd.into >= 0) nd.into = prev.length - 1 - nd.into;
  return out;
}

function crabCandidates(ctx: Ctx, fixed: LayerParams): Cand[] {
  const out: Cand[] = [];
  const hasSp = ctx.prev.some((t) => t.kind === 'sp');
  for (const g of grid(LAYERS['edge-crab'].params, fixed)) {
    const corner = num(g.corner, 3), fill = num(g.fill, 1);
    if (!hasSp && fill !== 1 && !('fill' in fixed)) continue;
    const round = buildCrabRound(ctx.prev, ctx.P, corner, fill);
    if (!round) continue;
    out.push({ params: g, round, cost: 0.05 * Math.abs(corner - 3) + 0.05 * Math.abs(fill - 1), sideStitch: 'rsc' });
  }
  return out;
}

/**
 * The crab edge of a half / quarter motif (rows): a row of reverse sc (notation 3.14). It walks the
 * row below backwards without turning, which is the order a turned row walks it, so it is built like
 * a plain edge row (`buildRow`) in rsc: an rsc in every stitch, `fill` per chain, `corner` rsc in each
 * corner stitch, and a cut group at each end. Before, a crab edge had no row form and every half or
 * quarter of a crab-edged motif failed (partialMotif returned null).
 */
function crabRowCandidates(ctx: Ctx, fixed: LayerParams): Cand[] {
  const out: Cand[] = [];
  const hasSp = ctx.prev.some((t) => t.kind === 'sp' && !t.corner);
  const rsc: Stitch = { t: 'rsc' };
  for (const g of grid(LAYERS['edge-crab'].params, fixed)) {
    const corner = num(g.corner, 3), fill = num(g.fill, 1);
    if (!hasSp && fill !== 1 && !('fill' in fixed)) continue;
    let round: EngineRound | null = null;
    try { round = buildRow(ctx.prev, ctx.P, [st(rsc, corner)], solidSide(() => ({ st: rsc, n: 1 }), fill), 'sc'); } catch { round = null; }
    if (!round) continue;
    out.push({ params: g, round, cost: 0.05 * Math.abs(corner - 3) + 0.05 * Math.abs(fill - 1), sideStitch: 'rsc' });
  }
  return out;
}

/**
 * A turned round on a solid cornered list (notation: `turn` before the turning chain): the round is
 * worked back the other way, from the last stitch of the round below to its first, then joined. In
 * the back loop (`blo`) the free front loops make a ridge on both faces — the to-and-fro ridges of
 * Kerzman's square (1883); in both loops it is a firm plain round with the seam staggered. Only on
 * stitches (chain spaces only at the corners, worked over): a turned round over side spaces would
 * need its own fill rules.
 */
export function buildTurnedRound(prev: Tok[], P: ParamSet, h: Plain, corner: number, blo: boolean): EngineRound | null {
  // stitches, with chain spaces only at the corners (a solid round's (3 sc, ch 2, 3 sc) corners)
  if (!prev.length || !prev.some((t) => t.corner) || prev.some((t) => t.kind !== 'st' && !t.corner)) return null;
  const rev = prev.slice().reverse();
  const R = new MotifRound(rev, P);
  const s: Stitch = { t: h };
  const loop = blo ? { loop: 'blo' as const } : {};
  R.text('turn');
  R.tch(h);
  for (const t of rev) {
    if (t.corner) {
      R.mark();
      R.beginCorner();
      // a corner space is worked over (no loops to choose): the corner stitches go into it
      if (t.kind === 'sp') R.into({ sp: t.len }, [{ st: s, n: corner }]);
      else R.into('st', [{ st: s, n: corner, ...loop }]);
      R.endCorner();
    } else R.into('st', [{ st: s, n: 1, ...loop }]);
  }
  R.mark();
  R.join();
  const out = R.finish();
  for (const nd of out.nodes) if (nd.into >= 0) nd.into = prev.length - 1 - nd.into;
  return out;
}

function turnedCandidates(ctx: Ctx, fixed: LayerParams): Cand[] {
  const out: Cand[] = [];
  for (const g of grid(LAYERS.turned.params, fixed)) {
    const h = (g.st as Plain) ?? 'sc';
    if (!('st' in fixed) && !allowed(ctx, ['sc', 'hdc', 'dc']).includes(h as Height)) continue;
    const corner = Number(String(g.corner ?? 'k3').slice(1));
    const blo = g.loop !== 'both';
    let round: EngineRound | null = null;
    try {
      round = ctx.rows ? buildRow(ctx.prev, ctx.P, [st(P_(h), corner)], solidSide(() => ({ st: P_(h), n: 1, ...(blo ? { loop: 'blo' as const } : {}) }), 1), h)
        : buildTurnedRound(ctx.prev, ctx.P, h, corner, blo);
    } catch { round = null; }
    if (!round) continue;
    out.push({ params: g, round, cost: 0.12 + 0.02 * corner + (blo ? 0 : 0.05) + (h === 'sc' ? 0 : 0.05), sideStitch: h });
  }
  return out;
}

/** Stitches a corner group adds to each side next to it: (a st, ch c, a st) → a; k sts in a stitch → (k − 1)/2; (cl, ch c, cl) → 1. */
/**
 * Bridged corners (catalogue #25): circle to square in one round. The round below has chain spaces
 * with its corners on spaces, at least two spaces between corners, and the list's second space a
 * corner (wheel-start puts them so). Every space along a side gets a group (`a` next to a corner,
 * `b` in the middle); each corner space is skipped and bridged by a ch-`bar`, which is the next
 * round's corner. A corner group is the group before the bar, the bar and the group after, so the
 * round starts in the first space (the group before the first bar) and ends with the last side.
 */
export function buildBridgeRound(prev: Tok[], P: ParamSet, h: Plain, a: number, b: number, bar: number): EngineRound | null {
  const sps = prev.map((t, i) => (t.kind === 'sp' ? i : -1)).filter((i) => i >= 0);
  if (sps.length < 6 || prev[sps[0]].corner || !prev[sps[1]].corner) return null;
  if (prev.some((t) => t.corner && t.kind !== 'sp')) return null;
  const corners = sps.filter((i) => prev[i].corner);
  // spaces between corners (cyclic): at least two on every side
  const ci = corners.map((i) => sps.indexOf(i));
  for (let j = 0; j < ci.length; j++) { const gap = ((j + 1 < ci.length ? ci[j + 1] : ci[0] + sps.length) - ci[j]) - 1; if (gap < 2) return null; }
  const R = new MotifRound(prev, P);
  const len = (i: number) => (prev[i] as { len: number }).len;
  // where each space sits: next to a corner (a) or mid-side (b)
  const near = (k: number) => prev[sps[(k + 1) % sps.length]].corner || prev[sps[(k - 1 + sps.length) % sps.length]].corner;
  R.mark();
  R.beginCorner();
  R.slst({ sp: len(sps[0]) });
  R.tchCounts(h);
  if (a > 1) R.same([st(P_(h), a - 1)]);
  R.chain(bar);
  R.skip({ sp: len(sps[1]) });
  R.into({ sp: len(sps[2]) }, [st(P_(h), a)]);
  R.endCorner();
  for (let k = 3; k < sps.length; k++) {
    if (prev[sps[k]].corner) continue;
    if (k + 1 < sps.length && prev[sps[k + 1]].corner) {
      // the group before a bar, the bar, the group after: one corner
      R.mark();
      R.beginCorner();
      R.into({ sp: len(sps[k]) }, [st(P_(h), a)]);
      R.chain(bar);
      R.skip({ sp: len(sps[k + 1]) });
      R.into({ sp: len(sps[k + 2]) }, [st(P_(h), a)]);
      R.endCorner();
      k += 2;
      continue;
    }
    R.into({ sp: len(sps[k]) }, [st(P_(h), near(k) ? a : b)]);
  }
  R.mark();
  R.join();
  return R.finish();
}

function bridgeCandidates(ctx: Ctx, fixed: LayerParams): Cand[] {
  if (ctx.rows) return [];
  const out: Cand[] = [];
  for (const g of grid(LAYERS.bridge.params, fixed)) {
    const h = (g.st as Plain) ?? 'dc';
    if (!('st' in fixed) && !allowed(ctx, ['hdc', 'dc', 'tr']).includes(h as Height)) continue;
    const a = num(g.a, 5), b = num(g.b, 4), bar = num(g.bar, 8);
    let round: EngineRound | null = null;
    try { round = buildBridgeRound(ctx.prev, ctx.P, h, a, b, bar); } catch { round = null; }
    if (!round) continue;
    out.push({ params: g, round, cost: 0.03 * Math.abs(a - b - 1) + 0.02 * Math.abs(b - 4) + 0.02 * Math.abs(bar - 8) + (h === 'dc' ? 0 : 0.08), sideStitch: h });
  }
  return out;
}

export function cornerShare(corner: MItem[]): number {
  if (corner.length === 1 && 'st' in corner[0]) return Math.max(1, ((corner[0].n ?? 1) - 1) / 2);
  // a picot scallop in the corner space, (sc, picot, …, sc) with no chain: the stitches either side of
  // its middle stitch belong to the sides
  if (corner.some((m) => 'picot' in m) && !corner.some((m) => 'ch' in m)) {
    const total = corner.reduce((t, m) => t + ('st' in m ? m.n ?? 1 : 0), 0);
    return Math.max(1, Math.floor((total - 1) / 2));
  }
  const f = corner[0];
  return 'st' in f ? f.n ?? 1 : 1;
}

/**
 * One row of a half / quarter motif (worked flat, back along the previous row). The row runs
 * from one cut edge to the other: at each end a cut group — the corner's share of the side plus
 * one stitch, worked into the outermost stitch (the turning chain counts as the first) — and in
 * between the sides and the motif's corners, as in the whole motif. Every full side so gains
 * exactly what a side of the whole motif gains per round.
 */
export function buildRow(prevRow: Tok[], P: ParamSet, corner: MItem[], sideFn: SideFn, mainStitch: Plain, opts: { plainCorner?: (t: Tok) => MItem[] } = {}): EngineRound | null {
  const rev = prevRow.slice().reverse();
  if (rev.length < 2 || rev[0].kind !== 'st' || rev[rev.length - 1].kind !== 'st') return null;
  // a plain row (alternate-round corners) adds nothing at its corners, so nothing at the cut either
  const a = opts.plainCorner ? 0 : cornerShare(corner);
  // an even number of stitches in one corner stitch (a fringe edge's 2 sc) splits unevenly: the edge
  // count gives the side before the corner one stitch fewer, so the cut group that starts the row
  // (it stands where the side before a corner would end) has one stitch fewer than the one that ends it
  const one = corner.length === 1 && 'st' in corner[0] ? (corner[0].n ?? 1) : 0;
  const aStart = !opts.plainCorner && one > 1 && one % 2 === 0 ? (one - 2) / 2 : a;
  const cs = corner.find((m) => 'st' in m) as { st: Stitch } | undefined;
  const cutSt: Stitch = cs && (cs.st.t === 'sc' || cs.st.t === 'hdc' || cs.st.t === 'dc' || cs.st.t === 'tr' || cs.st.t === 'rsc') ? cs.st : { t: mainStitch };
  const tall = cutSt.t === 'hdc' || cutSt.t === 'dc' || cutSt.t === 'tr' ? cutSt.t : undefined;
  const inner = rev.slice(1, -1);
  const corners = inner.map((t, i) => (t.corner ? i : -1)).filter((i) => i >= 0);
  const bounds = [-1, ...corners, inner.length];
  const sides: number[][] = [];
  for (let j = 0; j + 1 < bounds.length; j++) { const idx: number[] = []; for (let x = bounds[j] + 1; x < bounds[j + 1]; x++) idx.push(x); sides.push(idx); }
  const progs = sides.map((ix) => sideFn(ix.map((i) => inner[i])));
  if (progs.some((p) => !p)) return null;
  const R = new MotifRound(rev, P);
  // a lacy corner (st, ch a, st, ch b, st, ch a, st): its half has a loop, so the cut group is that
  // half and the edge stitch — (2 st, ch a, st) at the start, (st, ch a, 2 st) at the end — and every
  // full side gains what a side of the whole motif gains (generator 3; other corners as before)
  const lacyHalf = !opts.plainCorner && corner.length === 7 && 'ch' in corner[1] && 'ch' in corner[3] ? (corner[1] as { ch: number }).ch : 0;
  // cut group at the start: the turning chain counts as the outermost stitch
  if (lacyHalf) {
    if (tall) { R.tchCounts(tall); R.same([st(cutSt), { ch: lacyHalf }, st(cutSt)]); }
    else { R.text('ch 1'); R.into('st', [st(cutSt, 2), { ch: lacyHalf }, st(cutSt)]); }
  } else if (tall) { R.tchCounts(tall); if (aStart > 0) R.same([st(cutSt, aStart)]); }
  else { R.text('ch 1'); R.into('st', [st(cutSt, aStart + 1)]); }
  for (const m of progs[0]!.lead) { if ('ch' in m) R.chain(m.ch); else if ('picot' in m) R.picot(m.picot); }
  let pendingSt = 0;
  let pendingSp: number[] = [];
  const workInto = (t: Tok, items: MItem[]) => {
    if (t.kind === 'st' && pendingSt) for (let k = 0; k < pendingSt; k++) R.skip('st');
    if (t.kind === 'sp') for (const len of pendingSp) R.skip({ sp: len });
    pendingSt = 0; pendingSp = [];
    R.into(t.kind === 'st' ? 'st' : { sp: t.len }, items);
  };
  sides.forEach((ix, j) => {
    if (j > 0) {
      R.mark();
      R.beginCorner();
      workInto(inner[corners[j - 1]], opts.plainCorner ? opts.plainCorner(inner[corners[j - 1]]) : corner);
      R.endCorner();
      for (const m of progs[j]!.lead) { if ('ch' in m) R.chain(m.ch); else if ('picot' in m) R.picot(m.picot); }
    }
    const acts = progs[j]!.acts;
    for (let q = 0; q < ix.length; q++) {
      const act = acts[q];
      const t = inner[ix[q]];
      if (act.tog) { if (pendingSt) { for (let k = 0; k < pendingSt; k++) R.skip('st'); pendingSt = 0; } pendingSp = []; R.tog(mainStitch, act.tog); q += act.tog - 1; }
      else if (act.work) workInto(t, act.work);
      else if (t.kind === 'st') { if (act.skip) R.skip('st'); else pendingSt++; }
      else pendingSp.push(t.len);
      if (act.after) for (const m of act.after) { if ('ch' in m) R.chain(m.ch); else if ('picot' in m) R.picot(m.picot); }
    }
  });
  R.mark();
  // cut group at the end, into the outermost stitch of the row below (its turning chain)
  workInto(rev[rev.length - 1], lacyHalf ? [st(cutSt), { ch: lacyHalf }, st(cutSt, 2)] : [st(cutSt, a + 1)]);
  const out = R.finish();
  return out;
}

/** The first stitch of a round worked at the start with a turning chain; returns the items still to work in the same place. */
function writeFirst(R: MotifRound, f: { st: Stitch; n?: number }, rest: MItem[]): MItem[] {
  const s = f.st;
  const n = f.n ?? 1;
  const more: MItem[] = n > 1 ? [{ st: s, n: n - 1 }, ...rest] : rest;
  if (s.t === 'dc' || s.t === 'tr' || s.t === 'dtr' || s.t === 'hdc') {
    // a chain right after the turning chain is written with it ("ch 4 (counts as dc, ch 1)"), the
    // usual form; "ch 3 (counts as dc), ch 1" compiles to the same graph (notation.md 3.4)
    if (n === 1 && more[0] && 'ch' in more[0]) {
      R.tchCounts(s.t, more[0].ch);
      return more.slice(1);
    }
    R.tchCounts(s.t);
    return more;
  }
  if (s.t === 'cl') {
    R.text(`ch ${s.base === 'tr' ? 3 : 2}`);
    // a beginning cluster: one leg fewer, the chain stands in for it; a 2-leg cluster is worked
    // whole after the chain (a "1-dc cl" is no cluster: G_CLUSTER)
    R.same([{ st: s.legs - 1 >= 2 ? { ...s, legs: s.legs - 1 } : s }]);
    return more;
  }
  R.text(`ch ${s.t === 'sc' ? 1 : s.t === 'puff' ? 2 : 3}`);
  return [{ st: s, n }, ...rest];
}

/* ---------------- side programs */

const spacesIn = (side: Tok[]) => side.map((t, i) => (t.kind === 'sp' ? i : -1)).filter((i) => i >= 0);
const stitchesIn = (side: Tok[]) => side.map((t, i) => (t.kind === 'st' ? i : -1)).filter((i) => i >= 0);

/** Solid: one stitch per stitch, `fill` × chains into each space; `adj` extra (+) / fewer (−) stitches per side. */
function solidSide(stitchOf: (k: number) => MItem, fill: number, adj = 0): SideFn {
  return (side) => {
    const acts: Act[] = side.map((t) => (t.kind === 'st' ? { work: [stitchOf(0)] } : { work: undefined }));
    let k = 0;
    side.forEach((t, i) => {
      if (t.kind === 'st') acts[i] = { work: [stitchOf(k++)] };
      else {
        const q = Math.round(fill * t.len);
        const { loop: _l, ...plain } = stitchOf(k) as { st: Stitch; loop?: string };
        acts[i] = q > 0 ? { work: [{ ...plain, n: q }] } : {};
        k += q;
      }
    });
    if (adj) {
      const sts = stitchesIn(side);
      if (adj > 0) {
        for (const p of spreadPositions(sts.length, adj)) {
          const a = acts[sts[p]];
          const w = a.work?.[0] as { st: Stitch; n?: number } | undefined;
          if (w) acts[sts[p]] = { work: [{ ...w, n: (w.n ?? 1) + 1 }] };
        }
      } else {
        const need = -adj;
        if (sts.length < 2 * need + 2) return null;
        // decreases: pairs of neighbouring stitches worked together, spread evenly
        const pos = spreadPositions(sts.length - 1, need);
        for (const p of pos) {
          const i = sts[p], j = sts[p + 1];
          if (j !== i + 1) return null;
          acts[i] = { tog: 2 };
        }
      }
    }
    return { lead: [], acts };
  };
}

/** Anchored: groups into every space (or every `every`-th stitch on solid sides), chains between. */
function anchoredSide(group: (j: number, q: number) => MItem[], between: number, every: number, lead = between, opts: { stitchesToo?: boolean; fewer?: number; spaceStride?: number } = {}): SideFn {
  return (side) => {
    let sps = spacesIn(side);
    const stride = opts.spaceStride ?? 1;
    if (stride > 1 && sps.length) sps = spreadPositions(sps.length, Math.max(1, Math.round(sps.length / stride))).map((p) => sps[p]);
    const acts: Act[] = side.map(() => ({}));
    let anchors: number[];
    if (opts.stitchesToo) anchors = stitchesIn(side);
    else if (sps.length) anchors = sps;
    else {
      const sts = stitchesIn(side);
      if (!sts.length) return { lead: lead ? [{ ch: lead }] : [], acts };
      const q = Math.max(0, Math.round(sts.length / every) - (opts.fewer ?? 0));
      if (!q) return { lead: lead ? [{ ch: lead }] : [], acts };
      anchors = spreadPositions(sts.length, q).map((p) => sts[p]);
      // stitches between anchors are skipped explicitly
      for (const i of sts) if (!anchors.includes(i)) acts[i] = { skip: true };
    }
    anchors.forEach((i, j) => { acts[i] = { work: group(j, anchors.length), after: between ? [{ ch: between }] : undefined }; });
    return { lead: lead ? [{ ch: lead }] : [], acts };
  };
}

/* ---------------- polygon candidates */

type PolyItem = { params: LayerParams; corner: MItem[] | null; side: SideFn; main: Plain; cost: number; sideStitch?: string; plainCorner?: (t: Tok) => MItem[] };

function polyCands(ctx: Ctx, items: PolyItem[]): Cand[] {
  const out: Cand[] = [];
  for (const it of items) {
    if (!it.corner) continue;
    let round: EngineRound | null = null;
    try {
      round = ctx.rows ? buildRow(ctx.prev, ctx.P, it.corner, it.side, it.main, it.plainCorner ? { plainCorner: it.plainCorner } : {})
        : buildPolyRound(ctx.prev, ctx.P, it.corner, it.side, it.main, it.plainCorner ? { plainCorner: it.plainCorner } : {});
    } catch { round = null; }
    if (!round) continue;
    out.push({ params: it.params, round, cost: it.cost, sideStitch: it.sideStitch ?? it.main, ...(it.plainCorner ? { plainRound: true } : {}) });
  }
  return out;
}

/**
 * Plain-round versions of a layer's candidates (alternate-round corners, octagons): the corner entry
 * worked like a side entry. One per distinct side program (the corner parameter does not matter).
 */
function plainItems(kind: LayerKind, ctx: Ctx, items: PolyItem[], fixed: LayerParams = {}): PolyItem[] {
  // (a generator-2 granny's split corner keeps its corner space, so it may follow the first round too)
  if (!(LAYERS[kind].alternate || plainV2(ctx, kind)) || ctx.n !== 8 || (ctx.firstPoly && !grannyV2(ctx, kind))) return [];
  const out: PolyItem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    const { corner: _c, ...rest } = it.params;
    const key = JSON.stringify(grannyV2(ctx, kind) ? it.params : rest);
    if (seen.has(key) || !it.corner) continue;
    seen.add(key);
    if (grannyV2(ctx, kind)) {
      out.push(...splitPlainItems(it, rest, fixed));
      continue;
    }
    const pc = plainCornerOf(kind, it);
    if (!pc) continue;
    out.push({ ...it, params: { ...rest, corners: 'plain' }, plainCorner: pc, cost: it.cost - cornerCostOf(it.params) + 0.15 });
  }
  return out;
}

/**
 * Generator 2: on an octagon, rounds of these kinds may be plain rounds too (no corner increase,
 * the corner worked like the side). Their smallest corner group is still too big where the round
 * before increased (shell and fringe edges, popcorn, cluster and puff rows after a corner round:
 * random octagons 6, 9, 14 and 28 ruffled there).
 */
const PLAIN_V2 = new Set<LayerKind>(['edge-shell', 'edge-fringe', 'popcorn-row', 'cluster-row', 'puff-row']);
export const plainV2 = (ctx: Ctx, kind: LayerKind) => (ctx.gen ?? 1) >= 2 && ctx.n === 8 && !ctx.rows && PLAIN_V2.has(kind);

/** Generator 2 (MotifSpec.gen): an octagon's granny rounds worked like a real granny (issue M10). */
export const grannyV2 = (ctx: Ctx, kind: LayerKind) => (ctx.gen ?? 1) >= 2 && ctx.n === 8 && !ctx.rows && (kind === 'granny' || kind === 'edge-granny');

/**
 * Plain rounds of a generator-2 granny octagon: the corner stays a space. A plain round adds no group
 * at the corner; its corner group is one group split round the corner chain — `(dc, ch 2, dc)` for
 * 2-dc groups, `(dc, ch 2, dc)` or `(2 dc, ch 2, 2 dc)` for 3-dc groups — so the next corner round
 * finds its corner space and every group goes into a space. (The generator-1 plain round put one
 * group in the corner space and the next corner round worked its corner into that group's middle
 * stitch.) A corner on a stitch (a solid or lace round below) gets the same V into the stitch, so
 * the corner is a space again from here on.
 */
function splitPlainItems(it: PolyItem, rest: LayerParams, fixed: LayerParams): PolyItem[] {
  const size = num(it.params.size, 3);
  const c = num(it.params.corner, 2);
  const h = it.main;
  const halves = 'half' in fixed ? [num(fixed.half, 1)] : Array.from({ length: Math.max(1, Math.ceil(size / 2)) }, (_, k) => k + 1);
  return halves.map((a) => ({
    ...it,
    params: { ...rest, corner: c, half: a, corners: 'split' },
    plainCorner: () => [st(P_(h), a), { ch: c }, st(P_(h), a)],
    cost: it.cost - cornerCostOf(it.params) + 0.15 + 0.04 * Math.abs(2 * a - size),
  }));
}

const cornerCostOf = (p: LayerParams) => (p.corner !== undefined && /^(k\d|cl-|pc-|\d+-\d+)/.test(String(p.corner)) ? cornerCost(String(p.corner)) : 0);

/** What a plain round works into a corner entry: what the side works into an entry like it. */
function plainCornerOf(kind: LayerKind, it: PolyItem): ((t: Tok) => MItem[]) | null {
  // the side program on a one-entry side gives the side's own work for that kind of entry
  return (t: Tok) => {
    const prog = it.side([t]);
    const w = prog?.acts[0]?.work;
    if (w && w.length) return w;
    // a stitch the side would skip (anchored sides on solid entries): one plain stitch in it
    return [st(P_(it.main))];
  };
}

const cornerCost = (v: string) => {
  if (v.startsWith('lp-')) return 0.12;
  if (v.startsWith('k')) return 0.1 + 0.02 * Number(v.slice(1));
  if (v.startsWith('cl-')) return Math.abs(Number(v.slice(3)) - 3) * 0.05;
  if (v.startsWith('pc-')) return Math.abs(Number(v.slice(3)) - 2) * 0.05;
  const [a, c] = v.split('-').map(Number);
  return 0.04 * Math.abs(c - 2) + 0.02 * (a - 1);
};

/** Corner group values valid for a side program that has groups of `sideGroup` stitches in one place. */
const cornerOk = (v: string, sideGroup: number) => !(v.startsWith('k') && Number(v.slice(1)) <= sideGroup);

export function polygonCandidates(kind: LayerKind, ctx: Ctx, fixed: LayerParams): Cand[] {
  if (kind === 'edge-crab') return ctx.rows ? crabRowCandidates(ctx, fixed) : crabCandidates(ctx, fixed);
  if (kind === 'turned') return turnedCandidates(ctx, fixed);
  if (kind === 'bridge') return bridgeCandidates(ctx, fixed);
  const info = LAYERS[kind];
  const items: PolyItem[] = [];
  const hasSp = ctx.prev.some((t) => t.kind === 'sp' && !t.corner);
  for (const g of grid(info.params.filter((d) => d.key !== 'corners'), fixed)) {
    switch (kind) {
      case 'solid': case 'ridge': case 'edge': {
        const h = (g.st as Plain) ?? 'dc';
        if (!('st' in fixed) && !allowed(ctx, kind === 'edge' ? ['sc', 'hdc', 'dc'] : ['sc', 'hdc', 'dc', 'tr']).includes(h as Height)) continue;
        const fill = num(g.fill, 1);
        if (!hasSp && fill !== 1 && !('fill' in fixed)) continue;
        const adj = num(g.adj, 0);
        if (adj > 0 && !('adj' in fixed)) continue; // extra stitches only on request (edge targets)
        const loop = kind === 'ridge' ? 'blo' as const : undefined;
        const corner = cornerItems(String(g.corner), P_(h));
        if (!cornerOk(String(g.corner), Math.max(1, Math.ceil(fill * 3)))) continue;
        items.push({
          params: g, corner, main: h, side: solidSide(() => ({ st: P_(h), n: 1, ...(loop ? { loop } : {}) }), fill, adj),
          cost: cornerCost(String(g.corner)) + (hasSp ? 0.05 * Math.abs(fill - 1) : 0) + (kind === 'edge' && String(g.corner).startsWith('k') ? 0.3 : 0) + (h === 'tr' ? 0.1 : 0),
        });
        break;
      }
      case 'crunch': {
        const tall = (g.tall as Plain) ?? 'hdc';
        const fill = num(g.fill, 1);
        if (!hasSp && fill !== 1 && !('fill' in fixed)) continue;
        items.push({ params: g, corner: cornerItems(String(g.corner), P_(tall)), main: tall, side: solidSide((k) => ({ st: P_(k % 2 ? tall : 'sc') }), fill, num(g.adj, 0)), cost: cornerCost(String(g.corner)) });
        break;
      }
      case 'granny': case 'edge-granny': case 'shape-granny': {
        const h = (g.st as Plain) ?? 'dc';
        if (!('st' in fixed) && !allowed(ctx, ['hdc', 'dc', 'tr']).includes(h as Height)) continue;
        const size = num(g.size, 3);
        const between = num(g.between, 1);
        const per = num(g.per, 1);
        if (per > 1 && !hasSp && !('per' in fixed)) continue;
        // generator 2, octagon granny (M10): chains between the groups, so the next round's groups go
        // into spaces, and no space skipped (a granny works a group into every space) — a cost, not a
        // rule, so a round that lies flat only without them still has a way
        const v2 = grannyV2(ctx, kind) ? (between < 1 && kind === 'granny' && !('between' in fixed) ? 2 : 0) + (per > 1 && !('per' in fixed) ? 2 : 0) : 0;
        const cv = kind === 'shape-granny' ? String(g.corner) : `${size}-${num(g.corner, 2)}`;
        items.push({
          params: g, corner: cornerItems(cv, P_(h)), main: h,
          side: anchoredSide(() => [st(P_(h), size)], between, size, between, { fewer: 1, spaceStride: per }),
          cost: cornerCost(cv) + 0.08 * Math.abs(size - 3) + 0.05 * Math.abs(between - 1) + (h !== 'dc' ? 0.1 : 0) + v2,
        });
        break;
      }
      case 'moss': {
        const ch = num(g.ch, 1);
        items.push({ params: g, corner: cornerItems(String(g.corner), P_('sc')), main: 'sc', side: anchoredSide(() => [st(P_('sc'))], ch, 2), cost: cornerCost(String(g.corner)) });
        break;
      }
      case 'mesh': {
        const h = (g.st as Plain) ?? 'dc';
        const ch = num(g.ch, 1);
        items.push({ params: g, corner: cornerItems(String(g.corner), P_(h)), main: h, side: anchoredSide(() => [st(P_(h))], ch, ch + 1), cost: cornerCost(String(g.corner)) + 0.05 * (ch - 1) });
        break;
      }
      case 'vstitch': {
        const gap = num(g.gap, 1);
        items.push({ params: g, corner: cornerItems(String(g.corner), P_('dc')), main: 'dc', side: anchoredSide(() => [st(P_('dc')), { ch: gap }, st(P_('dc'))], 0, num(g.every, 2), 0, { spaceStride: num(g.every, 2) - 1 }), cost: cornerCost(String(g.corner)) });
        break;
      }
      case 'shells': case 'edge-shell': {
        const size = num(g.size, 5);
        const cv = String(g.corner);
        items.push({
          params: g, corner: cornerItems(cv, P_('dc')), main: 'dc',
          side: anchoredSide((j) => (j % 2 === 0 ? [st(P_('sc'))] : [st(P_('dc'), size)]), 0, Math.ceil(size / 2)),
          cost: cornerCost(cv) + 0.03 * Math.abs(size - 5),
        });
        break;
      }
      case 'cluster-row': case 'puff-row': {
        const ch = num(g.ch, 1);
        const s: Stitch = kind === 'puff-row' ? { t: 'puff' } : { t: 'cl', base: 'dc', legs: 3 };
        const cv = String(g.corner);
        items.push({ params: g, corner: cornerItems(cv, P_('dc')), main: 'dc', side: anchoredSide(() => [st(s)], ch, 2), cost: cornerCost(cv) + 0.05 * (ch - 1) });
        break;
      }
      case 'bobble-row': {
        const every = num(g.every, 3);
        const cv = String(g.corner);
        const side: SideFn = (sd) => {
          const base = solidSide(() => ({ st: P_('sc') }), 1)(sd);
          if (!base) return null;
          const sts = stitchesIn(sd);
          const q = Math.floor(sts.length / every);
          if (q < 1) return base;
          for (const p of spreadPositions(sts.length, q)) base.acts[sts[p]] = { work: [st({ t: 'cl', base: 'dc', legs: 5 })] };
          return base;
        };
        items.push({ params: g, corner: cornerItems(cv, P_('sc')), main: 'sc', side, cost: cornerCost(cv) + 0.03 * Math.abs(every - 3) });
        break;
      }
      case 'lace': {
        if (!lacyOk(ctx, g.corner)) continue;
        const ch = num(g.ch, 3);
        const cv = String(g.corner);
        items.push({ params: g, corner: cornerItems(cv, P_('sc')), main: 'sc', side: anchoredSide(() => [st(P_('sc'))], ch, 3), cost: cornerCost(cv) + 0.04 * Math.abs(ch - 4) });
        break;
      }
      case 'edge-picot': {
        const every = num(g.every, 3);
        const cv = String(g.corner);
        const side: SideFn = (sd) => {
          const base = solidSide(() => ({ st: P_('sc') }), 1)(sd);
          if (!base) return null;
          const worked = base.acts.map((a, i) => (a.work ? i : -1)).filter((i) => i >= 0);
          const q = Math.floor(worked.length / every);
          for (const p of spreadPositions(worked.length, q)) base.acts[worked[p]] = { ...base.acts[worked[p]], after: [{ picot: 3 }] };
          return base;
        };
        items.push({ params: g, corner: cornerItems(cv, P_('sc')), main: 'sc', side, cost: cornerCost(cv) + 0.03 * Math.abs(every - 3) });
        break;
      }
      case 'shape-graded': {
        const cs = (g.cst as Plain) ?? 'tr';
        const mid = (g.mid as Plain) ?? 'sc';
        const fill = num(g.fill, 1);
        const cv = String(g.corner);
        const order: Plain[] = ['sc', 'hdc', 'dc', 'tr', 'dtr'];
        const lo = order.indexOf(mid), hi = order.indexOf(cs);
        if (hi < lo) continue;
        const side: SideFn = (sd) => {
          // heights graded from the corners (tall) to the middle (short): the tops lie on a straight side
          const w = sd.map((t) => (t.kind === 'st' ? 1 : t.len * 0.7));
          const total = w.reduce((a, b) => a + b, 0) || 1;
          let acc = 0;
          const acts: Act[] = [];
          sd.forEach((t, i) => {
            const pos = (acc + w[i] / 2) / total; // 0..1 along the side
            acc += w[i];
            const dist = Math.abs(pos - 0.5) * 2; // 0 middle … 1 corner
            const idx = Math.min(hi, lo + Math.floor(dist * (hi - lo + 1)));
            const s = order[Math.max(lo, idx)];
            const q = t.kind === 'st' ? 1 : Math.max(1, Math.round(fill * t.len));
            acts.push({ work: [st(P_(s), q)] });
          });
          if (fill !== 1) {
            // fill > 1 on solid sides: extra stitches spread along the side
            const sts = stitchesIn(sd);
            const extra = Math.round((fill - 1) * sts.length);
            for (const p of spreadPositions(sts.length, extra)) {
              const a = acts[sts[p]].work![0] as { st: Stitch; n?: number };
              acts[sts[p]] = { work: [{ ...a, n: (a.n ?? 1) + 1 }] };
            }
          }
          return { lead: [], acts };
        };
        items.push({ params: g, corner: cornerItems(cv, P_(cs)), main: 'dc', side, cost: cornerCost(cv) + 0.05 * Math.abs(fill - 1) + (cs === 'dtr' ? 0.1 : 0) });
        break;
      }
      case 'shape-pins': case 'shape-clusters': {
        const h = (g.st as Plain) ?? 'dc';
        const fill = num(g.fill, 1);
        const cv = String(g.corner);
        const cs = kind === 'shape-pins' ? ((g.cst as Plain) ?? 'tr') : 'dc';
        const side: SideFn = (sd) => {
          const base = solidSide(() => ({ st: P_(h) }), Math.max(1, fill))(sd);
          if (!base) return null;
          if (fill !== 1) {
            const sts = stitchesIn(sd);
            const extra = Math.round((fill - 1) * sts.length);
            for (const p of spreadPositions(sts.length, extra)) base.acts[sts[p]] = { work: [st(P_(h), 2)] };
          }
          return base;
        };
        items.push({ params: g, corner: cornerItems(cv, P_(cs)), main: h, side, cost: cornerCost(cv) + 0.05 * Math.abs(fill - 1) });
        break;
      }
      case 'mesh-border': {
        if (!lacyOk(ctx, g.corner)) continue;
        const h = (g.st as Plain) ?? 'dc';
        const ch = num(g.ch, 2);
        const cv = String(g.corner);
        items.push({ params: g, corner: cornerItems(cv, P_(h)), main: h, side: anchoredSide(() => [st(P_(h))], ch, ch + 1), cost: cornerCost(cv) + 0.05 * Math.abs(ch - 2) + (h === 'tr' ? 0.1 : 0) });
        break;
      }
      case 'popcorn-row': {
        const ch = num(g.ch, 1);
        const pc: Stitch = { t: 'pc', legs: 5 };
        const cv = String(g.corner);
        items.push({ params: g, corner: cornerItems(cv, P_('dc')), main: 'dc', side: anchoredSide(() => [st(pc)], ch, 2), cost: cornerCost(cv) + 0.05 * (ch - 1) });
        break;
      }
      case 'edge-fringe': {
        // sc in every stitch, a chain loop after every `every`-th; the corners are (sc, ch L, sc)
        const L = num(g.ch, 5), every = num(g.every, 2), fill = num(g.fill, 1), picotLoop = g.loop === 'picot';
        if (!hasSp && fill !== 1 && !('fill' in fixed)) continue;
        const side: SideFn = (sd) => {
          const base = solidSide(() => ({ st: P_('sc') }), fill)(sd);
          if (!base) return null;
          const worked = base.acts.map((a, i) => (a.work ? i : -1)).filter((i) => i >= 0);
          const q = Math.floor(worked.length / every);
          for (const p of spreadPositions(worked.length, q)) base.acts[worked[p]] = { ...base.acts[worked[p]], after: [picotLoop ? { picot: L } : { ch: L }] };
          return base;
        };
        // corners: (sc, ch L, sc) — a loop at the point — or 3 or 2 sc. (One sc in the corner was tried: a
        // corner of one stitch has no clear share of either side, and half motifs missed the edge count.)
        const cv = String(g.corner ?? 'loop');
        // a picot at the corner is no corner space: the edge (and a half motif's cut edges) would count
        // the corner group differently from the sides, so picot loops take a stitch corner
        if (picotLoop && cv === 'loop') continue;
        const corner: MItem[] = cv === 'k3' ? [st(P_('sc'), 3)] : cv === 'k2' ? [st(P_('sc'), 2)] : [st(P_('sc')), { ch: L }, st(P_('sc'))];
        items.push({ params: g, corner, main: 'sc', side, cost: 0.03 * Math.abs(L - 5) + 0.03 * Math.abs(every - 2) + (cv === 'loop' ? 0 : cv === 'k3' ? 0.05 : 0.08) + 0.05 * Math.abs(fill - 1) });
        break;
      }
      case 'edge-scallop': {
        // a scallop over every space: (f sc, picot) x p, f sc; on stitches nothing to scallop
        if (!hasSp) continue;
        const p = num(g.picots, 2), f = num(g.fill, 2);
        const group = (extra: number): MItem[] => {
          const out: MItem[] = [st(P_('sc'), f)];
          for (let k = 0; k < p + extra; k++) out.push({ picot: 3 }, st(P_('sc'), f));
          return out;
        };
        const side: SideFn = (sd) => {
          const acts: Act[] = sd.map((t) => (t.kind === 'sp' ? { work: group(0) } : {}));
          return { lead: [], acts };
        };
        // the scallop's length against the loops it covers: about one sc per chain, a little more
        const lens = ctx.prev.filter((t) => t.kind === 'sp' && !t.corner).map((t) => (t as { len: number }).len);
        const L = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 3;
        const scs = f * (p + 1);
        if (!('fill' in fixed) && !('picots' in fixed) && (scs < L || scs > 2 * L + 2)) continue;
        // a corner space gets a scallop with one picot more; a corner stitch (an octagon's plain
        // round) gets (sc, picot, sc). A quarter's rows have no corner inside (one full side): the
        // corner group still sets the cut groups at the row ends, as the whole motif's corner space would
        const cornerTok = ctx.prev.find((t) => t.corner);
        if (!cornerTok && !ctx.rows) continue;
        const corner: MItem[] = !cornerTok || cornerTok.kind === 'sp' ? group(1) : [st(P_('sc')), { picot: 3 }, st(P_('sc'))];
        items.push({ params: g, corner, main: 'sc', side, cost: 0.05 * Math.abs(scs - 1.3 * L) + 0.03 * Math.abs(p - 2), sideStitch: 'sc' });
        break;
      }
      case 'block-bar': {
        // blocks of `block` sts worked one in each stitch, a ch-c bar over `skip` skipped stitches
        // between blocks, spread evenly along the side (a stitch round below)
        if (hasSp) continue;
        const h = (g.st as Plain) ?? 'tr';
        const block = num(g.block, 4), ch = num(g.ch, 3), skip = num(g.skip, 2);
        const cv = String(g.corner);
        const side: SideFn = (sd) => {
          const sts = stitchesIn(sd);
          const q = Math.floor((sts.length + skip) / (block + skip)) - 1;
          const acts: Act[] = sd.map((t) => (t.kind === 'st' ? { work: [st(P_(h))] } : {}));
          if (q < 1) return { lead: [], acts };
          // q bars, each over `skip` stitches, centred in q equal stretches of the side
          const used = new Set<number>();
          for (const p of spreadPositions(sts.length - skip + 1, q)) {
            if (p < 1 || [...Array(skip + 1).keys()].some((d) => used.has(p - 1 + d))) return null;
            for (let d = 0; d < skip; d++) { acts[sts[p + d]] = { skip: true }; used.add(p + d); }
            acts[sts[p - 1]] = { ...acts[sts[p - 1]], after: [{ ch }] };
            used.add(p - 1);
          }
          return { lead: [], acts };
        };
        items.push({ params: g, corner: cornerItems(cv, P_(h)), main: h, side, cost: cornerCost(cv) + 0.03 * Math.abs(block - 4) + 0.03 * Math.abs(ch - 3) + 0.03 * Math.abs(skip - 2) + (h === 'tr' ? 0 : 0.05) });
        break;
      }
      case 'edge-fans': {
        // a fan in every space along the side, ch-c bars between; a V in the corner space
        if (!hasSp) continue;
        const h = (g.st as Plain) ?? 'tr';
        const size = num(g.size, 5), ch = num(g.ch, 3);
        const cv = String(g.corner);
        items.push({ params: g, corner: cornerItems(cv, P_(h)), main: h, side: anchoredSide(() => [st(P_(h), size)], ch, size, ch), cost: cornerCost(cv) + 0.03 * Math.abs(size - 5) + 0.03 * Math.abs(ch - 3) + (h === 'tr' ? 0 : 0.04) });
        break;
      }
      default: break;
    }
  }
  // octagons: plain rounds too (corners every other round), unless the user pinned a corner group
  const plain = fixed.corners === 'every' || ('corner' in fixed && fixed.corners !== 'plain' && fixed.corners !== 'split') ? [] : plainItems(kind, ctx, items, fixed);
  if (fixed.corners === 'plain' || fixed.corners === 'split') return polyCands(ctx, plain);
  return polyCands(ctx, [...items, ...plain]);
}

/* ---------------- polygon from the ring */

/**
 * First round of a polygon straight from the ring. granny-start: n groups with corner chains
 * between (the spaces are the corners); solid-start: n × per stitches, every per-th stitch the
 * corner of round 2.
 */
export function startCandidates(kind: LayerKind, ctx: Ctx, fixed: LayerParams): Cand[] {
  const info = LAYERS[kind];
  const out: Cand[] = [];
  const n = ctx.n;
  for (const g of grid(info.params, fixed)) {
    if (kind === 'granny-start') {
      const h = (g.st as Plain) ?? 'dc';
      if (!('st' in fixed) && !allowed(ctx, ['hdc', 'dc', 'tr']).includes(h as Height)) continue;
      const size = num(g.size, 3), ch = num(g.ch, 2);
      const ringCh = g.ring === 'chain' ? Math.max(4, Math.min(8, n + (size > 2 ? 0 : -1))) : 0;
      const R = new MotifRound([], ctx.P);
      R.ring(ringCh);
      R.tchCounts(h);
      if (size > 1) R.same([st(P_(h), size - 1)]);
      R.chain(ch);
      for (let j = 1; j < n; j++) { R.into('ring', [st(P_(h), size)]); R.chain(ch); }
      R.join();
      const round = R.finish();
      round.next.forEach((t) => { if (t.kind === 'sp') t.corner = true; });
      out.push({ params: g, round, cost: 0.08 * Math.abs(size - 3) + 0.04 * Math.abs(ch - 2) + (h !== 'dc' ? 0.1 : 0) + (g.ring === 'chain' ? 0 : 0.02) });
    } else if (kind === 'flower-start') {
      // n·per petals into the ring, ch k between; every per-th space a corner
      const petal = flowerPetal(String(g.st ?? 'pc'));
      const per = num(g.per, 1), ch = num(g.ch, 3), count = n * per;
      const ringCh = g.ring === 'chain' ? Math.max(5, Math.min(10, count + 1)) : 0;
      const R = new MotifRound([], ctx.P);
      R.ring(ringCh);
      R.tch('dc');
      for (let j = 0; j < count; j++) { R.into('ring', [st(petal)]); R.chain(ch); }
      R.join();
      const round = R.finish();
      let k = 0;
      round.next.forEach((t) => { if (t.kind === 'sp') { if (k % per === per - 1) t.corner = true; k++; } });
      out.push({ params: g, round, cost: 0.05 * Math.abs(ch - 3) + 0.1 * (per - 1) + (g.ring === 'chain' ? 0 : 0.02) + (g.st === 'pc' ? 0 : 0.03) });
    } else if (kind === 'wheel-start') {
      // n·per tall spokes into a chain ring, ch k between; the corners every per-th space, the
      // second space first, so a round that bridges the corner (bridge) starts in the space before it
      const h = (g.st as Plain) ?? 'tr';
      const per = num(g.per, 2), ch = num(g.ch, 2), count = n * per;
      const ringCh = Math.max(5, Math.min(12, Math.round(count / 2) + (h === 'dc' ? 0 : 1)));
      const R = new MotifRound([], ctx.P);
      R.ring(ringCh);
      R.tchCounts(h, ch);
      for (let j = 1; j < count; j++) { R.into('ring', [st(P_(h))]); R.chain(ch); }
      R.join();
      const round = R.finish();
      let k = 0;
      round.next.forEach((t) => { if (t.kind === 'sp') { if (k % per === 1 % per) t.corner = true; k++; } });
      out.push({ params: g, round, cost: 0.04 * Math.abs(ch - 2) + 0.05 * Math.abs(per - 2) + (h === 'tr' ? 0 : 0.05) });
    } else if (kind === 'cross-start') {
      // the tall cross: n arms of tr / dtr into a chain ring, long chain arcs between (the corners)
      const h = (g.st as Plain) ?? 'dtr';
      const size = num(g.size, 4), ch = num(g.ch, 5), ringCh = num(g.ringCh, 8);
      const R = new MotifRound([], ctx.P);
      R.ring(ringCh);
      R.tchCounts(h);
      if (size > 1) R.same([st(P_(h), size - 1)]);
      R.chain(ch);
      for (let j = 1; j < n; j++) { R.into('ring', [st(P_(h), size)]); R.chain(ch); }
      R.join();
      const round = R.finish();
      round.next.forEach((t) => { if (t.kind === 'sp') t.corner = true; });
      out.push({ params: g, round, cost: 0.05 * Math.abs(size - 4) + 0.03 * Math.abs(ch - 5) + 0.02 * Math.abs(ringCh - 8) + (h === 'tr' ? 0.05 : 0) });
    } else {
      const h = (g.st as Plain) ?? 'dc';
      if (!('st' in fixed) && !allowed(ctx, ['sc', 'hdc', 'dc']).includes(h as Height)) continue;
      const per = num(g.per, 2);
      const R = new MotifRound([], ctx.P);
      R.ring(0);
      R.tch(h);
      R.into('ring', [st(P_(h), n * per)]);
      R.join();
      const round = R.finish();
      // corners of round 2: one stitch in every `per`
      round.next.forEach((t, i) => { if (i % per === per - 1 - Math.floor((per - 1) / 2)) t.corner = true; });
      out.push({ params: g, round, cost: 0.1 * Math.abs(per - 2) });
    }
  }
  return out;
}

/** The petal stitch of a flower centre. */
export function flowerPetal(v: string): Stitch {
  return v === 'cl' ? { t: 'cl', base: 'dc', legs: 3 } : v === 'puff' ? { t: 'puff' } : v === 'bobble' ? { t: 'cl', base: 'dc', legs: 5 } : { t: 'pc', legs: 5 };
}

/** Corner positions on a circle list of m repeats for n sides: every m/n sectors, at the sector's first space (or a stitch). */
export function assignCorners(list: Tok[], m: number, n: number, offset?: number): Tok[] {
  const per = list.length / m;
  const sector = list.slice(0, per);
  let at = offset ?? sector.findIndex((t) => t.kind === 'sp');
  if (at < 0) at = Math.floor((per - 1) / 2);
  const step = m / n;
  return list.map((t, i) => ({ ...t, corner: i % per === at && Math.floor(i / per) % step === 0 ? true : undefined }));
}

export const stitchWidth = (P: ParamSet, t: string) => stitchParam(P, t as Plain).width;
