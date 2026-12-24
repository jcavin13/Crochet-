/** The three ways to make a ball, each with a small drawing, so that the words need no explaining. */
import { CONSTRUCTIONS, type Construction } from '@/core/ball/types';
import { Picks } from '@/features/hats/parts';
import { WAY_WORDS, type Filter } from './words';

const LINES: Readonly<Record<Construction, string>> = {
  // two bowls and the seam between them
  halves: 'M4 12.2a10 10 0 0 1 20 0zM4 15.8a10 10 0 0 0 20 0zM8.6 12.2c.7-4 2.7-6.6 5.4-8M19.4 12.2c-.7-4-2.7-6.6-5.4-8M8.6 15.8c.7 4 2.7 6.6 5.4 8M19.4 15.8c-.7 4-2.7 6.6-5.4 8',
  // rounds from one end to the other
  'one-piece': 'M14 4a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM7.2 7.4c3.8 1.8 9.8 1.8 13.6 0M4.3 12c5 2.2 14.4 2.2 19.4 0M4.3 16.6c5 2.2 14.4 2.2 19.4 0M7.3 21c3.8 1.4 9.6 1.4 13.4 0',
  // one line that never stops
  spiral: 'M14 4a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM14 4.2c4.8 1 6.6 2.4 6.2 3.6-.7 2-9.6 2-13.2 1.4M4.9 10.4c3 2.6 14 3.6 18.4.8M4.1 14.2c3 3.2 14.6 4.2 19.8 1M5.4 18.6c3.4 2.4 10.8 3.2 16.6 1.2',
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
