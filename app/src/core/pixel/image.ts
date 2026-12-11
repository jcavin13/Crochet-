/**
 * Pure RGBA image-to-grid conversion for rectangular and round pixel crochet.
 *
 * Pure TypeScript, zero DOM/Canvas dependencies. Accepts a flat RGBA array
 * (`Uint8ClampedArray | Uint8Array | number[]`, length >= imgW * imgH * 4).
 *
 * Supports:
 * - Physical aspect-ratio compensation (cover / contain / stretch) for rectangular grids;
 * - Polar annular-sector area supersampling for round grids;
 * - Palette reduction (map to a supplied yarn palette OR deterministic k-means++ extraction);
 * - Optional Floyd–Steinberg dithering (OFF by default — dithering creates 1-cell speckles);
 * - Optional noise clean-up / despeckling (removes isolated 1-cell islands);
 * - Filet luminance thresholding (manual or Otsu automatic) and relief stitch binning.
 */
import { KEYS, type PaletteColor } from '../blanket/colors';
import { prng } from '../generate/random';
import type { ParamSet } from '../params';
import { createRoundGrid } from './planner';
import {
  cellKey,
  createRectGrid,
  rectCellAspect,
  type BaseStitch,
  type CellMode,
  type CellValue,
  type LeanRemedy,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from './types';

export type RGB = [number, number, number];

/** Parse `#rrggbb` or `#rgb` into `[r, g, b]` (0..255). */
export function hexToRgb(hex: string): RGB {
  const clean = hex.replace(/^#/, '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** Perceptual redmean-weighted squared RGB distance (fast, zero-dependency). */
export function rgbDistanceSq(a: RGB, b: RGB): number {
  const rMean = 0.5 * (a[0] + b[0]);
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
}

/** Perceived luminance in [0, 255] (Rec. 709). */
export function luminance([r, g, b]: RGB): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Nearest palette entry index under perceptual redmean distance. */
function nearestPaletteIndex(rgb: RGB, palRgb: RGB[]): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < palRgb.length; i++) {
    const d = rgbDistanceSq(rgb, palRgb[i]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Deterministic k-means++ palette extraction from sampled RGB points. */
export function extractPalette(samples: RGB[], maxColors: number, seed = 42): PaletteColor[] {
  const K = Math.max(2, Math.min(KEYS.length, Math.floor(maxColors)));
  if (!samples.length) {
    return [
      { key: 'A', name: 'Light', hex: '#f4f1ea' },
      { key: 'B', name: 'Dark', hex: '#2e3440' },
    ];
  }
  const rnd = prng(seed);
  // Seed first centre deterministically by darkest or mid-sample via PRNG
  const centers: RGB[] = [samples[Math.floor(rnd() * samples.length)].slice() as RGB];
  const dists = new Float64Array(samples.length);

  while (centers.length < K) {
    let total = 0;
    for (let i = 0; i < samples.length; i++) {
      let minD = Infinity;
      for (const c of centers) {
        const d = rgbDistanceSq(samples[i], c);
        if (d < minD) minD = d;
      }
      dists[i] = minD;
      total += minD;
    }
    if (total <= 1e-6) break;
    let target = rnd() * total;
    let chosen = samples.length - 1;
    for (let i = 0; i < samples.length; i++) {
      target -= dists[i];
      if (target <= 0) {
        chosen = i;
        break;
      }
    }
    centers.push(samples[chosen].slice() as RGB);
  }

  // Run 12 Lloyd iterations
  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 12; iter++) {
    let changed = false;
    for (let i = 0; i < samples.length; i++) {
      const idx = nearestPaletteIndex(samples[i], centers);
      if (assign[i] !== idx) {
        assign[i] = idx;
        changed = true;
      }
    }
    if (!changed && iter > 0) break;
    const sumR = new Float64Array(centers.length);
    const sumG = new Float64Array(centers.length);
    const sumB = new Float64Array(centers.length);
    const cnt = new Int32Array(centers.length);
    for (let i = 0; i < samples.length; i++) {
      const a = assign[i];
      sumR[a] += samples[i][0];
      sumG[a] += samples[i][1];
      sumB[a] += samples[i][2];
      cnt[a]++;
    }
    for (let c = 0; c < centers.length; c++) {
      if (cnt[c] > 0) {
        centers[c] = [sumR[c] / cnt[c], sumG[c] / cnt[c], sumB[c] / cnt[c]];
      }
    }
  }

  // Sort from lightest to darkest so key A is typically background/light
  centers.sort((a, b) => luminance(b) - luminance(a));
  return centers.map((rgb, i) => ({
    key: KEYS[i],
    name: `Color ${KEYS[i]}`,
    hex: rgbToHex(rgb),
  }));
}

/**
 * Palette for an imported image: k-means on the image's own pixels (not on cell averages, which
 * invent in-between colours at every edge), then edge-blend colours pruned.
 */
export function extractImagePalette(
  rgba: ArrayLike<number>,
  imgW: number,
  imgH: number,
  maxColors: number,
): PaletteColor[] {
  const pixels = sampleImagePixels(rgba, imgW, imgH);
  return pruneEdgeBlendColours(extractPalette(pixels, maxColors), pixels);
}

/** Otsu's method for automatic luminance thresholding in [0, 255]. */
export function otsuThreshold(lums: number[]): number {
  const hist = new Int32Array(256);
  for (const l of lums) hist[Math.max(0, Math.min(255, Math.round(l)))]++;
  const total = lums.length || 1;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let sumBestT = 0;
  let countBestT = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar + 1e-6) {
      maxVar = between;
      sumBestT = t;
      countBestT = 1;
    } else if (Math.abs(between - maxVar) <= 1e-6) {
      sumBestT += t;
      countBestT++;
    }
  }
  return countBestT > 0 ? sumBestT / countBestT + 0.5 : 128;
}

/** Sample one pixel from RGBA, compositing transparent pixels over white. */
function samplePixel(
  rgba: ArrayLike<number>,
  imgW: number,
  imgH: number,
  x: number,
  y: number,
  bgRgb: RGB = [255, 255, 255],
): RGB {
  const px = Math.max(0, Math.min(imgW - 1, Math.floor(x)));
  const py = Math.max(0, Math.min(imgH - 1, Math.floor(y)));
  const off = (py * imgW + px) * 4;
  const a = (rgba[off + 3] ?? 255) / 255;
  return [
    rgba[off] * a + bgRgb[0] * (1 - a),
    rgba[off + 1] * a + bgRgb[1] * (1 - a),
    rgba[off + 2] * a + bgRgb[2] * (1 - a),
  ];
}

/** The 4×4 sub-samples of rectangle [x0, x1) × [y0, y1) in image coordinates. */
function sampleBoxPoints(
  rgba: ArrayLike<number>,
  imgW: number,
  imgH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  bgRgb: RGB = [255, 255, 255],
): RGB[] {
  const samples = 4;
  const out: RGB[] = [];
  for (let sy = 0; sy < samples; sy++) {
    const y = y0 + ((sy + 0.5) / samples) * (y1 - y0);
    for (let sx = 0; sx < samples; sx++) {
      const x = x0 + ((sx + 0.5) / samples) * (x1 - x0);
      out.push(x < 0 || x >= imgW || y < 0 || y >= imgH ? bgRgb : samplePixel(rgba, imgW, imgH, x, y, bgRgb));
    }
  }
  return out;
}

function meanRgb(points: RGB[]): RGB {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of points) {
    r += p[0];
    g += p[1];
    b += p[2];
  }
  const n = points.length || 1;
  return [r / n, g / n, b / n];
}

