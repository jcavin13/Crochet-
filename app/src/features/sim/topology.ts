// Render topology of a spring network: what to draw between which particles, and colours.
// Pure (no three.js) so the SVG fallback and the WebGL scene share it.
import { ringsUnder, roundLayers, type Network } from '@/core/sim';
import type { RoundClass } from '@/core/flatness';
import { yarnPrev } from '@/core/project';

export type ColorBy = 'round' | 'strain' | 'flatness' | 'yarn' | 'piece';

export interface Segments {
  /** particle indices of the two ends (a → b; for stitches a = anchor, b = the stitch top) */
  a: Int32Array;
  b: Int32Array;
  radius: Float32Array;
  /** round used for colouring */
  round: Int32Array;
  /** spring index between a and b, or -1 */
  spring: Int32Array;
  /** 1 = slack chain yarn (chain-space loop) or turning chain / slip stitch (drawn thinner, muted) */
  light: Uint8Array;
  /**
   * Joins of a project: 1 = a join-as-you-go slip stitch into its neighbour, 2 = a crocheted seam
   * stitch (sc / sl st seam: a ridge), 3 = a sewn seam's thread (whip stitch, mattress); 0 otherwise.
   */
  join: Uint8Array;
  count: number;
}

export interface Topology {
  nNodes: number;
  nParticles: number;
  nRounds: number;
  /** per round: 1 = a border round worked round rows (tinted distinctly) */
  border: Uint8Array;
  /** stitch posts: anchor → top, one per (node, anchor particle) */
  stitches: Segments;
  /** the yarn along the course: node i−1 → i */
  yarn: Segments;
  /** stitch tops */
  nodeRadius: Float32Array;
  nodeRound: Int32Array;
  /** mean course width (scale for markers) */
  wbar: number;
  /**
   * Picots, drawn as small closed loops of their chains standing off their base stitch (a picot is
   * one graph node, at the picot's tip; drawing the yarn through it made a picot pair look like a
   * bowtie). `base`: the stitch the picot is made on (the last non-picot node before it).
   */
  picots: { node: Int32Array; base: Int32Array; chains: Uint8Array; round: Int32Array; count: number };
  /** Chain width (picot loop size). */
  wch: number;
  /** Projects: piece index per node (0 for a single piece), number of pieces, join node kind (Segments.join). */
  piece: Int32Array;
  nPieces: number;
  joinNode: Uint8Array;
  /**
   * Layered pieces (physics.md §7.1 E2L): per round its tier, 0 for the front one (rounds worked
   * behind start a new tier); per particle the same (space particles: their round's). nLayers 1:
   * not layered (projects never are).
   */
  layer: Uint8Array;
  particleLayer: Uint8Array;
  nLayers: number;
  /** the second layer is rings made mid-row that lie under the row worked across them (N52), not a tier of rounds */
  ringLayer: boolean;
}

function segs(list: { a: number; b: number; r: number; round: number; spring: number; light: number; join?: number }[]): Segments {
  return {
    a: Int32Array.from(list, (s) => s.a), b: Int32Array.from(list, (s) => s.b),
    radius: Float32Array.from(list, (s) => s.r), round: Int32Array.from(list, (s) => s.round),
    spring: Int32Array.from(list, (s) => s.spring), light: Uint8Array.from(list, (s) => s.light),
    join: Uint8Array.from(list, (s) => s.join ?? 0),
    count: list.length,
  };
}

