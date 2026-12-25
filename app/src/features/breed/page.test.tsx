// The page of the litters as a reader gets it, its state and links, the worker's order of work, and the quick pictures.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ROLE_KEY, ROLES, settled, SPECIES } from '@/core/animal';
import { FIRST_DOILIES } from '@/core/breed';
import { generateDoily } from '@/core/generate';
import { cleanDesign, designOf, initialAnimalsState } from '@/features/animals/state';
import { compute, initialState as DOILY } from '@/features/designer/state';
import { Gifts } from './Detail';
import { BreedView } from './index';
import { inThread } from './lace';
import { paintAnimal, type Pen } from './paint';
import { adopt, birthplace, cleanBreed, familyOf, fromLink, initialBreed, lucky, pairOf, withPair, type BreedState } from './state';
import { FamilyTree } from './Tree';
import type { Face, Litter } from './useLitter';
import { litter, nursery, portrait, type AnimalSeen, type DoilySeen, type Reply, type Seen } from './work';

const S0 = initialBreed(), seen = (s: BreedState) => [...litter({ job: 1, kind: 'litter', of: s.of, ...pairOf(s), own: s.own })];
const animals = seen(S0) as AnimalSeen[], lace = seen({ ...S0, of: 'doilies' }) as DoilySeen[], faces = (l: Seen[]): Face[] => l.map((x) => ({ seen: x, pic: 'data:image/webp;base64,AA' }));
const album = { face: (id: string) => faces([...animals, ...lace]).find((f) => f.seen.id === id), want: () => {}, own: {} };
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const page = (s: BreedState, l: Litter, history = {}) => renderToStaticMarkup(<MemoryRouter><BreedView state={s} litter={l} album={album} commit={() => {}} onPick={() => {}} onOpen={() => {}} onShare={() => {}} history={history} /></MemoryRouter>);

describe('the page', () => {
  it('two parents by name, six babies with theirs, and the way to more', () => {
    const html = page(S0, { babies: faces(animals), done: true }), t = text(html);
    for (const w of ['Breed two animals', 'Dragon', 'Bunny', 'Litter 1', 'Another litter', 'Surprise me', 'Animals', 'Doilies', 'Copy a link to this litter']) expect(t).toContain(w);
    expect(html.match(/class="br-baby"/g)).toHaveLength(6); for (const x of animals) { const [pet, kind] = x.title.split(' the '); expect(t).toContain(`${pet} the ${kind}`); }
    expect(t).not.toMatch(/undefined|NaN|\bnull\b/);
  });
  it('while they arrive: the first ones, nests for the rest, and how many there are', () => {
    const html = page(S0, { babies: [...faces(animals.slice(0, 2)), null, null, null, null], done: false }); expect(html.match(/class="br-baby"/g)).toHaveLength(2); expect(html.match(/class="br-egg"/g)).toHaveLength(4); expect(text(html)).toContain('2 of 6 are here');
  });
  it('says what is wrong, in place of the litter', () => { expect(page(S0, { babies: Array(6).fill(null), done: true, error: 'Pick two different parents.' })).toMatch(/role="alert"[\s\S]*Pick two different parents\./); });
  it('who gave what, by the names of the parents', () => { const x = animals[0], t = text(renderToStaticMarkup(<Gifts id={x.id} gifts={x.gifts} album={album} />)); expect(t).toContain('From Bunny'); expect(t).toContain('From Dragon'); for (const g of x.gifts) expect(t).toContain(g.what); });
  it('the family tree: both parents above, and nobody to follow where a line begins', () => { const html = renderToStaticMarkup(<FamilyTree id={animals[0].id} album={album} onLitter={() => {}} />), t = text(html); expect(t).toContain('Dragon'); expect(t).toContain('Bunny'); expect(t).toContain(animals[0].title); expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(2); });
});