/**
 * Pick the palette colour for one cell by majority vote of its sub-samples, each snapped to its
 * nearest palette colour (ties go to the colour nearest the cell's average). Unlike matching the
 * cell's average colour, an edge cell that is half red and half white becomes red or white, never
 * the pink in between, so anti-aliased edges add no stray colours.
 */
function votePaletteIndex(points: RGB[], palRgb: RGB[]): number {
  const votes = new Int32Array(palRgb.length);
  for (const p of points) votes[nearestPaletteIndex(p, palRgb)]++;
  const fallback = nearestPaletteIndex(meanRgb(points), palRgb);
  let best = fallback;
  for (let i = 0; i < votes.length; i++) if (votes[i] > votes[best]) best = i;
  return best;
}

/** Up to `max` pixels of the image on an even stride, composited over white (for palette extraction). */
function sampleImagePixels(rgba: ArrayLike<number>, imgW: number, imgH: number, max = 16384): RGB[] {
  const stride = Math.max(1, Math.sqrt((imgW * imgH) / max));
  const out: RGB[] = [];
  for (let y = stride / 2; y < imgH; y += stride) {
    for (let x = stride / 2; x < imgW; x += stride) out.push(samplePixel(rgba, imgW, imgH, x, y));
  }
  return out;
}

function distToSegment(p: RGB, a: RGB, b: RGB): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = len2 > 0 ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2)) : 0;
  const d = [ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]];
  return Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
}

