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
import { initialState, doilyCall, doilySettings, presetPick } from '@/features/designer/state';
import { initialMandala, latestMandalaCall, mandalaSettings } from '@/features/designer/mandala/state';
import { savedDesign } from '@/features/designer/contract';
import { PRESETS } from '@/core/generate/presets';
import { LATEST_ENGINE } from '@/core/generate/types';
import type { MandalaSpec } from '@/core/generate/mandala';
import { GEN_LATEST } from '@/core/edging/generate';
import { DESIGNERS, presetCatalog, waiting, type Designer } from './catalog';
import { chooseText, frozenEntry, frozenManifest, type FrozenTexts } from './frozen';
import { presetKey } from './key';
import { regenerateAction, regenerateWithLatest } from './regenerate';
import doilyTexts from './texts/doily';
import mandalaTexts from './texts/mandala';
import snowflakeTexts from './texts/snowflake';
import edgingTexts from './texts/edging';
import motifTexts from './texts/motif';
import amigurumiTexts from './texts/amigurumi';
import blanketTexts from './texts/blanket';
import ballTexts from './texts/ball';

const CHANGED = 'title: What a later generator writes\nterms: US\n\nRnd 1: mr, 8 sc in ring. (8)\n';
const runGenerator = vi.fn((_call: unknown) => CHANGED);
vi.mock('./generators', () => ({ runGenerator: (call: unknown) => runGenerator(call), GENERATORS: [] }));

const TEXTS: Record<Designer, FrozenTexts> = {
  doily: doilyTexts, mandala: mandalaTexts, snowflake: snowflakeTexts, edging: edgingTexts,
  motif: motifTexts, amigurumi: amigurumiTexts, blanket: blanketTexts, ball: ballTexts,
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
  // (a designer whose first presets are still to be frozen has nothing to open: presets.ball.test.ts)
  it.each(DESIGNERS.filter((d) => !waiting(d, frozenManifest.presets)))('%s: the page shows the snapshot even when the generator now writes something else', (d) => {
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
    // saved with its layers only: the same layers, on the latest engine (issues G9)
    const latest = { ...(call.input as { spec: object }), spec: { ...(call.input as { spec: object }).spec, engine: LATEST_ENGINE } };
    expect(runGenerator).toHaveBeenCalledWith({ generator: 'doily', input: latest });
    const records = await reopen();
    expect(records[rec.id].text).toBe(SAVED);
    expect(records[rec.id].design?.input).toEqual(call.input);
    expect(records[r.id].text).toBe(CHANGED);
    expect(records[r.id].title).toBe('My doily (latest designer)');
    expect(records[r.id].design?.input).toEqual(latest);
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

describe('"Regenerate with the latest designer" asks the latest designer (issues G9)', () => {
  /** A doily "surprise me" page as it was saved, with a design made by an older sampler and engine. */
  const page = { ...initialState, mode: 'random' as const, targetCm: 15, random: { ...initialState.random, seed: 12 } };
  const OLD_INPUT = { spec: { symmetry: 8, rounds: [{ motif: 'centre' }, { motif: 'mesh' }], engine: 5, seed: 12 }, params: { id: 'thread' } };

  it('a "surprise me" design saved with its settings is drawn again by today\'s sampler, as a new copy', async () => {
    const rec = useLibrary.getState().create({ text: SAVED, title: 'Mine', origin: 'designer', design: { generator: 'doily', input: OLD_INPUT, madeAt: 1, settings: { designer: 'doily', state: page } } });
    expect(regenerateAction(rec.design)).toEqual({ how: 'settings', label: 'Regenerate with the latest designer' });
    const r = await regenerateWithLatest(rec);
    expect(r.kind).toBe('new');
    if (r.kind !== 'new') return;
    // the call is the one today's page makes for those settings: today's sampler, the latest engine
    const { spec, params: _p, ...today } = doilyCall(page);
    expect(runGenerator).toHaveBeenCalledWith(today);
    expect(spec.engine).toBe(LATEST_ENGINE);
    expect(spec.seed).toBe(12);
    const records = await reopen();
    // the saved one is untouched: its text, its input and its settings
    expect(records[rec.id].text).toBe(SAVED);
    expect(records[rec.id].design?.input).toEqual(OLD_INPUT);
    expect(records[r.id].design?.input).toEqual(today.input);
    expect(records[r.id].design?.settings).toEqual({ designer: 'doily', state: page });
  });

  it('a mandala "surprise me" design saved with its settings is drawn again too', async () => {
    const st = { ...initialMandala, mode: 'random' as const, seed: 3, targetCm: 20 };
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: 'mandala', input: OLD_INPUT, madeAt: 1, settings: mandalaSettings(st) } });
    await regenerateWithLatest(rec);
    const want = latestMandalaCall(st);
    expect(runGenerator).toHaveBeenCalledWith(want);
    const spec = (want.input as { spec: MandalaSpec }).spec;
    // the mandala's latest sampler is version 6 on engine 8; engine 9 (2026-12-22) is the doily's alone
    expect(spec.engine).toBe(8);
    expect(spec.palette).toEqual(st.palette);
  });

  it('a design saved with its layers only keeps them and is solved by the latest engine; the label says so', async () => {
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: 'doily', input: OLD_INPUT, madeAt: 1 } });
    expect(regenerateAction(rec.design)).toEqual({ how: 'layers', label: 'Re-solve its layers with the latest designer' });
    await regenerateWithLatest(rec);
    expect(runGenerator).toHaveBeenCalledWith({ generator: 'doily', input: { ...OLD_INPUT, spec: { ...OLD_INPUT.spec, engine: LATEST_ENGINE } } });
  });

  it('an edging is written by the latest edging generator', async () => {
    const e = presetCatalog('edging')[0];
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: 'edging', input: e.call.input, madeAt: 1 } });
    await regenerateWithLatest(rec);
    const input = e.call.input as { spec: object };
    expect(runGenerator).toHaveBeenCalledWith({ generator: 'edging', input: { ...input, spec: { ...input.spec, gen: GEN_LATEST } } });
  });

  it('what the latest designer cannot express has no button, and is never run', async () => {
    expect(regenerateAction(undefined)).toBeNull();
    expect(regenerateAction({ generator: 'quilt', input: {}, madeAt: 1 })).toBeNull();
    // a doily input without its layers
    const rec = useLibrary.getState().create({ text: SAVED, origin: 'designer', design: { generator: 'doily', input: { x: 1 }, madeAt: 1 } });
    expect(regenerateAction(rec.design)).toBeNull();
    expect((await regenerateWithLatest(rec)).kind).toBe('failed');
    expect(runGenerator).not.toHaveBeenCalled();
  });

  it('the pages keep their settings only for a "surprise me" draw', () => {
    expect(doilySettings(page)).toEqual({ designer: 'doily', state: page });
    expect(doilySettings({ ...page, mode: 'guided' })).toBeUndefined();
    // the vintage draws need the catalogue: they keep their layers
    expect(doilySettings({ ...page, random: { ...page.random, vintage: true } })).toBeUndefined();
    expect(mandalaSettings({ ...initialMandala, mode: 'guided' })).toBeUndefined();
    // a preset is never saved with settings
    expect(savedDesign({ generator: 'doily', input: {} }, frozenEntry(presetCatalog('doily')[0].call), doilySettings(page))?.settings).toBeUndefined();
    expect(savedDesign({ generator: 'doily', input: {} }, undefined, doilySettings(page))?.settings).toEqual({ designer: 'doily', state: page });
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