export function buildTopology(net: Network): Topology {
  const g = net.graph;
  const n = net.nNodes;
  const P = net.nParticles;
  const pair = new Map<number, number>();
  for (let s = 0; s < net.m; s++) pair.set(net.I[s] * P + net.J[s], s);
  const springOf = (a: number, b: number) => pair.get(Math.min(a, b) * P + Math.max(a, b)) ?? -1;
  const chsp = new Uint8Array(n);
  for (const sp of g.spaces) if (sp.kind === 'chsp') for (const c of sp.chains) chsp[c] = 1;
  let wsum = 0;
  for (let i = 0; i < n; i++) wsum += net.width[i];
  const wbar = n ? wsum / n : 1;

  // projects: piece per node, join nodes (join-as-you-go slip stitches, seam stitches, sewn seams)
  const proj = net.project;
  const piece = new Int32Array(n);
  if (proj) for (let i = 0; i < n; i++) piece[i] = proj.pieceOf[i];
  const joinNode = new Uint8Array(n);
  if (proj) {
    for (const i of proj.joinNodes) joinNode[i] = 1;
    for (let i = 0; i < n; i++) if (proj.seam[i]) joinNode[i] = g.nodes[i].tag === 'sewn' ? 3 : 2;
  }
  const stitches: Parameters<typeof segs>[0] = [];
  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i];
    const thin = nd.type === 'slst' || nd.type === 'ch';
    for (const p of net.anchors[i]) {
      const cross = joinNode[i] && p < n && piece[p] !== piece[i] ? joinNode[i] : joinNode[i] >= 2 ? joinNode[i] : 0;
      // a seam stitch stands as a ridge (thick), a sewn seam is a thin thread, a join slip stitch a short bead link
      const r = cross === 2 ? 0.2 * wbar : cross === 3 ? 0.06 * wbar : (thin ? 0.09 : 0.16) * Math.min(net.width[i], wbar * 1.5);
      stitches.push({ a: p, b: i, r, round: nd.round, spring: springOf(i, p), light: thin && !cross ? 1 : 0, join: cross });
    }
  }
  const yarn: Parameters<typeof segs>[0] = [];
  const isPicot = (i: number) => g.nodes[i].type === 'picot';
  // a sewn seam's thread zigzags: from the second edge of one stitch to the first edge of the next
  if (proj) for (let i = 0; i < n; i++) {
    if (joinNode[i] !== 3) continue;
    const q = yarnPrev(g, i);
    if (q === undefined || joinNode[q] !== 3 || net.anchors[q].length < 2 || !net.anchors[i].length) continue;
    yarn.push({ a: net.anchors[q][1], b: net.anchors[i][0], r: 0.06 * wbar, round: g.nodes[i].round, spring: -1, light: 0, join: 3 });
  }
  for (let i = 1; i < n; i++) {
    const nd = g.nodes[i];
    if (isPicot(i)) continue;
    // the yarn runs past picots: from the last node before a run of picots to the node after it;
    // never across a piece boundary (spec/project.md: every piece starts a new yarn)
    const prev = (k: number) => yarnPrev(g, k) ?? -1;
    let a = prev(i);
    if (a < 0) continue;
    while (a > 0 && isPicot(a) && prev(a) >= 0) a = prev(a);
    if (joinNode[i] === 3) continue;   // a sewn seam's thread is drawn as its zigzag
    if (isPicot(a) || g.nodes[a].round !== nd.round && a !== i - 1) continue;
    const light = chsp[i] || chsp[a] || nd.role === 'tch' || g.nodes[a].role === 'tch' ? 1 : 0;
    yarn.push({ a, b: i, r: (light ? 0.075 : 0.1) * wbar, round: nd.round, spring: springOf(a, i), light });
  }
  const pn: number[] = [], pb: number[] = [], pc: number[] = [], pr: number[] = [];
  for (let i = 1; i < n; i++) {
    if (!isPicot(i)) continue;
    let b = yarnPrev(g, i) ?? -1;
    while (b > 0 && isPicot(b)) b = yarnPrev(g, b) ?? -1;
    if (b < 0 || isPicot(b)) continue;
    pn.push(i); pb.push(b); pc.push(Math.max(2, Math.min(12, g.nodes[i].chains ?? 3))); pr.push(g.nodes[i].round);
  }
  const picots = { node: Int32Array.from(pn), base: Int32Array.from(pb), chains: Uint8Array.from(pc), round: Int32Array.from(pr), count: pn.length };
  const wch = net.params.stitches.ch?.width ?? wbar;
  const nodeRadius = new Float32Array(n);
  const nodeRound = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const t = g.nodes[i].type;
    nodeRadius[i] = t === 'picot' ? 0 : joinNode[i] === 1 ? 0.24 * wbar : (t === 'ch' || t === 'slst' ? 0.12 : 0.2) * Math.min(net.width[i], wbar * 1.5);
    nodeRound[i] = g.nodes[i].round;
  }
  const border = Uint8Array.from(g.rounds.map((_, r) => (net.outline?.roundKind[r] === 'border' ? 1 : 0)));
  const lay = proj ? null : roundLayers(g);
  const layer = Uint8Array.from(g.rounds.map((_, r) => (lay ? Math.min(255, lay.layer[r]) : 0)));
  const particleLayer = new Uint8Array(P);
  for (let p = 0; p < P; p++) { const r = net.particleRound[p]; particleLayer[p] = r >= 0 && r < layer.length ? layer[r] : 0; }
  // N52: a ring the next row passes over lies one layer behind it, with the centre its stitches are worked into
  const under = lay && lay.count === 1 ? ringsUnder(net) : [];
  for (const q of under) for (const i of q.nodes) { particleLayer[i] = 1; for (const a of net.anchors[i]) if (a >= n) particleLayer[a] = 1; }
  return {
    nNodes: n, nParticles: P, nRounds: g.rounds.length, border, stitches: segs(stitches), yarn: segs(yarn), nodeRadius, nodeRound, wbar, picots, wch,
    piece, nPieces: proj ? proj.pieces.length : 1, joinNode, layer, particleLayer, nLayers: under.length ? 2 : lay ? lay.count : 1, ringLayer: under.length > 0,
  };
}

