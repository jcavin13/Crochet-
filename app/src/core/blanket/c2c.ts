/**
 * Corner-to-corner (C2C) bodies (notation.md 3.14, issue B1): a blanket of square-ish tiles worked
 * in diagonal rows from one corner to the opposite one, each tile a counting ch-3 that is also the
 * tile's chain space plus 3 dc.
 *
 *   Row 1       one tile: "ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch"
 *   increase    a new tile at the hook end, then a tile in the ch-3 sp of every tile of the row below
 *   straight    for a rectangle, once the shorter side is reached: one side keeps growing, the other
 *               stays straight — "sl st in next 3 sts" over the first tile instead of a new one
 *               (straight at the row's start), or "sk next ch-3 sp" (straight at the row's end)
 *   decrease    both: "sl st in next 3 sts", tiles, "sk next ch-3 sp"
 *
 * Geometry: tile (i, j) — i across from the starting corner, j up — lies on diagonal d = i + j and is
 * worked in Row d + 1. Even rows work with i increasing (each tile beside the one below it, along
 * x), odd rows with j increasing; so a row's tiles all stand the same way, and the next row's
 * stand at right angles. That fixes which side of every tile faces out (used by the border).
 *
 * Size: a tile is about 3 dc wide and one dc tall; as the tiles stand alternately across and up,
 * a grid cell is taken as the mean of the two, (3 × dc width + dc height) / 2 — 15.9 mm in worsted
 * on a 5 mm hook. With "my gauge" the dc width and height come from the maker's gauge.
 */
import { stitchParam, type ParamSet } from '../params';
import { addKeys, RoundSim, type Make, type RoundResult, type StType, type Tok } from './engine';
import { BORDER_BY_KIND, chooseCorner, listPerimeter, roundHeight, type BorderKind, type BorderLayer } from './borders';
import { edgeFit, fitRowEnds, polygonCheck, polygonCornerGrowth, scWidth, spreadRowEnds, type EdgeFit, type PolygonInput, type PolygonRound, type RowEndRule } from './checks';
import type { BorderSpec, Line } from './rect';

/** The body-pattern id of C2C in the studio (not one of STITCH_PATTERNS: it is not worked over columns). */
export const C2C_ID = 'c2c';

/** How colours fall on the tiles. */
export type C2CColorBy = 'diagonal' | 'across' | 'up';

export const C2C_COLOR_BY: { id: C2CColorBy; name: string; blurb: string }[] = [
  { id: 'diagonal', name: 'Diagonal stripes', blurb: 'One colour per diagonal row: colour changes at the start of a row only.' },
  { id: 'across', name: 'Horizontal stripes', blurb: 'Stripes across the blanket (graphghan): a colour per row of tiles, changed before a tile ("change to B").' },
  { id: 'up', name: 'Vertical stripes', blurb: 'Stripes up the blanket (graphghan): a colour per column of tiles, changed before a tile.' },
];

export const C2C_TEXT = {
  newTile: 'ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch',
  tile: 'sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp',
  slip: 'sl st in next 3 sts',
  skip: 'sk next ch-3 sp',
};

/** Nodes by yarn key: a new tile (3 base chains, the 3 skipped chains that count as a dc, 3 dc), a worked tile, the slip over a tile. */
const KEYS = {
  newTile: { ch: 3, 'turning ch': 3, dc: 3 },
  tile: { 'sl st': 1, 'turning ch': 3, dc: 3 },
  slip: { 'sl st': 3 },
};

/** Side length of one tile on the blanket, mm (see the file comment). */
export function c2cCell(P: ParamSet): number {
  const dc = stitchParam(P, 'dc');
  return (3 * dc.width + dc.height) / 2;
}

export interface C2CRow {
  /** row number (1-based) and its diagonal (r − 1) */
  r: number;
  d: number;
  /** a new tile at the start (else the row starts by slip-stitching over a tile: "sl st in next 3 sts") */
  startNew: boolean;
  /** tiles worked into the ch-3 sps of the row below */
  worked: number;
  /** the last ch-3 sp of the row below is worked (else "sk next ch-3 sp") */
  endWork: boolean;
  /** the row's tiles (cells [i, j]) in working order */
  cells: [number, number][];
}

