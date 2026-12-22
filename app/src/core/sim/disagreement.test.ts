// The blocked view says so when the stitch-count rule reads a round otherwise, also when that rule
// reads "cups" (audit 2026-12-22 F4, break S5: only the "ruffles" side was tested, in audit.test.ts).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { blockFlat } from './blockflat';
import { buildNetwork } from './network';

it('a piece called flat with a round the stitch count reads as cupping carries the note', () => {
  const p = compilePattern(readFileSync(new URL('../../../../data/corpus/vintage-clark-button-5.cro', import.meta.url), 'utf8')).pattern!;
  const b = blockFlat(buildNetwork(p, paramsFor(p)));
  expect(['blocks flat', 'firm pinning'], b.message).toContain(b.verdict);
  expect(b.disagrees.map((d) => [d.round, d.countClass])).toEqual([[1, 'cup']]);
  expect(b.message).toMatch(/Rnd 2 as \d+ % short of flat \(cups\).*The two disagree — a swatch would settle it\./);
}, 120_000);
