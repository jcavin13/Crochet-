// The vintage weights are pinned per version: regenerating the catalogue must not move a saved seed.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFile } from '../../params';
import { vintageSpec } from '../../mine/vintage';
import catalogue from '../../mine/catalogue.json';
import type { Catalogue } from '../../mine/catalogue';
import { VINTAGE_PRIORS, VINTAGE_PRIORS_LATEST, vintagePriorTable, vintagePriors } from './priors';

const hash = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

describe('pinned vintage priors', () => {
  it('each version is a frozen snapshot (never edited: a new snapshot is a new version)', () => {
    // version 1: the catalogue before its regeneration (43 pieces, 5 books)
    expect(VINTAGE_PRIORS[1].all.pieces).toBe(43);
    expect(Object.keys(VINTAGE_PRIORS[1].books)).toHaveLength(5);
    expect(hash(VINTAGE_PRIORS[1])).toBe('7c7be4655b8ca2b9');
    // version 2: after it (50 pieces, 7 books)
    expect(VINTAGE_PRIORS[2].all.pieces).toBe(50);
    expect(Object.keys(VINTAGE_PRIORS[2].books)).toHaveLength(7);
    expect(hash(VINTAGE_PRIORS[2])).toBe('f59d6570afdca7b2');
    // version 3: corpus batch 7 (56 vintage files: 54 pieces, 8 books)
    expect(VINTAGE_PRIORS[3].all.pieces).toBe(54);
    expect(Object.keys(VINTAGE_PRIORS[3].books)).toHaveLength(8);
    expect(hash(VINTAGE_PRIORS[3])).toBe('e29c4dcc45d1338e');
    expect(VINTAGE_PRIORS_LATEST).toBe(3);
  });

  it('a save without a version samples from version 1, whatever the shipped catalogue holds now', () => {
    expect(vintagePriorTable(undefined)).toBe(VINTAGE_PRIORS[1]);
    expect(vintagePriors(undefined)).toBe(VINTAGE_PRIORS[1].all);
    expect(vintagePriors(2)).toBe(VINTAGE_PRIORS[2].all);
    // a book the version does not know falls back to all of that version's books
    expect(vintagePriors(1, "Clark's Crochet Book")).toBe(VINTAGE_PRIORS[1].all);
    expect(vintagePriors(2, "Clark's Crochet Book")).toBe(VINTAGE_PRIORS[2].books["Clark's Crochet Book"]);
    // the regenerated catalogue samples differently: without the pin every old seed would move
    const cat = catalogue as unknown as Catalogue;
    let moved = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const pinned = vintageSpec(seed, vintagePriors(undefined), { params: P });
      expect(vintageSpec(seed, vintagePriors(1), { params: P })).toEqual(pinned);
      if (JSON.stringify(vintageSpec(seed, cat.priors.all, { params: P })) !== JSON.stringify(pinned)) moved++;
    }
    expect(moved).toBeGreaterThan(0);
  });
});
