// The promise of the page: a name stays on the device. It goes into a link only after the person has seen it there and said yes, and never into
// an address, a title, the name of a file or a log. The word is invented; it is nobody's name.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DesignerShellProps } from '@/app/DesignerShell';
import type { MenuItem } from '@/ui';
import { decodeShare } from '@/store/share';

type Toast = { message: string; action?: { label: string; onClick: () => void } };
const got = vi.hoisted(() => ({ shell: null as unknown, toasts: [] as unknown[], files: [] as string[], prints: [] as { svg: string; title: string }[], went: [] as unknown[] }));
vi.mock('@/app/DesignerShell', async (orig) => { const real = await orig<typeof import('@/app/DesignerShell')>(); return { ...real, DesignerShell: (p: DesignerShellProps<string>) => { got.shell = p; return real.DesignerShell(p); } }; });
vi.mock('@/ui', async (orig) => ({ ...(await orig<typeof import('@/ui')>()), toast: (message: unknown, o: object = {}) => { got.toasts.push({ message, ...o }); } }));
vi.mock('./file', () => ({ downloadBlob: (_: Blob, name: string) => { got.files.push(name); } }));
vi.mock('@/features/designer/TemplateCard', async (orig) => { const real = await orig<typeof import('@/features/designer/TemplateCard')>(); return { ...real, printSvg: (svg: string, title: string) => { got.prints.push({ svg, title }); } }; });
vi.mock('react-router-dom', async (orig) => { const real = await orig<typeof import('react-router-dom')>(); return { ...real, useSearchParams: () => { const [now, set] = real.useSearchParams(); return [now, (n: URLSearchParams, o: object) => { got.went.push(String(n)); void set; void o; }]; } }; });

import { NamePage } from './NamePage';
import { saveFamily, savePicture } from './picture';
import { initialNames, type NamesState } from './state';
import { answer } from './work';

const NAME = 'Mirelk', has = (x: string) => /mirelk/i.test(x);
const made = (nameless = false) => { const a = answer({ kind: 'picture', name: NAME, terms: 'US', nameless }); if (!a.ok) throw new Error(a.message); return a.made; };
const show = (more: Partial<NamesState> = {}, at = '/names') => { const html = renderToStaticMarkup(<MemoryRouter initialEntries={[at]}><NamePage state={{ ...initialNames(), name: NAME, ...more }} setState={() => {}} it={{ made: made(more.nameless), now: true }} family={{ members: [], done: 0 }} /></MemoryRouter>); return { html, shell: got.shell as DesignerShellProps<string> }; };
const item = (l: MenuItem[], label: string) => { const x = l.find((i) => i !== 'separator' && i.label === label); if (!x || x === 'separator') throw new Error(`no "${label}"`); return x; };
const settle = () => new Promise((r) => setTimeout(r, 30));

let copied: string[] = [], logged: string[] = [];
beforeEach(() => {
  copied = []; logged = []; got.toasts = []; got.files = []; got.prints = []; got.went = [];
  vi.stubGlobal('window', { location: { origin: 'https://example.test', pathname: '/' }, innerHeight: 800 }); vi.stubGlobal('navigator', { clipboard: { writeText: (t: string) => { copied.push(t); return Promise.resolve(); } } });
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (f: (b: Blob) => void) => f(new Blob(['x'])) }), querySelector: () => null });
  for (const k of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, k).mockImplementation((...a) => { logged.push(a.map(String).join(' ')); });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); expect(logged.filter(has)).toEqual([]); });