/** The rows of a W × H tile C2C piece (W across, H up), Row 1 at the bottom-left corner. */
export function c2cRows(W: number, H: number): C2CRow[] {
  if (!(W >= 1 && H >= 1)) throw new Error('c2c: needs at least one tile each way');
  const rows: C2CRow[] = [];
  for (let r = 1; r <= W + H - 1; r++) {
    const d = r - 1;
    const lo = Math.max(0, d - H + 1), hi = Math.min(d, W - 1);
    const asc: [number, number][] = [];
    for (let i = lo; i <= hi; i++) asc.push([i, d - i]);
    const cells = r % 2 === 0 ? asc : asc.slice().reverse();
    if (r === 1) { rows.push({ r, d, startNew: true, worked: 0, endWork: false, cells }); continue; }
    // even rows start at the i = 0 / top end and grow the piece up (new tile) while d < H, and work
    // into the last sp while there is room across (d < W); odd rows the other way round
    const startNew = r % 2 === 0 ? d <= H - 1 : d <= W - 1;
    const endWork = r % 2 === 0 ? d <= W - 1 : d <= H - 1;
    const prev = rows[rows.length - 1].cells.length;
    const worked = prev - (endWork ? 0 : 1);
    if (worked + (startNew ? 1 : 0) !== cells.length) throw new Error(`c2c: row ${r} has ${cells.length} tiles, the rule gives ${worked + (startNew ? 1 : 0)}`);
    rows.push({ r, d, startNew, worked, endWork, cells });
  }
  return rows;
}

/** Colour of every tile: by diagonal row, by row of tiles (j) or by column (i), from the stripe colour list. */
export function c2cTileColors(W: number, H: number, colorBy: C2CColorBy, colors: (n: number) => string[]): string[][] {
  const out: string[][] = Array.from({ length: W }, () => Array<string>(H).fill(''));
  const by = colorBy === 'diagonal' ? colors(W + H - 1) : colorBy === 'across' ? colors(H) : colors(W);
  for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) out[i][j] = by[colorBy === 'diagonal' ? i + j : colorBy === 'across' ? j : i] ?? by[0];
  return out;
}

const plural = (n: number) => `(${n} ch-3 sp${n === 1 ? '' : 's'})`;

/** The body rows as lines: text, count, keys and colours (start, end and per colour). */
export function c2cBodyLines(W: number, H: number, tileColors: string[][], cell: number, perTile: boolean): Line[] {
  const rows = c2cRows(W, H);
  const lines: Line[] = [];
  let yarn = '';
  for (const row of rows) {
    const parts: string[] = [];
    let keys: Record<string, number> = {};
    const byColor: Record<string, Record<string, number>> = {};
    const add = (c: string, k: Record<string, number>) => { keys = addKeys(keys, k); byColor[c] = addKeys(byColor[c] ?? {}, k); };
    const colors = row.cells.map(([i, j]) => tileColors[i][j]);
    // the colour the row starts in: its first tile's (a new tile, or diagonal stripes), else the
    // yarn on the hook — the slip stitches over the first tile are worked in it
    const start = !perTile || row.startNew || !yarn ? colors[0] : yarn;
    yarn = start;
    const change = (c: string) => { if (c !== yarn) { parts.push(`change to ${c}`); yarn = c; } };
    let k = 0;
    if (row.startNew) { change(colors[0]); parts.push(C2C_TEXT.newTile); add(yarn, KEYS.newTile); k = 1; } else { parts.push(C2C_TEXT.slip); add(yarn, KEYS.slip); }
    // the worked tiles, in runs of one colour: "*tile* x4"
    while (k < colors.length) {
      change(colors[k]);
      let e = k;
      while (e < colors.length && colors[e] === yarn) e++;
      const n = e - k;
      parts.push(n === 1 ? C2C_TEXT.tile : `*${C2C_TEXT.tile}* x${n}`);
      for (let q = 0; q < n; q++) add(yarn, KEYS.tile);
      k = e;
    }
    if (!row.endWork && row.r > 1) parts.push(C2C_TEXT.skip);
    lines.push({
      label: 'Row', n: row.r, text: parts.join(', '), count: plural(row.cells.length), keys, color: start,
      ...(perTile ? { endColor: yarn, byColor } : {}),
      section: 'body', height: cell * Math.SQRT1_2,
    });
  }
  return lines;
}

/* ------------------------------------------------------------------ border */

