// The motif drawn from its bands: nested outlines (circle rounds, then polygon rounds) in the
// round colours, with texture hints — stitch posts on solid rounds, bobbles on cluster rounds,
// holes on lace and mesh rounds, petals, a ridge line — and the corner spaces. Pure SVG in mm.
// Also: a one-corner crop for layer thumbnails, the 3 × 3 tiling peek, and shape glyphs.
import { useId, type ReactNode } from 'react';
import type { MotifBand, MotifColor, MotifDesign, MotifShapeKind } from '@/core/motif/types';
import { SIDES_OF } from '@/core/motif/types';

const TAU = 2 * Math.PI;

/** Point at fraction t (0..1) round an outline of "apothem" r (polygon: to the side; circle: radius), and the outward normal. */
function outlineAt(n: number, r: number, t: number): { x: number; y: number; nx: number; ny: number } {
  if (!n) { const a = t * TAU + Math.PI / 2; return { x: r * Math.cos(a), y: r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) }; }
  const side = (t * n) % n;
  const k = Math.floor(side), f = side - k;
  const R = r / Math.cos(Math.PI / n);
  const a0 = Math.PI / 2 - Math.PI / n + (TAU * k) / n, a1 = a0 + TAU / n;
  const x0 = R * Math.cos(a0), y0 = R * Math.sin(a0), x1 = R * Math.cos(a1), y1 = R * Math.sin(a1);
  const mid = a0 + Math.PI / n;
  return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, nx: Math.cos(mid), ny: Math.sin(mid) };
}

export function polygonPath(n: number, r: number, round = 0): string {
  if (!n) return `M ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 Z`;
  const R = r / Math.cos(Math.PI / n);
  const pts = Array.from({ length: n }, (_, k) => { const a = Math.PI / 2 - Math.PI / n + (TAU * k) / n; return [R * Math.cos(a), R * Math.sin(a)]; });
  if (!round) return `M ${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ')} Z`;
  // slightly rounded corners, as blocked crochet has
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const p = pts[k], a = pts[(k + n - 1) % n], b = pts[(k + 1) % n];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const q = Math.min(round, da / 3), s = Math.min(round, db / 3);
    const p1 = [p[0] + ((a[0] - p[0]) / da) * q, p[1] + ((a[1] - p[1]) / da) * q];
    const p2 = [p[0] + ((b[0] - p[0]) / db) * s, p[1] + ((b[1] - p[1]) / db) * s];
    out.push(`${k ? 'L' : 'M'} ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} Q ${p[0].toFixed(2)} ${p[1].toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`);
  }
  return `${out.join(' ')} Z`;
}

function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const v = parseInt(m[1], 16);
  const ch = (s: number) => { const c = (v >> s) & 255; const t = f < 0 ? c * (1 + f) : c + (255 - c) * f; return Math.round(Math.max(0, Math.min(255, t))); };
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}
const lum = (hex: string) => { const v = parseInt(hex.replace('#', ''), 16); return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };

export interface ArtBand extends MotifBand { hex: string; /** stitch-counting nodes of the round, when known */ sts?: number }

export function artBands(d: Pick<MotifDesign, 'bands' | 'colors'> & { rounds?: MotifDesign['rounds'] }, palette?: MotifColor[]): ArtBand[] {
  const cols = palette ?? d.colors;
  return d.bands.map((b) => ({ ...b, hex: cols.find((c) => c.key === b.colorKey)?.hex ?? '#cccccc', sts: d.rounds?.[b.round]?.stitches }));
}

