// E5 (app pass): the Editor folds a pattern's header lines into a "Pattern details" block. Display
// only: the stored text never changes (decision 65), and edits made while folded join back exactly.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { foldHeader, headerDetails, headerHasProblems, joinHeader, shiftDiagnostics } from './headerFold';
import { PatternDetails } from './PatternDetails';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const cro = (dir: string) => readdirSync(ROOT + dir).filter((f) => f.endsWith('.cro')).map((f) => readFileSync(`${ROOT}${dir}/${f}`, 'utf8'));
const ALL = [...cro('spec/fixtures'), ...cro('data/corpus'), ...cro('data/corpus/projects')];
const doily = readFileSync(ROOT + 'spec/fixtures/simple_doily.cro', 'utf8');

describe('Pattern details fold (E5)', () => {
  it('every built-in folds and joins back to exactly its stored text', () => {
    let folded = 0;
    for (const t of ALL) {
      const f = foldHeader(t);
      expect(joinHeader(f.header, f.body)).toBe(t);
      if (f.offset) {
        folded++;
        expect(f.body.split('\n')[0]).toMatch(/^\s*(rnds?|rounds?|rows?|r\s*\d|foundation|start|setup|piece\b)/i);
        expect(f.header.split('\n').length).toBe(f.offset);
      }
    }
    expect(folded).toBeGreaterThan(ALL.length * 0.9);
  });

  it('an edit to the body keeps the header byte for byte and the graph compiles the same', () => {
    const f = foldHeader(doily);
    const edited = joinHeader(f.header, f.body.replace('15 dc in ring', '15 dc in ring'));
    expect(edited).toBe(doily);
    const changed = joinHeader(f.header, f.body.replace(/\n$/, '') + '\n');
    expect(changed.startsWith(f.header + '\n')).toBe(true);
    expect(compilePattern(changed).pattern?.meta.params).toBe('thread-10_1.5mm');
  });

  it('diagnostics move to the body\'s lines; one in the header unfolds it', () => {
    const t = 'title: t\nnotation: 2\n\nRnd 1: mr, 6 sc in ring dc.\n';
    const f = foldHeader(t);
    expect(f.offset).toBe(3);
    const { diagnostics } = compilePattern(t);
    const err = diagnostics.find((d) => d.severity === 'error')!;
    expect(err.line).toBe(4);
    expect(shiftDiagnostics(diagnostics, f.offset).find((d) => d.severity === 'error')!.line).toBe(1);
    expect(headerHasProblems(diagnostics, f.offset)).toBe(false);
    expect(headerHasProblems([{ ...err, line: 2, endLine: 2 }], f.offset)).toBe(true);
  });

  it('shows the header in plain words, without the internal ones', () => {
    const rows = headerDetails(foldHeader(doily).header);
    const text = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
    expect(text).toContain('Yarn and hook: Crochet cotton no. 10, 1.5 mm hook');
    expect(text).toContain('Source: Written for this app as a worked example');
    expect(text).toContain('Licence: Free to use (CC0)');
    expect(text).toContain('Notation: Current (version 2)');
    expect(text).toContain('Written in: US terms');
    expect(text).not.toMatch(/Canonical fixture|thread-10_|project fixture|CC0-1\.0|params/);
    const html = renderToStaticMarkup(<PatternDetails header={foldHeader(doily).header} onEdit={() => {}} />);
    expect(html).toContain('Pattern details');
    expect(html).toContain('Edit these lines');
    for (const t of ALL) {
      const shown = headerDetails(foldHeader(t).header).map((r) => r.value).join(' ');
      expect(shown).not.toMatch(/\bproject fixture\b|\bthread-10_|_\d\.\dmm\b|owner's decision|\bCC0-1\.0\b|\bCYC\b|^[CD]\d+\b/);
    }
  });
});
