// The words people look for lead somewhere, and to a page that is there.
import { describe, expect, it } from 'vitest';
import { SPECIES } from '@/core/animal/types';
import { HAT_STYLES } from '@/core/hat/styles';
import { SHAPES } from '@/core/form/types';
import { MAKES, FIRST_MAKES } from './makes';
import { DESIGNERS, LACE_KINDS, navByKey } from './nav';
import { pictureFor } from '@/features/gallery/pictures';
import { find, GOALS, findTitles, isNamed } from './find';
import { resolveRoute } from './routes';

const first = (q: string) => find(q)[0]?.to, all = (q: string) => find(q, 20).map((g) => g.to);

describe('the search for things to make', () => {
  it.each([
    ['circular pixel art', '/pixel?shape=round'], ['round picture in pixels', '/pixel?shape=round'], ['pixel art', '/pixel?shape=flat'],
    ['granny', '/motifs'], ['granny square blanket', '/blanket?made=motif'], ['a hat for a baby', '/hats?style=baby'], ['beanie', '/hats?style=beanie'],
    ['snowflake', '/designer?kind=snowflake'], ['snowflakes', '/designer?kind=snowflake'], ['name snowflake', '/names'], ['name', '/names'], ['a snowflake with a name', '/names'], ['doilies', '/designer?kind=doily'], ['Mandala', '/designer?kind=mandala'],
    ['teddy', '/animals?animal=bear'], ['a stuffed bear', '/animals?animal=bear'], ['rabbit', '/animals?animal=bunny'], ['bauble', '/balls'], ['lace ball', '/balls'], ['easter egg', '/ornaments/egg'],
    ['pdf', '/paste'], ['what does blocked mean', '/help/notation?at=blocked'], ['UK terms', '/help/notation?at=terms'], ['print', '/help/notation?at=print'], ['3D', '/help/notation?at=3d'],
    ['shawl', '/shawls'], ['shawls', '/shawls'], ['a wrap for a wedding', '/shawls'], ['prayer shawl', '/shawls'], ['stole', '/shawls'], ['crescent shawl', '/shawls?design=dune-grass'], ['triangle shawl', '/shawls?design=bramble'], ['half circle shawl', '/shawls?design=tree-rings'],
    ['gauge', '/amigurumi?tab=gauge'], ['edging', '/edging'], ['afghan', '/blanket?made=motif'], ['stl', '/anything?model=cat'], ['my own drawing', '/anything'],
  ])('“%s” → %s', (q, to) => expect(first(q)).toBe(to));
  it('several things by one name: all of them', () => {
    expect(all('ornament')).toEqual(expect.arrayContaining(['/balls', '/designer?kind=snowflake', ...SHAPES.map((s) => `/ornaments/${s}`)]));
    expect(all('christmas ornament').length).toBeGreaterThan(4);
    expect(all('amigurumi')).toEqual(expect.arrayContaining(['/amigurumi', '/animals?animal=bear']));
    expect(all('hat')).toEqual(expect.arrayContaining(HAT_STYLES.map((s) => `/hats?style=${s.id}`)));
  });
  it('what the first review of the search looked for in vain, and no accidents', () => {
    expect(first('amigurumi')).toBe('/amigurumi'); expect(all('star')).not.toContain('/counter');
    for (const q of ['small', 'quick', 'easy', 'beginner', 'a gift']) expect(all(q).length, q).toBeGreaterThan(1);
    const list = ['Sunburst doily (20-fold)', 'Paper lantern', 'Balls for the Opera Bag', 'Baguette'].map((title) => ({ id: title, title }));
    expect(findTitles('sunburst', list).map((r) => r.id)).toEqual(['Sunburst doily (20-fold)']);
    expect(findTitles('opera bags', list).map((r) => r.id)).toEqual(['Balls for the Opera Bag']);
    expect(findTitles('bag', list).map((r) => r.id)).toEqual(['Balls for the Opera Bag', 'Baguette']);
    expect(findTitles('', list)).toEqual([]); expect(findTitles('red bag', list)).toEqual([]);
    expect(isNamed('paper lantern', 'Paper lantern')).toBe(true); expect(isNamed('lantern', 'Paper lantern')).toBe(false);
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
  it('the Design page has the designers of the menu, in the same order, each thing with a picture and a page that is there', () => {
    const all = MAKES.flatMap((g) => g.items); expect([...new Set(all.map((m) => m.designer))].filter((k) => k)).toEqual(DESIGNERS.map((d) => d.key));
    for (const g of MAKES) expect(g.items.length, g.title).toBeGreaterThan(1);
    for (const m of all) { expect(pictureFor(m.pic), m.label).toBeDefined(); expect(navByKey[m.designer].match(resolveRoute(m.to).url.split('?')[0], new URLSearchParams(resolveRoute(m.to).url.split('?')[1])), m.label).toBe(true); }
    expect(all.map((m) => m.label)).toContain(navByKey.amigurumi.label);
    expect(new Set(all.map((m) => m.to)).size).toBe(all.length); expect(FIRST_MAKES).toHaveLength(8); expect(FIRST_MAKES.every(Boolean)).toBe(true);
  });
});