/** The bands of one motif as SVG elements, centred on (0, 0), in mm. */
export function BandsSvg({ bands, n, upto, highlight, hints = true }: { bands: ArtBand[]; n: number; upto?: number; highlight?: number; hints?: boolean }) {
  const shown = bands.slice(0, (upto ?? bands.length - 1) + 1);
  const fills: ReactNode[] = [];
  const marks: ReactNode[] = [];
  const outerN = (b: MotifBand) => (b.outline === 'polygon' ? n : 0);
  for (let i = shown.length - 1; i >= 0; i--) {
    const b = shown[i];
    const dim = highlight !== undefined && highlight !== i;
    fills.push(<path key={`f${i}`} d={polygonPath(outerN(b), b.rOuter, outerN(b) ? Math.max(0.6, b.rOuter * 0.06) : 0)} fill={b.hex} stroke={shade(b.hex, -0.35)} strokeWidth={0.45} opacity={dim ? 0.35 : 1} />);
  }
  if (hints) shown.forEach((b, i) => {
    const thick = Math.max(0.5, b.rOuter - b.rInner);
    const rm = (b.rInner + b.rOuter) / 2;
    const nn = outerN(b);
    const inner = shown[i - 1];
    // the midline follows this band's outline, but a first polygon round over a circle sits between the two
    const per = nn ? 2 * nn * rm * Math.tan(Math.PI / nn) : TAU * rm;
    const dark = shade(b.hex, lum(b.hex) > 0.55 ? -0.32 : -0.45);
    const light = shade(b.hex, 0.35);
    const op = highlight !== undefined && highlight !== i ? 0.15 : 1;
    const g: ReactNode[] = [];
    const along = (spacing: number, f: (p: ReturnType<typeof outlineAt>, k: number) => ReactNode, exact?: number) => {
      const count = exact && exact <= 400 ? exact : Math.max(nn || 6, Math.round(per / spacing));
      const cnt = nn ? Math.round(count / nn) * nn : count;
      for (let k = 0; k < cnt; k++) g.push(f(outlineAt(nn, rm, (k + 0.5) / cnt), k));
    };
    const corners = (f: (x: number, y: number, k: number) => ReactNode) => {
      if (!nn) return;
      const R = rm / Math.cos(Math.PI / nn);
      for (let k = 0; k < nn; k++) { const a = Math.PI / 2 - Math.PI / nn + (TAU * k) / nn; g.push(f(R * Math.cos(a), R * Math.sin(a), k)); }
    };
    switch (b.texture) {
      case 'solid':
        // one post per stitch: the round's own count when known
        along(Math.max(2.2, thick * 0.55), (p, k) => <line key={k} x1={p.x - p.nx * thick * 0.32} y1={p.y - p.ny * thick * 0.32} x2={p.x + p.nx * thick * 0.32} y2={p.y + p.ny * thick * 0.32} stroke={dark} strokeWidth={0.5} strokeLinecap="round" opacity={0.45} />, b.sts);
        corners((x, y, k) => <circle key={`c${k}`} cx={x} cy={y} r={Math.min(1.6, thick * 0.18)} fill={dark} opacity={0.55} />);
        break;
      case 'ridge':
        along(Math.max(2.2, thick * 0.55), (p, k) => <line key={k} x1={p.x - p.nx * thick * 0.3} y1={p.y - p.ny * thick * 0.3} x2={p.x} y2={p.y} stroke={dark} strokeWidth={0.45} opacity={0.4} />);
        g.push(<path key="ridge" d={polygonPath(nn, b.rInner + thick * 0.72, 0)} fill="none" stroke={dark} strokeWidth={Math.max(0.6, thick * 0.12)} opacity={0.6} />);
        break;
      case 'cluster': {
        // granny groups / clusters: fans of three posts, a hole (the chain space) between them
        // a granny round has its stitches in threes; a ring of clusters one per stitch
        const groups = b.sts ? Math.max(nn || 3, b.sts >= 24 ? Math.round(b.sts / 3) : b.sts) : undefined;
        along(Math.max(4, thick * 1.05), (p, k) => {
          const tx = -p.ny, ty = p.nx, L = thick * 0.34, sp = Math.min(thick * 0.2, (per / (groups ?? per / thick)) * 0.18);
          return (
            <g key={k}>
              {[-1, 0, 1].map((j) => <line key={j} x1={p.x + tx * sp * j * 0.6 - p.nx * L} y1={p.y + ty * sp * j * 0.6 - p.ny * L} x2={p.x + tx * sp * j * 1.5 + p.nx * L} y2={p.y + ty * sp * j * 1.5 + p.ny * L} stroke={dark} strokeWidth={Math.max(0.45, thick * 0.07)} strokeLinecap="round" opacity={0.55} />)}
            </g>
          );
        }, groups);
        // the chain spaces between the groups (at the corners: the corner spaces)
        const holes = groups ?? Math.max(nn || 6, Math.round(per / Math.max(4, thick * 1.05)));
        for (let k = 0; k < holes && holes <= 400; k++) { const p = outlineAt(nn, rm, k / holes); g.push(<circle key={`h${k}`} cx={p.x} cy={p.y} r={Math.min(1.5, thick * 0.12)} fill="var(--mo-hole)" opacity={0.85} />); }
        break;
      }
      case 'lace': case 'mesh':
        along(Math.max(3.4, thick * (b.texture === 'mesh' ? 0.8 : 1.2)), (p, k) => (b.texture === 'mesh'
          ? <rect key={k} x={p.x - thick * 0.16} y={p.y - thick * 0.16} width={thick * 0.32} height={thick * 0.32} rx={0.4} fill="var(--mo-hole)" opacity={0.85} />
          : <ellipse key={k} cx={p.x} cy={p.y} rx={thick * 0.26} ry={thick * 0.26} fill="var(--mo-hole)" opacity={0.85} />));
        corners((x, y, k) => <circle key={`c${k}`} cx={x * 0.985} cy={y * 0.985} r={Math.min(2.4, thick * 0.24)} fill="var(--mo-hole)" opacity={0.9} />);
        break;
      case 'petal': {
        const count = nn ? nn * 2 : Math.max(5, Math.min(16, Math.round(per / Math.max(6, thick * 1.6))));
        for (let k = 0; k < count; k++) {
          const p = outlineAt(nn, rm, (k + 0.5) / count);
          const ang = (Math.atan2(p.ny, p.nx) * 180) / Math.PI;
          g.push(<ellipse key={k} cx={p.x} cy={p.y} rx={thick * 0.46} ry={Math.max(0.8, (per / count) * 0.34)} transform={`rotate(${ang} ${p.x} ${p.y})`} fill={light} stroke={dark} strokeWidth={0.4} opacity={0.75} />);
        }
        break;
      }
    }
    void inner;
    marks.push(<g key={`m${i}`} opacity={op}>{g}</g>);
  });
  return <>{fills}{marks}</>;
}

