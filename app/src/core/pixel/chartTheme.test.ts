/**
 * Dark mode: the on-screen grid chart follows the app theme. Background, grid lines, numbers,
 * legend text and neutral fills are the app's CSS tokens (ui/theme.css); yarn colours stay the
 * palette's. The downloadable / printable chart keeps fixed light colours.
 *
 * The SVG string is the same in both themes (the tokens resolve when painted), so "rendering in
 * light and dark" here resolves every token against the light and the dark token sets of
 * ui/theme.css and checks what would be painted.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramSetById } from '../params';
import { PIXEL_CHART_PRINT, PIXEL_CHART_THEME, pixelChartToSvg } from './chart';
import { PIXEL_EXAMPLES } from './examples';
import type { PixelGrid } from './types';

const THEME_CSS = readFileSync(fileURLToPath(new URL('../../ui/theme.css', import.meta.url)), 'utf8');

/** Custom properties of the first CSS block whose selector matches. */
function tokens(selector: string): Record<string, string> {
  const at = THEME_CSS.indexOf(selector);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = THEME_CSS.slice(THEME_CSS.indexOf('{', at) + 1, THEME_CSS.indexOf('}', at));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const LIGHT = tokens(':root {');
const DARK = { ...LIGHT, ...tokens(':root[data-theme="dark"]') };

/** Resolve var(--x, fallback) and color-mix(in srgb, C p%, transparent) to rgba strings. */
function resolve(value: string, T: Record<string, string>): string {
  let v = value;
  for (let i = 0; i < 5 && v.includes('var('); i++) {
    v = v.replace(/var\((--[a-z0-9-]+)(?:,\s*([^()]+))?\)/g, (_m, name: string, fb?: string) => T[name] ?? fb ?? 'MISSING');
  }
  const mix = /^color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, transparent\)$/i.exec(v);
  if (mix) {
    const [r, g, b] = rgb(mix[1]);
    return `rgba(${r},${g},${b},${Number(mix[2]) / 100})`;
  }
  // two opaque colours mixed: an opaque hex
  const mix2 = /^color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, (#[0-9a-f]{6})\)$/i.exec(v);
  if (mix2) {
    const p = Number(mix2[2]) / 100;
    const a = rgb(mix2[1]);
    const b = rgb(mix2[3]);
    return `#${a.map((x, i) => Math.round(x * p + b[i] * (1 - p)).toString(16).padStart(2, '0')).join('')}`;
  }
  return v;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function lum(hex: string): number {
  const c = rgb(hex).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const attrValues = (svg: string, attr: 'fill' | 'stroke') =>
  [...svg.matchAll(new RegExp(`\\s${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);

/** One example of every technique (round filet with yarn-coloured rings too). */
const GRIDS: { id: string; grid: PixelGrid; paramsId: string }[] = [
  'rect-tapestry-mountain-sunset-42',
  'rect-c2c-nested-square',
  'rect-filet-pine-silhouette',
  'rect-relief-fpdc-lattice',
  'rect-relief-sc-bobble-grid',
  'round-tapestry-star-mat',
  'round-filet-compass-medallion',
  'round-filet-ring-gradient-wreath',
  'round-relief-bobble-rosette',
].map((id) => {
  const ex = PIXEL_EXAMPLES.find((e) => e.id === id)!;
  return { id, grid: ex.build(), paramsId: ex.paramsId };
});

describe('pixel grid chart follows the app theme on screen; the file stays printable', () => {
  for (const { id, grid, paramsId } of GRIDS) {
    it(`${id}: every neutral colour on screen is a theme token; yarn colours are the palette's`, () => {
      const svg = pixelChartToSvg(grid, { params: paramSetById(paramsId)!, colors: PIXEL_CHART_THEME, symmetryOrder: grid.shape === 'round' ? 6 : undefined });
      const yarn = new Set(grid.palette.map((p) => p.hex.toLowerCase()));
      const values = [...attrValues(svg, 'fill'), ...attrValues(svg, 'stroke')];
      expect(values.length).toBeGreaterThan(10);
      for (const v of values) {
        const ok = v === 'none' || v.startsWith('var(--') || v.startsWith('color-mix(in srgb, var(--') || yarn.has(v.toLowerCase());
        expect(ok, `${id}: hard-coded colour ${v}`).toBe(true);
      }
      // nothing white / fixed-ink left anywhere (attributes or otherwise)
      for (const bad of ['#ffffff', '#fff"', 'white', '#2c333a', '#4b5563', '#1f2937', '#222831', 'rgba(', '#2b3a4a', '#fbfaf7', '#f4f1ea']) {
        expect(svg.includes(bad), `${id} contains ${bad}`).toBe(false);
      }
      // yarn colours in cells are exactly the palette's
      if (grid.mode === 'color') {
        const used = new Set(grid.cells.flat().map((c) => (c.kind === 'color' ? c.key : '')));
        for (const p of grid.palette) if (used.has(p.key)) expect(svg).toContain(`fill="${p.hex}"`);
      }
    });
  }

  for (const [name, T] of [['light', LIGHT], ['dark', DARK]] as const) {
    it(`resolves to the ${name} theme: background is --surface, text is --ink / --ink-2, all legible`, () => {
      const { grid, paramsId } = GRIDS[0];
      const svg = pixelChartToSvg(grid, { params: paramSetById(paramsId)!, colors: PIXEL_CHART_THEME });
      const bg = resolve(/class="px-bg"[^>]*fill="([^"]+)"/.exec(svg)![1], T);
      expect(bg).toBe(T['--surface']);
      const nums = resolve(/class="px-nums"[^>]*fill="([^"]+)"/.exec(svg)![1], T);
      const legend = resolve(/class="px-legend"[^>]*fill="([^"]+)"/.exec(svg)![1], T);
      const caption = resolve(/class="px-direction"[^>]*fill="([^"]+)"/.exec(svg)![1], T);
      expect(legend).toBe(T['--ink']);
      expect(nums).toBe(T['--ink-2']);
      expect(caption).toBe(T['--ink-2']);
      for (const fg of [nums, legend, caption]) expect(contrast(fg, bg), `${name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      if (name === 'dark') {
        expect(lum(bg)).toBeLessThan(0.05); // a dark background, not a white box
        expect(lum(legend)).toBeGreaterThan(0.5); // light text
      }
      // filet / relief neutral fills flip with the theme too
      const filet = GRIDS.find((g) => g.id === 'rect-filet-pine-silhouette')!;
      const fsvg = pixelChartToSvg(filet.grid, { params: paramSetById(filet.paramsId)!, colors: PIXEL_CHART_THEME });
      expect(fsvg).toContain(`fill="${PIXEL_CHART_THEME.filetOpen}"`);
      expect(resolve(PIXEL_CHART_THEME.filetOpen, T)).toBe(T['--surface-2']);
      expect(contrast(resolve(PIXEL_CHART_THEME.filetFilled, T), resolve(PIXEL_CHART_THEME.filetOpen, T))).toBeGreaterThanOrEqual(4.5);
      const relief = GRIDS.find((g) => g.id === 'rect-relief-fpdc-lattice')!;
      const rsvg = pixelChartToSvg(relief.grid, { params: paramSetById(relief.paramsId)!, colors: PIXEL_CHART_THEME });
      expect(rsvg).toContain(`fill="${PIXEL_CHART_THEME.relief.plain}"`);
      expect(contrast(resolve(PIXEL_CHART_THEME.mark, T), resolve(PIXEL_CHART_THEME.relief.fp, T))).toBeGreaterThanOrEqual(4.5);
      // round-3 fix 2: post-stitch cells stand apart from plain cells and from each other (the
      // "Diamond Cloth" chart was faint in light and nearly invisible in dark), marks legible on both
      const [plain, fp, bp] = (['plain', 'fp', 'bp'] as const).map((k) => resolve(PIXEL_CHART_THEME.relief[k], T));
      expect(contrast(resolve(PIXEL_CHART_THEME.mark, T), bp), `${name} mark on bp`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(fp, plain), `${name} fp vs plain`).toBeGreaterThanOrEqual(1.3);
      expect(contrast(bp, plain), `${name} bp vs plain`).toBeGreaterThanOrEqual(1.3);
      const hueGap = rgb(fp).reduce((d, x, i) => d + Math.abs(x - rgb(bp)[i]), 0);
      expect(hueGap, `${name} fp vs bp colour difference`).toBeGreaterThanOrEqual(60);
    });
  }

  it('the printable file (default colours) is a standalone light chart with no CSS variables', () => {
    for (const { id, grid, paramsId } of GRIDS) {
      const svg = pixelChartToSvg(grid, { params: paramSetById(paramsId)! });
      expect(svg, id).not.toContain('var(');
      expect(svg, id).toContain(`class="px-bg" width=`);
      expect(/class="px-bg"[^>]*fill="([^"]+)"/.exec(svg)![1]).toBe(PIXEL_CHART_PRINT.bg);
    }
    expect(PIXEL_CHART_PRINT.bg).toBe('#ffffff');
    expect(contrast(PIXEL_CHART_PRINT.text, PIXEL_CHART_PRINT.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PIXEL_CHART_PRINT.textMuted, PIXEL_CHART_PRINT.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