/** Share of the image below which an extracted colour counts as noise. */
const PALETTE_MIN_SHARE = 0.02;
/** Share below which a colour lying between two others counts as an edge blend (anti-aliasing). */
const PALETTE_BLEND_MAX_SHARE = 0.12;

/**
 * Drop extracted colours that only come from anti-aliased edges: colours covering almost none of the
 * image, and small colours that sit on the line between two bigger ones (the pink between a red heart
 * and its white ground, the grey round a black letter). Keeps at least two colours; re-keys A, B, ...
 */
export function pruneEdgeBlendColours(palette: PaletteColor[], pixels: RGB[]): PaletteColor[] {
  let pal = palette.slice();
  for (;;) {
    if (pal.length <= 2 || !pixels.length) break;
    const rgb = pal.map((c) => hexToRgb(c.hex));
    const counts = new Int32Array(pal.length);
    for (const p of pixels) counts[nearestPaletteIndex(p, rgb)]++;
    const share = (i: number) => counts[i] / pixels.length;
    let drop = -1;
    let dropShare = Infinity;
    for (let i = 0; i < pal.length; i++) {
      let blend = share(i) < PALETTE_MIN_SHARE;
      if (!blend && share(i) < PALETTE_BLEND_MAX_SHARE) {
        for (let a = 0; a < pal.length && !blend; a++) {
          for (let b = a + 1; b < pal.length && !blend; b++) {
            if (a === i || b === i || share(a) <= share(i) || share(b) <= share(i)) continue;
            const span = Math.sqrt(
              (rgb[a][0] - rgb[b][0]) ** 2 + (rgb[a][1] - rgb[b][1]) ** 2 + (rgb[a][2] - rgb[b][2]) ** 2,
            );
            if (span > 0 && distToSegment(rgb[i], rgb[a], rgb[b]) < 0.12 * span) blend = true;
          }
        }
      }
      if (blend && share(i) < dropShare) {
        drop = i;
        dropShare = share(i);
      }
    }
    if (drop < 0) break;
    pal.splice(drop, 1);
  }
  return pal.map((c, i) => ({ ...c, key: KEYS[i], name: `Color ${KEYS[i]}` }));
}