/** Segments per drawn picot loop. */
export const PICOT_SEGS = 12;

/**
 * Picot loops in view space (after rotation R, axis up = +Y): for each picot, PICOT_SEGS + 1 points
 * of a closed teardrop from its base stitch out to the picot's tip, perimeter ≈ chains × w_ch. The
 * loop points from the base to the picot node (a spine picot at its ±50°/±60° layout direction, a
 * blocked picot at its pin); when the picot node sits on its base (an ordinary round), outwards from
 * the piece's centre. It lies in the piece's plane (horizontal in view space). Writes
 * 3·(PICOT_SEGS + 1) numbers per picot into `out` (NaN when not placed).
 */
export function picotLoops(t: Topology, pos: ArrayLike<number>, R: number[], centre: [number, number, number], out: Float32Array): Float32Array {
  const K = PICOT_SEGS + 1;
  const tr = (p: number): [number, number, number] => {
    const x = pos[3 * p], y = pos[3 * p + 1], z = pos[3 * p + 2];
    return [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
  };
  for (let k = 0; k < t.picots.count; k++) {
    const o = 3 * K * k;
    const B = tr(t.picots.base[k]), T = tr(t.picots.node[k]);
    if (!Number.isFinite(B[0]) || !Number.isFinite(T[0])) { out.fill(NaN, o, o + 3 * K); continue; }
    const C = t.picots.chains[k] * t.wch;
    let ux = T[0] - B[0], uy = T[1] - B[1], uz = T[2] - B[2];
    let d = Math.hypot(ux, uy, uz);
    if (d < 0.25 * C) { ux = B[0] - centre[0]; uy = 0; uz = B[2] - centre[2]; const m = Math.hypot(ux, uz); if (m > 1e-9) { ux /= m; uz /= m; } else { ux = 1; uz = 0; } d = 0; }
    else { ux /= d; uy /= d; uz /= d; }
    // length: the picot reaches its node when pinned/laid out, else about a third of its perimeter
    const L = d > 0 ? Math.min(d, 0.48 * C) : 0.36 * C;
    const W = Math.max(0.25 * L, (2 * C) / Math.PI - L);
    // side vector: in the horizontal plane, perpendicular to u
    let vx = -uz, vy = 0, vz = ux;
    const vm = Math.hypot(vx, vy, vz);
    if (vm < 1e-6) { vx = 1; vy = 0; vz = 0; } else { vx /= vm; vz /= vm; }
    for (let j = 0; j < K; j++) {
      const th = (2 * Math.PI * j) / PICOT_SEGS;
      const s = (L * (1 - Math.cos(th))) / 2;
      const w = (W / 2) * Math.sin(th) * Math.sqrt((1 - Math.cos(th)) / 2);
      out[o + 3 * j] = B[0] + s * ux + w * vx;
      out[o + 3 * j + 1] = B[1] + s * uy + w * vy;
      out[o + 3 * j + 2] = B[2] + s * uz + w * vz;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// colours
// ---------------------------------------------------------------------------------------------
export type RGB = [number, number, number];

export interface Palette {
  roundA: RGB; roundB: RGB; chain: RGB; ink: RGB; muted: RGB;
  /** border rounds (rounds worked round rows) */
  borderA: RGB; borderB: RGB;
  flat: RGB; cup: RGB; ruffle: RGB; tension: RGB; compression: RGB; neutral: RGB;
  highlight: RGB; bg: RGB; dark: boolean;
  /** joins of a project: join slip stitches and seams */
  join: RGB;
}

export function parseColor(css: string, fallback: RGB = [0.5, 0.5, 0.5]): RGB {
  const s = css.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(s);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
  return fallback;
}

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const luminance = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const toCss = (c: RGB) => `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;

export function readPalette(el: Element = document.documentElement): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string, fb: RGB) => parseColor(cs.getPropertyValue(name) || '', fb);
  const bg = v('--surface-2', [0.97, 0.95, 0.9]);
  const dark = luminance(bg) < 0.35;
  const accent = v('--accent', [0.64, 0.25, 0.16]);
  const indigo = v('--indigo', [0.18, 0.31, 0.47]);
  const ink = v('--ink', [0.16, 0.14, 0.11]);
  return {
    roundA: accent,
    roundB: dark ? mix(indigo, [1, 1, 1], 0.25) : indigo,
    borderA: v('--shape-flat', [0, 0.48, 0.35]),
    borderB: mix(v('--shape-flat', [0, 0.48, 0.35]), dark ? [1, 1, 1] : ink, 0.4),
    chain: mix(ink, bg, 0.35),
    ink,
    muted: v('--ink-3', [0.48, 0.43, 0.37]),
    flat: v('--shape-flat', [0, 0.48, 0.35]),
    cup: v('--shape-cup', [0, 0.4, 0.64]),
    ruffle: v('--shape-ruffle', [0.76, 0.33, 0]),
    tension: v('--shape-ruffle', [0.76, 0.33, 0]),
    compression: v('--shape-cup', [0, 0.4, 0.64]),
    neutral: mix(ink, bg, 0.55),
    highlight: v('--warning', [0.54, 0.35, 0]),
    join: dark ? [0.95, 0.9, 0.8] : mix(ink, [0.2, 0.2, 0.25], 0.3),
    bg,
    dark,
  };
}

/** Strain mapped to full colour (±): the 95th percentile of |strain| of the shown state, within [1 %, 15 %]. */
export function strainScale(strain?: Float32Array, slack?: Uint8Array): number {
  if (!strain) return 0.1;
  const v: number[] = [];
  for (let s = 0; s < strain.length; s++) {
    const e = strain[s];
    if (!Number.isFinite(e) || (slack?.[s] && e < 0)) continue;
    v.push(Math.abs(e));
  }
  if (!v.length) return 0.1;
  v.sort((a, b) => a - b);
  return Math.min(0.15, Math.max(0.01, v[Math.floor(0.95 * (v.length - 1))]));
}

export interface ColorInputs {
  by: ColorBy;
  palette: Palette;
  /** per spring strain (NaN unknown) */
  strain?: Float32Array;
  /** per spring: 1 = tension-only (a chain): shortened it carries no force, so it is never shown compressed */
  slack?: Uint8Array;
  /** analytic class per round (for 'flatness') */
  roundClass?: RoundClass[];
  /** full-colour strain (default 0.1) */
  strainScale?: number;
  /** per round: 1 = border round (Topology.border) */
  border?: Uint8Array;
  /** 'yarn': per node, the colour of the yarn it is worked in (notation.md 3.10); null = default yarn */
  yarn?: (RGB | null)[];
  /** 'piece': piece per node (Topology.piece) */
  piece?: Int32Array;
  /** emphasise these nodes (a tapped join): the rest is dimmed */
  focus?: Set<number>;
  /** layered pieces: per round, the tier of a round covered by a tier in front of it (coveredRounds), else 0: faded */
  layer?: Uint8Array;
}

/** How far a tier behind the front one is faded towards the background (per tier, at most 0.6). */
export const BEHIND_FADE = 0.3;

function behindMix(col: RGB, round: number, c: ColorInputs): RGB {
  const L = c.layer && c.by !== 'strain' ? c.layer[round] ?? 0 : 0;
  return L > 0 ? mix(col, c.palette.bg, Math.min(0.6, BEHIND_FADE * L)) : col;
}

/** Distinct colours for pieces (tint by piece). */
const PIECE_HUES: RGB[] = [
  [0.80, 0.42, 0.30], [0.30, 0.52, 0.72], [0.45, 0.62, 0.35], [0.78, 0.62, 0.22],
  [0.58, 0.40, 0.68], [0.25, 0.62, 0.62], [0.82, 0.48, 0.58], [0.55, 0.50, 0.40],
];
export function pieceColor(k: number, p: Palette): RGB {
  const c = PIECE_HUES[((k % PIECE_HUES.length) + PIECE_HUES.length) % PIECE_HUES.length];
  return p.dark ? mix(c, [1, 1, 1], 0.15) : c;
}

function focusMix(col: RGB, inFocus: boolean, c: ColorInputs): RGB {
  if (!c.focus) return col;
  return inFocus ? mix(col, c.palette.highlight, 0.75) : mix(col, c.palette.bg, 0.6);
}

/** "#a3b18a" → RGB in 0..1 (null for anything else). */
export function hexRgb(hex: string | undefined): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

export function roundColor(r: number, nRounds: number, p: Palette, border = false): RGB {
  const base = border ? (r % 2 === 0 ? p.borderA : p.borderB) : r % 2 === 0 ? p.roundA : p.roundB;
  // gentle ramp so neighbouring rounds of the same colour are still distinguishable
  const t = nRounds > 1 ? r / (nRounds - 1) : 0;
  return mix(base, p.dark ? [1, 1, 1] : [1, 0.98, 0.94], 0.28 * t);
}

export function segmentColor(s: Segments, k: number, nRounds: number, c: ColorInputs, yarn: boolean): RGB {
  const f = c.focus;
  return focusMix(behindMix(segmentColor0(s, k, nRounds, c, yarn), s.round[k], c), !!f && (f.has(s.a[k]) || f.has(s.b[k])), c);
}

function segmentColor0(s: Segments, k: number, nRounds: number, c: ColorInputs, yarn: boolean): RGB {
  const p = c.palette;
  if (s.join[k] && c.by !== 'strain') return s.join[k] === 3 ? mix(p.join, p.ink, 0.5) : p.join;
  if (c.by === 'strain') {
    const q = s.spring[k];
    const e = q >= 0 && c.strain ? c.strain[q] : NaN;
    if (!Number.isFinite(e)) return p.neutral;
    // a slack chain shorter than its rest length is loose, not compressed (audit 2026-12-08)
    if (e < 0 && q >= 0 && c.slack?.[q]) return p.neutral;
    const t = Math.max(-1, Math.min(1, e / (c.strainScale ?? 0.1)));
    return t >= 0 ? mix(p.neutral, p.tension, t) : mix(p.neutral, p.compression, -t);
  }
  let col: RGB;
  if (c.by === 'yarn' && c.yarn) {
    const i = s.b[k] < c.yarn.length ? s.b[k] : s.a[k];
    col = c.yarn[i] ?? p.muted;
  } else if (c.by === 'flatness') {
    const cls = c.roundClass?.[s.round[k]];
    col = cls === 'flat' ? p.flat : cls === 'cup' ? p.cup : cls === 'ruffle' ? p.ruffle : p.muted;
  } else if (c.by === 'piece' && c.piece) {
    col = pieceColor(c.piece[s.b[k] < c.piece.length ? s.b[k] : s.a[k]], p);
  } else col = roundColor(s.round[k], nRounds, p, c.border?.[s.round[k]] === 1);
  if (s.light[k]) col = mix(col, p.chain, 0.55);
  else if (yarn) col = mix(col, p.ink, 0.25);
  return col;
}

export function nodeColor(t: Topology, i: number, c: ColorInputs): RGB {
  return focusMix(behindMix(nodeColor0(t, i, c), t.nodeRound[i], c), !!c.focus?.has(i), c);
}

function nodeColor0(t: Topology, i: number, c: ColorInputs): RGB {
  const p = c.palette;
  if (t.joinNode[i] && c.by !== 'strain') return p.join;
  if (c.by === 'strain') return p.neutral;
  if (c.by === 'piece') return mix(pieceColor(t.piece[i], p), p.ink, 0.12);
  if (c.by === 'yarn' && c.yarn) return mix(c.yarn[i] ?? p.muted, p.ink, 0.12);
  if (c.by === 'flatness') {
    const cls = c.roundClass?.[t.nodeRound[i]];
    return cls === 'flat' ? p.flat : cls === 'cup' ? p.cup : cls === 'ruffle' ? p.ruffle : p.muted;
  }
  return mix(roundColor(t.nodeRound[i], t.nRounds, p, t.border[t.nodeRound[i]] === 1), p.ink, 0.12);
}

/**
 * A blocked layered piece (E2L tiers): the tiers lie on top of each other, so each tier behind the
 * front one is drawn `dz` (default half the mean course width) further from the viewer per tier —
 * along −Y after `rotation`, the side away from a camera above. Display only: the solved positions,
 * the verdict and the pins are untouched. Returns the input when the piece is not layered.
 */
export function tierOffset(positions: Float32Array, t: Topology, rotation: number[], dz = 0.5 * t.wbar): Float32Array {
  if (t.nLayers <= 1) return positions;
  const out = Float32Array.from(positions);
  const ux = rotation[3], uy = rotation[4], uz = rotation[5];   // R maps (ux, uy, uz) to +Y
  const P = Math.min(t.particleLayer.length, Math.floor(out.length / 3));
  for (let p = 0; p < P; p++) {
    const L = t.particleLayer[p];
    if (!L) continue;
    out[3 * p] -= L * dz * ux; out[3 * p + 1] -= L * dz * uy; out[3 * p + 2] -= L * dz * uz;
  }
  return out;
}

/**
 * Which rounds of a blocked layered piece are covered by a tier in front of them: per round its tier
 * (Topology.layer) when its mean radius about the piece's centre (in the plane ⟂ to rotation's +Y)
 * is less than the largest radius of the tiers in front of it, else 0 — the second tier of a mat's
 * leaves is faded, the border worked round both tiers' points is not.
 */
export function coveredRounds(positions: Float32Array, t: Topology, rotation: number[]): Uint8Array {
  const out = new Uint8Array(t.nRounds);
  if (t.nLayers <= 1) return out;
  const ux = rotation[3], uy = rotation[4], uz = rotation[5];
  let cx = 0, cy = 0, cz = 0, m = 0;
  for (let i = 0; i < t.nNodes; i++) {
    const x = positions[3 * i];
    if (!Number.isFinite(x)) continue;
    cx += x; cy += positions[3 * i + 1]; cz += positions[3 * i + 2]; m++;
  }
  if (!m) return out;
  cx /= m; cy /= m; cz /= m;
  const sum = new Float64Array(t.nRounds), cnt = new Float64Array(t.nRounds);
  const maxTier = new Float64Array(t.nLayers);
  for (let i = 0; i < t.nNodes; i++) {
    const x = positions[3 * i];
    if (!Number.isFinite(x)) continue;
    const dx = x - cx, dy = positions[3 * i + 1] - cy, dz = positions[3 * i + 2] - cz;
    const along = dx * ux + dy * uy + dz * uz;
    const r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    const rd = t.nodeRound[i];
    sum[rd] += r; cnt[rd]++;
    const L = t.layer[rd];
    if (r > maxTier[L]) maxTier[L] = r;
  }
  for (let rd = 0; rd < t.nRounds; rd++) {
    const L = t.layer[rd];
    if (!L || !cnt[rd]) continue;
    let front = 0;
    for (let k = 0; k < L; k++) front = Math.max(front, maxTier[k]);
    if (sum[rd] / cnt[rd] < front) out[rd] = L;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// orientation: rotate the piece so that its axis points up (+Y), centred
// ---------------------------------------------------------------------------------------------
/** Row-major 3×3 rotation taking unit vector `axis` to +Y (shortest arc). */
export function rotationToY(axis: [number, number, number]): number[] {
  const [x, y, z] = axis;
  const n = Math.hypot(x, y, z) || 1;
  const a = [x / n, y / n, z / n];
  const b = [0, 1, 0];
  const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c = a[1];
  if (c < -0.999999) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const k = 1 / (1 + c);
  return [
    v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1],
    v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0],
    v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c,
  ];
}

/**
 * (A4, 2026-12-10) A piece worked in rows, drawn upright: R (the plane's normal → +Y) followed by a
 * turn about +Y that takes the rows' growth — the first row's centre to the last row's — to the
 * screen's up (−Z, the far side seen from the camera above), so the rows run across the screen and
 * Row 1 is at the bottom. Display only. null when there are not two rows with drawn stitches.
 */
export function uprightRows(rounds: readonly { kind: string; first: number; last: number }[], pos: ArrayLike<number>, R: number[]): number[] | null {
  const centre = (r: { first: number; last: number }): [number, number, number] | null => {
    let k = 0; const c = [0, 0, 0];
    for (let i = r.first; i <= r.last; i++) {
      const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      c[0] += x; c[1] += y; c[2] += z; k++;
    }
    return k ? [c[0] / k, c[1] / k, c[2] / k] : null;
  };
  const rows = rounds.filter((r) => r.kind === 'row' && r.first >= 0);
  if (rows.length < 2) return null;
  const a = centre(rows[0]), b = centre(rows[rows.length - 1]);
  if (!a || !b) return null;
  // in the screen plane (X, Z after R): the growth v, and the rows' direction u (each row's first
  // drawn stitch to its last, turned rows reversed to agree with the first)
  const xz = (d: number[]): [number, number] => [R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]];
  const [vx, vz] = xz([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  if (Math.hypot(vx, vz) < 1e-9) return null;
  let ux = 0, uz = 0;
  for (const r of rows) {
    let i = r.first, j = r.last;
    while (i < j && !Number.isFinite(pos[3 * i])) i++;
    while (j > i && !Number.isFinite(pos[3 * j])) j--;
    if (i >= j) continue;
    const [dx, dz] = xz([pos[3 * j] - pos[3 * i], pos[3 * j + 1] - pos[3 * i + 1], pos[3 * j + 2] - pos[3 * i + 2]]);
    const sg = ux * dx + uz * dz < 0 ? -1 : 1;
    ux += sg * dx; uz += sg * dz;
  }
  // turn about +Y by φ (x' = x cos φ + z sin φ, z' = −x sin φ + z cos φ): the rows across the screen,
  // turned half round when that puts the growth down the screen; without a row direction, the growth up
  let phi = Math.hypot(ux, uz) > 1e-9 ? Math.atan2(uz, ux) : Math.atan2(vx, -vz);
  if (-vx * Math.sin(phi) + vz * Math.cos(phi) > 0) phi += Math.PI;
  const c = Math.cos(phi), s = Math.sin(phi);
  const T = [c, 0, s, 0, 1, 0, -s, 0, c];
  const out: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push(T[3 * i] * R[j] + T[3 * i + 1] * R[3 + j] + T[3 * i + 2] * R[6 + j]);
  return out;
}

/** Bounding sphere (centre, radius) of the finite points of a flat [3n] array after rotation R. */
export function boundsOf(pos: ArrayLike<number>, count: number, R: number[]): { c: [number, number, number]; r: number } | null {
  let k = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (!Number.isFinite(x)) continue;
    const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z;
    k++;
    if (X < lo[0]) lo[0] = X; if (Y < lo[1]) lo[1] = Y; if (Z < lo[2]) lo[2] = Z;
    if (X > hi[0]) hi[0] = X; if (Y > hi[1]) hi[1] = Y; if (Z > hi[2]) hi[2] = Z;
  }
  if (!k) return null;
  const c: [number, number, number] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  let r = 0;
  for (let i = 0; i < count; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (!Number.isFinite(x)) continue;
    const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z;
    r = Math.max(r, Math.hypot(X - c[0], Y - c[1], Z - c[2]));
  }
  return { c, r: Math.max(r, 1e-3) };
}
