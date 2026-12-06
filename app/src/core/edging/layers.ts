/**
 * The layer catalogue of the edging designer: what each layer is, which repeat widths (periods, in
 * stitches of the row below) it can be worked over, and the operations of one row.
 *
 * Every layer is written so that one block of it covers exactly `period` columns of the row below
 * and leaves exactly `period` columns (stitches, plus one column per chain) for the row above, and
 * every row begins and ends on a stitch. A strip of N = repeatWidth·k + 1 columns therefore keeps N
 * columns in every row, and each row keeps the strip's length (the row check measures it on the
 * compiled graph, check.ts). Vintage pieces of the corpus are credited as evidence of the technique
 * (docs/edging_designer.md); nothing is transcribed from them.
 */
import type { EdgeKind, FiletMotif, Height, Item, LayerKind, LayerParams, Op, StitchWord } from './types';

export interface LayerCtx {
  /** columns of the row below (N = period·blocks + 1) */
  N: number;
  /** parameters, with the solver's choices filled in */
  params: LayerParams;
  period: number;
  /** row index inside a multi-row layer (filet) */
  step: number;
  /** working direction: true when working column c is absolute column c (Row 1's direction) */
  forward: boolean;
}

export interface LayerDef {
  kind: LayerKind;
  label: string;
  blurb: string;
  stage: 'body' | 'edge';
  /** candidate parameter sets, the default first; each fixes the period */
  options: (fixed: LayerParams) => LayerParams[];
  period: (p: LayerParams) => number;
  /** rows the layer works (filet: the motif's height) */
  rows?: (p: LayerParams) => number;
  /** the row below must be all stitches (no chain spaces) */
  needsSolid?: boolean;
  /** a uniform row (every column the same): written as runs, not as a starred repeat */
  uniform?: boolean;
  /** the row walks back along the row below without turning (crab stitch) */
  noTurn?: boolean;
  /** a free edge that scallops: its extra length goes into the scallops (check.ts) */
  scallops?: boolean;
  ops: (ctx: LayerCtx) => Op[];
  /** "a 5-dc shell in every 6th stitch …" */
  explain: (p: LayerParams) => string;
  summary: (p: LayerParams) => string;
  /** a corpus piece showing the technique */
  credit?: string;
}

const TCH: Record<Height, number> = { sc: 1, hdc: 2, dc: 3, tr: 4 };
export const tchChains = (h: Height) => TCH[h];

/** Every candidate of a grid of values, a fixed value kept. */
function grid<K extends keyof LayerParams>(fixed: LayerParams, key: K, values: LayerParams[K][], base: LayerParams = {}): LayerParams[] {
  const v = fixed[key];
  const vals = v !== undefined && values.includes(v) ? [v] : values;
  return vals.map((x) => ({ ...base, ...fixed, [key]: x }));
}

/** Blocks of a row: for b in 0..(N−1)/p − 1, the block's columns start at b·p. */
function blocks(N: number, p: number, each: (base: number, b: number) => Op[]): Op[] {
  const out: Op[] = [];
  const nb = Math.floor((N - 1) / p);
  for (let b = 0; b < nb; b++) for (const op of each(b * p, b)) out.push({ ...op, block: b });
  return out;
}

const st = (s: StitchWord, n = 1): Item => (n === 1 ? { st: s } : { st: s, n });
const work = (col: number, items: Item[]): Op => ({ kind: 'work', col, items });
const free = (items: Item[]): Op => ({ kind: 'free', items });
const tch = (h: Height, counts: boolean): Op => ({ kind: 'tch', st: h, counts });
/** Start of a row on an sc (a ch 1 that does not count) or a counting turning chain. */
function start(h: Height, first: Item[] = [st(h)]): Op[] {
  if (h === 'sc') return [tch('sc', false), work(0, first)];
  return [tch(h, true)];
}

