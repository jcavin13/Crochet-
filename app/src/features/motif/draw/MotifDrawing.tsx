// The one drawing of a motif, whole or part, used everywhere in the motif designer: the Design
// tab's preview, layer thumbnails, presets and half/quarter results; the Layout tab's tray, slots,
// checklist and project sheet. Bands (rounds, or rows of a half / quarter) are filled outlines in
// their colours, each with its texture marks (./texture: granny gaps, posts, mesh holes, V's,
// fans, bobbles, petals, arches, ridges, moss dots), at a level of detail picked from the size it
// is shown at. A part is the motif rotated and clipped to its piece, its straight cut edge drawn
// as a finished row-end edge and the row direction hinted with chevrons.
import { useId, type ReactNode } from 'react';
import { SIDES_OF, type MotifColor, type MotifDesign } from '@/core/motif/types';
import { STITCHY_OF_LAYER, bandMarks, outlinePath, type BandGeom, type Lod, type Stitchy } from './texture';
import { cutEdges, insideDepth, partShape, reach, rowDirection, type Pt } from './part';

export function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const v = parseInt(m[1], 16);
  const ch = (s: number) => { const c = (v >> s) & 255; const t = f < 0 ? c * (1 + f) : c + (255 - c) * f; return Math.round(Math.max(0, Math.min(255, t))); };
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}
export const lum = (hex: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return 0.5; const v = parseInt(m[1], 16); return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };

export interface DrawBand extends BandGeom { hex: string }

type DesignLike = Pick<MotifDesign, 'shape' | 'bands' | 'edge'> & Partial<Pick<MotifDesign, 'rounds' | 'colors' | 'part' | 'title'>>;
type Colors = Record<string, MotifColor | undefined> | MotifColor[] | undefined;

/** Look of a band: the round's layer kind when the design lists its rounds, else its coarse texture. */
export function stitchyOf(d: DesignLike, i: number): Stitchy {
  const b = d.bands[i];
  const kind = b.kind ?? d.rounds?.[b.round]?.kind;
  if (kind && STITCHY_OF_LAYER[kind]) return STITCHY_OF_LAYER[kind];
  switch (b.texture) {
    // samples and part motifs carry no per-round kinds: a 'cluster' round on a motif with chain-space
    // corners is a granny round; otherwise clusters / bobbles
    case 'cluster': return d.edge.cornerKind === 'ch-sp' || d.edge.hasChainSpaces || /granny/i.test(d.title ?? '') ? 'granny' : 'bobble';
    case 'lace': return 'arch';
    case 'mesh': return 'mesh';
    case 'petal': return 'petal';
    case 'ridge': return 'ridge';
    default: return 'solid';
  }
}

/**
 * Bands to draw, scaled so the outermost reaches the edge's apothem (the joined size). A half /
 * quarter motif's own bands (its rows, which core/motif takes from the parent's outer rounds) are
 * used, the first row filled to the centre: rows start at the middle of the cut edge.
 */
export function drawBands(d: DesignLike, colors?: Colors): DrawBand[] {
  const n = SIDES_OF[d.shape];
  const find = (k: string) => (Array.isArray(colors) ? colors.find((c) => c.key === k) : colors?.[k]) ?? d.colors?.find((c) => c.key === k);
  const bands = d.bands.length ? d.bands : [{ round: 0, label: '', colorKey: '?', rInner: 0, rOuter: d.edge.apothemMm || 50, outline: n ? 'polygon' as const : 'circle' as const, texture: 'solid' as const }];
  const outer = bands[bands.length - 1].rOuter || 1;
  const k = (d.edge.apothemMm || outer) / outer;
  const part = d.part === 'half' || d.part === 'quarter';
  return bands.map((b, i) => {
    const sts = b.stitches ?? d.rounds?.[b.round]?.stitches;
    // a whole flower centre: one oval per petal (its stitch count; the chains between do not count)
    const flower = !part && (b.kind ?? d.rounds?.[b.round]?.kind) === 'flower-start' && sts ? { petals: sts, petalSides: n } : {};
    return {
      rInner: part && i === 0 ? 0 : b.rInner * k, rOuter: b.rOuter * k, n: b.outline === 'polygon' ? n : 0,
      stitchy: d.bands.length ? stitchyOf(d, i) : 'solid', sts, hex: find(b.colorKey)?.hex ?? '#d9d4cb', ...flower,
    };
  });
}

/** Level of detail for a motif shown `px` pixels across. */
export function lodFor(px: number): Lod { return px >= 150 ? 'full' : px >= 22 ? 'hatch' : 'flat'; }