/** Remove isolated 1-cell speckles on a rectangular grid by replacing them with the majority 4-neighbour. */
export function despeckleRect(grid: RectGrid): RectGrid {
  const H = grid.height;
  const W = grid.width;
  const out = grid.cells.map((row) => row.map((c) => ({ ...c })));
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const k = cellKey(grid.cells[r][c]);
      const neigh: CellValue[] = [];
      if (r > 0) neigh.push(grid.cells[r - 1][c]);
      if (r + 1 < H) neigh.push(grid.cells[r + 1][c]);
      if (c > 0) neigh.push(grid.cells[r][c - 1]);
      if (c + 1 < W) neigh.push(grid.cells[r][c + 1]);
      if (neigh.some((n) => cellKey(n) === k)) continue;
      if (!neigh.length) continue;
      const freq = new Map<string, { n: number; cell: CellValue }>();
      for (const n of neigh) {
        const nk = cellKey(n);
        const cur = freq.get(nk);
        if (cur) cur.n++;
        else freq.set(nk, { n: 1, cell: n });
      }
      let best = neigh[0];
      let bestN = -1;
      for (const v of freq.values()) {
        if (v.n > bestN) {
          bestN = v.n;
          best = v.cell;
        }
      }
      out[r][c] = { ...best };
    }
  }
  return { ...grid, cells: out };
}

/** Remove isolated 1-cell speckles on a round grid. */
export function despeckleRound(grid: RoundGrid): RoundGrid {
  const out = grid.cells.map((row) => row.map((c) => ({ ...c })));
  for (let r = 0; r < grid.rings; r++) {
    const row = grid.cells[r];
    const S = row.length;
    for (let s = 0; s < S; s++) {
      const k = cellKey(row[s]);
      const neigh: CellValue[] = [row[(s - 1 + S) % S], row[(s + 1) % S]];
      if (r > 0) {
        const prev = grid.cells[r - 1];
        neigh.push(prev[Math.floor(((s + 0.5) / S) * prev.length) % prev.length]);
      }
      if (r + 1 < grid.rings) {
        const next = grid.cells[r + 1];
        neigh.push(next[Math.floor(((s + 0.5) / S) * next.length) % next.length]);
      }
      if (neigh.some((n) => cellKey(n) === k)) continue;
      const freq = new Map<string, { n: number; cell: CellValue }>();
      for (const n of neigh) {
        const nk = cellKey(n);
        const cur = freq.get(nk);
        if (cur) cur.n++;
        else freq.set(nk, { n: 1, cell: n });
      }
      let best = neigh[0];
      let bestN = -1;
      for (const v of freq.values()) {
        if (v.n > bestN) {
          bestN = v.n;
          best = v.cell;
        }
      }
      out[r][s] = { ...best };
    }
  }
  return { ...grid, cells: out };
}

export interface ImageToRectOptions {
  width: number;
  height: number;
  mode: CellMode;
  params: ParamSet;
  baseStitch?: BaseStitch;
  c2c?: boolean;
  filetMeshWidth?: 2 | 3;
  /** Supply a fixed yarn palette, or leave undefined to auto-extract `maxColors`. */
  palette?: PaletteColor[];
  /** Number of colours to extract when `palette` is omitted (default 4). */
  maxColors?: number;
  /** Aspect-ratio fit mode: 'cover' (default, crops excess), 'contain' (letterboxes), or 'stretch'. */
  fit?: 'cover' | 'contain' | 'stretch';
  /** Compensate for non-square stitch aspect ratio (default true). */
  compensateAspect?: boolean;
  /** Enable Floyd–Steinberg error-diffusion dithering (default false). */
  dither?: boolean;
  /** Remove isolated 1-cell speckles after quantisation (default true). */
  despeckle?: boolean;
  /** Luminance threshold (0..255) for filet mode; omit for automatic Otsu thresholding. */
  threshold?: number;
  /** Invert filled/open for filet mode (default false: dark pixels become filled). */
  invertFilet?: boolean;
  /** Stitch kinds ordered from lightest to darkest for relief mode. */
  reliefKinds?: PixelStitchKind[];
  title?: string;
}

