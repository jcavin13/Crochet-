// "New" labels (round-3 fix 8): the pixel grid designer carries a small "New" badge wherever it is
// listed, and round pixel pieces carry a plain note that their flatness is a prediction. Both hang
// on one flag, PIXEL_IS_NEW, so they can be removed by setting it to false. The hat designer has the
// same badge on a flag of its own, HATS_IS_NEW, and so have the lace ball designer, BALLS_IS_NEW, and the stuffed animals, ANIMALS_IS_NEW.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { MAKES } from './makes';
import { NAV, navByKey, SHAPES_NAME } from './nav';
import { ANIMALS_IS_NEW, BREED_IS_NEW, BALLS_IS_NEW, HATS_IS_NEW, NAMES_ARE_NEW, MATHS_IS_NEW, PASTE_IS_NEW, PIXEL_IS_NEW, ROUND_PIXEL_UNTRIED_NOTE, SHAWLS_ARE_NEW, VILLAGE_IS_NEW } from './newFeatures';
import { LabelWithNew } from './NewBadge';

const visible = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim();

describe('"New" labels for the pixel grid designer', () => {
  it('is on, and the note reads as agreed', () => {
    expect(PIXEL_IS_NEW).toBe(true);
    expect(ROUND_PIXEL_UNTRIED_NOTE).toBe(
      "New: round pixel pieces haven't been tried in yarn yet, so how flat they lie is a prediction.",
    );
  });

  it('marks only the pixel grid, hat, lace ball, lace shawl, name snowflake, stuffed animal and drawing entries as new in the navigation model', () => {
    expect(navByKey.pixel.isNew).toBe(PIXEL_IS_NEW);
    expect(HATS_IS_NEW).toBe(true);
    expect(navByKey.hats.isNew).toBe(HATS_IS_NEW);
    expect(BALLS_IS_NEW).toBe(true);
    expect(navByKey.balls.isNew).toBe(BALLS_IS_NEW);
    expect(PASTE_IS_NEW).toBe(true);
    expect(navByKey.paste.isNew).toBe(PASTE_IS_NEW);
    expect(ANIMALS_IS_NEW).toBe(true);
    expect(navByKey.animals.isNew).toBe(ANIMALS_IS_NEW);
    expect(BREED_IS_NEW).toBe(true);
    expect(navByKey.breed.isNew).toBe(BREED_IS_NEW);
    expect(navByKey.maths.isNew).toBe(MATHS_IS_NEW);
    expect(SHAWLS_ARE_NEW).toBe(true);
    expect(navByKey.shawls.isNew).toBe(SHAWLS_ARE_NEW);
    expect(NAMES_ARE_NEW).toBe(true);
    expect(navByKey.names.isNew).toBe(NAMES_ARE_NEW);
    expect(VILLAGE_IS_NEW).toBe(true);
    expect(navByKey.village.isNew).toBe(VILLAGE_IS_NEW);
    expect(NAV.filter((n) => n.isNew).map((n) => n.key)).toEqual(['balls', 'names', 'village', 'hats', 'shawls', 'animals', 'breed', 'anything', 'maths', 'pixel', 'paste']);
  });

  it('puts the badge after a label only when asked', () => {
    expect(visible(renderToStaticMarkup(<LabelWithNew label="Pixel grid" isNew />))).toBe('Pixel grid New');
    expect(visible(renderToStaticMarkup(<LabelWithNew label="Pixel grid" />))).toBe('Pixel grid');
  });

  it('shows the badge on the Design page card and the home page designer list', async () => {
    const { default: DesignHub } = await import('@/features/gallery/DesignHub');
    // (the line at the foot of the page that says what the mark means is not a mark)
    const html = renderToStaticMarkup(<MemoryRouter><DesignHub /></MemoryRouter>), foot = html.indexOf('class="hub-new"'), hub = visible(html.slice(0, foot));
    expect(visible(html.slice(foot - 3))).toContain('New: checked by the app, not yet tried in yarn');
    for (const t of ['Flat pictures New', 'Round pictures New', 'Hats New', 'Baby hats New', 'Lace shawls New', 'Lace balls New', 'Lantern covers New', 'Stuffed animals New', 'Babies of two animals New']) expect(hub).toContain(t);
    // every thing that a new designer makes, and no other
    const things = MAKES.flatMap((g) => g.items); expect(hub.match(/\bNew\b/g)?.length).toBe(things.filter((m) => navByKey[m.designer].isNew).length);
    expect(hub).not.toContain('Doilies New'); expect(hub).not.toContain(`${SHAPES_NAME} New`);
  });

  it('shows the round-piece note on round pixel grids only', async () => {
    const { PixelEditor } = await import('@/features/pixel/PixelEditor');
    const { initialPixelState, switchTechnique } = await import('@/features/pixel/state');
    const { paramSetById } = await import('@/core/params');
    const W = paramSetById('worsted-4_5.0mm')!;
    const base = initialPixelState();
    const render = (grid: typeof base.grid) =>
      visible(renderToStaticMarkup(<MemoryRouter><PixelEditor state={{ ...base, grid }} setState={() => {}} /></MemoryRouter>));
    for (const t of ['round-tapestry', 'round-filet', 'round-relief'] as const) {
      expect(render(switchTechnique(base.grid, t, W)), t).toContain(ROUND_PIXEL_UNTRIED_NOTE);
    }
    expect(render(base.grid)).not.toContain(ROUND_PIXEL_UNTRIED_NOTE);
  });
});

describe('with the flags off', () => {
  it('drops every badge and the note', async () => {
    vi.resetModules();
    vi.doMock('./newFeatures', async (orig) => ({ ...(await orig<typeof import('./newFeatures')>()), PIXEL_IS_NEW: false, HATS_IS_NEW: false, BALLS_IS_NEW: false, ORNAMENTS_ARE_NEW: false, SHAWLS_ARE_NEW: false, NAMES_ARE_NEW: false, ANIMALS_IS_NEW: false, VILLAGE_IS_NEW: false, BREED_IS_NEW: false, ANYTHING_IS_NEW: false, MATHS_IS_NEW: false, PASTE_IS_NEW: false }));
    try {
      const nav = await import('./nav');
      expect(nav.NAV.some((n) => n.isNew)).toBe(false);
      const { default: DesignHub } = await import('@/features/gallery/DesignHub');
      expect(visible(renderToStaticMarkup(<MemoryRouter><DesignHub /></MemoryRouter>))).not.toMatch(/\bNew\b/);
      const { PixelEditor } = await import('@/features/pixel/PixelEditor');
      const { initialPixelState, switchTechnique } = await import('@/features/pixel/state');
      const { paramSetById } = await import('@/core/params');
      const base = initialPixelState();
      const grid = switchTechnique(base.grid, 'round-tapestry', paramSetById('worsted-4_5.0mm')!);
      const html = renderToStaticMarkup(<MemoryRouter><PixelEditor state={{ ...base, grid }} setState={() => {}} /></MemoryRouter>);
      expect(visible(html)).not.toContain('tried in yarn');
    } finally {
      vi.doUnmock('./newFeatures');
      vi.resetModules();
    }
  });
});
