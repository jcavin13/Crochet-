/**
 * The designs open from their frozen texts (data/presets/ball; seed contract, decision 65), whatever the designer of today would make.
 * A design in another colour or under another name is still that design: only its two header lines change.
 */
import { frozenEntry, type FrozenTexts } from '@/app/frozen/frozen';
import texts from '@/app/frozen/texts/ball';
import { BALL_STYLES, type BallDesign } from '@/core/ball';
import { ballCall } from './call';
import { keyOf } from './key';

export function frozenTexts(of: FrozenTexts = texts, find = frozenEntry): ReadonlyMap<string, string> {
  return new Map(BALL_STYLES.flatMap((s) => { const e = find(ballCall(s.design)), t = e && of[e.file]; return t ? [[keyOf(s.design), t] as const] : []; }));
}
const FROZEN = frozenTexts();
/** The frozen text of this design, if it is one of ours. */
export const frozenTextOf = (d: BallDesign, among: ReadonlyMap<string, string> = FROZEN): string | undefined => among.get(keyOf(d));
