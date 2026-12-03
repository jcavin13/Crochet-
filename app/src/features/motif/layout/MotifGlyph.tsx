// A motif drawn from its bands: nested polygons / circles in their colours, centre outward, with
// light texture hints. Coordinates in mm around (0, 0), canonical orientation (a flat side at the
// bottom). <MotifDefs> puts one <g id> per (design, colourway) into <defs> so a big layout is
// hundreds of cheap <use> elements; <MotifGlyph> is a standalone thumbnail.
import { memo } from 'react';
import { SIDES_OF, type MotifColor, type MotifDesign } from '@/core/motif/types';
import { baseAngle } from '@/core/motif/layout';

function polyPoints(n: number, apothem: number): string {
  const R = apothem / Math.cos(Math.PI / n);
  const a0 = baseAngle(n);
  const pts: string[] = [];
  for (let k = 0; k < n; k++) {
    const a = ((a0 + (k * 360) / n) * Math.PI) / 180;
    pts.push(`${(R * Math.cos(a)).toFixed(2)},${(R * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

const TEX: Record<string, { dash?: string; width: number; opacity: number; cap?: 'round' | 'butt' }> = {
  cluster: { dash: '3.2 1.6', width: 0.5, opacity: 0.28 },
  lace: { dash: '0.6 1.8', width: 0.45, opacity: 0.35, cap: 'round' },
  petal: { dash: '2.2 1', width: 0.55, opacity: 0.25, cap: 'round' },
  mesh: { dash: '1 1', width: 0.35, opacity: 0.3 },
  ridge: { width: 0.12, opacity: 0.3 },
  solid: { dash: '0.5 0.9', width: 0.2, opacity: 0.14 },
};

/** The shapes of a motif (no wrapper), in mm. `colors`: design colour key → colour. */
export function MotifShapes({ design, colors, detail = true }: { design: Pick<MotifDesign, 'shape' | 'bands' | 'edge'>; colors: Record<string, MotifColor | undefined>; detail?: boolean }) {
  const n = SIDES_OF[design.shape];
  const bands = design.bands.length ? design.bands : [{ round: 0, label: '', colorKey: '?', rInner: 0, rOuter: design.edge.apothemMm || 50, outline: n ? 'polygon' : 'circle', texture: 'solid' } as const];
  const outer = bands[bands.length - 1].rOuter || 1;
  const k = (design.edge.apothemMm || outer) / outer;
  const shape = (r: number, outline: string, key: string, fill: string, stroke?: string, sw?: number, dash?: string, op?: number, cap?: 'round' | 'butt') =>
    outline === 'circle' || n === 0
      ? <circle key={key} r={r} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeOpacity={op} strokeLinecap={cap} />
      : <polygon key={key} points={polyPoints(n, r)} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeOpacity={op} strokeLinecap={cap} strokeLinejoin="round" />;
  const out = [];
  for (let i = bands.length - 1; i >= 0; i--) {
    const b = bands[i];
    out.push(shape(b.rOuter * k, b.outline, `b${i}`, colors[b.colorKey]?.hex ?? '#d9d4cb'));
  }
  if (detail) {
    for (let i = bands.length - 1; i >= 0; i--) {
      const b = bands[i];
      const t = TEX[b.texture] ?? TEX.solid;
      const mid = ((b.rInner + b.rOuter) / 2) * k;
      const scale = Math.max(1, (b.rOuter - b.rInner) * k / 6);
      if (mid > 0.5) out.push(shape(mid, b.outline, `t${i}`, 'none', '#000', t.width * scale, t.dash?.split(' ').map((x) => +x * scale).join(' '), t.opacity, t.cap));
      if (i > 0) out.push(shape(b.rInner * k, bands[i - 1].outline, `e${i}`, 'none', '#000', 0.25 * scale, undefined, 0.12));
    }
  }
  return <>{out}</>;
}

/** Thumbnail of a design in a colourway. */
export const MotifGlyph = memo(function MotifGlyph({ design, colors, size = 56, title, className }: { design: Pick<MotifDesign, 'shape' | 'bands' | 'edge' | 'colors'>; colors?: Record<string, MotifColor | undefined>; size?: number; title?: string; className?: string }) {
  const n = SIDES_OF[design.shape];
  const R = n ? design.edge.circumradiusMm || design.edge.apothemMm / Math.cos(Math.PI / n) : design.edge.apothemMm;
  const r = (R || 50) * 1.04;
  // centre the polygon's bounding box (triangles sit low)
  const dy = n === 3 ? -(R - design.edge.apothemMm) / 2 : 0;
  const own = Object.fromEntries(design.colors.map((c) => [c.key, c]));
  return (
    <svg className={className} width={size} height={size} viewBox={`${-r} ${-r + dy} ${2 * r} ${2 * r}`} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <MotifShapes design={design} colors={colors ?? own} detail={size >= 40} />
    </svg>
  );
});
