// D5 (app pass 2026-12-10): the Motifs designer has the same Save / "Open in…" header actions as
// the other designers, on its Design tab; the Layout tab keeps its own project actions.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MotifPage from './index';

const page = (url: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[url]}><MotifPage /></MemoryRouter>);
const header = (html: string) => html.slice(0, html.indexOf('mo-tabs'));

describe('D5: Motifs header actions', () => {
  it('Design tab: Save to my patterns and Open in… in the header', () => {
    const h = header(page('/motifs'));
    expect(h).toContain('Save to my patterns');
    expect(h).toContain('Open in…');
  }, 60_000);
  it('Layout tab: no pattern Save in the header', () => {
    const h = header(page('/motifs?tab=layout'));
    expect(h).not.toContain('Save to my patterns');
  }, 60_000);
});
