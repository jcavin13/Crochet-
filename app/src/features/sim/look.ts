// How the 3D view draws a piece: as yarn, or as a map of its stitches. One choice for every 3D view.
import { usePersistentState } from '@/store';

export type Look = 'yarn' | 'map';

export const LOOK_OPTIONS: { value: Look; label: string; title: string }[] = [
  { value: 'yarn', label: 'Yarn', title: 'The stitches drawn as yarn' },
  { value: 'map', label: 'Stitch map', title: 'Each stitch as a post, coloured by round, strain or flatness' },
];

/** The chosen look, shared by every 3D view and kept on this device. */
export function useLook(): [Look, (v: Look) => void] {
  const [stored, set] = usePersistentState<Look>('sim:look', 'yarn');
  return [stored === 'map' ? 'map' : 'yarn', set];
}
