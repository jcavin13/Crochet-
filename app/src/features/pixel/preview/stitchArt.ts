/**
 * Pictures of single stitches for the yarn preview: the app's own yarn paths (sim/yarnPaths.ts, the
 * same ones the 3D view draws) followed on a small flat piece and shaded into a small image.
 * Pure: numbers in, numbers out. The preview lays these pictures side by side.
 */
import { DRAW, placeFrames, type YarnModel } from '@/features/sim/yarnFrames';
import { finishStrands, StitchPen, STRIDE, Strands, type Tubes } from '@/features/sim/yarnPaths';
import type { StitchArt } from './layout';

/** Slightly different copies of every stitch: hand-made work is never quite even. */
export const VARIANTS = 3;

interface Spec { kind: number; wraps: number; loop: number; count: number; height: number; into: number[] }

/** The yarn of one stitch standing among plain neighbours: x to the right, y up, z towards the viewer; its top at (0, 0). */
export function stitchTubes(art: StitchArt, r: number, variant = 0): Tubes {
  const out = new Strands();
  if (art.kind === 'tile') {
    // ch 3 (0.7 as wide as a stitch) and 3 dc, in the order they are made
    const unit = art.pitch / 3.7;
    const dir = art.front ? -1 : 1;
    const x0 = -dir * 0.5 * art.pitch;
    drawChain(out, { pitch: art.height / 3, front: art.front, at: [0, 1, 2].map((k) => [x0 + dir * 0.35 * unit, -art.height + ((k + 0.5) * art.height) / 3]), r, variant });
    for (let k = 0; k < 3; k++) {
      drawPost(out, { ...art, kind: 'post', pitch: unit }, r, variant + k, x0 + dir * (1.2 + k) * unit);
    }
  } else if (art.kind === 'chain') {
    drawChain(out, { pitch: art.pitch, front: art.front, r, variant, at: null });
  } else {
    drawPost(out, art, r, variant, 0);
  }
  return finishStrands(out);
}

function model(specs: Spec[], rows: number[], pitch: number, r: number): YarnModel {
  const n = specs.length;
  const legs = specs.flatMap((s) => s.into);
  const m: YarnModel = {
    n, r,
    kind: Uint8Array.from(specs, (s) => s.kind),
    prev: Int32Array.from(specs, (_, i) => (i > 0 && rows[i - 1] === rows[i] ? i - 1 : -1)),
    next: Int32Array.from(specs, (_, i) => (i + 1 < n && rows[i + 1] === rows[i] ? i + 1 : -1)),
    runsOn: Uint8Array.from(specs, (_, i) => (i + 1 < n && rows[i + 1] === rows[i] ? 1 : 0)),
    round: Int32Array.from(rows),
    wraps: Uint8Array.from(specs, (s) => s.wraps),
    width: new Float32Array(n).fill(pitch),
    height: Float32Array.from(specs, (s) => s.height),
    legStart: new Int32Array(n + 1),
    legAt: Int32Array.from(legs),
    legSlot: new Float32Array(legs.length),
    legShare: new Uint8Array(legs.length).fill(1),
    loop: Uint8Array.from(specs, (s) => s.loop),
    face: new Int8Array(n).fill(1),
    cross: new Int8Array(n),
    held: new Int32Array(n).fill(-1),
    count: Uint8Array.from(specs, (s) => s.count),
    tch: new Uint8Array(n),
    ring: new Uint8Array(n),
    ringPadded: new Uint8Array(n),
    nParticles: n,
    between: new Uint8Array(n),
    over: [],
  };
  specs.forEach((s, i) => { m.legStart[i + 1] = m.legStart[i] + s.into.length; });
  return m;
}