/** The whole motif, to scale, in a square SVG. */
export function MotifArt({ design, palette, size, upto, highlight, className, title, hints = true }: {
  design: Pick<MotifDesign, 'bands' | 'colors' | 'shape' | 'edge' | 'rounds'>; palette?: MotifColor[]; size?: number | string; upto?: number; highlight?: number; className?: string; title?: string; hints?: boolean;
}) {
  const n = SIDES_OF[design.shape];
  const bands = artBands(design, palette);
  const last = bands[bands.length - 1];
  // the outline's own bounding box (a square's corners, not its circumcircle)
  const r = last?.rOuter ?? 10;
  const nn = last?.outline === 'polygon' ? n : 0;
  const pts = nn ? Array.from({ length: nn }, (_, k) => { const a = Math.PI / 2 - Math.PI / nn + (TAU * k) / nn; const R = r / Math.cos(Math.PI / nn); return [R * Math.cos(a), R * Math.sin(a)]; }) : [[-r, -r], [r, r]];
  const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const side = Math.max(x1 - x0, y1 - y0);
  const pad = side * 0.04 + 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const v = side / 2 + pad;
  const dy = cy;
  return (
    <svg className={`mo-art ${className ?? ''}`} viewBox={`${cx - v} ${-v + dy} ${2 * v} ${2 * v}`} width={size} height={size} role="img" aria-label={title ?? 'Motif preview'}>
      <BandsSvg bands={bands} n={n} upto={upto} highlight={highlight} hints={hints} />
    </svg>
  );
}

/** One corner of the motif up to round `upto`, that round emphasised (layer thumbnails). */
export function CornerThumb({ design, palette, upto, size = 52 }: { design: Pick<MotifDesign, 'bands' | 'colors' | 'shape'>; palette?: MotifColor[]; upto: number; size?: number }) {
  const n = SIDES_OF[design.shape];
  const bands = artBands(design, palette);
  const b = bands[upto];
  if (!b) return <span className="mo-thumb" style={{ width: size, height: size }} />;
  const R = b.outline === 'polygon' && n ? b.rOuter / Math.cos(Math.PI / n) : b.rOuter;
  // a window on the first corner (bottom right for squares), wide enough to show the round's band
  const ang = n ? Math.PI / 2 - Math.PI / n : Math.PI / 4;
  const cx = Math.cos(ang) * R * 0.62, cy = Math.sin(ang) * R * 0.62;
  const w = Math.max(R * 0.95, 8);
  return (
    <svg className="mo-thumb" viewBox={`${cx - w / 2} ${cy - w / 2} ${w} ${w}`} width={size} height={size} aria-hidden="true">
      <BandsSvg bands={bands} n={n} upto={upto} highlight={upto} />
    </svg>
  );
}

/** Outline glyph of a shape (the shape picker). */
export function ShapeGlyph({ shape, size = 28 }: { shape: MotifShapeKind; size?: number }) {
  const n = SIDES_OF[shape];
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden="true">
      <path d={polygonPath(n, n === 3 ? 6.2 : n === 4 ? 8.6 : 9.6, 0)} transform={n === 3 ? 'translate(0 -2)' : undefined} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Nine copies tiled, so the edges can be seen meeting: squares in a grid, hexagons in offset
 * columns, triangles alternating, octagons with the small square between (when given), circles
 * touching. Pentagons do not tile the plane: three in a row and a note.
 */
export function Peek({ design, palette, filler, fillerPalette, size = '100%' }: {
  design: Pick<MotifDesign, 'bands' | 'colors' | 'shape' | 'edge' | 'rounds'>; palette?: MotifColor[];
  filler?: Pick<MotifDesign, 'bands' | 'colors' | 'shape' | 'edge'> | null; fillerPalette?: MotifColor[]; size?: number | string;
}): ReactNode {
  const id = useId().replace(/:/g, '');
  const n = SIDES_OF[design.shape];
  const bands = artBands(design, palette);
  const last = bands[bands.length - 1];
  if (!last) return null;
  const a = last.outline === 'polygon' && n ? last.rOuter : last.rOuter;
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
  const fb = filler ? artBands(filler, fillerPalette) : [];
  return (
    <svg className="mo-peek" viewBox={vb.map((x) => x.toFixed(1)).join(' ')} width={size} role="img" aria-label={`${pos.length} motifs tiled`}>
      <defs>
        <g id={`m${id}`}><BandsSvg bands={bands} n={n} /></g>
        {fb.length > 0 && <g id={`f${id}`}><BandsSvg bands={fb} n={4} /></g>}
      </defs>
      {pos.map((p, i) => <use key={i} href={`#m${id}`} transform={`translate(${p.x} ${p.y})${p.rot ? ` rotate(${p.rot})` : ''}`} />)}
      {fill.map((p, i) => <use key={`f${i}`} href={`#f${id}`} transform={`translate(${p.x} ${p.y}) rotate(45)`} />)}
    </svg>
  );
}
