// The words people look for lead somewhere, and to a page that is there.
import { describe, expect, it } from 'vitest';
import { SPECIES } from '@/core/animal/types';
import { HAT_STYLES } from '@/core/hat/styles';
import { SHAPES } from '@/core/form/types';
import { DESIGN_GROUPS, DESIGNERS, LACE_KINDS } from './nav';
import { find, GOALS } from './find';
import { resolveRoute } from './routes';

const first = (q: string) => find(q)[0]?.to, all = (q: string) => find(q, 20).map((g) => g.to);

describe('the search for things to make', () => {
  it.each([
    ['circular pixel art', '/pixel?shape=round'], ['round picture in pixels', '/pixel?shape=round'], ['pixel art', '/pixel?shape=flat'],
    ['granny', '/motifs'], ['granny square blanket', '/blanket?made=motif'], ['a hat for a baby', '/hats?style=baby'], ['beanie', '/hats?style=beanie'],
    ['snowflake', '/designer?kind=snowflake'], ['snowflakes', '/designer?kind=snowflake'], ['doilies', '/designer?kind=doily'], ['Mandala', '/designer?kind=mandala'],
    ['teddy', '/animals?animal=bear'], ['a stuffed bear', '/animals?animal=bear'], ['rabbit', '/animals?animal=bunny'], ['bauble', '/balls'], ['lace ball', '/balls'], ['easter egg', '/ornaments/egg'],
    ['pdf', '/paste'], ['what does blocked mean', '/help/notation?at=blocked'], ['UK terms', '/help/notation?at=terms'], ['print', '/help/notation?at=print'], ['3D', '/help/notation?at=3d'],
    ['shawl', '/shawls'], ['shawls', '/shawls'], ['a wrap for a wedding', '/shawls'], ['prayer shawl', '/shawls'], ['stole', '/shawls'], ['crescent shawl', '/shawls?design=dune-grass'], ['triangle shawl', '/shawls?design=bramble'], ['half circle shawl', '/shawls?design=tree-rings'],
    ['gauge', '/amigurumi?tab=gauge'], ['edging', '/edging'], ['afghan', '/blanket?made=motif'],
  ])('“%s” → %s', (q, to) => expect(first(q)).toBe(to));
  it('several things by one name: all of them', () => {
    expect(all('ornament')).toEqual(expect.arrayContaining(['/balls', '/designer?kind=snowflake', ...SHAPES.map((s) => `/ornaments/${s}`)]));
    expect(all('christmas ornament').length).toBeGreaterThan(4);
    expect(all('amigurumi')).toEqual(expect.arrayContaining(['/amigurumi', '/animals?animal=bear']));
    expect(all('hat')).toEqual(expect.arrayContaining(HAT_STYLES.map((s) => `/hats?style=${s.id}`)));
  });
  it('nothing for nothing, and nothing for what is not there', () => { expect(find('')).toEqual([]); expect(find('  ')).toEqual([]); expect(find('zzz')).toEqual([]); });
  it('every goal leads to a page, and every designer, animal, hat, shape and kind of lace is among them', () => {
    for (const g of GOALS) expect(resolveRoute(g.to).page, g.to).not.toBe('notfound');
    const to = GOALS.map((g) => g.to), page = new Set(to.map((t) => resolveRoute(t).page));
    for (const s of SPECIES) expect(to, s).toContain(`/animals?animal=${s}`);
    for (const s of HAT_STYLES) expect(to, s.id).toContain(`/hats?style=${s.id}`);
    for (const s of SHAPES) expect(to, s).toContain(`/ornaments/${s}`);
    for (const k of LACE_KINDS) expect(to, k.kind).toContain(`/designer?kind=${k.kind}`);
    for (const d of DESIGNERS) expect(page.has(resolveRoute(d.path).page), d.key).toBe(true);
  });
  it('the menu, Home and the Design page have the same designers in the same order', () => {
    expect(DESIGN_GROUPS.flatMap((g) => [...g.keys])).toEqual(DESIGNERS.map((d) => d.key));
  });
});