/** Unit directions on the blanket (x across, y up). */
type Dir = 'x+' | 'x-' | 'y+' | 'y-';
/** Which way each side of a tile of row r faces: its post tops, its ch-3 sp, its last dc, its base. */
const facing = (r: number): { top: Dir; sp: Dir; dc: Dir; bottom: Dir } => (r % 2 === 1 ? { top: 'y+', sp: 'x+', dc: 'x-', bottom: 'y-' } : { top: 'x+', sp: 'y+', dc: 'y-', bottom: 'x-' });

/** Kinds of border round a C2C body takes (each worked stitch by stitch round the perimeter). */
export const C2C_BORDER_KINDS: BorderKind[] = ['sc', 'hdc', 'dc', 'sc-blo', 'crab', 'shell', 'picot'];

/** Why the other border kinds are not offered on a C2C body. */
export const C2C_BORDER_WHY = 'On a C2C body the border is written stitch by stitch round the tiles (the compiler marks the ends of the first and last tile as its corners, notation.md 3.9, not the blanket\'s four corners, and a corner of its own is never skipped). Plain rounds (sc, hdc, dc, sc ridge, crab stitch), picots and shells work that way — shells after an sc set-up round that fits every side and keeps the compiler\'s extra corners on a shell or an sc; granny, mesh and ruffle rounds are not offered on C2C yet.';

interface Ref { tile: [number, number]; dir: Dir; group?: 'top' | 'base' }

export interface C2CBorder {
  lines: Line[];
  edges: EdgeFit[];
  polygon: PolygonRound[];
  borderMm: number;
  rule: RowEndRule;
  /** layers not worked (kind not offered on C2C) */
  dropped: BorderKind[];
  /** shell layers not worked: no set-up round fits shells between the corners (sides too short, a strip one tile wide) */
  unfit: BorderKind[];
}

/** Spread n stitches over k entries, ends first (compiler corners need at least one each). */
function spreadEnds(n: number, k: number): number[] {
  const out = Array(k).fill(0);
  const order = [0, k - 1, ...Array.from({ length: Math.max(0, k - 2) }, (_, q) => 1 + q)].filter((x, q, a) => a.indexOf(x) === q);
  for (let s = 0; s < n; s++) out[order[s % order.length]]++;
  return out;
}

/**
 * The border round a C2C body: the edge round (sc, a fitted number per tile edge, 3 sc at each of
 * the four corners) and plain layers. The target list mirrors the compiler's perimeter (3.9): the
 * last tile's stitches and its ch-3 sp, one row end per row down one side, the 3 chains under the
 * first tile, one row end per row up the other side. Each entry is the tile at that end of its
 * row; the stitches for the sides of a tile that face out go into its entries (a row end whose
 * tile side lies inside the blanket is skipped). A strip one tile wide works too: its short sides take
 * 2 or 3 sc (as close to one tile as whole stitches allow).
 */