/** The text is packed on the way to the clipboard, which takes as long as it takes on a busy machine. */
const linkMade = () => vi.waitFor(() => { if (!copied.length) throw new Error('no link was made'); }, { timeout: 4000 });
describe('a link', () => {
  it('is made only after the name was shown and the answer was yes', async () => {
    const { shell } = show(); item(shell.more, 'Copy share link').onSelect(); await settle();
    expect(copied).toEqual([]); const [ask] = got.toasts as Toast[]; expect(ask.message).toContain(`“${NAME}”`); expect(ask.message).toMatch(/Is that all right\?$/);
    ask.action!.onClick(); await linkMade(); expect(copied).toHaveLength(1); expect(has(copied[0])).toBe(false); expect(await decodeShare(copied[0].split('?p=')[1])).toBe(made().text);
  });
  it('without the name in the pattern it still asks, because the stitches spell it, and the link carries no name', async () => {
    const { shell } = show({ nameless: true }); item(shell.more, 'Copy share link').onSelect(); await settle();
    expect(copied).toEqual([]); const [ask] = got.toasts as Toast[]; expect(ask.message).toContain('can read it from the stitches'); ask.action!.onClick(); await linkMade(); expect(copied).toHaveLength(1); expect(has(await decodeShare(copied[0].split('?p=')[1]))).toBe(false);
  });
  it('is made in no other place on the page', () => { for (const f of sources()) if (f.name !== 'NamePage.tsx') expect(f.text, f.name).not.toMatch(/shareLink|copyShareLink|shareRoute/); });
});

describe('the address', () => {
  it('says which tab is open and nothing else; one that carries a name is not read', () => {
    const { shell } = show(); for (const t of shell.tabs) shell.onTab(t.id); expect(got.went).toEqual(['', 'view=pattern', 'view=chart', 'view=card', 'view=family', 'view=3d', 'view=template', 'view=thread']);
    const { html } = show({ name: '' }, '/names?name=Tamo'); expect(html).not.toContain('Tamo');
  });
  it('the field belongs to no form, so that Enter sends nothing; the browser keeps no list and asks no spelling service', () => {
    for (const at of ['/names', '/names?view=family']) { const { html } = show({ family: NAME, heading: 'Winter' }, at); expect(html).not.toMatch(/<form|<a [^>]*irelk/i); const fields = html.match(/<(?:input|textarea)[^>]*(?:nm-input|nm-names|Our winter)[^>]*>/g) ?? []; expect(fields).toHaveLength(at === '/names' ? 1 : 3); for (const f of fields) { expect(f).toMatch(/autoComplete="off"/i); expect(f).toMatch(/spellcheck="false"/i); expect(f).not.toMatch(/ name=/); } }
  });
});

describe('files and titles', () => {
  it('a picture is saved under a name that says nothing', async () => {
    await savePicture(made().picture!, NAME); await saveFamily([{ name: NAME, made: made() }], NAME); const { shell } = show(); item(shell.more, 'Save the picture').onSelect(); await settle();
    expect(got.files).toEqual(['name-snowflake.png', 'family-snowflakes.png', 'name-snowflake.png']);
  });
  it('the template carries the name on its sheet, and not in the title the printer takes for a file', () => {
    const { shell } = show(); shell.print.find((p) => p.label.startsWith('The pinning template'))!.onSelect(); expect(got.prints).toHaveLength(1); expect(got.prints[0].title).toBe('Name snowflake'); expect(got.prints[0].svg).toContain(`${NAME}: pinning template`);
    const find = (n: unknown): string | undefined => { const e = n as ReactElement<{ title?: string; svg?: string; children?: unknown; made?: unknown }> | null; if (!e || typeof e !== 'object') return undefined; if (e.props?.svg) return e.props.title; return typeof e.type === 'function' ? find((e.type as (p: object) => unknown)(e.props)) : undefined; };
    expect(find(show({}, '/names?view=template').shell.tabs.find((t) => t.id === 'template')!.panel)).toBe('Name snowflake');
  });
});

/** Every source of this folder, without the tests. */
const sources = () => { const dir = fileURLToPath(new URL('.', import.meta.url)); return readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).map((f) => ({ name: f, text: readFileSync(dir + f, 'utf8') })); };
describe('the folder', () => {
  it('has nothing that sends, logs or titles', () => { for (const f of sources()) expect(f.text, f.name).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|console\.|document\.title|https?:/); });
  it('the promise stands beside the field on every tab', () => { for (const t of ['', '?view=pattern', '?view=chart', '?view=card', '?view=family', '?view=3d', '?view=template', '?view=thread']) expect(show({}, `/names${t}`).html, t).toMatch(/id="nm-private"[^>]*>Names stay on this device\. None is sent anywhere, and a share link carries one only after you have seen it and said yes\.</); });
});