/** Frames on flat work: the course runs along `c`, the stitch stands along `u`, its right side is `n`. */
function flatten(f: ReturnType<typeof placeFrames>, c: [number, number], front: boolean) {
  const side = front ? 1 : -1;
  // U = C × N, so that (C, U, N) is square and right-handed as the drawing expects
  const u = [c[1] * side, -c[0] * side];
  for (let i = 0; i < f.model.n; i++) {
    f.C.set([c[0], c[1], 0], 3 * i);
    f.U.set([u[0], u[1], 0], 3 * i);
    f.N.set([0, 0, side], 3 * i);
  }
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function drawPost(out: Strands, art: StitchArt, r: number, variant: number, x: number) {
  const { pitch, height: h, front } = art;
  const dir = front ? -1 : 1;
  const plain = (into: number[]): Spec => ({ kind: DRAW.post, wraps: 0, loop: 0, count: 1, height: h, into });
  const specs: Spec[] = [];
  const rows: number[] = [];
  const pos: number[] = [];
  // `variant` stitches come first only to number the others differently (their unevenness follows the number)
  for (let v = 0; v < variant; v++) { specs.push(plain([])); rows.push(-1); pos.push(NaN, NaN, NaN); }
  const at = (row: number, k: number) => variant + 5 * row + k;
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 5; k++) {
      specs.push(plain(row ? [at(row - 1, k)] : []));
      rows.push(row);
      pos.push(x + dir * (k - 2) * pitch, (row - 2) * h, 0);
    }
  }
  const i = at(2, 2);
  const s = specs[i];
  s.wraps = art.wraps;
  s.loop = art.loop;
  s.height = art.own;
  if (art.kind === 'bobble') { s.kind = DRAW.cluster; s.count = 5; s.into = Array<number>(5).fill(at(1, 2)); }
  if (art.kind === 'popcorn') { s.kind = DRAW.popcorn; s.count = 5; }
  if (art.kind === 'puff') { s.kind = DRAW.puff; s.count = 4; }
  if (art.crowded) {
    // the pen keeps a gap between bulges; they touch, so the ones beside it are set a little apart
    for (const k of [1, 3]) { specs[at(2, k)] = { ...s }; pos[3 * at(2, k)] += dir * (k - 2) * 0.5 * pitch; }
  }
  const m = model(specs, rows, pitch, r);
  // the thread that comes over from the stitch before is seen only on the back of the work
  if (front || art.edge === 'first') m.prev[i] = -1;
  // the last stitch of a row has nothing to run on to
  if (art.edge === 'last') { m.next[i] = -1; m.runsOn[i] = 0; }
  m.face.fill(front ? 1 : -1);   // bulges are pushed out to the side of the picture
  const f = placeFrames(m, pos, IDENTITY);
  flatten(f, [dir, 0], front);
  new StitchPen(f, out).draw(i, true);
}

function drawChain(out: Strands, o: { pitch: number; front: boolean; r: number; variant: number; at: [number, number][] | null | number[][] }) {
  const up = !!o.at;
  const list = o.at ?? [0];
  const n = list.length + 2;
  const dir = o.front ? -1 : 1;
  const pad = o.variant;
  const specs: Spec[] = [];
  const rows: number[] = [];
  const pos: number[] = [];
  for (let v = 0; v < pad; v++) { specs.push({ kind: DRAW.chain, wraps: 0, loop: 0, count: 1, height: o.pitch, into: [] }); rows.push(-1); pos.push(NaN, NaN, NaN); }
  for (let k = 0; k < n; k++) {
    specs.push({ kind: DRAW.chain, wraps: 0, loop: 0, count: 1, height: o.pitch, into: [] });
    rows.push(0);
    if (up) { const p = (o.at as number[][])[0]; pos.push(p[0], p[1] + (k - 1) * o.pitch, 0); } else pos.push(dir * (k - 1) * o.pitch, 0, 0);
  }
  const f = placeFrames(model(specs, rows, o.pitch, o.r), pos, IDENTITY);
  flatten(f, up ? [0, 1] : [dir, 0], o.front);
  const pen = new StitchPen(f, out);
  for (let k = 0; k < list.length; k++) { if (!up) f.model.prev[pad + 1 + k] = -1; pen.draw(pad + 1 + k, true); }
}

/** A stitch picture without its colour: brightness (128 = the yarn's own colour) and cover, 0–255. */
export interface Shade {
  w: number;
  h: number;
  /** where the top of the stitch is, px from the left and from the top */
  ox: number;
  oy: number;
  data: Uint8Array;
}

const LIGHT = [-0.36, 0.52, 0.775];
const PLIES = 4;
const TWIST = 0.8;

