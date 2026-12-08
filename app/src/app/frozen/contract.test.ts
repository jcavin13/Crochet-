// Seed contract, phase 1 (decision 65, docs/seed_contract_plan.md): what a person saved, shared or
// picked from the curated presets reopens as exactly the same text, whatever the generators do now.
// The generators are mocked here to write something else, so every check below would fail if
// reopening re-ran a generator.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKV, setKVBackends } from '@/store/kv';
import { useLibrary } from '@/store/library';
import { decodeShare, encodeShare, shareLink, shareRoute, SHARE_PATH } from '@/store/share';
import type { PatternRecord } from '@/store/types';
import { resolveRoute } from '@/app/routes';
import { saveShared } from '@/features/shared';
import { initialState, doilyCall, presetPick } from '@/features/designer/state';
import { PRESETS } from '@/core/generate/presets';
import { DESIGNERS, presetCatalog, type Designer } from './catalog';
import { chooseText, frozenEntry, type FrozenTexts } from './frozen';
import { presetKey } from './key';
import { regenerateWithLatest } from './regenerate';
import doilyTexts from './texts/doily';
import mandalaTexts from './texts/mandala';
import snowflakeTexts from './texts/snowflake';
import edgingTexts from './texts/edging';
import motifTexts from './texts/motif';
import amigurumiTexts from './texts/amigurumi';
import blanketTexts from './texts/blanket';

const CHANGED = 'title: What a later generator writes\nterms: US\n\nRnd 1: mr, 8 sc in ring. (8)\n';
const runGenerator = vi.fn((_call: unknown) => CHANGED);
vi.mock('./generators', () => ({ runGenerator: (call: unknown) => runGenerator(call), GENERATORS: [] }));

const TEXTS: Record<Designer, FrozenTexts> = {
  doily: doilyTexts, mandala: mandalaTexts, snowflake: snowflakeTexts, edging: edgingTexts,
  motif: motifTexts, amigurumi: amigurumiTexts, blanket: blanketTexts,
};
const DATA = fileURLToPath(new URL('../../../../data/presets/', import.meta.url));
const snapshot = (file: string) => readFileSync(DATA + file, 'utf8');

const SAVED = `title: My doily
terms: US

Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, sl st to top of ch-3. (12)
Rnd 2: ch 3, dc in same st, 2 dc in each st around, sl st to top of ch-3. (24)
`;

let patterns: ReturnType<typeof memoryKV>;
beforeEach(() => {
  patterns = memoryKV();
  setKVBackends({ patterns, state: memoryKV() });
  useLibrary.setState({ hydrated: false, records: {}, saving: {} });
  runGenerator.mockClear();
});

/** Close the app and open it again: a new library read from the same storage. */
async function reopen(): Promise<Record<string, PatternRecord>> {
  await useLibrary.getState().flush();
  useLibrary.setState({ hydrated: false, records: {}, saving: {} });
  await useLibrary.getState().hydrate();
  return useLibrary.getState().records;
}

describe('presets open from their frozen snapshots', () => {
  it.each(DESIGNERS)('%s: the page shows the snapshot even when the generator now writes something else', (d) => {
    const entries = presetCatalog(d);
    for (const e of entries) {
      const file = `${d}/${e.file}.cro`;
      const chosen = chooseText(e.call, CHANGED, TEXTS[d]);
      expect(chosen.entry?.file).toBe(file);
      expect(chosen.text).toBe(snapshot(file));
      expect(chosen.differs).toBe(true);
      // "Regenerate with the latest designer" is the only way to the new text
      expect(chooseText(e.call, CHANGED, TEXTS[d], true).text).toBe(CHANGED);
    }
  });

  it('the doily designer builds the same call as the catalogue, so a picked preset is found', () => {
    const p = PRESETS[0];
    const { spec: _s, params: _p, ...call } = doilyCall({ ...initialState, mode: 'presets', ...presetPick(p, 'classic', initialState) });
    expect(frozenEntry(call)?.id).toBe(p.id);
    expect(chooseText(call, CHANGED, doilyTexts).text).toBe(snapshot(`doily/${frozenEntry(call)!.file.split('/')[1]}`));
  });

  it('a design that is not a preset (another variation) is generated live, as working state', () => {
    const e = presetCatalog('edging')[0];
    const other = { ...e.call, input: { ...(e.call.input as object), extra: 1 } };
    expect(frozenEntry(other)).toBeUndefined();
    expect(chooseText(other, CHANGED, edgingTexts)).toEqual({ text: CHANGED, differs: false, live: CHANGED });
  });

  it('the key ignores key order and undefined fields, so a call rebuilt later still matches', () => {
    expect(presetKey({ generator: 'doily', input: { a: 1, b: { c: 2, d: undefined } } }))
      .toBe(presetKey({ generator: 'doily', input: { b: { c: 2 }, a: 1 } }));
    expect(presetKey({ generator: 'doily', input: { a: 1 } })).not.toBe(presetKey({ generator: 'mandala', input: { a: 1 } }));
  });
});