/** Convert a flat RGBA image into a rectangular pixel crochet grid with aspect compensation. */
export function imageToRectGrid(
  rgba: ArrayLike<number>,
  imgW: number,
  imgH: number,
  opts: ImageToRectOptions,
): RectGrid {
  const W = Math.max(1, Math.floor(opts.width));
  const H = Math.max(1, Math.floor(opts.height));
  const dither = opts.dither ?? false;
  const doDespeckle = opts.despeckle ?? true;
  const fit = opts.fit ?? 'cover';

  const probe = createRectGrid({
    width: W,
    height: H,
    mode: opts.mode,
    palette: opts.palette,
    baseStitch: opts.baseStitch,
    c2c: opts.c2c,
    filetMeshWidth: opts.filetMeshWidth,
    title: opts.title,
  });
  const cellAspect = opts.compensateAspect === false ? 1 : rectCellAspect(probe, opts.params);
  const physAspect = (W * cellAspect) / H;
  const imgAspect = imgW / Math.max(1, imgH);

  // Compute source crop/pad box in image coordinates (y=0 at top of image, row=H-1 at top of grid!)
  let srcX0 = 0;
  let srcY0 = 0;
  let srcW = imgW;
  let srcH = imgH;
  if (fit === 'cover') {
    if (imgAspect > physAspect) {
      srcW = imgH * physAspect;
      srcX0 = (imgW - srcW) / 2;
    } else {
      srcH = imgW / physAspect;
      srcY0 = (imgH - srcH) / 2;
    }
  } else if (fit === 'contain') {
    if (imgAspect > physAspect) {
      srcH = imgW / physAspect;
      srcY0 = (imgH - srcH) / 2;
    } else {
      srcW = imgH * physAspect;
      srcX0 = (imgW - srcW) / 2;
    }
  }

  // Sample average RGB per grid cell (grid row 0 = bottom of image, row H-1 = top of image)
  const points: RGB[][][] = Array.from({ length: H }, (_, row) => {
    const imgRowFromTop = H - 1 - row;
    const y0 = srcY0 + (imgRowFromTop / H) * srcH;
    const y1 = srcY0 + ((imgRowFromTop + 1) / H) * srcH;
    return Array.from({ length: W }, (_, col) => {
      const x0 = srcX0 + (col / W) * srcW;
      const x1 = srcX0 + ((col + 1) / W) * srcW;
      return sampleBoxPoints(rgba, imgW, imgH, x0, y0, x1, y1);
    });
  });
  const sampled: RGB[][] = points.map((row) => row.map(meanRgb));

  if (opts.mode === 'color') {
    const palette = opts.palette?.length
      ? opts.palette.slice(0, opts.maxColors ?? opts.palette.length).map((c) => ({ ...c }))
      : extractImagePalette(rgba, imgW, imgH, opts.maxColors ?? 4);
    const palRgb = palette.map((c) => hexToRgb(c.hex));
    const buf: RGB[][] = sampled.map((row) => row.map((rgb) => [rgb[0], rgb[1], rgb[2]]));
    const cells: CellValue[][] = Array.from({ length: H }, () => Array<CellValue>(W));

    // Traverse top-to-bottom for standard Floyd–Steinberg diffusion
    for (let r = H - 1; r >= 0; r--) {
      for (let c = 0; c < W; c++) {
        const cur = buf[r][c];
        const idx = dither ? nearestPaletteIndex(cur, palRgb) : votePaletteIndex(points[r][c], palRgb);
        cells[r][c] = { kind: 'color', key: palette[idx].key };
        if (dither) {
          const chosen = palRgb[idx];
          const er = cur[0] - chosen[0];
          const eg = cur[1] - chosen[1];
          const eb = cur[2] - chosen[2];
          const push = (rr: number, cc: number, f: number) => {
            if (rr < 0 || rr >= H || cc < 0 || cc >= W) return;
            buf[rr][cc][0] += er * f;
            buf[rr][cc][1] += eg * f;
            buf[rr][cc][2] += eb * f;
          };
          push(r, c + 1, 7 / 16);
          push(r - 1, c - 1, 3 / 16);
          push(r - 1, c, 5 / 16);
          push(r - 1, c + 1, 1 / 16);
        }
      }
    }

    const res: RectGrid = { ...probe, palette, cells };
    return doDespeckle ? despeckleRect(res) : res;
  }

  if (opts.mode === 'filet') {
    const lums = sampled.map((row) => row.map((rgb) => luminance(rgb)));
    const thresh = opts.threshold ?? otsuThreshold(lums.flat());
    const invert = opts.invertFilet ?? false;
    const buf = lums.map((row) => row.slice());
    const cells: CellValue[][] = Array.from({ length: H }, () => Array<CellValue>(W));

    for (let r = H - 1; r >= 0; r--) {
      for (let c = 0; c < W; c++) {
        const v = buf[r][c];
        const dark = v < thresh;
        const filled = invert ? !dark : dark;
        cells[r][c] = { kind: 'filet', filled };
        if (dither) {
          const quant = dark ? 0 : 255;
          const err = v - quant;
          const push = (rr: number, cc: number, f: number) => {
            if (rr >= 0 && rr < H && cc >= 0 && cc < W) buf[rr][cc] += err * f;
          };
          push(r, c + 1, 7 / 16);
          push(r - 1, c - 1, 3 / 16);
          push(r - 1, c, 5 / 16);
          push(r - 1, c + 1, 1 / 16);
        }
      }
    }
    const res: RectGrid = { ...probe, cells };
    return doDespeckle ? despeckleRect(res) : res;
  }

  // Relief stitch-kind mode: bin luminance into reliefKinds (lightest -> darkest)
  const kinds: PixelStitchKind[] = opts.reliefKinds?.length ? opts.reliefKinds : ['plain', 'fp'];
  const cells: CellValue[][] = sampled.map((row) =>
    row.map((rgb) => {
      const lum = luminance(rgb);
      // 255 -> index 0 (plain), 0 -> index kinds.length - 1 (boldest relief)
      const t = 1 - lum / 255;
      const idx = Math.min(kinds.length - 1, Math.max(0, Math.floor(t * kinds.length)));
      return { kind: 'stitch', stitch: kinds[idx] };
    }),
  );
  const res: RectGrid = { ...probe, cells };
  return doDespeckle ? despeckleRect(res) : res;
}

