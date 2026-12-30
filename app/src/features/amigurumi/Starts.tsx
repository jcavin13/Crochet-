/** The shapes to start from, in one row under the piece, each as it will be turned out. */
import { memo, useMemo } from 'react';
import { DesignRow, type DesignFilter } from '@/app/DesignerShell';
import { PRESETS, presetProfile, revolve, type RevolveResult } from '@/core/amigurumi';
import { paramsFile } from '@/core/params';
import { LathePreview } from './LathePreview';

/** What each is good for, in the words of the page (those in core/amigurumi speak of fixtures and profiles). */
export const SAY: Record<string, string> = {
  sphere: 'A ball. At 6.2 cm in worsted yarn it is the size of the textbook 6-12-18-24-30 ball.',
  egg: 'Broad end first, then a narrower top.',
  cone: 'From the tip down to an open base: a gnome hat, a carrot.',
  cylinder: 'A flat base with a crisp edge, straight sides, open at the top: a pot or a leg.',
  bowl: 'A small flat foot, and round sides that open out to the rim.',
  bead: 'A flattened ball, closed at both ends.',
  pear: 'Wide and round at the bottom, narrower at the top: a pear, or the body of a toy.',
  mushroom: 'From the top down over the rim, then in again underneath to a hole for the stalk.',
  headbody: 'In one piece from the bottom of the body, through the neck, to the top of the head.',
};
/** Short enough to stand under a small picture; the whole name stands under the large one. */
const SHORT: Record<string, string> = { cylinder: 'Cylinder', pear: 'Pear, body', mushroom: 'Mushroom', headbody: 'Head and body' };

let made: Record<string, RevolveResult> | undefined;
const shapes = () => (made ??= Object.fromEntries(PRESETS.map((p) => [p.id, revolve({ profile: presetProfile(p.id), params: paramsFile.sets[0] })])));
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one can be made in any size, and its outline changed.', has: () => true },
  { value: 'closed', label: 'Closed', say: 'Stuffed and closed at both ends.', has: (id) => shapes()[id].closedStart && shapes()[id].closedEnd },
  { value: 'open', label: 'Open', say: 'Open at one end: to hold something, or to be sewn onto something.', has: (id) => !(shapes()[id].closedStart && shapes()[id].closedEnd) },
];

/** (Drawn once: the pictures have nothing to do with a point that is dragged.) */
export const Starts = memo(function Starts({ now, onPick }: { now?: string; onPick: (id: string) => void }) {
  const cards = useMemo(() => PRESETS.map((p) => ({ id: p.id, label: SHORT[p.id] ?? p.label, sub: SAY[p.id], title: SAY[p.id], picture: <LathePreview result={shapes()[p.id]} className="ami-mini" /> })), []);
  return <DesignRow now={now} filters={FILTERS} onPick={onPick} designs={cards} />;
});
