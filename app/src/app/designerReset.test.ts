// "Reset this designer" on the route error screen clears only the working state of the designer
// on that page, and is not offered on other pages.
import { describe, expect, it } from 'vitest';
import { designerStateKeys } from './designerReset';
import { STATE_KEY as EDGING_KEY } from '@/features/edging/state';
import { STATE_KEY as ANIMALS_KEY } from '@/features/animals/state';
import { STATE_KEY as BREED_KEY } from '@/features/breed/state';
import { STATE_KEY as BALLS_KEY } from '@/features/balls/state';
import { STATE_KEY as HATS_KEY } from '@/features/hats/state';
import { STATE_KEY as MATHS_KEY } from '@/features/maths/state';
import { SHAWLS_KEY } from '@/features/shawls/state';
import { STATE_KEY as MOTIF_KEY } from '@/features/motif/design/state';

describe('designerStateKeys', () => {
  it('names the saved state of each designer', () => {
    expect(designerStateKeys('/designer', '?kind=doily')).toEqual(['designer:state']);
    expect(designerStateKeys('/designer', '?kind=snowflake')).toEqual(['designer:snowflake']);
    expect(designerStateKeys('/designer', '?kind=mandala&seed=4')).toEqual(['designer:mandala']);
    expect(designerStateKeys('/designer')).toEqual(['designer:state', 'designer:snowflake', 'designer:mandala']);
    expect(designerStateKeys('/motifs', '?tab=layout')).toEqual([MOTIF_KEY]);
    expect(designerStateKeys('/edging')).toEqual([EDGING_KEY]);
    expect(designerStateKeys('/blanket')).toEqual(['blanket:state']);
    expect(designerStateKeys('/amigurumi')).toEqual(['amigurumi:shape', 'amigurumi:gauge']);
    expect(designerStateKeys('/hats')).toEqual([HATS_KEY]);
    expect(designerStateKeys('/balls')).toEqual([BALLS_KEY]);
    expect(designerStateKeys('/shawls')).toEqual([SHAWLS_KEY]);
    expect(designerStateKeys('/animals')).toEqual([ANIMALS_KEY]);
    expect(designerStateKeys('/breed')).toEqual([BREED_KEY]);
    expect(designerStateKeys('/maths')).toEqual([MATHS_KEY]);
  });
  it('offers nothing on pages that are not designers, and never names saved patterns, yarns or motifs', () => {
    for (const p of ['/', '/library', '/editor/p-1', '/chart', '/sim', '/counter', '/settings', '/design', '/nope']) expect(designerStateKeys(p)).toEqual([]);
    const all = ['/designer', '/motifs', '/edging', '/blanket', '/amigurumi', '/hats', '/balls', '/shawls', '/animals', '/breed', '/maths'].flatMap((p) => designerStateKeys(p));
    for (const k of all) expect(k).not.toMatch(/^(pattern:|yarn:|motif:mine|motif:layout|counter:)/);
  });
});