export interface ImageToRoundOptions {
  rings: number;
  mode: CellMode;
  params: ParamSet;
  baseStitch?: BaseStitch;
  startSectors?: number;
  leanRemedy?: LeanRemedy;
  palette?: PaletteColor[];
  maxColors?: number;
  dither?: boolean;
  despeckle?: boolean;
  threshold?: number;
  invertFilet?: boolean;
  reliefKinds?: PixelStitchKind[];
  finishingRound?: boolean;
  title?: string;
}

/**
 * Convert a flat RGBA image into a round pixel crochet grid via polar annular-sector supersampling.
 *
 * The inscribed circle of the image (centred at `(imgW/2, imgH/2)`, radius `min(imgW, imgH)/2`)
 * is mapped onto the planned rings `[0 .. outerRadiusMm]` so every cell samples its true physical
 * annular wedge.
 */
export function imageToRoundGrid(
  rgba: ArrayLike<number>,
  imgW: number,
  imgH: number,
  opts: ImageToRoundOptions,
): RoundGrid {
  const doDespeckle = opts.despeckle ?? true;
  const grid = createRoundGrid({
    rings: opts.rings,
    mode: opts.mode,
    params: opts.params,
    palette: opts.palette,
    baseStitch: opts.baseStitch,
    startSectors: opts.startSectors,
    leanRemedy: opts.leanRemedy,
    finishingRound: opts.finishingRound,
    title: opts.title,
  });

  const cx = imgW / 2;
  const cy = imgH / 2;
  const imgRadius = Math.min(imgW, imgH) / 2;
  const maxRmm = grid.plan[grid.plan.length - 1]?.radiusMm || 1;

  // Polar area supersampling (4x4 sub-grid inside each annular sector)
  const points: RGB[][][] = grid.plan.map((p) => {
    const r0 = (p.innerRadiusMm / maxRmm) * imgRadius;
    const r1 = (p.radiusMm / maxRmm) * imgRadius;
    const S = p.sectors;
    const dTheta = (2 * Math.PI) / S;
    return Array.from({ length: S }, (_, s) => {
      // Sector 0 starts at angle 0 (right/3 o'clock) going counter-clockwise (matching standard crochet charts)
      const t0 = s * dTheta;
      const pts: RGB[] = [];
      for (let ri = 0; ri < 4; ri++) {
        // Area-weighted radial sampling: sqrt interpolation
        const u = (ri + 0.5) / 4;
        const rad = Math.sqrt(r0 * r0 + u * (r1 * r1 - r0 * r0));
        for (let ti = 0; ti < 4; ti++) {
          const ang = t0 + ((ti + 0.5) / 4) * dTheta;
          const x = cx + rad * Math.cos(ang);
          const y = cy - rad * Math.sin(ang); // image y goes downward
          pts.push(samplePixel(rgba, imgW, imgH, x, y));
        }
      }
      return pts;
    });
  });
  const sampled: RGB[][] = points.map((row) => row.map(meanRgb));

  if (opts.mode === 'color') {
    const palette = opts.palette?.length
      ? opts.palette.slice(0, opts.maxColors ?? opts.palette.length).map((c) => ({ ...c }))
      : extractImagePalette(rgba, imgW, imgH, opts.maxColors ?? 4);
    const palRgb = palette.map((c) => hexToRgb(c.hex));
    const dither = opts.dither ?? false;
    const buf: RGB[][] = sampled.map((row) => row.map((rgb) => [rgb[0], rgb[1], rgb[2]]));
    const cells: CellValue[][] = grid.plan.map((p, r) =>
      Array.from({ length: p.sectors }, (_, s) => {
        const cur = buf[r][s];
        const idx = dither ? nearestPaletteIndex(cur, palRgb) : votePaletteIndex(points[r][s], palRgb);
        if (dither && s + 1 < p.sectors) {
          const chosen = palRgb[idx];
          buf[r][s + 1][0] += (cur[0] - chosen[0]) * 0.5;
          buf[r][s + 1][1] += (cur[1] - chosen[1]) * 0.5;
          buf[r][s + 1][2] += (cur[2] - chosen[2]) * 0.5;
        }
        return { kind: 'color', key: palette[idx].key };
      }),
    );
    const res: RoundGrid = { ...grid, palette, cells };
    return doDespeckle ? despeckleRound(res) : res;
  }

  if (opts.mode === 'filet') {
    const lums = sampled.map((row) => row.map((rgb) => luminance(rgb)));
    const thresh = opts.threshold ?? otsuThreshold(lums.flat());
    const invert = opts.invertFilet ?? false;
    const cells: CellValue[][] = lums.map((row) =>
      row.map((v) => {
        const dark = v < thresh;
        return { kind: 'filet', filled: invert ? !dark : dark };
      }),
    );
    const res: RoundGrid = { ...grid, cells };
    return doDespeckle ? despeckleRound(res) : res;
  }

  const kinds: PixelStitchKind[] = opts.reliefKinds?.length ? opts.reliefKinds : ['plain', 'fp'];
  const cells: CellValue[][] = sampled.map((row) =>
    row.map((rgb) => {
      const t = 1 - luminance(rgb) / 255;
      const idx = Math.min(kinds.length - 1, Math.max(0, Math.floor(t * kinds.length)));
      return { kind: 'stitch', stitch: kinds[idx] };
    }),
  );
  const res: RoundGrid = { ...grid, cells };
  return doDespeckle ? despeckleRound(res) : res;
}
