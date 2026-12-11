// App pass item 4: a post-stitch round names its own post stitch, in the reader's terms.
import { describe, expect, it } from 'vitest';
import { copyIn } from '@/core/notation/copyTerms';
import { MOTIFS } from '@/core/generate';
import { layerBlurb } from './LayerBuilder';

describe('front-post ribs description', () => {
  it('says fptr when the round uses tr posts, fpdc when dc', () => {
    expect(MOTIFS.relief.blurb).toMatch(/\bfpdc\b/); // the generator's wording is unchanged
    expect(layerBlurb('relief', { post: 'tr', st: 'sc', per: 1 })).toMatch(/`fptr around next st`/);
    expect(layerBlurb('relief', { post: 'tr' })).not.toMatch(/fpdc/);
    expect(layerBlurb('relief', { post: 'dc' })).toMatch(/`fpdc around next st`/);
    expect(layerBlurb('relief')).toBe(MOTIFS.relief.blurb);
  });
  it('in UK terms the post stitch is named the UK way', () => {
    expect(copyIn(layerBlurb('relief', { post: 'tr' }), 'UK')).toMatch(/fpdtr around next st/);
    expect(copyIn(layerBlurb('relief', { post: 'dc' }), 'UK')).toMatch(/fptr around next st/);
  });
  it('a round without a post stitch keeps its words', () => {
    for (const id of Object.keys(MOTIFS) as (keyof typeof MOTIFS)[]) {
      if (!MOTIFS[id].params.some((d) => d.key === 'post')) expect(layerBlurb(id, { post: 'tr' })).toBe(MOTIFS[id].blurb);
    }
  });
});
