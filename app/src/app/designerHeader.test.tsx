// Every designer has the same header: the menu's name as title, the shared buttons in one order, and nothing of its own beside them.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { DesignerHeader, NEW_WORDS, SaveOpen } from './DesignerHeader';
import { DESIGNERS } from './nav';

const src = (f: string) => readFileSync(fileURLToPath(new URL(`../features/${f}`, import.meta.url)), 'utf8');
/** Where each designer's header is. */
const PAGES: Record<string, string[]> = {
  lace: ['designer/DoilyDesigner.tsx'], mandala: ['designer/mandala/MandalaDesigner.tsx'], snowflake: ['designer/snowflake/SnowflakeDesigner.tsx'], balls: ['balls/BallDesigner.tsx', 'ornaments/FormDesigner.tsx'],
  edging: ['edging/EdgingDesigner.tsx'], motifs: ['motif/design/DesignTab.tsx', 'motif/layout/LayoutTab.tsx'], blanket: ['blanket/Studio.tsx'], hats: ['hats/HatDesigner.tsx'], shawls: ['shawls/ShawlDesigner.tsx'], names: ['names/NamePage.tsx'], animals: ['animals/AnimalDesigner.tsx'], village: ['village/VillagePage.tsx'], breed: ['breed/index.tsx'], anything: ['anything/AnyDesigner.tsx'], maths: ['maths/MathsDesigner.tsx'], amigurumi: ['amigurumi/index.tsx'], pixel: ['pixel/PixelEditor.tsx'],
};

describe('the header of the designers', () => {
  it.each(DESIGNERS.map((d) => d.key))('%s uses it, with its name from the menu', (key) => {
    expect(PAGES[key], 'a new designer: use DesignerShell (or DesignerHeader) and name its file here').toBeDefined();
    for (const f of PAGES[key]) { const s = src(f), shell = s.includes("from '@/app/DesignerShell'"); /* the shared page has the header of its own (designerShell.test.tsx) */ if (!shell) expect(s, f).toContain("from '@/app/DesignerHeader'"); expect(s, f).toMatch(new RegExp(shell ? `<DesignerShell(?:<\\w+>)?\\s+page="${key}"` : `<DesignerHeader\\s+page="${key}"`)); expect(s, f).not.toMatch(/PageHeader/); }
  });
  it('title, line, then: start from a design, surprise me, undo, redo', () => {
    const html = renderToStaticMarkup(<MemoryRouter><DesignerHeader page="pixel" kind="round" how={<p>So.</p>} start={{ onClick: () => {} }} surprise={{ onClick: () => {} }} history={{ undo: () => {} }} actions={<SaveOpen onSave={() => {}} items={[]} />} /></MemoryRouter>);
    const at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['Pixel pictures', 'Save to my patterns', 'Open in…', 'How this works', 'Start from a design', 'Surprise me', 'aria-label="Undo"', 'aria-label="Redo"'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('<h1'); expect(html).toContain(': round'); expect(html).toContain(NEW_WORDS);
    // redo has nothing to do: there, and grey
    expect(html).toMatch(/aria-label="Redo"[^>]*disabled=""/); expect(html).not.toMatch(/aria-label="Undo"[^>]*disabled=""/);
  });
});
