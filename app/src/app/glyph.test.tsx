// The Library / Home thumbnail: a piece worked in rows is drawn as rows, not as a round rosette.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { PatternGlyph, glyphPieces } from './PatternGlyph';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (f: string) => readFileSync(ROOT + f, 'utf8');
const swatch = 'title: swatch\nnotation: 2\n\nRow 1: ch 11, sc in 2nd ch from hook, sc in each ch across, turn. (10)\nRows 2-4: ch 1, sc in each st across, turn. (10)\n';

describe('pattern thumbnail', () => {
  it('a rows swatch is drawn as rows, from the text and from the graph', () => {
    expect(glyphPieces(swatch)).toEqual([{ counts: [10, 10, 10, 10], rows: true, border: false }]);
    const { pattern } = compilePattern(swatch);
    const g = glyphPieces(swatch, pattern);
    expect(g).toHaveLength(1);
    expect(g[0].rows).toBe(true);
    expect(g[0].counts.every((n) => n === 10)).toBe(true);
    const svg = renderToStaticMarkup(<PatternGlyph text={swatch} pattern={pattern} />);
    expect(svg).toContain('data-glyph="rows"');
    expect(svg).not.toContain('data-glyph="rounds"');
  });
  it('a round piece stays a rosette', () => {
    const t = read('spec/fixtures/simple_doily.cro');
    const svg = renderToStaticMarkup(<PatternGlyph text={t} pattern={compilePattern(t).pattern} />);
    expect(svg).toContain('data-glyph="rounds"');
    expect(svg).not.toContain('data-glyph="rows"');
  });
  it('a rows rectangle with a border in rounds: rows in a frame, the border rounds not drawn as rows', () => {
    const t = read('spec/fixtures/extra/blanket_border.cro');
    for (const g of [glyphPieces(t), glyphPieces(t, compilePattern(t).pattern)]) {
      expect(g[0]).toMatchObject({ rows: true, border: true });
      expect(g[0].counts.every((n) => n === 11)).toBe(true);
    }
    expect(renderToStaticMarkup(<PatternGlyph text={t} />)).toContain('<rect');
  });
  it('a multi-piece pattern draws up to three of its pieces, each in its own way', () => {
    const t = read('data/corpus/projects/circle-trio-coasters.cro');
    const g = glyphPieces(t, compilePattern(t).pattern);
    expect(g).toHaveLength(3);
    expect(g.every((p) => !p.rows)).toBe(true);
    expect(glyphPieces(t)).toHaveLength(3);
  });
});
