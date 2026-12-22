// The "After vintage pieces" presets are built from pins (after.ts), so regenerating the catalogue
// cannot change a frozen preset (generators_v7_plan.md, G12). Tripwires: the pins are append-only,
// every pin is a frozen preset under the key the page asks for, and "more like this" reads the pin
// of the page's version.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { paramsFor, type ParamSet } from '@/core/params';
import type { Graph } from '@/core/graph';
import { analyzeFlatness } from '@/core/flatness';
import { chartVerdict, layoutChart } from '@/core/chart';
import { AFTER_PINS, afterPin, latestPin, likeBase, pinsOf } from './after';
import { doilyPresetCall, presetCatalog } from './catalog';
import { frozenManifest } from './frozen';
import { hash64, presetKey, stableStringify } from './key';
import { afterPick } from '@/features/designer/state';

/**
 * The pins as of each append: [how many, hash of that prefix]. Append a line when pins are added;
 * never change one (a changed hash means an existing pin, and so a frozen preset, was edited).
 */
const APPENDS: [number, string][] = [
  [72, 'a89143a7130de8d1'], // 2026-12-11: the 72 after-presets frozen on 2026-12-08, from the catalogue of that day
  [74, '449805914aea097b'], // 2026-12-11: the regenerated catalogue's better rebuilds that lie flat (Mee fan wheel, Priscilla plate doily), "more like this" version 4
];
/** Pins from here on are new presets: each passes the checks after:pins applies (0 errors, flat, a faithful chart). */
const FIRST_NEW = 72;
/**
 * Frozen presets whose chart is known not to be readable, with the faults the check names
 * (chart/check.ts). Their text is frozen (decision 65) and correct, and their stitches are all drawn;
 * the rounds worked along both sides of leaves that nearly touch lie across one another, so the
 * chart page shows its notice for them (decision 101). Nothing else may be added without a reason.
 */
const CHART_EXCEPTIONS: Record<string, { faults: string[]; why: string }> = {
  'after:vintage-white-mat-leaves-8': { faults: ['Rnd 8 crowded'], why: 'the round up and down the sides of neighbouring leaves: half its symbols lie across the next leaf' },
  'after:vintage-kerzman-leaf-rosette-8': { faults: ['Rnd 10 crowded', 'Rnd 11 crowded'], why: 'the last two rounds along the sides of the leaves: more than half their symbols lie across the next leaf' },
};
/** What the chart check finds wrong with a preset's chart, by round. */
function chartProblems(id: string, graph: Graph, pr: ParamSet): string[] {
  const v = chartVerdict(layoutChart(graph, pr), graph);
  if (v.failing.length) return [`${id}: tangled`];
  return v.faults.map((f) => `Rnd ${f.round + 1} ${f.kind}`);
}

