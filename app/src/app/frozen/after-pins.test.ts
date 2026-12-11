// The "After vintage pieces" presets are built from pins (after.ts), so regenerating the catalogue
// cannot change a frozen preset (generators_v7_plan.md, G12). Tripwires: the pins are append-only,
// every pin is a frozen preset under the key the page asks for, and "more like this" reads the pin
// of the page's version.
import { describe, expect, it } from 'vitest';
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
];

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
});
