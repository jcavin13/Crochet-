/**
 * A picture for a pattern on a card, the best there is without a 3D solve: the picture of the design it was saved from, that design's quick
 * drawing in its own colours, a sketch from the stitches (a hat from the side, a blanket as its stripes, a shawl pinned out), or its small chart. The rosette
 * of dots stands there only until one of these is ready, and for what has none.
 */
import { lazy, Suspense } from 'react';
import { BALL_STYLES } from '@/core/ball/styles';
import { PatternGlyph } from '@/app/PatternGlyph';
import type { BuiltinRecord } from '@/app/builtins';
import type { PatternRecord } from '@/store/types';
import { pictureFor } from './pictures';
import { QuickPic } from './quick/QuickPic';

const SavedLace = lazy(() => import('./quick/SavedLace'));

type Saved = { design?: { species?: string; idea?: string; construction?: string; color?: { hex: string }; second?: { hex: string } } };
/** The picture of the design a pattern was saved from, if it is still that design. */
export function savedPicture(r: Pick<PatternRecord, 'design'>): string | undefined {
  const g = r.design?.generator, d = (r.design?.input as Saved | undefined)?.design;
  if (g === 'animal' && d?.species) return pictureFor(`animal:${d.species}`);
  if (g === 'ball' && d) { const s = BALL_STYLES.find((x) => x.design.idea === d.idea && x.design.construction === d.construction && x.design.color.hex === d.color?.hex && x.design.second?.hex === d.second?.hex); return s && pictureFor(`ball:${s.id}`); }
  return undefined;
}

export function PatternPic({ r, size }: { r: PatternRecord | BuiltinRecord; size: number }) {
  const saved = savedPicture(r), dots = <span className="pic-glyph"><PatternGlyph text={r.text} pattern={r.graph} size={size - 12} /></span>;
  if (saved) return <img className="pic-saved" src={saved} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  if (r.design && (r.design.generator === 'ball' || r.design.generator === 'lace-form')) return <Suspense fallback={dots}><SavedLace saved={r.design} /></Suspense>;
  return <QuickPic r={r} fallback={dots} />;
}
