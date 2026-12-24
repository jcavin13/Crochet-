/** A picture for a pattern, the best one there is without working anything out: what it was made with, its chart, or the rosette of dots. */
import { ballStyle, BALL_STYLES } from '@/core/ball/styles';
import { PatternGlyph } from '@/app/PatternGlyph';
import type { BuiltinRecord } from '@/app/builtins';
import { textSummary } from '@/store/text';
import type { PatternRecord } from '@/store/types';
import { pictureFor } from './pictures';
import { ChartThumb } from './vintage/shared';

/** Over about this many stitches a small chart is a grey disc, and takes a while to draw. */
const CHARTED = 1600;

/** The picture of the design a pattern was saved from, if it is still that design. */
export function savedPicture(r: Pick<PatternRecord, 'design'>): string | undefined {
  const g = r.design?.generator, d = (r.design?.input as { design?: { species?: string; idea?: string; construction?: string; shape?: string; color?: { hex: string } } } | undefined)?.design;
  if (g === 'animal' && d?.species) return pictureFor(`animal:${d.species}`);
  if (g === 'ball' && d) { const s = BALL_STYLES.find((x) => x.design.idea === d.idea && x.design.construction === d.construction && x.design.color.hex === d.color?.hex); return s && ballStyle(s.id) ? pictureFor(`ball:${s.id}`) : undefined; }
  return undefined;
}

export function PatternPic({ r, size }: { r: PatternRecord | BuiltinRecord; size: number }) {
  const saved = savedPicture(r);
  if (saved) return <img className="pic-saved" src={saved} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  const s = textSummary(r.text), about = (s.rounds + s.rows) * (s.last ?? 0) * 0.6;
  if (!r.graph && !s.pieces && about > 0 && about <= CHARTED) return <ChartThumb id={`${r.id}:${r.updatedAt}`} text={r.text} label={r.title} size={size} />;
  return <span className="pic-glyph"><PatternGlyph text={r.text} pattern={r.graph} size={size - 12} /></span>;
}
