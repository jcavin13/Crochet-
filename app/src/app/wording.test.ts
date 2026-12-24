// Plain words on screen (issues A5, A6): header lines, symmetry names, licence notes.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { plainHook, plainLicence, plainNote, plainSource, plainSourceText, plainYarn, plainYarnHook } from '@/store/headerWords';
import { headerDetails } from './patternDetails';
import { yarnStatusWords } from '@/features/yarn/words';
import { readHeaders } from '@/store/text';
import { aboutParts, splitHeader } from './PatternAbout';
import { groupText, groupTitle, groupWords, orderWords } from '@/features/symmetry/SymmetryPanel';
import type { SymmetryReport } from '@/core/symmetry';
import { analyzeFlatness, plainFlatness } from '@/core/flatness';
import { compilePattern } from '@/core/notation';
import { paramsFor } from '@/core/params';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const cro = (dir: string) => readdirSync(ROOT + dir).filter((f) => f.endsWith('.cro')).map((f) => readFileSync(`${ROOT}${dir}/${f}`, 'utf8'));
const ALL = [...cro('spec/fixtures'), ...cro('data/corpus'), ...cro('data/corpus/projects')];
const INTERNAL = /\bproject fixture\b|\bthread-10_|_\d\.\dmm\b|owner's decision|\bCC0-1\.0\b/;

