// The menu of the computer: every page of a tab once, Design under the headings of its page, and a way to the help everywhere.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { Layout, subGroups } from './Layout';
import { MAKES } from './makes';
import { DESIGNERS, TABS } from './nav';

const at = (to: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[to]}><Layout><h1>Page</h1></Layout></MemoryRouter>);
const here = (html: string) => [...html.matchAll(/class="shell-side__(?:sub)?link"[^>]*aria-current="page"[^>]*>(?:<svg.*?<\/svg>)?(?:<span>)?([^<]+)/g)].map((m) => m[1].trim());

describe('the menu', () => {
  it('has every designer once, in order, under a heading of the Design page', () => {
    const g = subGroups('design'); expect(g.flatMap((x) => x.pages)).toEqual(DESIGNERS);
    expect(g.map((x) => x.title)).toEqual([...new Set(MAKES.map((x) => x.menu ?? x.title))]);
    for (const x of g) expect(x.pages.length, x.title).toBeGreaterThan(1);
  });
  it('says where one is, for every kind of round lace too', () => {
    expect(here(at('/designer?kind=mandala'))).toEqual(['Mandalas']); expect(here(at('/designer?kind=snowflake'))).toEqual(['Snowflakes']); expect(here(at('/designer'))).toEqual(['Doilies']);
    expect(here(at('/hats'))).toEqual(['Hats']); expect(here(at('/help/notation'))).toEqual(['Help and words']);
  });
  it('the five places come first and the help can be reached from every page, on the phone too', () => {
    for (const to of ['/', '/design', '/balls', '/library', '/counter', '/settings']) {
      const html = at(to), side = html.slice(html.indexOf('shell-side__nav'), html.indexOf('shell-side__sub') + 1 || html.indexOf('</aside>'));
      for (const t of TABS) expect(side, `${to} ${t.label}`).toContain(`<span>${t.label}</span>`);
      expect(html.slice(html.indexOf('class="shell-top"'), html.indexOf('<main')), to).toContain('href="/help/notation"');
    }
  });
});
