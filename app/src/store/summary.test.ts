// Home and Library card summaries (issue A4): rows called rows, a project's pieces and sizes.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { declaredCounts, stepsText, summaryLine, textSummary } from './text';
import { PatternGlyph } from '@/app/PatternGlyph';
import { chartStepLabel } from '@/features/chart/stepLabel';

const PROJECTS = fileURLToPath(new URL('../../../data/corpus/projects/', import.meta.url));
const read = (f: string) => readFileSync(PROJECTS + f, 'utf8');

describe('card summaries', () => {
  it('a rows swatch says rows', () => {
    const t = 'title: swatch\n\nRow 1: ch 11, sc in 2nd ch from hook, sc in each ch across, turn. (10)\nRows 2-4: ch 1, sc in each st across, turn. (10)\n';
    expect(summaryLine(textSummary(t))).toBe('4 rows · 10 sts');
  });
  it('a round piece says rounds, a mixed one says both', () => {
    expect(summaryLine(textSummary('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: 2 sc in each st. (12)\n'))).toBe('2 rounds · 12 sts');
    expect(stepsText(250, 4)).toBe('250 rows and 4 rounds');
    expect(stepsText(1, 0)).toBe('1 row');
  });
  it('a colour after the label still counts (`Rnd 1 (A):`)', () => {
    expect(declaredCounts('Rnd 1 (A): mr, 6 sc in ring, join. (6)\nRnd 2 (B): x. (12)\n')).toEqual([6, 12]);
  });
  it('multi-piece examples: pieces and their sizes, not "0 rounds"', () => {
    expect(summaryLine(textSummary(read('circle-trio-coasters.cro')))).toBe('3 × Circle (5 rounds, 30 sts)');
    expect(summaryLine(textSummary(read('solid-squares-whipstitched.cro')))).toMatch(/^6 × Square \(\d+ rounds/);
    expect(summaryLine(textSummary(read('hexagon-honeycomb-cushion.cro')))).toMatch(/^6 × Hexagon \(\d+ rounds/);
    expect(summaryLine(textSummary(read('granny-blanket-3x3-jayg.cro')))).toMatch(/^9 × Square \(\d+ rounds/);
    expect(summaryLine(textSummary(read('vintage-priscilla-square-medallion-strip.cro')))).toMatch(/^6 pieces, \d+(–\d+)? rounds each$/);
  });
  it('a multi-piece thumbnail is not empty', () => {
    const svg = renderToStaticMarkup(createElement(PatternGlyph, { text: read('circle-trio-coasters.cro') }));
    expect((svg.match(/<circle/g) ?? []).length).toBeGreaterThan(3 * 30);
  });
});

describe('chart slider label', () => {
  const blanket = [
    ...Array.from({ length: 250 }, (_, i) => ({ kind: 'row' as const, label: `Row ${i + 1}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ kind: 'round' as const, label: `Rnd ${i + 1}` })),
  ];
  it('counts a blanket\'s rows and border rounds apart', () => {
    expect(chartStepLabel(blanket, 3)).toBe('Row 4 of 250');
    expect(chartStepLabel(blanket, 250)).toBe('Border round 1 of 4');
    expect(chartStepLabel(blanket, 253)).toBe('Border round 4 of 4');
  });
  it('keeps the label of an all-rounds or all-rows piece', () => {
    expect(chartStepLabel([{ kind: 'round', label: 'Rnd 1' }, { kind: 'round', label: 'Rnd 2' }], 1)).toBe('Rnd 2 of 2');
    expect(chartStepLabel([{ kind: 'row', label: 'Row 1' }, { kind: 'row', label: 'Row 2' }], 0)).toBe('Row 1 of 2');
  });
});