export function c2cBorder(W: number, H: number, cell: number, P: ParamSet, border: BorderSpec, bodyEnd: string): C2CBorder {
  const rows = c2cRows(W, H);
  const R = rows.length;
  const dcW = stitchParam(P, 'dc').width;
  const w = scWidth(P);
  const rule = border.rowEnds === 'auto' ? fitRowEnds(cell, w) : border.rowEnds;
  const last = rows[R - 1], first = rows[0];
  const list: Tok[] = [];
  const refs: Ref[] = [];
  const push = (t: Tok, r: Ref) => { list.push(t); refs.push(r); };
  const fR = facing(R);
  // top: the last tile's stitches, reversed (3 dc, then the chain that counts), then its ch-3 sp
  for (let q = 0; q < 4; q++) push({ k: 'st', type: 'dc', w: dcW, corner: q === 0 || q === 3 }, { tile: last.cells[0], dir: fR.top, group: 'top' });
  push({ k: 'sp', n: 3, w: cell }, { tile: last.cells[0], dir: fR.sp });
  const rowEnd = (k: number, start: boolean): Ref => {
    const row = rows[k];
    return start ? { tile: row.cells[0], dir: facing(row.r).sp } : { tile: row.cells[row.cells.length - 1], dir: facing(row.r).dc };
  };
  for (let k = R - 1; k >= 0; k--) push({ k: 're', w: cell }, rowEnd(k, (R - 1 - k) % 2 === 0));
  for (let q = 0; q < 3; q++) push({ k: 'base', w: cell / 3, corner: q === 0 || q === 2 }, { tile: first.cells[0], dir: facing(1).bottom, group: 'base' });
  for (let k = 0; k < R; k++) push({ k: 're', w: cell }, rowEnd(k, (R - 1 - k) % 2 !== 0));

  // stitches per tile edge, side by side round the blanket
  const out = (i: number, j: number, d: Dir) => (d === 'x+' ? i + 1 >= W : d === 'x-' ? i - 1 < 0 : d === 'y+' ? j + 1 >= H : j - 1 < 0);
  const want = new Map<string, number>();
  const sides: { label: string; dir: Dir; cells: [number, number][] }[] = [
    { label: 'Bottom edge', dir: 'y-', cells: Array.from({ length: W }, (_, i) => [i, 0]) },
    { label: 'Right side', dir: 'x+', cells: Array.from({ length: H }, (_, j) => [W - 1, j]) },
    { label: 'Top edge', dir: 'y+', cells: Array.from({ length: W }, (_, i) => [W - 1 - i, H - 1]) },
    { label: 'Left side', dir: 'x-', cells: Array.from({ length: H }, (_, j) => [0, H - 1 - j]) },
  ];
  const edges: EdgeFit[] = [];
  let sidePlaced = 0;
  for (const s of sides) {
    const counts = spreadRowEnds(s.cells.length, rule);
    s.cells.forEach(([i, j], q) => want.set(`${i},${j},${s.dir}`, counts[q]));
    const placed = counts.reduce((a, b) => a + b, 0);
    sidePlaced += placed;
    const fit = edgeFit(s.label, placed, s.cells.length * cell, w, ruleWords(rule), border.rowEnds === 'auto' ? undefined : ruleWords(fitRowEnds(cell, w)));
    // a side one tile long (a strip one tile wide): whole stitches cannot come within the 10 % —
    // within half a stitch is as close as it gets, and is said so
    if (s.cells.length === 1 && fit.class !== 'ok' && Math.abs(fit.off) <= 0.5) {
      edges.push({ ...fit, class: 'ok', message: `${s.label}: one tile, ${placed} sc over ${(cell / 10).toFixed(1)} cm — as close as whole stitches allow (${fit.off > 0 ? '+' : '−'}${Math.abs(fit.off).toFixed(1)} st).` });
    } else edges.push(fit);
  }
  // each facing-out tile side goes to the first entry naming that side, else to the tile's first entry
  const count = list.map(() => 0);
  const same = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];
  const topIdx = [0, 1, 2, 3], baseIdx = refs.map((r, q) => (r.group === 'base' ? q : -1)).filter((q) => q >= 0);
  const give = (q: number, n: number) => {
    const g = refs[q].group;
    if (!g) { count[q] += n; return; }
    const idx = g === 'top' ? topIdx : baseIdx;
    spreadEnds(n, idx.length).forEach((x, t) => { count[idx[t]] += x; });
  };
  for (const [key, n] of want) {
    const [i, j, d] = key.split(',') as [string, string, Dir];
    const tile: [number, number] = [+i, +j];
    if (!out(tile[0], tile[1], d)) continue;
    let q = refs.findIndex((r) => same(r.tile, tile) && r.dir === d);
    if (q < 0) q = refs.findIndex((r) => same(r.tile, tile));
    if (q < 0) throw new Error(`c2c border: tile ${key} has no entry`);
    give(q, n);
  }
  // the four corners: 2 more sc each, on the entry at the corner
  const pc = list.map(() => false);
  const cornerAt = (q: number) => { count[q] += 2; pc[q] = true; };
  cornerAt(3); // top's last stitch: between the last tile's post tops and its ch-3 sp
  const row1Out = refs.findIndex((r, q) => !r.group && q > 4 && same(r.tile, [0, 0]) && out(0, 0, r.dir));
  cornerAt(row1Out < baseIdx[0] ? baseIdx[0] : baseIdx[baseIdx.length - 1]);
  for (const t of [[0, H - 1], [W - 1, 0]] as [number, number][]) {
    const q = refs.findIndex((r) => !r.group && same(r.tile, t) && count[refs.indexOf(r)] > 0);
    cornerAt(q >= 0 ? q : refs.findIndex((r) => same(r.tile, t)));
  }
  // compiler corners are written "in corner" and need a stitch
  list.forEach((t, q) => { if (t.corner && count[q] === 0) count[q] = 1; });

  const sim = new RoundSim(list, P, true);
  sim.turning('sc');
  list.forEach((t, q) => {
    const u = t.corner ? 'corner' as const : t.k === 'sp' ? { sp: 3 } : t.k;
    if (count[q] === 0) sim.skip(u);
    else sim.into(u, [{ st: 'sc', n: count[q] }]);
  });
  sim.join();
  // physical corners for the next round (the compiler's own are carried by `corner`)
  list.forEach((t, q) => { if (pc[q]) t.pc = true; });
  const r1 = sim.finish();
  const lines: Line[] = [];
  const poly: PolygonInput[] = [];
  const edgeColor = border.edgeColor ?? bodyEnd;
  let rnd = 1;
  lines.push({ label: 'Rnd', n: rnd, text: r1.text, count: r1.count, keys: r1.keys, color: edgeColor, section: 'border', height: r1.height, note: 'edge round: sc round the tiles, 3 sc at each corner' });
  // the corners' growth: what the round adds beyond the side stitches (those are judged by the edge fit, as in rect.ts)
  poly.push({ label: `Rnd ${rnd}`, cornerGrowth: r1.perimeter - sidePlaced * w, corners: 4, height: r1.height });
  let mm = r1.height;
  let cur = r1.next;
  // the corners' excess over the flat square so far (mm, summed), as in workLayers
  let drift = poly[0].cornerGrowth - 4 * polygonCornerGrowth(4, r1.height);
  const dropped: BorderKind[] = [];
  const unfit: BorderKind[] = [];
  // a crab stitch round is a finishing edge (notation.md 3.14): worked last, once
  const layers = border.layers.filter((l) => l.kind !== 'crab');
  const crab = border.layers.filter((l) => l.kind === 'crab').pop();
  if (crab) layers.push(crab);
  for (const layer of layers) {
    if (!C2C_BORDER_KINDS.includes(layer.kind)) { dropped.push(layer.kind); continue; }
    if (layer.kind === 'shell' && !shellFits(cur)) {
      // a set-up sc round: every physical side 6 × shells + 1, the compiler's extra corners on a shell or an sc
      const before = cur;
      const corner = chooseCorner(cur.map((t) => ({ ...t, corner: !!t.pc })), 'sc', 'solid', P, drift, 4);
      const su = c2cShellSetup(cur, corner, P);
      if (!su) { unfit.push(layer.kind); continue; }
      const growth = su.perimeter - listPerimeter(before) - su.adjust;
      drift += growth - 4 * polygonCornerGrowth(4, su.height);
      rnd++;
      lines.push({ label: 'Rnd', n: rnd, text: su.text, count: su.count, keys: su.keys, color: layer.color ?? edgeColor, section: 'border', height: su.height, note: `set-up round: ${BORDER_BY_KIND.shell.sideRule!.why}` });
      poly.push({ label: `Rnd ${rnd}`, cornerGrowth: growth, corners: 4, height: su.height });
      mm += su.height;
      cur = su.next;
    }
    const before = cur;
    // the corner group by the polygon rule (chooseCorner), judged at the physical corners
    const corner = chooseCorner(cur.map((t) => ({ ...t, corner: !!t.pc })), layer.kind, 'solid', P, drift, 4);
    const res = c2cLayer(cur, layer, corner, P);
    drift += res.perimeter - listPerimeter(before) - 4 * polygonCornerGrowth(4, roundHeight(layer.kind, P));
    rnd++;
    lines.push({ label: 'Rnd', n: rnd, text: res.text, count: res.count, keys: res.keys, color: layer.color ?? edgeColor, section: 'border', height: res.height, note: BORDER_BY_KIND[layer.kind].name });
    poly.push({ label: `Rnd ${rnd}`, cornerGrowth: res.perimeter - listPerimeter(before), corners: 4, height: res.height });
    mm += res.height;
    cur = res.next;
  }
  return { lines, edges, polygon: polygonCheck(4, poly, w), borderMm: mm, rule, dropped, unfit };
}

