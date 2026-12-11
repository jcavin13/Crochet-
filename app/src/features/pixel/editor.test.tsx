/**
 * SSR / render tests for `PixelEditor` and `GridCanvas` (covering E1, E2, E3, E6, E7, E8, E9, E10).
 *
 * Uses `react-dom/server` (`renderToStaticMarkup`) inside Vitest's node environment to verify
 * all 7 techniques, US/UK "Pattern written in" switch, zoom/pan controls, Row-by-row guide,
 * per-colour yardage, chart numbering, and zero forbidden coding jargon on screen.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { copyIn } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { PIXEL_EXAMPLES, PIXEL_TECHNIQUES, pixelChartToSvg } from '@/core/pixel';
import { useSettings } from '@/store';
import { PixelEditor, pixelTermsLabel } from './PixelEditor';
import { initialPixelState, switchTechnique } from './state';

const WORSTED = paramSetById('worsted-4_5.0mm')!;

const FORBIDDEN_SCREEN_JARGON = [
  'Pattern compile',
  'grid JSON',
  'Download .cro',
  '1/6 rep',
  'Rot + Mirror',
  '(nominal)',
  'Stitch-lean remedy',
  'Clean 1-cell noise',
  'Rectangular × Colour',
  'Round × Colour',
  // Round 3 W1 plain-words audit
  'Save grid file',
  '1-cell-wide',
  'Isolated single cells',
  'Join seam touches motif',
  'Pattern check:',
  'Est. ends to weave',
  'Colours /',
  'Rings (rounds)',
  'Starting spokes',
  '-fold',
  '1 row per cell (',
  '2 rows per cell (',
  'Short (sc)',
  'Tall (tr)',
  'Popcorn (pc)',
  'Bobble (5-dc cl)',
  '(dc tile)',
  '(rim)',
  'near square',
  // Round 3 fix 5 plain-words pass
  'Relief construction',
  'sc bobble + plain sc return',
  'or 8 repeats)',
  'crosses motif',
  'motif',
];

describe('PixelEditor component rendering (E1–E10)', () => {
  it('renders cleanly across all 7 techniques with zoom/pan, Row-by-row guide, Pattern written in switch, and zero forbidden jargon (catches E1/E3/E7/E9)', () => {
    const base = initialPixelState();
    for (const technique of PIXEL_TECHNIQUES) {
      const grid = switchTechnique(base.grid, technique, WORSTED);
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <PixelEditor state={{ ...base, grid }} setState={() => {}} />
        </MemoryRouter>,
      );
      expect(html, technique).toContain('Pixel grid');
      expect(html, technique).toContain('px-canvas-svg');
      expect(html, technique).toContain('Save to my patterns');
      expect(html, technique).toContain('est., not measured');
      expect(html, technique).toContain('Row-by-row guide');
      expect(html, technique).toContain('Pattern written in');
      expect(html, technique).toContain('Zoom in');
      expect(html, technique).toContain('Zoom out');
      expect(html, technique).toContain('Pan');

      for (const bad of FORBIDDEN_SCREEN_JARGON) {
        expect(html, `${technique} leaked "${bad}"`).not.toContain(bad);
      }
    }
  });

  it('hides the join-seam line when the seam runs through no picture rounds (round-3 fix 5)', () => {
    const base = initialPixelState();
    for (const technique of ['round-tapestry', 'round-filet', 'round-relief'] as const) {
      const painted = switchTechnique(base.grid, technique, WORSTED);
      // One plain colour/texture everywhere: the seam runs through no picture
      const blank = technique === 'round-filet' ? { kind: 'filet' as const, filled: false } : { ...painted.cells[0][0] };
      const grid = { ...painted, cells: painted.cells.map((row) => row.map(() => ({ ...blank }))) } as typeof painted;
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <PixelEditor state={{ ...base, grid }} setState={() => {}} />
        </MemoryRouter>,
      );
      expect(html, technique).not.toContain('Join seam runs through');
      // ... while the painted default (seam through 4 picture rounds) still reports it
      const paintedHtml = renderToStaticMarkup(
        <MemoryRouter>
          <PixelEditor state={{ ...base, grid: painted }} setState={() => {}} />
        </MemoryRouter>,
      );
      expect(paintedHtml, technique).toContain('Join seam runs through the picture');
      expect(html, technique).not.toContain(': 0 rounds');
    }
  });

  it('writes genuine UK terms in the Written pattern card when Pattern written in is set to UK (catches E1)', () => {
    const base = initialPixelState();
    const ukHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...base, terms: 'UK' }} setState={() => {}} />
      </MemoryRouter>,
    );
    expect(ukHtml).toContain('Written pattern (UK terms)');
    expect(ukHtml).toContain('terms: UK');
    expect(ukHtml).toContain('dc in next');
    expect(ukHtml).toContain('Yarn estimate (est., not measured');
  });

  it('shows only valid symmetry repeats for round grids and displays an active-symmetry badge when symmetry is on (catches E2 & W1)', () => {
    const base = initialPixelState();
    const roundGrid = switchTechnique(base.grid, 'round-tapestry', WORSTED);
    const htmlOn = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor
          state={{ ...base, grid: roundGrid, roundSymmetry: 'rot-mirror', roundSymOrder: 6 }}
          setState={() => {}}
        />
      </MemoryRouter>,
    );
    expect(htmlOn).toContain('Symmetry on: 6 repeats &amp; mirror');
    expect(htmlOn).toContain('6 repeats');
    expect(htmlOn).not.toContain('8 repeats');
    expect(htmlOn).not.toContain('-fold');
    // R6: bobbins must NOT be offered for joined rounds
    expect(htmlOn).not.toContain('Separate bobbins');
  });

  it('hides SeedNote on examples/hand-painted grids, shows it only for generated seeds, includes editable pattern name, and keeps Fit button >= 44px class (catches W1/W3/W5)', () => {
    const base = initialPixelState();
    const exHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...base, sourceKind: 'example' }} setState={() => {}} />
      </MemoryRouter>,
    );
    expect(exHtml).not.toContain('Variation 1');
    expect(exHtml).toContain('Pattern name');
    expect(exHtml).toContain('px-zoom-reset');

    const customHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...base, sourceKind: 'custom' }} setState={() => {}} />
      </MemoryRouter>,
    );
    expect(customHtml).not.toContain('Variation 1');

    const seedHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...base, sourceKind: 'seed', seed: 7 }} setState={() => {}} />
      </MemoryRouter>,
    );
    expect(seedHtml).toContain('Variation 7');
  });

  it('renders matching written row numbers in the chart and Row-by-row guide for 2-row relief and C2C (catches E9/E10)', () => {
    const bobbleEx = PIXEL_EXAMPLES.find((e) => e.id === 'rect-relief-sc-bobble-grid')!;
    const bobbleGrid = bobbleEx.build();
    const bobbleParams = paramSetById(bobbleEx.paramsId) ?? WORSTED;
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...initialPixelState(), grid: bobbleGrid, paramsId: bobbleEx.paramsId }} setState={() => {}} />
      </MemoryRouter>,
    );
    // 2-row bobble relief grid has 10 grid rows -> 21 written rows, bobble rows 2, 4, ..., 20
    expect(html).toContain('Row 20');
    // Each chart square names its two rows (bobble row + plain row back), so the top square reads 20-21
    expect(html).toContain('>20-21</text>');

    // C2C chart labels diagonals with written row numbers R1..R23
    const c2cEx = PIXEL_EXAMPLES.find((e) => e.id === 'rect-c2c-nested-square')!;
    const c2cHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PixelEditor state={{ ...initialPixelState(), grid: c2cEx.build(), paramsId: c2cEx.paramsId }} setState={() => {}} />
      </MemoryRouter>,
    );
    expect(c2cHtml).toContain('R1');
    expect(c2cHtml).toContain('R23');

    // Verify UK chart legend conversion
    expect(copyIn('Front post (fpdc)', 'UK')).toBe('Front post (fptr)');
    const ukSvg = pixelChartToSvg(bobbleGrid, { params: bobbleParams, terms: 'UK' });
    expect(ukSvg).not.toContain('fpdc');
  });
});

describe('stitch terms of the row-by-row guide and the chart legend (pattern terms, not the app setting)', () => {
  /**
   * Render with the app setting forced. Server rendering reads the store's initial state (zustand's
   * server snapshot), so the setting is put there for the render and restored after.
   */
  function renderWith(appTerms: 'US' | 'UK', patternTerms: 'US' | 'UK'): string {
    const initial = useSettings.getInitialState();
    const saved = initial.terms;
    initial.terms = appTerms;
    try {
      const ex = PIXEL_EXAMPLES.find((e) => e.id === 'rect-relief-fpdc-lattice')!;
      return renderToStaticMarkup(
        <MemoryRouter>
          <PixelEditor state={{ ...initialPixelState(), grid: ex.build(), paramsId: ex.paramsId, terms: patternTerms }} setState={() => {}} />
        </MemoryRouter>,
      );
    } finally {
      initial.terms = saved;
    }
  }

  const section = (html: string, from: string, to: string) => {
    const a = html.indexOf(from);
    const b = html.indexOf(to, a + 1);
    expect(a, from).toBeGreaterThanOrEqual(0);
    return html.slice(a, b < 0 ? undefined : b);
  };

  for (const appTerms of ['US', 'UK'] as const) {
    for (const patternTerms of ['US', 'UK'] as const) {
      it(`app setting ${appTerms}, pattern written in ${patternTerms}: guide and legend follow the pattern and say so`, () => {
        const html = renderWith(appTerms, patternTerms);
        expect(html).toContain(`Written pattern (${patternTerms} terms)`);
        // the app setting really reached the render: the TermsNote over the written pattern appears
        // exactly when the two differ
        expect(html.includes('data-terms-note'), 'TermsNote shown iff terms differ').toBe(appTerms !== patternTerms);
        const guide = section(html, 'aria-label="Row-by-row counting guide"', '</ul>');
        const legend = section(html, 'class="px-legend"', '</g>');
        const written = section(html, 'class="px-pattern-pre"', '</pre>');
        if (patternTerms === 'UK') {
          expect(written).toContain('fptr');
          expect(guide).toContain('fptr');
          expect(guide).not.toContain('fpdc');
          expect(legend).toContain('Front post (fptr)');
          expect(legend).not.toContain('fpdc');
        } else {
          expect(written).toContain('fpdc');
          expect(guide).toContain('fpdc');
          expect(guide).not.toContain('fptr');
          expect(legend).toContain('Front post (fpdc)');
          expect(legend).not.toContain('fptr');
        }
        expect(legend).toContain(`Key (${patternTerms} terms)`);
        const label = pixelTermsLabel(patternTerms, appTerms);
        expect(html).toContain(`data-terms-label="guide">${label}</p>`);
        expect(html).toContain(`data-terms-label="chart">${label}</p>`);
        expect(html).toContain(`Stitch names in ${patternTerms} terms, as the pattern is written`);
        if (appTerms === patternTerms) expect(html).not.toContain('the app’s own notes use');
        else expect(html).toContain(`the app’s own notes use ${appTerms} terms (Settings)`);
        expect((html.match(/data-terms-label="/g) ?? []).length).toBe(2);
      });
    }
  }

  it('labels say which terms each part uses', () => {
    expect(pixelTermsLabel('UK', 'UK')).toBe('Stitch names in UK terms, as the pattern is written.');
    expect(pixelTermsLabel('UK', 'US')).toBe('Stitch names in UK terms, as the pattern is written · the app’s own notes use US terms (Settings).');
  });
});

describe('the on-screen grid chart follows the theme (dark mode)', () => {
  it('draws the chart with theme tokens, not a hard-coded white box or fixed text colours', () => {
    for (const id of ['rect-tapestry-mountain-sunset-42', 'round-filet-compass-medallion', 'rect-relief-fpdc-lattice']) {
      const ex = PIXEL_EXAMPLES.find((e) => e.id === id)!;
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <PixelEditor state={{ ...initialPixelState(), grid: ex.build(), paramsId: ex.paramsId }} setState={() => {}} />
        </MemoryRouter>,
      );
      const a = html.indexOf('class="px-chart-box"');
      const chart = html.slice(a, html.indexOf('</svg>', a));
      expect(chart, id).toContain('class="px-bg"');
      expect(chart, id).toMatch(/class="px-bg"[^>]*fill="var\(--surface/);
      expect(chart, id).not.toMatch(/fill="#ffffff"|fill="#fff"|#2c333a|#4b5563|#1f2937|rgba\(/);
      expect(chart, id).toMatch(/class="px-legend"[^>]*fill="var\(--ink/);
    }
  });
});
