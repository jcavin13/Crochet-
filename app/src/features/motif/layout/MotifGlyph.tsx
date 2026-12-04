// Layout-tab thumbnails of a design in a colourway: the shared motif drawing (../draw), so the
// tray, checklist, colourway chips and project sheet show the same textures (and part motifs the
// same pieces) as the Design tab and the preview.
import { memo } from 'react';
import type { MotifColor, MotifDesign } from '@/core/motif/types';
import { MotifFigure } from '../draw/MotifDrawing';

/** Thumbnail of a design in a colourway (`colors`: design colour key → colour). */
export const MotifGlyph = memo(function MotifGlyph({ design, colors, size = 56, title, className }: {
  design: Pick<MotifDesign, 'shape' | 'bands' | 'edge' | 'colors'> & Partial<Pick<MotifDesign, 'rounds' | 'part' | 'title'>>;
  colors?: Record<string, MotifColor | undefined>; size?: number; title?: string; className?: string;
}) {
  return <MotifFigure design={design} colors={colors} size={size} title={title} className={className} />;
});
