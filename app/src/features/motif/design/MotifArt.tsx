// The Design tab's drawings, all from the shared motif drawing (../draw/MotifDrawing): the whole
// motif, a one-corner crop for layer thumbnails, the 3 × 3 tiling peek, and shape glyphs.
import { useId, type ReactNode } from 'react';
import type { MotifColor, MotifDesign, MotifShapeKind } from '@/core/motif/types';
import { SIDES_OF } from '@/core/motif/types';
import { MotifDrawing, MotifFigure, drawBands } from '../draw/MotifDrawing';
import { outlinePath, type Lod } from '../draw/texture';

const TAU = 2 * Math.PI;

type ArtDesign = Pick<MotifDesign, 'bands' | 'colors' | 'shape' | 'edge'> & Partial<Pick<MotifDesign, 'rounds' | 'part' | 'title'>>;

/** The whole motif (or a half / quarter motif's own piece), to scale, in a square SVG. */
export function MotifArt({ design, palette, size, upto, highlight, className, title, hints = true, part }: {
  design: ArtDesign; palette?: MotifColor[]; size?: number | string; upto?: number; highlight?: number; className?: string; title?: string; hints?: boolean; part?: 'half' | 'quarter';
}) {
  return <MotifFigure design={design} colors={palette} size={size} upto={upto} highlight={highlight} className={`mo-art ${className ?? ''}`} title={title ?? 'Motif preview'} lod={hints ? undefined : 'flat'} part={part} />;
}

/** One corner of the motif up to round `upto`, that round emphasised (layer thumbnails). */
export function CornerThumb({ design, palette, upto, size = 52 }: { design: ArtDesign; palette?: MotifColor[]; upto: number; size?: number }) {
  const n = SIDES_OF[design.shape];
  const bands = drawBands(design, palette);
  const b = bands[upto];
  if (!b) return <span className="mo-thumb" style={{ width: size, height: size }} />;
  const R = b.n ? b.rOuter / Math.cos(Math.PI / n) : b.rOuter;
  // a window on the bottom-right corner, wide enough to show the round's band
  const ang = n ? Math.PI / 2 - Math.PI / n : Math.PI / 4;
  const cx = Math.cos(ang) * R * 0.62, cy = Math.sin(ang) * R * 0.62;
  const w = Math.max(R * 0.95, 8);
  const lod: Lod = 'full';
  return (
    <svg className="mo-thumb" viewBox={`${cx - w / 2} ${cy - w / 2} ${w} ${w}`} width={size} height={size} aria-hidden="true">
      <MotifDrawing bands={bands} n={n} lod={lod} minW={w / size} upto={upto} highlight={upto} />
    </svg>
  );
}

/** Outline glyph of a shape (the shape picker). */
export function ShapeGlyph({ shape, size = 28 }: { shape: MotifShapeKind; size?: number }) {
  const n = SIDES_OF[shape];
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden="true">
      <path d={outlinePath(n, n === 3 ? 6.2 : n === 4 ? 8.6 : 9.6, 0)} transform={n === 3 ? 'translate(0 -2)' : undefined} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Nine copies tiled, so the edges can be seen meeting: squares in a grid, hexagons in offset
 * columns, triangles alternating, octagons with the small square between (when given), circles
 * touching. Pentagons do not tile the plane: three in a row and a note.
 */
export function Peek({ design, palette, filler, fillerPalette, size = '100%' }: {
  design: ArtDesign; palette?: MotifColor[];
  filler?: ArtDesign | null; fillerPalette?: MotifColor[]; size?: number | string;
}): ReactNode {
  const id = useId().replace(/:/g, '');
  const n = SIDES_OF[design.shape];
  const bands = drawBands(design, palette);
  const last = bands[bands.length - 1];
  if (!last) return null;
  const a = last.rOuter;
  const R = n ? a / Math.cos(Math.PI / n) : a;
  const seam = Math.max(0.6, a * 0.015);
  const pos: { x: number; y: number; rot?: number }[] = [];
  let fill: { x: number; y: number }[] = [];
  if (n === 4 || n === 0 || n === 5) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (n !== 5 || r === 1) pos.push({ x: c * (2 * a + seam), y: r * (2 * a + seam) });
  } else if (n === 6) {
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) pos.push({ x: c * (1.5 * R + seam), y: r * (2 * a + seam) + (c % 2 ? a + seam / 2 : 0) });
  } else if (n === 3) {
    const s = 2 * a * Math.tan(Math.PI / 3);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
      const up = (c + r) % 2 === 0;
      const base = r * (3 * a + seam);
      pos.push({ x: c * (s / 2 + seam / 2), y: up ? base - a : base - 2 * a, rot: up ? 0 : 180 });
    }
  } else if (n === 8) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) pos.push({ x: c * (2 * a + seam), y: r * (2 * a + seam) });
    if (filler) fill = [{ x: a + seam / 2, y: a + seam / 2 }, { x: 3 * a + 1.5 * seam, y: a + seam / 2 }, { x: a + seam / 2, y: 3 * a + 1.5 * seam }, { x: 3 * a + 1.5 * seam, y: 3 * a + 1.5 * seam }];
  }
  const xs = pos.map((p) => p.x), ys = pos.map((p) => p.y);
  const m = R + seam * 2;
  const vb = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) - Math.min(...xs) + 2 * m, Math.max(...ys) - Math.min(...ys) + 2 * m];
  const fb = filler ? drawBands(filler, fillerPalette) : [];
  // a motif is about a third of the peek's width (≈ 150 px on a phone): textures at hatch level
  const minW = vb[2] / 480;
  void TAU;
  return (
    <svg className="mo-peek" viewBox={vb.map((x) => x.toFixed(1)).join(' ')} width={size} role="img" aria-label={`${pos.length} motifs tiled`}>
      <defs>
        <g id={`m${id}`}><MotifDrawing bands={bands} n={n} lod="hatch" minW={minW} /></g>
        {fb.length > 0 && <g id={`f${id}`}><MotifDrawing bands={fb} n={4} lod="hatch" minW={minW} /></g>}
      </defs>
      {pos.map((p, i) => <use key={i} href={`#m${id}`} transform={`translate(${p.x} ${p.y})${p.rot ? ` rotate(${p.rot})` : ''}`} />)}
      {fill.map((p, i) => <use key={`f${i}`} href={`#f${id}`} transform={`translate(${p.x} ${p.y}) rotate(45)`} />)}
    </svg>
  );
}