describe('pinned after-presets', () => {
  it('are append-only: every recorded prefix of the pins is unchanged', () => {
    for (const [n, h] of APPENDS) expect(hash64(stableStringify(AFTER_PINS.slice(0, n))), `the first ${n} pins`).toBe(h);
    expect(AFTER_PINS.length, 'pins appended without recording them in APPENDS').toBe(APPENDS.at(-1)![0]);
  });

  it('have unique ids of the form after:<slug>[@n], numbered in order per piece', () => {
    expect(new Set(AFTER_PINS.map((p) => p.id)).size).toBe(AFTER_PINS.length);
    const slugs = [...new Set(AFTER_PINS.map((p) => p.slug))];
    for (const slug of slugs) {
      const ps = pinsOf(slug);
      expect(ps.map((p) => p.id)).toEqual(ps.map((_, i) => (i === 0 ? `after:${slug}` : `after:${slug}@${i + 1}`)));
      // a later pin is read by a later "more like this" version, never an earlier one
      for (let i = 1; i < ps.length; i++) expect(ps[i].like).toBeGreaterThan(ps[i - 1].like);
      // and asks the generator for another input (else it would be the same preset twice)
      const keys = ps.map((p) => presetKey(doilyPresetCall(afterPick(p.id, p.recon))));
      expect(new Set(keys).size, slug).toBe(keys.length);
    }
  });

  it('are each a frozen preset, listed under the key of the input the page asks for', () => {
    const byId = new Map(frozenManifest.presets.filter((e) => e.designer === 'doily').map((e) => [e.id, e]));
    const moved: string[] = [];
    for (const p of AFTER_PINS) {
      const e = byId.get(p.id);
      expect(e, `${p.id}: not frozen (run npm run presets:freeze)`).toBeDefined();
      expect(e!.label).toBe(p.label);
      if (e!.key !== presetKey(doilyPresetCall(afterPick(p.id, p.recon)))) moved.push(p.id);
    }
    expect(moved, 'a pinned preset would open with another input than it was frozen from').toEqual([]);
    // and the catalogue offers exactly the pins as after-presets
    expect(presetCatalog('doily').filter((e) => e.id.startsWith('after:')).map((e) => e.id)).toEqual(AFTER_PINS.map((p) => p.id));
  });

  it('"more like this" varies the pin of the page\'s version', () => {
    for (const slug of new Set(AFTER_PINS.map((p) => p.slug))) {
      const ps = pinsOf(slug);
      // a save without a version (and versions 1–3) reads the piece's first pin when it had one then
      if (ps[0].like === 1) for (const v of [undefined, 1, 2, 3]) expect(likeBase(slug, v), slug).toBe(ps[0].recon.spec);
      // a version reads the newest pin it offers
      for (const p of ps) expect(likeBase(slug, p.like), p.id).toBe(ps.filter((q) => q.like <= p.like).at(-1)!.recon.spec);
      expect(latestPin(slug)).toBe(ps.at(-1));
      expect(afterPin(ps[0].id)).toBe(ps[0]);
    }
    expect(likeBase('no-such-piece', 3)).toBeUndefined();
  });

  it('added after the first freeze: frozen text with 0 errors, flat by rule v0.4.4 on every round, a faithful chart', () => {
    const DATA = fileURLToPath(new URL('../../../../data/presets/', import.meta.url));
    const byId = new Map(frozenManifest.presets.map((e) => [e.id, e]));
    for (const p of AFTER_PINS.slice(FIRST_NEW)) {
      const c = compilePattern(readFileSync(DATA + byId.get(p.id)!.file, 'utf8'));
      expect(c.diagnostics.filter((d) => d.severity === 'error'), p.id).toEqual([]);
      const pr = paramsFor(c.pattern!);
      expect(analyzeFlatness(c.pattern!.graph, pr, { rule: 'v0.4.4' }).rounds.filter((r) => r.class !== 'n/a' && r.class !== 'flat').map((r) => `${r.label} ${r.class}`), p.id).toEqual([]);
      expect(chartProblems(p.id, c.pattern!.graph, pr), p.id).toEqual([]);
    }
  });

  it('draw a chart that matches the stitch graph, but for the named exceptions', () => {
    const DATA = fileURLToPath(new URL('../../../../data/presets/', import.meta.url));
    const byId = new Map(frozenManifest.presets.map((e) => [e.id, e]));
    const found: Record<string, string[]> = {};
    for (const p of AFTER_PINS) {
      const pat = compilePattern(readFileSync(DATA + byId.get(p.id)!.file, 'utf8')).pattern!;
      const bad = chartProblems(p.id, pat.graph, paramsFor(pat));
      if (bad.length) found[p.id] = bad;
    }
    // (exactly these: a new failure shows, and so does an exception that is no longer needed)
    expect(found).toEqual(Object.fromEntries(Object.entries(CHART_EXCEPTIONS).map(([id, e]) => [id, e.faults])));
    // none of them is a pin added under the checks of after:pins
    for (const id of Object.keys(CHART_EXCEPTIONS)) expect(AFTER_PINS.findIndex((p) => p.id === id)).toBeLessThan(FIRST_NEW);
  });
});