const ruleWords = (r: RowEndRule) => (r.den === 1 ? `${r.num} sc per tile edge` : `${r.num} sc per ${r.den} tile edges`);

/** A plain round on a C2C border list: one stitch per stitch (n in a ch-n sp), a corner group at each physical corner. */
/** Physical sides of a C2C border list: the entries between consecutive physical corners (`pc`), in list order, wrapping. */
function physicalSides(list: Tok[]): { pcs: number[]; sides: number[][] } {
  const pcs = list.map((t, q) => (t.pc ? q : -1)).filter((q) => q >= 0);
  const sides = pcs.map((a, k) => {
    const b = k + 1 < pcs.length ? pcs[k + 1] : pcs[0] + list.length;
    const out: number[] = [];
    for (let q = a + 1; q < b; q++) out.push(q % list.length);
    return out;
  });
  return { pcs, sides };
}

/** One entry's work in a C2C border round: stitches into it (or a skip), and a picot after. */
interface EntryWork { make?: Make[]; picot?: boolean }

/**
 * Write a C2C border round from per-entry work, in list order: a compiler corner is addressed
 * "in corner" and must be worked (3.9: a corner is never passed over), every other entry by its
 * unit. Crab stitch walks the list backwards (3.14).
 */
function c2cRound(list0: Tok[], work0: EntryWork[], st: StType, P: ParamSet, reversed = false): RoundResult {
  const list = reversed ? list0.slice().reverse() : list0;
  const work = reversed ? work0.slice().reverse() : work0;
  const sim = new RoundSim(list, P, true);
  sim.turning(st);
  if (reversed) sim.text('do not turn');
  list.forEach((t, q) => {
    const u = t.corner ? 'corner' as const : t.k === 'sp' ? { sp: t.n! } : 'st' as const;
    const w = work[q];
    if (!w.make || !w.make.length) {
      if (t.corner) throw new Error('c2c border: a compiler corner cannot be skipped');
      sim.skip(u);
    } else sim.into(u, w.make);
    if (w.picot) sim.picot();
  });
  sim.join();
  return sim.finish();
}