export interface MotifDrawingProps {
  bands: DrawBand[];
  /** sides of the motif's outline (for the cut edges) */
  n: number;
  lod: Lod;
  /** thinnest stroke worth drawing, mm (≈ 1 px at the shown size) */
  minW?: number;
  /** draw bands 0..upto only */
  upto?: number;
  /** emphasise this band, dim the others */
  highlight?: number;
  /** rotate the whole motif (degrees) before clipping */
  rotate?: number;
  /** keep only this polygon (output frame): a part motif's piece */
  clip?: Pt[];
  /** row-direction chevrons on a part (default: with full detail) */
  rowHints?: boolean;
}

/** SVG elements of a motif centred on (0, 0), mm. */
export function MotifDrawing({ bands, n, lod, minW = 0.3, upto, highlight, rotate = 0, clip, rowHints }: MotifDrawingProps) {
  const id = useId().replace(/:/g, '');
  const shown = bands.slice(0, (upto ?? bands.length - 1) + 1);
  if (!shown.length) return null;
  const fills: ReactNode[] = [];
  const marks: ReactNode[] = [];
  const edgeW = Math.max(minW * 0.7, 0.35);
  for (let i = shown.length - 1; i >= 0; i--) {
    const b = shown[i];
    const dim = highlight !== undefined && highlight !== i;
    fills.push(<path key={`f${i}`} d={outlinePath(b.n, b.rOuter, b.n ? Math.max(0.6, b.rOuter * 0.05) : 0)} fill={b.hex} stroke={shade(b.hex, -0.38)} strokeWidth={edgeW} opacity={dim ? 0.35 : undefined} />);
  }
  if (lod !== 'flat') shown.forEach((b, i) => {
    const m = bandMarks(b, lod, minW);
    const dark = shade(b.hex, lum(b.hex) > 0.6 ? -0.45 : -0.55);
    const hole = shade(b.hex, lum(b.hex) > 0.6 ? -0.62 : -0.7);
    const light = shade(b.hex, 0.42);
    const op = highlight !== undefined && highlight !== i ? 0.15 : undefined;
    marks.push(
      <g key={`m${i}`} opacity={op}>
        {m.holes && <path d={m.holes} fill={hole} fillOpacity={0.88} />}
        {m.light && <path d={m.light} fill={light} stroke={dark} strokeWidth={m.lightW} strokeOpacity={0.8} />}
        {m.dots && <path d={m.dots} fill={dark} fillOpacity={0.8} />}
        {m.dark && <path d={m.dark} fill="none" stroke={dark} strokeWidth={m.darkW} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={b.stitchy === 'solid' ? 0.45 : 0.75} />}
      </g>,
    );
  });
  const body = <g transform={rotate ? `rotate(${rotate.toFixed(2)})` : undefined}>{fills}{marks}</g>;
  if (!clip || clip.length < 3) return body;
  // a part: clip to its piece, then draw the cut edges (row ends) and the row direction
  const a = shown[shown.length - 1].rOuter;
  const nn = shown[shown.length - 1].n ? n : 0;
  const rot = (rotate * Math.PI) / 180;
  const cuts = cutEdges(clip, nn, a, rot);
  const clipD = `M${clip.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}Z`;
  const ink = shade(shown[shown.length - 1].hex, -0.6);
  const extra: ReactNode[] = [];
  const cutW = Math.max(minW * 1.4, a * 0.022);
  if (cuts.length) {
    extra.push(<path key="cut" d={cuts.map(([p, q]) => `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('')} stroke={ink} strokeWidth={cutW} strokeLinecap="round" fill="none" />);
    if (lod !== 'flat') {
      // row ends: a tick where each row boundary meets a cut edge
      const ticks: string[] = [];
      for (const [p, q] of cuts) {
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
        // inward normal of the cut edge
        let nx = -uy, ny = ux;
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        if (insideDepth([mx + nx * a * 0.05, my + ny * a * 0.05], nn, a, rot) < insideDepth([mx - nx * a * 0.05, my - ny * a * 0.05], nn, a, rot)) { nx = -nx; ny = -ny; }
        // half and quarter cuts run through the centre: a band boundary meets the cut where the
        // boundary's outline crosses the cut's direction
        const off = Math.abs(p[0] * uy - p[1] * ux);
        if (off < a * 0.05) {
          for (const b of shown.slice(0, -1)) {
            for (const sgn of [1, -1]) {
              const r = reach(b.n ? nn : 0, b.rOuter, sgn * ux, sgn * uy, rot);
              const x = sgn * ux * r, y = sgn * uy * r;
              const s = ((x - p[0]) * ux + (y - p[1]) * uy) / L;
              if (s > 0.01 && s < 0.99) ticks.push(`M${x.toFixed(2)} ${y.toFixed(2)}l${(nx * cutW * 2.4).toFixed(2)} ${(ny * cutW * 2.4).toFixed(2)}`);
            }
          }
        }
      }
      if (ticks.length) extra.push(<path key="ticks" d={ticks.join('')} stroke={ink} strokeWidth={cutW * 0.6} strokeLinecap="round" fill="none" />);
    }
    if (lod === 'full' && rowHints !== false) {
      // rows run back and forth across the part: a chevron per row, alternating direction
      const dir = rowDirection(clip, cuts);
      if (dir) {
        const ch: string[] = [];
        shown.forEach((b, i) => {
          const t = b.rOuter - b.rInner;
          if (t < minW * 6) return;
          const rm = (b.rInner + b.rOuter) / 2;
          const R = reach(b.n ? nn : 0, rm, dir.dx, dir.dy, rot);
          const cx = dir.dx * R, cy = dir.dy * R;
          const tx = -dir.dy * (i % 2 ? -1 : 1), ty = dir.dx * (i % 2 ? -1 : 1);
          const s = t * 0.22;
          ch.push(`M${(cx - tx * s + dir.dx * s).toFixed(2)} ${(cy - ty * s + dir.dy * s).toFixed(2)}L${(cx + tx * s * 0.6).toFixed(2)} ${(cy + ty * s * 0.6).toFixed(2)}L${(cx - tx * s - dir.dx * s).toFixed(2)} ${(cy - ty * s - dir.dy * s).toFixed(2)}`);
        });
        if (ch.length) extra.push(<path key="rows" d={ch.join('')} stroke={ink} strokeWidth={Math.max(minW, a * 0.012)} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.85} />);
      }
    }
  }
  return (
    <>
      <clipPath id={`mc${id}`}><path d={clipD} /></clipPath>
      <g clipPath={`url(#mc${id})`}>{body}</g>
      {extra}
    </>
  );
}

/** Rotation and clip for showing a design as a part (its own `part`, or the one asked for). */
export function partView(d: DesignLike, part?: 'half' | 'quarter') {
  const p = part ?? (d.part === 'half' || d.part === 'quarter' ? d.part : undefined);
  if (!p) return null;
  return partShape(SIDES_OF[d.shape], d.edge.apothemMm || d.bands[d.bands.length - 1]?.rOuter || 50, p);
}

/**
 * A design as a standalone SVG (thumbnails, previews): whole, or — for a half / quarter motif, or
 * when `part` is given (the parent cut along the part's cut edge) — the part's own piece.
 */
export function MotifFigure({ design, colors, size = 56, part, title, className, lod, upto, highlight, style }: {
  design: DesignLike; colors?: Colors; size?: number | string; part?: 'half' | 'quarter'; title?: string; className?: string; lod?: Lod; upto?: number; highlight?: number; style?: React.CSSProperties;
}) {
  const n = SIDES_OF[design.shape];
  const bands = drawBands(design, colors);
  const pv = partView(design, part);
  const a = bands[bands.length - 1]?.rOuter ?? 50;
  const nn = bands[bands.length - 1]?.n ?? 0;
  const R = nn ? a / Math.cos(Math.PI / nn) : a;
  let box: { x: number; y: number; w: number; h: number };
  if (pv) {
    const xs = pv.poly.map((p) => p[0]), ys = pv.poly.map((p) => p[1]);
    box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  } else if (nn) {
    const pts = Array.from({ length: nn }, (_, k) => { const ang = Math.PI / 2 + Math.PI / nn + (2 * Math.PI * k) / nn; return [R * Math.cos(ang), R * Math.sin(ang)]; });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  } else box = { x: -R, y: -R, w: 2 * R, h: 2 * R };
  const side = Math.max(box.w, box.h);
  const pad = side * 0.04 + 0.5;
  const v = side / 2 + pad;
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const px = typeof size === 'number' ? size : 480;
  const pxPerMm = px / (2 * v);
  const level = lod ?? lodFor(px * (2 * R) / (2 * v));
  return (
    <svg className={className} style={style} width={size} height={size} viewBox={`${(cx - v).toFixed(2)} ${(cy - v).toFixed(2)} ${(2 * v).toFixed(2)} ${(2 * v).toFixed(2)}`}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <MotifDrawing bands={bands} n={n} lod={level} minW={1 / pxPerMm} upto={upto} highlight={highlight} rotate={pv?.rotate} clip={pv?.poly} />
    </svg>
  );
}
