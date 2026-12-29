// D5 (app pass 2026-12-10): one square has the same Save, and the pattern elsewhere in the app under "…", as the other designers have. The
// page as the address opens it, before anything has been read from storage.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MotifPage from './index';

const page = (url: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[url]}><MotifPage /></MemoryRouter>);
const header = (html: string) => html.slice(html.indexOf('class="ds-head"'), html.indexOf('class="ds-main"'));

describe('D5: the actions of granny squares', () => {
  it('one square: Save to my patterns, and more behind the dots', () => {
    const h = header(page('/motifs'));
    expect(h).toContain('title="Save to my patterns"');
    expect(h).toMatch(/aria-label="More"/);
    expect(h).toMatch(/href="\/motifs\?tab=layout"[^>]*>(?:(?!<\/a>).)*Squares laid out/);
  }, 60_000);
  it('squares laid out: nothing to save before the layouts on this device have been read', () => {
    const h = page('/motifs?tab=layout');
    expect(h).toContain('aria-label="Loading"');
    expect(h).not.toContain('Save to my patterns');
  }, 60_000);
  it('?sheet=textures still shows the textures', () => { expect(page('/motifs?sheet=textures')).toContain('mo-texsheet'); }, 60_000);
});