describe('what the page keeps, and its links', () => {
  it('a link to a litter and to one of it', () => {
    const at = (q: string) => fromLink(new URLSearchParams(q), S0);
    expect(at('a=octopus&b=bear&n=7')!.state).toMatchObject({ of: 'animals', animals: { a: 'octopus', b: 'bear', n: 7 } }); expect(at('baby=bear.octopus.7-3')).toMatchObject({ which: 3, state: { animals: { a: 'bear', b: 'octopus', n: 7 } } });
    expect(at('baby=irish-rose.s12.4-6')).toMatchObject({ which: 6, state: { of: 'doilies', doilies: { n: 4 } } }); expect(at('of=doilies')!.state.of).toBe('doilies');
    for (const q of ['a=bear&b=bear', 'a=bear&b=irish-rose', 'baby=bear', 'baby=bear.nobody.1-1', 'a=bear&b=%3Cscript%3E', 'x=1']) expect(at(q), q).toBeNull();
    expect(at('a=bear&b=cat&n=-5')!.state.animals.n).toBe(1); expect(at('a=bear&b=cat&n=abc')!.state.animals.n).toBe(1);
  });
  it('is read back as it was stored, and with care', () => {
    const own = adopt(S0, { of: 'animals', design: animals[2].design }), s = withPair(own.state, { a: own.id, b: 'cat', n: 3 }); expect(cleanBreed(JSON.parse(JSON.stringify(s)))).toEqual(s); expect(familyOf(own.id)).toBe('animals');
    const d = adopt(S0, { of: 'doilies', spec: lace[0].spec }); expect(cleanBreed(JSON.parse(JSON.stringify(withPair(d.state, { a: d.id }, 'doilies')))).doilies.a).toBe(d.id);
    for (const x of [null, 3, {}, { v: 2 }, { v: 1, animals: { a: 'unicorn', b: 'bear', n: 1 } }, { v: 1, animals: { a: 'own-a1', b: 'bear', n: 1 } }, { v: 1, own: { 'own-a1': { design: 5 } } }]) expect(cleanBreed(x).animals).toEqual(S0.animals);
    expect(withPair(S0, { a: 'bear.cat.1-1' }).met.animals).toEqual(['bear.cat.1-1']); expect(birthplace(S0, 'bear')).toBeNull();
  });
  it('a surprise is two different ones of the same side of the page', () => { let k = 0; const rnd = () => ((k += 0.37) % 1); for (let i = 0; i < 40; i++) { const a = lucky(S0, rnd).animals, d = lucky({ ...S0, of: 'doilies' }, rnd).doilies; expect(a.a).not.toBe(a.b); expect(SPECIES).toContain(a.a); expect(d.a).not.toBe(d.b); expect(FIRST_DOILIES.map((p) => p.id)).toContain(d.b); } });
});

describe('in the designers', () => {
  it('an animal opens as it is: nothing of it is lost when it is stored and read again', () => {
    for (const x of animals) { expect(cleanDesign(JSON.parse(JSON.stringify(x.design)))).toEqual(x.design); expect(designOf({ ...initialAnimalsState(), design: x.design })).toEqual(x.design); expect(settled(x.design).left).toEqual([]); }
  });
  it('a doily gives the same pattern there', () => {
    const x = lace[1], s = compute({ ...DOILY, mode: 'guided', symmetry: x.spec.symmetry, rounds: x.spec.rounds, title: x.title, lacy: x.spec.style!.lacy!, heights: x.spec.style!.heights!, mirror: x.spec.mirror, engine: x.spec.engine, presetId: undefined });
    expect(s.result.text).toBe(x.text); expect(generateDoily(x.spec, s.params).text).toBe(x.text);
  });
});

describe('behind the page', () => {
  it('a portrait by id alone is the one of the litter', () => { const x = portrait({ job: 1, kind: 'portrait', of: 'animals', id: animals[3].id, own: {} }) as AnimalSeen; expect(x.design).toEqual(animals[3].design); expect(() => portrait({ job: 1, kind: 'portrait', of: 'animals', id: 'own-a5', own: {} })).toThrow(/own design/); });
  it('the latest litter first: an earlier one is left where it is, portraits come after', async () => {
    const got: string[] = [], q = (job: number, n: number) => ({ job, kind: 'litter' as const, of: 'animals' as const, a: 'bear', b: 'cat', n, own: {} });
    await new Promise<void>((end) => { const n = nursery((r: Reply) => { got.push(`${r.job}${'done' in r ? ' done' : ''}`); if (r.job === 9) end(); }); n.ask(q(1, 1)); n.ask({ job: 9, kind: 'portrait', of: 'animals', id: 'fox', own: {} }); n.ask(q(2, 2)); });
    expect(got).toEqual(['2', '2', '2', '2', '2', '2', '2 done', '9']);
  });
  it('the quick picture has a tuft for the stitches that are seen, eyes, and the yarn’s colours', () => {
    const x = animals[0], used = new Set<string>(); let tufts = 0;
    const pen = { set fillStyle(v: string) { used.add(v); }, get fillStyle() { return ''; }, strokeStyle: '', lineWidth: 1, lineCap: 'round', lineJoin: 'round', beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, ellipse(...a: number[]) { expect(a.every(Number.isFinite)).toBe(true); tufts++; } } as unknown as Pen;
    paintAnimal(pen, 300, x.made.pattern, x.made.shape!, new Map(ROLES.map((r) => [ROLE_KEY[r], x.design.colours[r].hex])));
    expect(tufts).toBeGreaterThan(0.5 * x.made.plan.stitches); expect(used.has('#211d1c')).toBe(true); expect(used.size).toBeGreaterThan(50);
  });
  it('lace: a parent in its own thread', () => { expect(lace[0].svg).toContain('#f4b79f'); expect(lace[0].svg).not.toMatch(/NaN|undefined/); const url = `data:image/svg+xml,${encodeURIComponent(lace[0].svg)}`; expect(inThread(url, 'a')).not.toContain('%23f4b79f'); expect(inThread(url, 'b')).not.toContain('%23fbf3e2'); });
});
