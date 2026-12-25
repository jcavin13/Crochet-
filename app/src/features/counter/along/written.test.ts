// The written line beside the steps speaks their language, and the marks stand on the right words after rewriting (F1).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSteps, patternAst, type Granularity } from '@/core/counter';
import { compilePattern, copyIn } from '@/core/notation';
import type { SrcSpan } from '@/core/graph';
import { asWritten, writtenIn } from './written';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const read = (f: string) => compilePattern(readFileSync(`${root}${f}`, 'utf8')).pattern!;
const cut = (text: string, s?: SrcSpan) => {
  if (!s) return '';
  const l = text.split('\n').slice(s.line - 1, s.endLine ?? s.line);
  if (s.endCol) l[l.length - 1] = l[l.length - 1].slice(0, s.endCol - 1);
  l[0] = l[0].slice(s.col - 1);
  return l.join(' ');
};
/** Other spellings of the same words are the printer's business. */
const plain = (t: string) => t.replace(/#.*$/, '').replace(/^(inc|dec|invdec) x(\d+)$/, '$2 $1').replace(/\bss\b/g, 'sl st').replace(/\b(miss|skip)\b/g, 'sk').replace(/\bsk next (ch-\d+ sp|st)\b/g, 'sk 1 $1').replace(/[^a-z0-9]/gi, '').toLowerCase();

describe('the written line in the terms of the steps', () => {
  const files = ['spec/fixtures/simple_doily.cro', 'data/presets/doily/classic-12.cro', 'data/presets/edging/scallop.cro', 'data/presets/motif/classic-granny.cro', 'data/presets/amigurumi/sphere.cro', 'data/presets/blanket/motifs.cro', 'data/presets/ball/candy-cane.cro'];
  for (const f of files) it(f, () => {
    const p = read(f), ast = patternAst(p);
    for (const granularity of ['stitch', 'group', 'round'] as Granularity[]) {
      const list = buildSteps(p, { granularity, terms: 'UK', ast }), w = writtenIn(p, list, 'UK', ast)!, was = asWritten(p, list);
      expect(w.text).toMatch(/^terms: UK$/m); expect(was.text).toBe(p.notation);
      expect(w.steps).toHaveLength(list.steps.length); expect(w.rounds).toHaveLength(p.graph.rounds.length);
      // the places are those the counter would find in the rewritten text itself
      const again = compilePattern(w.text).pattern!, own = buildSteps(again, { granularity, terms: 'UK' }).steps;
      expect(w.steps).toEqual(own.map(({ src, repeatSrc }) => ({ ...(src ? { src } : {}), ...(repeatSrc ? { repeatSrc } : {}) })));
      if (granularity !== 'group') continue;
      let same = 0;
      list.steps.forEach((s, k) => { if (plain(copyIn(cut(was.text, s.src), 'UK')) === plain(cut(w.text, w.steps[k].src))) same++; });
      expect(same / list.steps.length).toBeGreaterThan(0.97);
    }
  });
  it('a UK pattern beside US steps, too', () => {
    const p = read('data/corpus/vintage-caulfeild-raised-rose-6.cro'), ast = patternAst(p), list = buildSteps(p, { terms: 'US', ast }), w = writtenIn(p, list, 'US', ast)!;
    expect(w.text).toMatch(/\bsc\b/); expect(w.text).not.toMatch(/\bhtr\b/);
  });
});