describe('header lines in plain words', () => {
  it('yarn, hook, source and licence', () => {
    expect(plainYarn('worsted-4')).toBe('Worsted (weight 4)');
    expect(plainYarn('thread-10')).toBe('Crochet cotton no. 10');
    // the names the designers write
    expect(plainYarn('medium-4')).toBe('Worsted (weight 4)'); expect(plainYarn('light-3')).toBe('DK (weight 3)');
    expect(plainYarn('not stated')).toBeUndefined();
    expect(plainHook('5.0mm')).toBe('5.0 mm hook');
    expect(plainYarnHook({ yarn: 'dk-3', hook: '4.0mm' })).toBe('DK (weight 3), 4.0 mm hook');
    expect(plainSource('original (project fixture)')).toBe('Written for this app as a worked example');
    expect(plainSource('original (written for this project, 2026)')).toBe('Written for this app (2026)');
    expect(plainLicence('CC0-1.0')).toBe('Free to use (CC0)');
  });

  it('the licence badge drops the maintainers\' note and keeps the rest (A6)', () => {
    const l = 'Public domain text (published 1919, United States). The scan and its retyped layout are the Antique Pattern Library\'s, CC BY-NC-SA 2.5: only the pattern text is transcribed here, with this credit (owner\'s decision, 2026-12-08); no image is copied';
    const p = plainLicence(l)!;
    expect(p).not.toMatch(/owner|decision|2026-12-08/);
    expect(p).toBe('Public domain text (published 1919, United States). The scan and its retyped layout are the Antique Pattern Library\'s, CC BY-NC-SA 2.5: only the pattern text is transcribed here, with this credit; no image is copied');
    expect(plainLicence('Public domain (published 1915)')).toBe('Public domain (published 1915)');
  });

  it('no built-in pattern shows an internal word in its plain summary', () => {
    for (const t of ALL) {
      const about = aboutParts(t).join(' · ');
      expect(about, readHeaders(t).title).not.toMatch(INTERNAL);
      const lic = plainLicence(readHeaders(t).license);
      if (lic) expect(lic).not.toMatch(/owner's decision/);
    }
  });

  it('splitting off the header shows the whole text, nothing dropped', () => {
    for (const t of ALL) {
      const { header, body } = splitHeader(t);
      expect(header ? `${header}\n${body}` : body).toBe(t);
      if (header) expect(body).toMatch(/^\s*(rnds?|rounds?|rows?|r\s*\d|foundation|start|setup|piece\b)/i);
    }
  });
});

describe('symmetry in words (no "C8 ·")', () => {
  it('names the order, not the group', () => {
    expect(orderWords(8, false)).toBe('8-fold');
    expect(orderWords(12, true)).toBe('12-fold, mirrored');
    expect(orderWords(1, false)).toBe('no repeat');
    expect(groupWords('D4')).toBe('4-fold, mirrored');
    expect(groupWords('C1')).toBe('no repeat');
    const r = { applicable: true, order: 8, mirror: false, group: 'C8' } as SymmetryReport;
    expect(groupText(r)).toBe('8-fold');
    expect(groupText(r)).not.toMatch(/C8/);
  });
  it('the tooltip says what it means, without the group\'s name', () => {
    expect(groupTitle('C8')).toBe('The same 8 times round the centre; the repeats do not mirror themselves');
    expect(groupTitle('D12')).toBe('The same 12 times round the centre, and each repeat mirrors itself');
    for (const g of ['C1', 'D1', 'C8', 'D12']) expect(groupTitle(g)).not.toMatch(/group|\b[CD]\d/i);
  });
});

describe('flatness messages in plain words (display only)', () => {
  it('"at nominal loop length" reads "with the loops at their usual length"; the stored message is unchanged', () => {
    const { pattern } = compilePattern(readFileSync(ROOT + 'spec/fixtures/chain_space_motif.cro', 'utf8'));
    const msgs = analyzeFlatness(pattern!.graph, paramsFor(pattern)).rounds.map((r) => r.message);
    const raw = msgs.filter((m) => / at nominal loop length/.test(m));
    expect(raw.length).toBeGreaterThan(0); // the layout (and its SVG export) keep the original words
    for (const m of raw) {
      const p = plainFlatness(m);
      expect(p).not.toMatch(/nominal/);
      expect(p).toMatch(/with the loops at their usual length/);
    }
    expect(plainFlatness('Rnd 1 lies flat.')).toBe('Rnd 1 lies flat.');
  });
  it('E7: "(−1 sts, within tolerance)" in plain words', () => {
    expect(plainFlatness('Rnd 7 lies flat (+3 sts, within tolerance).')).toBe('Rnd 7 lies flat (3 sts over, close enough to lie flat).');
    expect(plainFlatness('Rnd 4 lies flat (−1 sts, within tolerance).')).toBe('Rnd 4 lies flat (1 st short, close enough to lie flat).');
    expect(plainFlatness('Rnd 4 lies flat (circle; −2 sts, within tolerance).')).toBe('Rnd 4 lies flat (circle; 2 sts short, close enough to lie flat).');
    expect(plainFlatness('Rnd 3: corners lie flat (+0.5 st per corner, within tolerance).')).toBe('Rnd 3: corners lie flat (0.5 st per corner over, close enough to lie flat).');
    expect(plainFlatness('Top — fits (+2, within tolerance).')).toBe('Top — fits (2 over, close enough to lie flat).');
    // every built-in's round messages: none keeps the internal phrase
    let seen = 0;
    for (const t of ALL) {
      const { pattern } = compilePattern(t);
      if (!pattern) continue;
      for (const r of analyzeFlatness(pattern.graph, paramsFor(pattern)).rounds) {
        if (/within tolerance/.test(r.message)) seen++;
        expect(plainFlatness(r.message)).not.toMatch(/within tolerance/);
      }
    }
    expect(seen).toBeGreaterThan(0);
  }, 60_000);
});

describe('vintage notes in plain words (wording sweep 2026-12-11)', () => {
  it('drops the maintainers\' markers and keeps the description', () => {
    expect(plainNote('NEW FOR THE CORPUS: the corpus\'s FIRST OVAL.')).toBe('The collection\'s first oval.');
    expect(plainNote('NEW FOR THE CORPUS: the corpus\'s first 9-fold wheel (dihedral order 9, D9): nine solid blocks.')).toBe('The collection\'s first 9-fold wheel: nine solid blocks.');
    expect(plainNote('One medallion; the joining is not described and is not transcribed (J1).')).toBe('One medallion; the joining is not described and is not transcribed.');
    expect(plainNote('sewn together (the sewing is not expressible: circles sewn at touch points, VINTAGE_NOTES J2); one circle is transcribed.')).toBe('Sewn together (the sewing is not expressible: circles sewn at touch points); one circle is transcribed.');
    expect(plainNote('a shell (notation 3.13 `between 3rd and 4th sts`); blocked in batch 1 as V9.')).toBe('A shell.');
    expect(plainNote('Terminology: d = US sc, t = US dc.')).toBe('Terminology: d = US sc, t = US dc.');
  });
  it('no vintage note on screen keeps a marker', () => {
    const vintage = readdirSync(ROOT + 'data/corpus').filter((f) => f.startsWith('vintage-') && f.endsWith('.cro')).map((f) => readFileSync(`${ROOT}data/corpus/${f}`, 'utf8'));
    expect(vintage.length).toBeGreaterThan(50);
    for (const t of vintage) {
      const first = (readHeaders(t).notes ?? '').split(/(?<=\.)\s/)[0];
      const p = plainNote(first) ?? '';
      expect(p, first).not.toMatch(/NEW FOR THE CORPUS|VINTAGE_NOTES|\bcorpus\b|dihedral|\bnotation \d|\(\s*\d+\.\d+\s*`|\b[JV]\d\b|batch/i);
    }
  });
});

describe('vintage source texts in plain words (display only)', () => {
  const dir = ROOT + 'data/corpus/sources';
  const texts = readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')] as const);
  it('does not say who supplied the scan', () => {
    expect(plainSourceText('Internet Archive scan, identifier x (https://archive.org/details/x), supplied as a PDF by the repository owner (batch 9, 2026-12-08); the PDF is not redistributed here'))
      .toBe('Internet Archive scan, identifier x (https://archive.org/details/x), read from a PDF copy; the PDF is not redistributed here');
    expect(plainSourceText('read from the owner-supplied PDF; OCR corrected')).toBe('read from the PDF; OCR corrected');
    expect(texts.filter(([, t]) => /repository\s+owner/.test(t)).length).toBeGreaterThan(50);
    for (const [f, t] of texts) expect(plainSourceText(t), f).not.toMatch(/repository\s+owner|owner-supplied|owner's\s+(?:decision|file)/);
  });
  it('leaves every other word, and every line of the pattern itself, as it is', () => {
    for (const [f, t] of texts) {
      const a = t.split('\n'), b = plainSourceText(t).split('\n');
      const body = t.slice(t.indexOf('\n---') + 1);
      if (!/owner/.test(body)) expect(plainSourceText(t).endsWith(body), f).toBe(true);
      const kept = a.filter((l) => !/owner/.test(l));
      expect(kept.every((l) => b.includes(l)), f).toBe(true);
    }
  });
});

describe('Pattern details and yarn words (wording sweep 2026-12-11)', () => {
  it('no built-in\'s header details show an internal word', () => {
    for (const t of ALL) {
      const { header } = splitHeader(t);
      const shown = headerDetails(header).map((r) => `${r.label}: ${r.value}`).join('\n');
      expect(shown, readHeaders(t).title).not.toMatch(INTERNAL);
      expect(shown).not.toMatch(/\bCYC\b|\bparams\b|Canonical fixture/);
    }
  });
  it('a yarn estimate says "estimated, not measured", not "nominal estimate"', () => {
    expect(yarnStatusWords('nominal')).toBe('estimated, not measured');
    expect(yarnStatusWords('calibrated')).toBe('measured on your swatch');
  });
});
