// Typing into a read-only example copies it into My patterns and the editor goes on with the copy.
// The route follows a moment later (the router renders it as a transition), so until it arrives the
// editor must already show the copy: otherwise the text box is put back to the example's text and
// the keys typed meanwhile each start another copy of it.
import { useLibrary } from '@/store/library';
import { forkTitle } from '@/store/text';
import type { PatternRecord } from '@/store/types';

/** The example that was typed into, and the copy that took its place. */
export type Fork = { from: string; to: string };

/** The record the editor works on: the route's, or the copy just made of it. */
export const shownId = (routeId: string | undefined, fork: Fork | null | undefined): string | undefined =>
  (fork && routeId === fork.from ? fork.to : routeId);

/** Store an edit made to `rec`. A read-only record is copied first; the copy's Fork is returned. */
export function storeEdit(rec: PatternRecord, text: string): Fork | undefined {
  const lib = useLibrary.getState();
  if (!rec.readOnly) { lib.setText(rec.id, text); return undefined; }
  return { from: rec.id, to: lib.create({ text, title: forkTitle(text, rec), origin: 'user' }).id };
}