/** Filet motif cell: solid at mesh i (0..m−1) of the repeat, motif row r. */
export function filetSolid(motif: FiletMotif, m: number, r: number, i: number): boolean {
  if (motif === 'checks') return (i + r) % 2 === 0;
  if (motif === 'blocks') return i % 2 === 0;
  // diamond: an outline round the centre of the repeat, m rows tall (m odd)
  const c = (m - 1) / 2;
  const rr = r <= c ? r : m - 1 - r;
  return Math.abs(i - c) === rr;
}
export function filetRows(motif: FiletMotif, m: number): number {
  return motif === 'diamond' ? m : 2;
}

const pcount = (n: number, w: string) => `${n}-${w}`;

export const LAYERS: Record<LayerKind, LayerDef> = {
  solid: {
    kind: 'solid', stage: 'body', label: 'Solid row', uniform: true,
    blurb: 'A plain row: a stitch in every stitch (and one per chain over a space). Firms the strip and evens out lace below it.',
    options: (f) => grid(f, 'st', ['dc', 'sc', 'hdc', 'tr']),
    period: () => 1,
    ops: ({ N, params }) => {
      const h = params.st ?? 'dc';
      const out = start(h);
      for (let c = 1; c < N; c++) out.push({ ...work(c, [st(h)]), block: c - 1 });
      return out;
    },
    explain: (p) => `a ${p.st ?? 'dc'} in every stitch, and one in each chain of a space below, so the row is as long as the strip.`,
    summary: (p) => `${p.st ?? 'dc'} row`,
  },
  mesh: {
    kind: 'mesh', stage: 'body', label: 'Open mesh',
    blurb: 'Filet open mesh: a dc, two chains, skip two — square holes. With tr, three chains and skip three: a taller, airier mesh.',
    options: (f) => grid(f, 'st', ['dc', 'tr']),
    period: (p) => (p.st === 'tr' ? 4 : 3),
    ops: ({ N, params, period }) => {
      const h: Height = params.st === 'tr' ? 'tr' : 'dc';
      return [tch(h, true), ...blocks(N, period, (b) => [free([{ ch: period - 1 }]), work(b + period, [st(h)])])];
    },
    explain: (p) => (p.st === 'tr'
      ? 'a tr, 3 chains, skip 3: the chains bridge the stitches they skip, one chain for each, so the mesh keeps the length.'
      : 'a dc, 2 chains, skip 2 — the filet open mesh; each chain bridges one skipped stitch, so the mesh keeps the length.'),
    summary: (p) => `${p.st === 'tr' ? 'tr' : 'dc'} mesh`,
    credit: 'Kirchmaier, The New Filet Crochet Book, 1912 (insertion No. 16)',
  },
  filet: {
    kind: 'filet', stage: 'body', label: 'Filet motif',
    blurb: 'Filet crochet: open meshes with some filled in (three dc in place of dc, 2 ch) to draw a small motif in every repeat.',
    options: (f) => {
      const motif: FiletMotif = f.motif ?? 'diamond';
      const ms = motif === 'diamond' ? [5, 3, 7] : motif === 'checks' ? [2, 4] : [2, 4];
      return grid(f, 'meshes', ms, { motif }).map((p) => ({ ...p, motif }));
    },
    period: (p) => 3 * (p.meshes ?? 5),
    rows: (p) => filetRows(p.motif ?? 'diamond', p.meshes ?? 5),
    ops: ({ N, params, step, forward }) => {
      const m = params.meshes ?? 5, motif = params.motif ?? 'diamond';
      const M = (N - 1) / 3;
      const out: Op[] = [tch('dc', true)];
      for (let j = 0; j < M; j++) {
        const J = forward ? j : M - 1 - j;
        const base = 3 * j, b = Math.floor(j / m);
        if (filetSolid(motif, m, step, J % m)) out.push({ ...work(base + 1, [st('dc')]), block: b }, { ...work(base + 2, [st('dc')]), block: b }, { ...work(base + 3, [st('dc')]), block: b });
        else out.push({ ...free([{ ch: 2 }]), block: b }, { ...work(base + 3, [st('dc')]), block: b });
      }
      return out;
    },
    explain: (p) => `filet: ${p.meshes ?? 5} meshes per repeat, a ${p.motif ?? 'diamond'} drawn by solid meshes (3 dc) among open ones (dc, ch 2); every mesh is 3 columns either way, so the rows keep the length.`,
    summary: (p) => `filet ${p.motif ?? 'diamond'} ${p.meshes ?? 5}`,
    credit: 'Kirchmaier, The New Filet Crochet Book, 1912 (insertion No. 16)',
  },
  vstitch: {
    kind: 'vstitch', stage: 'body', label: 'V-stitch',
    blurb: 'A V (dc, ch 1, dc in one stitch) with a dc between: an open, lacy row that keeps its length.',
    options: (f) => grid(f, 'st', ['dc', 'tr']),
    period: () => 4,
    ops: ({ N, params }) => {
      const h: Height = params.st === 'tr' ? 'tr' : 'dc';
      return [tch(h, true), ...blocks(N, 4, (b) => [work(b + 2, [st(h), { ch: 1 }, st(h)]), work(b + 4, [st(h)])])];
    },
    explain: (p) => `skip a stitch, a V (${p.st === 'tr' ? 'tr' : 'dc'}, ch 1, ${p.st === 'tr' ? 'tr' : 'dc'}) in the next, skip one, a ${p.st === 'tr' ? 'tr' : 'dc'} in the next: four stitches across for four covered.`,
    summary: (p) => `V-stitch (${p.st === 'tr' ? 'tr' : 'dc'})`,
  },
  shells: {
    kind: 'shells', stage: 'body', label: 'Shells',
    blurb: 'A shell of dc in one stitch, an sc between shells. The shell fills exactly the stitches it skips, so the row lies flat.',
    options: (f) => grid(f, 'size', [5, 3, 7]),
    period: (p) => (p.size ?? 5) + 1,
    ops: ({ N, params, period }) => {
      const s = params.size ?? 5;
      return [...start('sc'), ...blocks(N, period, (b) => [work(b + period / 2, [st('dc', s)]), work(b + period, [st('sc')])])];
    },
    explain: (p) => `skip ${((p.size ?? 5) - 1) / 2}, a ${pcount(p.size ?? 5, 'dc')} shell in the next stitch, skip ${((p.size ?? 5) - 1) / 2}, an sc in the next: ${(p.size ?? 5) + 1} stitches made for ${(p.size ?? 5) + 1} covered.`,
    summary: (p) => `${pcount(p.size ?? 5, 'dc')} shells`,
    credit: 'Beeton, Book of Needlework, 1870 (border No. 252: shells with purls)',
  },
  clusters: {
    kind: 'clusters', stage: 'body', label: 'Clusters',
    blurb: 'A row of puffs (or 3-dc clusters) with chains between: a bumpy, open band, the cluster stitch used "as an insertion between rows of plain crochet".',
    // a puff is wider than a stitch: with one chain between, the row is 10 % long — two by default
    options: (f) => grid(f, 'gap', (f.cluster ?? 'puff') === 'puff' ? (f.gap === 1 ? [1] : [2]) : [1, 2], { cluster: f.cluster ?? 'puff' }),
    period: (p) => (p.gap ?? 1) + 1,
    ops: ({ N, params, period }) => {
      const c: StitchWord = params.cluster === 'cl' ? 'cl' : 'puff';
      return [tch('hdc', false), work(0, [st(c)]), ...blocks(N, period, (b) => [free([{ ch: period - 1 }]), work(b + period, [st(c)])])];
    },
    explain: (p) => `a ${p.cluster === 'cl' ? '3-dc cluster' : 'puff'} in a stitch, ${p.gap ?? 1} chain${(p.gap ?? 1) > 1 ? 's' : ''}, skip ${p.gap ?? 1}: the chains bridge the skipped stitches.`,
    summary: (p) => `${p.cluster === 'cl' ? 'clusters' : 'puffs'}, ch ${p.gap ?? 1}`,
    credit: 'Dillmont, Encyclopedia of Needlework, c. 1890 (cluster stitch)',
  },
  popcorn: {
    kind: 'popcorn', stage: 'body', label: 'Popcorns', needsSolid: true,
    blurb: 'A dc row with a popcorn standing out every few stitches, as in a popcorn belt. Needs a solid row below.',
    options: (f) => grid(f, 'every', [6, 4, 8]),
    period: (p) => p.every ?? 6,
    ops: ({ N, params, period }) => {
      const q = params.every ?? period;
      return [tch('dc', true), ...blocks(N, q, (b) => Array.from({ length: q }, (_, o) => work(b + o + 1, [st(o + 1 === q / 2 ? 'pc' : 'dc')])))];
    },
    explain: (p) => `dc across with a popcorn in every ${p.every ?? 6}th stitch; a popcorn is a little wider than a dc, so the row is a few per cent longer.`,
    summary: (p) => `popcorn every ${p.every ?? 6}`,
    credit: "Clark's Crochet Book, 1915 (belt No. 237)",
  },

  // ---- finishing rows (edgings)
  scallops: {
    kind: 'scallops', stage: 'edge', label: 'Scallops', scallops: true,
    blurb: 'A fan of dc in one stitch, an sc between fans: the classic scalloped edge. The fan is longer than the stitches it covers, which is what curves it.',
    options: (f) => grid(f, 'size', [7, 5, 9]),
    period: (p) => (p.size ?? 7) - 1,
    ops: ({ N, params, period }) => {
      const s = params.size ?? 7;
      return [...start('sc'), ...blocks(N, period, (b) => [work(b + period / 2, [st('dc', s)]), work(b + period, [st('sc')])])];
    },
    explain: (p) => `skip ${((p.size ?? 7) - 3) / 2}, ${p.size ?? 7} dc in the next stitch, skip ${((p.size ?? 7) - 3) / 2}, an sc in the next: the fan of ${p.size ?? 7} over ${(p.size ?? 7) - 2} stitches rounds into a scallop.`,
    summary: (p) => `${p.size ?? 7}-dc scallops`,
    credit: 'Kerzman, Crochet Series No. 4, 1883 (lace edging No. 16: scallops of 11 sc)',
  },
  'picot-scallops': {
    kind: 'picot-scallops', stage: 'edge', label: 'Picot scallops', scallops: true,
    blurb: 'Scallops of dc with picots in the fan: a lacy, pointed-round edge.',
    options: (f) => grid(f, 'size', [6, 4, 8]),
    period: (p) => p.size ?? 6,
    ops: ({ N, params, period }) => {
      const d = params.size ?? 6;
      const fan: Item[] = d === 8
        ? [st('dc', 2), { picot: 3 }, st('dc', 2), { picot: 3 }, st('dc', 2), { picot: 3 }, st('dc', 2)]
        : [st('dc', d / 2), { picot: 3 }, st('dc', d / 2)];
      return [...start('sc'), ...blocks(N, period, (b) => [work(b + period / 2, fan), work(b + period, [st('sc')])])];
    },
    explain: (p) => `a fan of ${p.size ?? 6} dc with ${(p.size ?? 6) === 8 ? 'three picots' : 'a picot at its tip'} in every ${p.size ?? 6}th stitch, an sc between fans.`,
    summary: (p) => `picot scallops (${p.size ?? 6} dc)`,
    credit: "Beeton, Book of Needlework, 1870 (purl edges)",
  },
  'shell-picot': {
    kind: 'shell-picot', stage: 'edge', label: 'Shells and picots', scallops: true,
    blurb: 'Shells with a picot on the sc between them — the shell row of a border with purls.',
    options: (f) => grid(f, 'size', [5, 3, 7]),
    period: (p) => (p.size ?? 5) + 1,
    ops: ({ N, params, period }) => {
      const s = params.size ?? 5;
      return [...start('sc'), ...blocks(N, period, (b) => [work(b + period / 2, [st('dc', s)]), work(b + period, [st('sc'), { picot: 3 }])])];
    },
    explain: (p) => `a ${pcount(p.size ?? 5, 'dc')} shell in every ${(p.size ?? 5) + 1}th stitch, and on each sc between shells a 3-chain picot.`,
    summary: (p) => `${pcount(p.size ?? 5, 'dc')} shells + picots`,
    credit: 'Beeton, Book of Needlework, 1870 (border No. 252)',
  },
  points: {
    kind: 'points', stage: 'edge', label: 'Points', scallops: true,
    blurb: 'Graduated stitches — sc, hdc, dc up to a tall pair with a picot, and down again: a row of points.',
    options: (f) => grid(f, 'size', [6, 8]),
    period: (p) => p.size ?? 6,
    ops: ({ N, params, period }) => {
      const up: StitchWord[] = period === 8 ? ['hdc', 'dc', 'tr'] : ['hdc', 'dc'];
      const top: StitchWord = period === 8 ? 'dtr' : 'tr';
      return [...start('sc'), ...blocks(N, period, (b) => [
        ...up.map((w, i) => work(b + 1 + i, [st(w)])),
        work(b + 1 + up.length, [st(top), { picot: 3 }, st(top)]),
        ...up.slice().reverse().map((w, i) => work(b + 2 + up.length + i, [st(w)])),
        work(b + period, [st('sc')]),
      ])];
    },
    explain: (p) => `stitches rising ${(p.size ?? 6) === 8 ? 'sc, hdc, dc, tr to a dtr pair' : 'sc, hdc, dc to a tr pair'} with a picot between, then falling again: a point every ${p.size ?? 6} stitches.`,
    summary: (p) => `${(p.size ?? 6) === 8 ? 'tall' : 'small'} points`,
  },
  fringe: {
    kind: 'fringe', stage: 'edge', label: 'Loop fringe',
    blurb: 'sc along the edge with a chain loop (sc, ch 8, sc) every few stitches: a soft loop fringe.',
    options: (f) => grid(f, 'every', [4, 3, 5], { ch: f.ch ?? 8 }),
    period: (p) => p.every ?? 4,
    ops: ({ N, params, period }) => {
      const L = params.ch ?? 8;
      return [...start('sc'), ...blocks(N, period, (b) => [
        ...Array.from({ length: period - 2 }, (_, i) => work(b + 1 + i, [st('sc')])),
        work(b + period, [st('sc'), { ch: L, loop: true }, st('sc')]),
      ])];
    },
    explain: (p) => `sc along, skipping one stitch before every ${p.every ?? 4}th, where (sc, ch ${p.ch ?? 8}, sc) makes a loop: the two sc fill the skipped place, the loop hangs free.`,
    summary: (p) => `loops of ${p.ch ?? 8} every ${p.every ?? 4}`,
    credit: 'the 1888 tea-cosy rosette (loop fringe), as in the motif designer',
  },
  crab: {
    kind: 'crab', stage: 'edge', label: 'Crab edge', uniform: true, noTurn: true,
    blurb: 'Reverse sc (crab stitch) worked back along the last row without turning: a firm corded edge.',
    options: () => [{}],
    period: () => 1,
    ops: ({ N }) => {
      const out: Op[] = [tch('sc', false)];
      for (let c = 0; c < N; c++) out.push({ ...work(c, [st('rsc')]), block: c });
      return out;
    },
    explain: () => 'do not turn: a reverse sc in every stitch (and one per chain over a space), working back along the row — a corded edge.',
    summary: () => 'crab stitch',
  },
};

export const BODY_ORDER: LayerKind[] = ['solid', 'mesh', 'filet', 'vstitch', 'shells', 'clusters', 'popcorn'];
export const EDGE_ORDER: EdgeKind[] = ['scallops', 'picot-scallops', 'shell-picot', 'points', 'fringe', 'crab'];
export const layerInfo = (k: LayerKind) => LAYERS[k];