function c2cLayer(list: Tok[], layer: BorderLayer, corner: Make[], P: ParamSet): RoundResult {
  const kind = layer.kind;
  const st: StType = kind === 'crab' ? 'rsc' : kind === 'hdc' ? 'hdc' : kind === 'dc' || kind === 'shell' ? 'dc' : 'sc';
  if (kind === 'shell') return c2cRound(list, shellWork(list, corner), 'sc', P);
  const loop = kind === 'sc-blo' ? 'blo' as const : undefined;
  const group = corner.reduce((a, m) => a + ('st' in m ? m.n ?? 1 : 0), 0);
  const work: EntryWork[] = list.map((t) => {
    if (t.pc && kind === 'picot') return { make: corner };
    const n = t.pc ? group + (t.k === 'sp' ? t.n! - 1 : 0) : t.k === 'sp' ? t.n! : 1;
    return { make: [{ st, n, ...(loop ? { loop } : {}) }] };
  });
  if (kind === 'picot') {
    // a picot after every third sc along each physical side, kept away from the corners (as on a body in rows)
    for (const side of physicalSides(list).sides) side.forEach((q, i) => { if ((i + 1) % 3 === 0 && i + 2 < side.length) work[q].picot = true; });
  }
  // crab stitch walks the round below backwards (a reversed round, notation.md 3.14)
  return c2cRound(list, work, st, P, kind === 'crab');
}

/**
 * Shell edging on a C2C list: on each physical side `sc, [sk 2, 5 dc, sk 2, sc] × m` (6m + 1
 * entries), the corner fan into each physical corner. Every entry the pattern reaches is worked
 * as in rows; a compiler corner must fall on an sc or a shell (`shellFits`).
 */
function shellWork(list: Tok[], corner: Make[]): EntryWork[] {
  const work: EntryWork[] = list.map(() => ({}));
  const { pcs, sides } = physicalSides(list);
  for (const q of pcs) work[q] = { make: corner };
  for (const side of sides) side.forEach((q, i) => {
    const t = list[q];
    if (i % 6 === 0) work[q] = { make: [{ st: 'sc', n: t.k === 'sp' ? t.n : 1 }] };
    else if (i % 6 === 3) work[q] = { make: [{ st: 'dc', n: 5 }] };
  });
  return work;
}

/** Every physical side 6m + 1 entries and every compiler corner on a side at an sc or a shell. */
function shellFits(list: Tok[]): boolean {
  const { pcs, sides } = physicalSides(list);
  if (pcs.length !== 4) return false;
  return sides.every((side) => side.length % 6 === 1 && side.every((q, i) => !list[q].corner || i % 3 === 0));
}

