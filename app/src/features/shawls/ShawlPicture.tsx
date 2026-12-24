/** The quick drawing of a shawl as a picture: every stitch in its yarn, before it is pinned out. */
import { useMemo } from 'react';
import { sketchSvg, type ShawlColor, type Sketch } from '@/core/shawl';

export const urlOf = (s: Sketch, colors: readonly ShawlColor[]): string => `data:image/svg+xml,${encodeURIComponent(sketchSvg(s, Object.fromEntries(colors.map((c, k) => ['ABC'[k], c.hex]))))}`;
export function ShawlPicture({ sketch, colors, label = '', className }: { sketch: Sketch; colors: readonly ShawlColor[]; label?: string; className?: string }) {
  const src = useMemo(() => urlOf(sketch, colors), [sketch, JSON.stringify(colors)]); // eslint-disable-line react-hooks/exhaustive-deps
  return <img className={className} src={src} alt={label} width={sketch.box[2]} height={sketch.box[3]} decoding="async" />;
}
