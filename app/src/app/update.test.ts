// Issue C2: a new version waits for the person; C3: "Saved" waits for the write; C11: the offline
// check looks for the words the app says; C14: a link cannot unpack into something enormous.
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { caretAfter } from '@/features/editor/caret';
import { memoryKV, setKVBackends } from '@/store/kv';
import { useLibrary } from '@/store/library';
import { decodeShare, encodeShare } from '@/store/share';
import { useToasts } from '@/ui';
import { deletePattern, toastWhenSaved } from './savedToast';
import { isMissingCode, reloadNow, setReload, setSwitchOver, updateReady, useUpdate, versionChanged } from './update';

const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), 'utf8');
const refusing = () => { const kv = memoryKV(); const no = async () => { throw new Error('full'); }; return { ...kv, set: no, update: no, del: no }; };

beforeEach(() => {
  setKVBackends({ patterns: memoryKV(), state: memoryKV() });
  useUpdate.setState({ ready: false, later: false, takenOver: false, busy: false });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a new version', () => {
  it('never takes over or reloads by itself (vite.config.ts, pwa.ts)', () => {
    const config = src('vite.config.ts');
    expect(config).toMatch(/registerType: 'prompt'/);
    expect(config).toMatch(/skipWaiting: false/);
    expect(config).toMatch(/clientsClaim: true/); // the first visit works offline without a reload
    expect(src('src/app/pwa.ts')).toMatch(/onNeedRefresh: updateReady/);
    expect(src('src/app/pwa.ts')).toMatch(/onNeedReload\(\) \{/);
  });

  it('is announced; the page reloads only after Reload, with everything stored first', async () => {
    const patterns = memoryKV(), reload = vi.fn(), over = vi.fn();
    setKVBackends({ patterns });
    setReload(reload); setSwitchOver(over);
    versionChanged();
    expect(useUpdate.getState().ready).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    useUpdate.setState({ takenOver: false });
    const { id } = useLibrary.getState().create({ text: 'a' });
    useLibrary.getState().setText(id, 'last words');
    over.mockImplementation(() => expect(patterns.map.get(`pattern:${id}`)).toMatchObject({ text: 'last words' }));
    vi.useFakeTimers();
    expect(await reloadNow()).toBe(true);
    expect(over).toHaveBeenCalledOnce();
    versionChanged();
    expect(reload).toHaveBeenCalledOnce();
    vi.clearAllTimers();
  });

  it('does not reload while something cannot be stored', async () => {
    const reload = vi.fn();
    setReload(reload);
    updateReady();
    setKVBackends({ patterns: refusing() });
    const { id } = useLibrary.getState().create({ text: 'a' });
    expect(await reloadNow()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(useUpdate.getState().busy).toBe(false);
    setKVBackends({ patterns: memoryKV() });
    await useLibrary.getState().remove(id);
  });

  it('knows a page whose code has been replaced from any other error', () => {
    expect(isMissingCode(new Error('Failed to fetch dynamically imported module: https://x/y.js'))).toBe(true);
    expect(isMissingCode(new Error('error loading dynamically imported module: x'))).toBe(true);
    expect(isMissingCode(new Error('Importing a module script failed.'))).toBe(true);
    expect(isMissingCode(new Error('x is undefined'))).toBe(false);
  });
});

describe('"Saved"', () => {
  it('is said once it is true, and not when the browser refused', async () => {
    useToasts.setState({ items: [] });
    const a = useLibrary.getState().create({ text: 'a' });
    expect(await toastWhenSaved(a.id, 'Saved')).toBe(true);
    setKVBackends({ patterns: refusing() });
    const b = useLibrary.getState().create({ text: 'b' });
    expect(await toastWhenSaved(b.id, 'Saved')).toBe(false);
    expect(await deletePattern(a.id)).toBe(false);
    expect(useLibrary.getState().records[a.id]).toBeDefined();
    expect(useToasts.getState().items.map((t) => t.message)).toEqual(['Saved', expect.stringMatching(/^Not saved yet/), expect.stringMatching(/could not be deleted/)]);
  });
});

it('the offline check looks for the words the app says when it is ready', () => {
  const ready = /const READY = '([^']+)'/.exec(src('scripts/offline-check.mjs'))![1];
  expect(src('src/app/pwa.ts')).toContain(`'${ready}'`);
});

describe('share links', () => {
  it('one that unpacks into far more than a pattern is stopped on the way', async () => {
    let out = 0;
    const real = globalThis.DecompressionStream;
    vi.stubGlobal('DecompressionStream', class {
      readable: ReadableStream; writable: WritableStream;
      constructor(f: CompressionFormat) {
        const d = new real(f);
        this.writable = d.writable;
        this.readable = (d.readable as ReadableStream<Uint8Array>).pipeThrough(new TransformStream({ transform(c, ctl) { out += c.length; ctl.enqueue(c); } }));
      }
    });
    const bomb = deflateRawSync(Buffer.alloc(60_000_000, 97)).toString('base64url');
    const text = 'title: T\n' + 'Rnd 1: mr, 6 sc in ring. (6)\n'.repeat(40);
    expect(await decodeShare(await encodeShare(text))).toBe(text);
    await expect(decodeShare('z' + bomb)).rejects.toThrow('This link carries more than a pattern can hold.');
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThan(6_000_000);
    vi.unstubAllGlobals();
  });
});

it('the caret stays beside the same words when the text changes around it', () => {
  expect(caretAfter('title: A\nRnd 1', 'title: A (copy)\nRnd 1', 12)).toBe(19);
  expect(caretAfter('abc def', 'abc def ghi', 3)).toBe(3);
  expect(caretAfter('abc', 'abc', 2)).toBe(2);
});
