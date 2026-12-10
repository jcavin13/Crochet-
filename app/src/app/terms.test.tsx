// The terms rule (A3): a pattern's text is shown as written, in its own terms; everything the app
// writes around it (chart legend, stitch tips, counter steps and counts, designer summaries) follows
// the Settings choice; a check message about the text quotes the text's own terms (the word it
// suggests must be typed into that text); and a screen that shows both, when they differ, says so.
// Walked here for both settings × both pattern dialects.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern, copyIn } from '@/core/notation';
import { layoutChart, legendEntries } from '@/core/chart';
import { paramsFor } from '@/core/params';
import { buildSteps, roundExpectation } from '@/core/counter';
import { describeNode } from '@/core/graph';
import { plainSentence } from '@/core/generate/explain';
import type { Terms } from '@/store';
import { TermsNote, termsNoteText, textTermsOf } from './TermsNote';

// one small doily, written once in US terms and once in UK terms: the same stitches
const US_TEXT = 'title: t\nnotation: 2\n\nRnd 1: ch 6, join to form ring, ch 3 (counts as dc), 15 dc in ring, join. (16)\nRnd 2: ch 1, sc in same st, ch 3, *sc in next st, ch 3* x15, join. (16 sc, 16 ch-3 sps)\n';
const UK_TEXT = 'title: t\nterms: UK\nnotation: 2\n\nRnd 1: ch 6, join to form ring, ch 3 (counts as tr), 15 tr in ring, join. (16)\nRnd 2: ch 1, dc in same st, ch 3, *dc in next st, ch 3* x15, join. (16 dc, 16 ch-3 sps)\n';
const DIALECTS: [Terms, string][] = [['US', US_TEXT], ['UK', UK_TEXT]];
// the word for a US dc, and for a US sc, in each setting
const DC: Record<Terms, string> = { US: 'dc', UK: 'tr' };
const SC: Record<Terms, string> = { US: 'sc', UK: 'dc' };

const compiled = (text: string) => { const r = compilePattern(text); expect(r.pattern, JSON.stringify(r.diagnostics)).toBeDefined(); return r.pattern!; };
const visible = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim();

describe('the terms rule, walked across the surfaces', () => {
  it('both dialects compile to the same stitches', () => {
    const a = compiled(US_TEXT).graph, b = compiled(UK_TEXT).graph;
    expect(b.nodes.map((n) => n.type)).toEqual(a.nodes.map((n) => n.type));
    expect(textTermsOf(US_TEXT)).toBe('US');
    expect(textTermsOf(UK_TEXT)).toBe('UK');
  });

  for (const [written, text] of DIALECTS) {
    for (const setting of ['US', 'UK'] as Terms[]) {
      describe(`a pattern written in ${written} terms, Settings → ${setting}`, () => {
        const p = compiled(text);
        const dcNode = p.graph.nodes.findIndex((n) => n.type === 'dc');

        it('chart legend and stitch tip use the setting', () => {
          const L = layoutChart(p.graph, paramsFor(p));
          const abbrs = legendEntries(L, setting).map((e) => e.abbr);
          expect(abbrs).toContain(DC[setting]);
          expect(abbrs).toContain(SC[setting]);
          if (setting === 'UK') expect(abbrs).not.toContain('sc');
          expect(describeNode(p.graph, dcNode, { terms: setting })).toMatch(new RegExp(`^${DC[setting]}\\b`));
        });

        it('counter steps, round lines and counts use the setting', () => {
          for (const granularity of ['stitch', 'group', 'round'] as const) {
            const list = buildSteps(p, { granularity, terms: setting });
            const all = list.steps.map((s) => s.text).join(' | ');
            expect(all).toContain(`counts as ${DC[setting]}`);
            if (setting === 'UK') expect(all).not.toMatch(/\bsc\b/);
            else expect(all).not.toMatch(/\btr\b/);
          }
          expect(roundExpectation(p.graph, 1, setting).text).toContain(`16 ${SC[setting]}`);
        });

        it('designer summaries use the setting', () => {
          const s = plainSentence('centre', { per: 12, st: 'dc', ring: 'magic' }, 1);
          expect(s).toMatch(/\bdc\b/); // written in US terms in the app
          expect(copyIn(s, setting)).toMatch(new RegExp(`\\b${DC[setting]}\\b`));
        });

        it('a check message about the text quotes the text in its own terms', () => {
          // the stitch names a check suggests are the words to type into this text, so they are in
          // the text's own dialect whatever the setting
          const bad = text.replace(/counts as (dc|tr)\)/, 'counts as zz)');
          const diags = compilePattern(bad).diagnostics.map((d) => d.message).join(' ');
          expect(diags).toContain(written === 'US' ? 'sc, hdc, dc, tr, dtr' : 'dc, htr, tr, dtr, trtr');
        });

        it('a screen showing both says which terms each uses, only when they differ', () => {
          const note = termsNoteText(written, setting);
          if (written === setting) expect(note).toBeUndefined();
          else expect(note).toBe(`The pattern is written in ${written} terms; the app’s own notes and summaries use ${setting} terms (Settings).`);
          const ed = termsNoteText(written, setting, { editor: true });
          if (written !== setting) expect(ed).toContain(`the checks quote it in those terms. The chart, the counter and the designers use ${setting} terms`);
          // the component renders that line (server render: the setting's initial value, US)
          const html = visible(renderToStaticMarkup(<TermsNote text={text} />));
          expect(html).toBe(written === 'US' ? '' : termsNoteText(written, 'US'));
        });
      });
    }
  }
});

describe('copyIn (app copy in the chosen terms)', () => {
  it('leaves US copy alone', () => {
    expect(copyIn('an sc row, 3-dc clusters', 'US')).toBe('an sc row, 3-dc clusters');
  });
  it('renames in one pass, never chaining sc → dc → tr', () => {
    expect(copyIn('sc, hdc, dc, tr, dtr', 'UK')).toBe('dc, htr, tr, dtr, trtr');
    expect(copyIn('A dc row on an sc heading and a 7-dc scallop', 'UK')).toBe('A tr row on a dc heading and a 7-tr scallop');
    expect(copyIn('sc2tog, fpdc, 3-dc cl, dcs, sl st, sk 2, reverse sc', 'UK')).toBe('dc2tog, fptr, 3-tr cl, trs, ss, miss 2, reverse dc');
    expect(copyIn('single crochet and half double crochet', 'UK')).toBe('double crochet and half treble crochet');
    expect(copyIn('Sc 6.5 × 6.2 mm', 'UK')).toBe('Dc 6.5 × 6.2 mm');
  });
  it('does not touch words that merely contain the letters', () => {
    expect(copyIn('describe the track, discs, scallops, sketch, skip', 'UK')).toBe('describe the track, discs, scallops, sketch, skip');
  });
});