describe('a saved design reopens byte-identical', () => {
  it('reopens from its text, never from its generator, even after the generator changed', async () => {
    const call = presetCatalog('doily')[0].call;
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: call.generator, input: call.input, madeAt: 1 } });
    const records = await reopen();
    expect(records[rec.id].text).toBe(SAVED);
    expect(records[rec.id].design?.generator).toBe('doily');
    expect(runGenerator).not.toHaveBeenCalled();
  });

  it('"Regenerate with the latest designer" makes a new copy and leaves the saved one alone', async () => {
    const call = presetCatalog('doily')[0].call;
    const rec = useLibrary.getState().create({ text: SAVED, title: 'My doily', origin: 'designer', design: { generator: call.generator, input: call.input, madeAt: 1 } });
    const r = await regenerateWithLatest(rec);
    expect(r.kind).toBe('new');
    if (r.kind !== 'new') return;
    expect(runGenerator).toHaveBeenCalledWith({ generator: 'doily', input: call.input });
    const records = await reopen();
    expect(records[rec.id].text).toBe(SAVED);
    expect(records[r.id].text).toBe(CHANGED);
    expect(records[r.id].title).toBe('My doily (latest designer)');
    expect(records[r.id].design?.input).toEqual(call.input);
  });

  it('says so when the latest designer writes the same text, and adds nothing', async () => {
    const rec = useLibrary.getState().create({ text: CHANGED, origin: 'designer', design: { generator: 'edging', input: {}, madeAt: 1 } });
    expect(await regenerateWithLatest(rec)).toEqual({ kind: 'same' });
    expect(Object.keys(useLibrary.getState().records)).toEqual([rec.id]);
  });

  it('an older saved pattern (no design kept) still opens, and is not regenerated', async () => {
    const old: PatternRecord = { id: 'p-old', title: 'Old', text: SAVED, createdAt: 1, updatedAt: 2, origin: 'designer' };
    await patterns.set('pattern:p-old', old);
    const records = await reopen();
    expect(records['p-old']).toEqual(old);
    expect((await regenerateWithLatest(old)).kind).toBe('failed');
    expect(runGenerator).not.toHaveBeenCalled();
  });

  it('a duplicate keeps the design with the text', () => {
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: 'motif', input: { x: 1 }, madeAt: 1 } });
    const copy = useLibrary.getState().duplicate(rec);
    expect(copy.text).toBe(SAVED);
    expect(copy.design).toEqual(rec.design);
  });
});

describe('share links carry the pattern text', () => {
  const largest = snapshot('blanket/granny-stripe-baby.cro');

  it.each([
    ['a short pattern', SAVED],
    ['the largest preset', largest],
    ['text with accents, symbols and CRLF', 'title: Crème brûlée — ★ 2×\r\nRnd 1: mr, 6 sc. (6)\r\n'],
  ])('round-trips %s exactly', async (_name, text) => {
    const p = await encodeShare(text);
    expect(p).toMatch(/^z[A-Za-z0-9_-]+$/);
    expect(await decodeShare(p)).toBe(text);
  });

  it('opens the plain (uncompressed) form too', async () => {
    const p = 'u' + Buffer.from(SAVED, 'utf8').toString('base64url');
    expect(await decodeShare(p)).toBe(SAVED);
  });

  it('turns a damaged or unknown link into a plain-language error', async () => {
    const p = await encodeShare(SAVED);
    await expect(decodeShare(p.slice(0, 12))).rejects.toThrow(/damaged or incomplete/);
    await expect(decodeShare('z!!!')).rejects.toThrow(/damaged or incomplete/);
    await expect(decodeShare('x' + p.slice(1))).rejects.toThrow(/damaged or incomplete/);
    await expect(decodeShare('u')).rejects.toThrow(/empty/);
  });

  it('builds a link the router opens on the Shared pattern page', async () => {
    const route = await shareRoute(SAVED);
    expect(route.startsWith(`${SHARE_PATH}?p=z`)).toBe(true);
    const r = resolveRoute(route);
    expect(r.page).toBe('shared');
    expect(r.url).toBe(route);
    const link = await shareLink(SAVED, { origin: 'https://example.org', pathname: '/crochet/' });
    expect(link).toBe(`https://example.org/crochet/#${route}`);
    const q = new URLSearchParams(route.split('?')[1]);
    expect(await decodeShare(q.get('p')!)).toBe(SAVED);
  });

  it('old links that name a seed or a preset still open their designer', () => {
    expect(resolveRoute('/designer?kind=doily&seed=123456').page).toBe('lace');
    expect(resolveRoute('/designer?kind=doily&vintage=1').page).toBe('lace');
    expect(resolveRoute('/edging?preset=simple-scallops').page).toBe('edging');
    expect(resolveRoute('/motifs?preset=granny-square&view=chart').page).toBe('motifs');
  });

  it('saving a shared pattern keeps its text, once', async () => {
    const a = saveShared(largest);
    const b = saveShared(largest);
    expect(a.existed).toBe(false);
    expect(b).toEqual({ id: a.id, existed: true });
    const records = await reopen();
    expect(records[a.id].text).toBe(largest);
    expect(runGenerator).not.toHaveBeenCalled();
  });
});
