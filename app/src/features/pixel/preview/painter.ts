/**
 * Paints a yarn layout on a canvas. Stitch pictures are made once per kind of stitch, size and
 * colour; after that a change only repaints the part of the piece it touches.
 */
import { shadeTubes, stitchTubes, tint, VARIANTS, type Shade } from './stitchArt';
import { artKey, type PlacedStitch, type StitchArt, type YarnLayout } from './layout';

export interface PaintStats { drawn: number; whole: boolean }

/** Which copy a stitch uses: by its place, so that it does not flicker while painting. */
const variantOf = (s: PlacedStitch) => Math.abs(Math.round(s.x * 7.3 + s.y * 13.7)) % VARIANTS;

const same = (a: PlacedStitch, b: PlacedStitch) =>
  a.color === b.color && a.art === b.art && a.x === b.x && a.y === b.y && a.foot === b.foot && a.turn === b.turn && a.stretch === b.stretch;

export class YarnPainter {
  private shades = new Map<string, Shade>();
  private pictures = new Map<string, HTMLCanvasElement>();
  private last: { layout: YarnLayout; scale: number; canvas: HTMLCanvasElement; w: number; h: number } | null = null;

  constructor(private radius: number) {}

  private shade(art: StitchArt, variant: number, scale: number): { key: string; shade: Shade } {
    const key = `${artKey(art)}|${variant}|${scale.toFixed(4)}`;
    let shade = this.shades.get(key);
    if (!shade) {
      // yarn in a close row is squeezed, as in the 3D view
      const r = Math.min(this.radius, 0.34 * (art.kind === 'tile' ? art.pitch / 3.7 : Math.max(art.pitch, 0.6 * this.radius * 2)));
      shade = shadeTubes(stitchTubes(art, r, variant), art, r, scale);
      this.shades.set(key, shade);
    }
    return { key, shade };
  }

  private picture(art: StitchArt, variant: number, scale: number, color: string): { img: HTMLCanvasElement; shade: Shade } {
    const { key, shade } = this.shade(art, variant, scale);
    const id = `${key}|${color}`;
    let img = this.pictures.get(id);
    if (!img) {
      if (this.pictures.size > 900) this.pictures.clear();
      img = document.createElement('canvas');
      img.width = shade.w;
      img.height = shade.h;
      img.getContext('2d')?.putImageData(new ImageData(tint(shade, color), shade.w, shade.h), 0, 0);
      this.pictures.set(id, img);
    }
    return { img, shade };
  }

  /** Paint `layout` at `scale` device px per mm, repainting only what differs from the last call. */
  paint(canvas: HTMLCanvasElement, layout: YarnLayout, scale: number): PaintStats {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { drawn: 0, whole: false };
    const w = Math.max(1, Math.round((layout.x1 - layout.x0) * scale));
    const h = Math.max(1, Math.round((layout.y1 - layout.y0) * scale));
    const old = this.last;
    if (old && old.scale !== scale) { this.shades.clear(); this.pictures.clear(); }
    let dirty: [number, number, number, number] | null = [0, 0, w, h];
    if (old && old.canvas === canvas && old.scale === scale && old.w === w && old.h === h && old.layout.x0 === layout.x0 && old.layout.y0 === layout.y0) {
      dirty = this.difference(old.layout, layout, scale);
    } else {
      canvas.width = w;
      canvas.height = h;
    }
    this.last = { layout, scale, canvas, w, h };
    if (!dirty) return { drawn: 0, whole: false };
    const whole = dirty[0] <= 0 && dirty[1] <= 0 && dirty[2] >= w && dirty[3] >= h;
    const [L, T, R, B] = [Math.max(0, Math.floor(dirty[0])), Math.max(0, Math.floor(dirty[1])), Math.min(w, Math.ceil(dirty[2])), Math.min(h, Math.ceil(dirty[3]))];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(L, T, R - L, B - T);
    ctx.clip();
    ctx.clearRect(L, T, R - L, B - T);
    let drawn = 0;
    for (const s of layout.stitches) {
      const art = layout.arts[s.art];
      const px = (s.x - layout.x0) * scale;
      const py = (layout.y1 - s.y) * scale;
      const far = reachOf(art, this.radius) * scale;
      if (px + far < L || px - far > R || py + far < T || py - far > B) continue;
      const { img, shade } = this.picture(art, variantOf(s), scale, s.color);
      const c = Math.cos(s.turn), n = Math.sin(s.turn);
      // canvas y runs down: a counter-clockwise turn is negative there. The slant moves the foot sideways.
      const k = s.foot / art.height;
      ctx.setTransform(c * s.stretch, -n * s.stretch, k * c + n, -k * n + c, px, py);
      ctx.drawImage(img, -shade.ox, -shade.oy);
      drawn++;
    }
    ctx.restore();
    return { drawn, whole };
  }

  /** The rectangle (device px) that holds every stitch that changed; null when nothing did. */
  private difference(a: YarnLayout, b: YarnLayout, scale: number): [number, number, number, number] | null {
    if (a === b) return null;
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    const add = (l: YarnLayout, s: PlacedStitch) => {
      const far = reachOf(l.arts[s.art], this.radius) * scale + 1;
      const x = (s.x - b.x0) * scale, y = (b.y1 - s.y) * scale;
      box[0] = Math.min(box[0], x - far); box[1] = Math.min(box[1], y - far);
      box[2] = Math.max(box[2], x + far); box[3] = Math.max(box[3], y + far);
    };
    const keysA = a.arts.map(artKey).join('/'), keysB = b.arts.map(artKey).join('/');
    if (keysA === keysB && a.stitches.length === b.stitches.length) {
      for (let i = 0; i < a.stitches.length; i++) {
        if (!same(a.stitches[i], b.stitches[i])) { add(a, a.stitches[i]); add(b, b.stitches[i]); }
      }
    } else {
      // other stitches than before (a space filled, a bobble added): compare them as a set
      const name = (l: YarnLayout) => { const k = l.arts.map(artKey); return (s: PlacedStitch) => `${k[s.art]}|${s.x.toFixed(2)}|${s.y.toFixed(2)}|${s.turn.toFixed(4)}|${s.foot.toFixed(3)}|${s.stretch.toFixed(4)}|${s.color}`; };
      const na = name(a), nb = name(b);
      const inA = new Set(a.stitches.map(na)), inB = new Set(b.stitches.map(nb));
      for (const s of a.stitches) if (!inB.has(na(s))) add(a, s);
      for (const s of b.stitches) if (!inA.has(nb(s))) add(b, s);
    }
    return box[0] === Infinity ? null : box;
  }
}

/** Farthest a stitch's yarn reaches from its top, mm. */
function reachOf(a: StitchArt, r: number): number {
  return a.height * (a.loop >= 3 ? 1.7 : 1.15) + a.pitch * 0.9 + 4 * r;
}
