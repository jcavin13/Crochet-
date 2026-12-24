// Accessibility pass (2026-12-11): colour contrast of the theme's text tokens in light and dark,
// text on yarn swatches, and 44 px touch targets on the controls the phone audit found short.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MANDALA_PALETTES } from '@/core/generate/mandala/colors';
import { DARK_INK, LIGHT_INK, contrast, inkOn } from '@/features/designer/mandala/ink';

const src = (p: string) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8');
const theme = src('ui/theme.css');
/** The custom properties of one block: `:root {` (light) or `:root[data-theme="dark"] {`. */
function tokens(open: string): Record<string, string> {
  const i = theme.indexOf(open);
  expect(i, open).toBeGreaterThan(-1);
  const body = theme.slice(i, theme.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));
}
const LIGHT = tokens(':root {');
const DARK = { ...LIGHT, ...tokens(':root[data-theme="dark"] {') };

describe('text contrast (WCAG AA, 4.5:1)', () => {
  for (const [name, t] of [['light', LIGHT], ['dark', DARK]] as const) {
    it(`${name}: muted text (--ink-3) on every ground it is used on`, () => {
      for (const g of ['--bg', '--bg-sunk', '--surface', '--surface-2', '--indigo-soft']) {
        expect(contrast(t['--ink-3'], t[g]), `${name} --ink-3 on ${g}`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: shape badges and text on the accent`, () => {
      const flat = t['--shape-flat-text'] ?? t['--shape-flat'], ruffle = t['--shape-ruffle-text'] ?? t['--shape-ruffle'];
      expect(contrast(flat, t['--shape-flat-soft'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ruffle, t['--shape-ruffle-soft'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t['--shape-cup'], t['--shape-cup-soft'])).toBeGreaterThanOrEqual(4.5);
      for (const g of ['--bg', '--surface']) expect(contrast(ruffle, t[g]), `hollow ruffle badge on ${g}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t['--accent-ink'], t['--accent'])).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('the system dark block matches the explicit dark block', () => {
    const i = theme.indexOf('@media (prefers-color-scheme: dark)');
    const sys = Object.fromEntries([...theme.slice(i, theme.indexOf('}', theme.indexOf('{', theme.indexOf('{', i) + 1))).matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));
    for (const k of ['--ink-3', '--shape-flat-text', '--shape-ruffle-text', '--accent-ink']) expect(sys[k], k).toBe(DARK[k]);
  });
  it('"Surprise me", the same button on every designer: full ink on the soft accent, not white on it', () => {
    const css = src('app/designerHeader.css');
    expect(css).toMatch(/\.dh-tool \{[^}]*color: var\(--ink\)/); expect(css).toMatch(/\.dh-tool--lucky \{ background: var\(--accent-soft\)/); expect(css).not.toMatch(/\.dh-tool--lucky[^{]*\{[^}]*[^-]color:/);
    for (const t of [LIGHT, DARK]) expect(contrast(t['--ink'], t['--accent-soft'])).toBeGreaterThanOrEqual(4.5);
  });
  it('the count on a vintage filter chip has the full ink of the chip, pressed or not', () => {
    // 75 % of it was 3.5:1 on the accent
    expect(src('features/gallery/vintage/vintage.css')).not.toMatch(/\.vin-chip__n \{[^}]*(opacity|color)/);
    for (const t of [LIGHT, DARK]) {
      expect(contrast(t['--accent-ink'], t['--accent'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t['--ink-2'], t['--surface'])).toBeGreaterThanOrEqual(4.5);
      for (const g of ['--info-soft', '--warning-soft', '--error-soft']) expect(contrast(t['--ink'], t[g]), `notice text on ${g}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('a number on a yarn swatch takes the ink with more contrast', () => {
    let n = 0;
    for (const p of MANDALA_PALETTES) {
      for (const c of p.colors) {
        const ink = inkOn(c.hex);
        expect(contrast(c.hex, ink)).toBeGreaterThanOrEqual(contrast(c.hex, ink === DARK_INK ? LIGHT_INK : DARK_INK));
        expect(contrast(c.hex, ink), `${p.id} ${c.hex}`).toBeGreaterThanOrEqual(4);
        n++;
      }
    }
    expect(n).toBeGreaterThan(10);
    expect(inkOn('#8fa685')).toBe(DARK_INK); // sage: light ink was 2.5:1
  });
});

describe('touch targets (44 px on a touch screen)', () => {
  const coarse = (css: string) => [...css.matchAll(/@media \(pointer: coarse\) \{([\s\S]*?)\n?\}\s*\}?/g)].map((m) => m[1]).join('\n');
  const cases: [string, RegExp][] = [
    ['features/gallery/vintage/vintage.css', /\.vin-chip \{ min-height: var\(--tap\)/],
    ['features/designer/mandala/mandala.css', /\.mz-swatch__name \{ min-height: var\(--tap\)/],
    ['features/chart/chart.css', /\.ch-viewbar button \{ min-height: var\(--tap\)/],
    ['features/sim/sim.css', /\.sim-check \{ min-height: var\(--tap\)/],
    ['features/motif/design/motif.css', /\.mo-dot \{ width: var\(--tap\); height: var\(--tap\)/],
    ['features/blanket/blanket.css', /\.bk-toggle, \.bk-chip \{ min-height: var\(--tap\)/],
    ['features/blanket/blanket.css', /\.bk-colchip \{ min-height: var\(--tap\)/],
    ['features/editor/editor.css', /min-height: var\(--tap\)/],
  ];
  it('links in running text and buttons that read as links', () => {
    const css = theme.slice(theme.indexOf('/* Links inside running text'));
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*p a:not\(\[class\]\) \{ position: relative; padding-block: 14px; \}/);
    expect(css).toMatch(/\.tap-text::after \{[^}]*min-width: var\(--tap\);[^}]*min-height: var\(--tap\);/);
    expect(src('app/shell.css')).toMatch(/\.shell-skip \{[^}]*min-height: var\(--tap\)/);
    for (const [file, label] of [['features/editor/index.tsx', 'duplicate it'], ['features/gallery/index.tsx', 'new pattern'],
      ['features/edging/EdgingDesigner.tsx', 'Build'], ['features/designer/DoilyDesigner.tsx', 'Build'], ['features/designer/mandala/MandalaDesigner.tsx', 'Build']]) {
      expect(src(file), file).toMatch(new RegExp(`<button type="button" className="[\\w-]+ tap-text"[^\\n]*>${label}</button>`));
    }
  });
  for (const [file, re] of cases) it(`${file}: ${re.source.slice(0, 40)}`, () => expect(coarse(src(file)) + src(file)).toMatch(re));
});
