/** The three ways to make a ball, each with a small drawing, so that the words need no explaining. */
import { CONSTRUCTIONS, type Construction } from '@/core/ball/types';
import { Picks } from '@/features/hats/parts';
import { WAY_WORDS, type Filter } from './words';

const LINES: Readonly<Record<Construction, string>> = {
  // two bowls, a little apart, and the seam between them
  halves: 'M4 11.4a10 10 0 0 1 20 0zM4 16.6a10 10 0 0 0 20 0zM8 14h2.4M12.8 14h2.4M17.6 14H20',
  // one piece in level rounds, from one end to the other
  'one-piece': 'M14 4a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM6 8.4c4.4 1.7 11.6 1.7 16 0M4 14c5.6 2 14.4 2 20 0M6 19.6c4.4 1.7 11.6 1.7 16 0',
  // one thread that never stops: no rings and no outline, a coil
  spiral: 'M14 3.6c6.4.4 8 2.4 5.6 4.2C16.4 10 7 9.4 5.4 12c-1.6 2.8 16.4.6 18 3.6 1.2 2.6-14.4 1.8-15.4 4.2-.8 2 4.6 3.4 8.6 4',
};
export function WayGlyph({ way, size = 28 }: { way: Construction; size?: number }) {
  return <svg className="lb-way__pic" viewBox="0 0 28 28" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={LINES[way]} /></svg>;
}

/** The choice itself: every way says what it is, not only the one that is chosen. */
export function WayPicks({ value, onChange }: { value: Construction; onChange: (c: Construction) => void }) {
  return <Picks<Construction> label="Made as" className="lb-ways" value={value} onChange={onChange}
    options={CONSTRUCTIONS.map((c) => ({ value: c, name: `${WAY_WORDS[c].label}: ${WAY_WORDS[c].blurb}`, className: 'lb-way', label: <><WayGlyph way={c} /><span><b>{WAY_WORDS[c].label}</b><span>{WAY_WORDS[c].blurb}</span></span></> }))} />;
}

/** One line under the filter of the designs: what the words on it mean. */
export const filterLine = (f: Filter): string => (f === 'all' ? 'Two halves are joined round the middle; end to end is one piece from top to bottom; one spiral has no joins.' : f === 'two' ? 'A second thread, in some rounds or in every round.' : WAY_WORDS[f].blurb);