/**
 * The sc set-up round before a C2C shell edging: like a plain sc round with `corner` at the physical
 * corners, but each side's count is moved to 6m + 1 and the compiler's extra corner on it (the end
 * of the first or last tile, a stitch or two before a physical corner) is moved to an sc or shell
 * position — by working 2 sc into some stitches (or sc2tog) before and after it, spread out. The
 * smallest change that fits is chosen; `adjust` is the course length the changes add along the sides.
 */
function c2cShellSetup(list: Tok[], corner: Make[], P: ParamSet): (RoundResult & { adjust: number }) | null {
  const { pcs, sides } = physicalSides(list);
  if (pcs.length !== 4) return null;
  const half = corner.reduce((a, m) => a + ('st' in m ? m.n ?? 1 : 0), 0);
  // a corner group of g sc marks its middle (the later of two): before it floor(g/2) sc, after it ceil(g/2) - 1
  const gBefore = Math.floor(half / 2), gAfter = Math.ceil(half / 2) - 1;
  const w = scWidth(P);
  const add = list.map(() => 0);
  let adjust = 0;
  /** +k: 2 sc into k entries spread evenly; -k: sc2tog over k pairs of plain stitches. The changes, or null. */
  const spread = (idx: number[], k: number): Map<number, number> | null => {
    const out = new Map<number, number>();
    if (!k) return out;
    const ok = idx.filter((q) => !list[q].corner && !list[q].pc && list[q].k === 'st');
    if (k > 0) {
      if (!ok.length) return null;
      for (let j = 0; j < k; j++) { const q = ok[Math.min(ok.length - 1, Math.floor(((j + 0.5) * ok.length) / k))]; out.set(q, (out.get(q) ?? 0) + 1); }
      return out;
    }
    const pairs: number[] = [];
    for (let i = 0; i + 1 < idx.length; i++) if (ok.includes(idx[i]) && ok.includes(idx[i + 1]) && idx[i + 1] === idx[i] + 1) { pairs.push(idx[i]); i++; }
    if (pairs.length < -k) return null;
    for (let j = 0; j < -k; j++) out.set(pairs[Math.floor(((j + 0.5) * pairs.length) / -k)], -1);
    return out;
  };
  const apply = (m: Map<number, number>) => { for (const [q, v] of m) add[q] = v; };
  const len = (idx: number[]) => idx.reduce((a, q) => a + (list[q].k === 'sp' ? list[q].n! : 1), 0);
  for (const side of sides) {
    const s0 = len(side) + gAfter + gBefore;
    const strayAt = side.findIndex((q) => list[q].corner);
    const pre = strayAt < 0 ? side : side.slice(0, strayAt), post = strayAt < 0 ? [] : side.slice(strayAt + 1);
    const q0 = gAfter + len(pre);
    // a stitches added before the stray corner, b after: (q0 + a) % 3 == 0 and (s0 + a + b) % 6 == 1
    const cands: [number, number][] = [];
    for (const a of [0, 1, 2, 3, -1, -2, -3]) for (const b of strayAt < 0 ? [0] : [0, 1, -1, 2, -2, 3, -3]) {
      if (strayAt >= 0 && (((q0 + a) % 3) + 3) % 3 !== 0) continue;
      if ((((s0 + a + b - 1) % 6) + 6) % 6 !== 0) continue;
      cands.push([a, b]);
    }
    cands.sort((x, y) => Math.abs(x[0]) + Math.abs(x[1]) - Math.abs(y[0]) - Math.abs(y[1]));
    let done = false;
    for (const [a, b] of cands) {
      const ma = spread(pre, a), mb = spread(post, b);
      if (!ma || !mb) continue;
      apply(ma); apply(mb);
      adjust += (a + b) * w;
      done = true;
      break;
    }
    if (!done) return null;
  }
  const sim = new RoundSim(list, P, true);
  sim.turning('sc');
  for (let q = 0; q < list.length; q++) {
    const t = list[q];
    const u = t.corner ? 'corner' as const : t.k === 'sp' ? { sp: t.n! } : 'st' as const;
    if (t.pc) { sim.into(u, corner); continue; }
    if (add[q] < 0) { sim.tog('sc', 2); q++; continue; }
    sim.into(u, [{ st: 'sc', n: (t.k === 'sp' ? t.n! : 1) + add[q] }]);
  }
  sim.join();
  const res = sim.finish();
  return shellFits(res.next) ? { ...res, adjust } : null;
}