const ramp = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Shade the yarn of a stitch at `scale` px per mm: the nearest strand wins, lit from the top left. */
export function shadeTubes(t: Tubes, art: StitchArt, r: number, scale: number): Shade {
  // thick strands are smooth enough without averaging
  const FINE = r * scale > 7 ? 1 : 2;
  const S = scale * FINE;
  // a post stitch goes round the back of the stitch below: the yarn behind that one is out of sight
  const hidden = art.loop >= 3 ? -art.height + 0.2 * r : -Infinity;
  const bulge = art.kind === 'bobble' || art.kind === 'popcorn' || art.kind === 'puff';
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, back = Infinity, near = -Infinity;
  for (let q = 0; q < t.points; q++) {
    const o = STRIDE * q, x = t.data[o], y = t.data[o + 1], z = t.data[o + 2], R = 1.35 * t.data[o + 3];
    x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R); y0 = Math.min(y0, y - R); y1 = Math.max(y1, y + R);
    back = Math.min(back, z); near = Math.max(near, z);
  }
  if (!t.points) return { w: 1, h: 1, ox: 0, oy: 0, data: new Uint8Array(2) };
  const ox = Math.ceil(-x0 * scale) + 1, oy = Math.ceil(y1 * scale) + 1;
  const w = ox + Math.ceil(x1 * scale) + 1, h = oy + Math.ceil(-y0 * scale) + 1;
  const W = w * FINE, H = h * FINE, OX = ox * FINE, OY = oy * FINE;
  const depth = new Float32Array(W * H).fill(-Infinity);
  const light = new Float32Array(W * H);
  // how deep in the work the yarn lies: deeper is darker. A bulge is rounded over its own depth
  const [deep, high] = bulge ? [back, back + 0.85 * (near - back)] : [-2.6 * r, 3.4 * r];
  for (let q = 0; q + 1 < t.points; q++) {
    if (t.node[q] < 0) continue;
    const D = t.data, a = STRIDE * q, b = a + STRIDE;
    const len = Math.hypot(D[b] - D[a], D[b + 1] - D[a + 1], D[b + 2] - D[a + 2]);
    const steps = Math.max(1, Math.ceil((len * S) / Math.max(0.8, 0.12 * Math.min(D[a + 3], D[b + 3]) * S)));
    for (let e = 0; e < steps; e++) {
      const s = e / steps, u = 1 - s;
      const k0 = (1 + 2 * s) * u * u, k1 = s * u * u * len, k2 = s * s * (3 - 2 * s), k3 = -s * s * u * len;
      const p = (d: number) => k0 * D[a + d] + k1 * D[a + 8 + d] + k2 * D[b + d] + k3 * D[b + 8 + d];
      const px = p(0) * S + OX, py = OY - p(1) * S, pz = p(2);
      const R = (u * D[a + 3] + s * D[b + 3]) * S;
      const run = u * D[a + 7] + s * D[b + 7];
      let tx = u * D[a + 8] + s * D[b + 8], ty = u * D[a + 9] + s * D[b + 9];
      const flat = Math.hypot(tx, ty);
      if (flat > 0.05) { tx /= flat; ty /= flat; } else { tx = 0; ty = 1; }
      if (pz < 0 && p(1) < hidden) continue;
      const shade = 0.52 + 0.54 * ramp(deep, high, pz);
      const X0 = Math.max(0, Math.ceil(px - R)), X1 = Math.min(W - 1, Math.floor(px + R));
      const Y0 = Math.max(0, Math.ceil(py - R)), Y1 = Math.min(H - 1, Math.floor(py + R));
      for (let Y = Y0; Y <= Y1; Y++) {
        for (let X = X0; X <= X1; X++) {
          const nx = (X - px) / R, ny = (py - Y) / R, d2 = nx * nx + ny * ny;
          if (d2 > 1) continue;
          const nz = Math.sqrt(1 - d2), z = pz + (nz * R) / S, o = Y * W + X;
          if (z <= depth[o]) continue;
          depth[o] = z;
          // the plies: grooves winding round the strand
          const across = Math.max(-1, Math.min(1, -nx * ty + ny * tx));
          const groove = Math.abs(Math.cos(0.5 * PLIES * (Math.asin(across) + TWIST * run)));
          const lit = 0.5 + 0.62 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          light[o] = lit * shade * (0.72 + 0.3 * ramp(0, 0.6, groove));
        }
      }
    }
  }
  const data = new Uint8Array(2 * w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, cover = 0;
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
        const o = (y * FINE + j) * W + x * FINE + i;
        if (depth[o] > -Infinity) { sum += light[o]; cover++; }
      }
      const o = 2 * (y * w + x);
      data[o] = cover ? Math.min(255, Math.round((128 * sum) / cover)) : 0;
      data[o + 1] = Math.round((255 * cover) / (FINE * FINE));
    }
  }
  return { w, h, ox, oy, data };
}

/** The picture in a yarn colour, as RGBA. */
export function tint(s: Shade, hex: string): Uint8ClampedArray<ArrayBuffer> {
  const v = parseInt(hex.replace('#', ''), 16) || 0;
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const out = new Uint8ClampedArray(4 * s.w * s.h);
  for (let q = 0; q < s.w * s.h; q++) {
    const b = s.data[2 * q] / 128;
    // a little light comes off even black yarn, so that its stitches can be told apart
    for (let k = 0; k < 3; k++) out[4 * q + k] = rgb[k] * b + 26 * Math.max(0, b - 0.45);
    out[4 * q + 3] = s.data[2 * q + 1];
  }
  return out;
}
