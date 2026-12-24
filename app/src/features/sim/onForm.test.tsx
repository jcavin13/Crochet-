// The words and the wiring of the "On a form" view, and the forms as they are drawn.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { outline, parseForms, scaled } from '@/core/form/shape';
import type { Graph } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { paramsFor } from '@/core/params';
import { simConfig } from '@/core/params';
import type { FormFit, FormReport } from '@/core/sim';
import { createDriver } from './driver';
import { modeText, pieceKind } from './explain';
import { turned } from './Forms';
import { FormCard, formColor, formNotes, formOptions, formSize, noFormText, NotOnAForm } from './onForm';
import type { SimFrame } from './protocol';

const fit = (header: string, more: Partial<FormFit> = {}): FormFit => { const named = parseForms(header)![0], size = more.size ?? 1; return { piece: -1, named, size, from: 0.98, to: 1.09, fits: scaled(named, size), pull: 0.02, rounds: Array.from({ length: 10 }, (_, round) => ({ round, at: 4 * round, stretch: 0.02, share: 0.1 })), worst: { stretch: 0.08, node: 3 }, narrow: [], full: [], ...more }; };
const report = (...parts: FormFit[]): FormReport => ({ parts, thread: 0.8, solves: 6, iterations: 500 });
const G = { rounds: Array.from({ length: 10 }, (_, k) => ({ label: `Rnd ${k + 1}` })) } as unknown as Graph;
const TREE = 'cone, 80 mm wide, 125 mm high, 3 mm tip', TEXT = `yarn: thread-10\nhook: 1.5mm\nparams: thread-10_1.5mm\nnotation: 2\nform: cone, 27 mm wide, 24 mm high, 6 mm tip\n\nRnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)\n${[1, 2, 3, 3, 4].map((k, i, a) => (i ? `Rnd ${i + 2}: ch 3 (counts as dc), ch ${k}, sk next ch-${a[i - 1]} sp, *dc in next st, ch ${k}, sk next ch-${a[i - 1]} sp* x11, join.` : 'Rnd 2: ch 3 (counts as dc), ch 1, *dc in next st, ch 1* x11, join.')).join('\n')}\n`;

describe('the On a form view', () => {
  it('says which form, in words a person can measure', () => {
    expect(formSize(report(fit(TREE)))).toBe('It fits a cone 8 cm wide and 12.5 cm high.');
    expect(formSize(report(fit('bell, 50 mm ball, 82 mm wide, 78 mm high', { size: 1.02 })))).toBe('It fits a ball of 5.1 cm in a cone, together 8 cm high and 8.4 cm wide at the foot.');
    expect(formSize(report(fit('jar, 230 mm around, 85 mm high', { tall: 81 })))).toBe('It fits a straight jar 23 cm round and covers 8.1 cm of its height.');
    expect(formSize(report(fit('A: egg, 60 mm wide, 80 mm high, blunt end', { size: 1.02 }), fit('B: egg, 60 mm wide, 80 mm high, pointed end')))).toBe('It fits an egg 6.1 cm across and 8.1 cm long.');
    // an angel's wings lie on the table and are not spoken of
    expect(formSize(report(fit('Body: doll, 24 mm ball, 76 mm wide, 120 mm high'), fit('Wing: flat')))).toBe('It fits a ball of 2.4 cm on a cone, together 12 cm high and 7.6 cm wide at the foot.');
  });
  it('names the rounds that do not fit, and a size other than the pattern says', () => {
    expect(formNotes(report(fit(TREE)), G)).toEqual(['A form 2 % smaller leaves it hanging loose; one more than 9 % larger stretches some round by more than 10 %.']);
    const tight = fit(TREE); tight.narrow = [5]; tight.rounds[5] = { ...tight.rounds[5], stretch: 0.29 }; expect(formNotes(report(tight), G)).toEqual(['Rnd 6 pulls tight (up to 29 %) while the rest is only just taut: too narrow for its place on the form.']);
    expect(formNotes(report(fit(TREE, { full: [6, 7] })), G)).toEqual(['Rnd 7 to Rnd 8 are squeezed: too full for their place on the form.']); expect(formNotes(report(fit(TREE, { size: 0.93 })), G)[0]).toBe('That is 7.0 % smaller than the form the pattern names.');
    expect(formNotes(report(fit(TREE, { flare: 40 })), G)[1]).toMatch(/^The edge past the foot is drawn as it would be pinned out/);
    const card = renderToStaticMarkup(<FormCard report={report(fit(TREE))} graph={G} shown onShown={() => {}} />); expect(card).toContain('Estimated: how your thread stretches is not measured.'); expect(card).toContain('Show the form'); expect(card).toContain('depends on the stiffener');
  });
  it('says why a pattern is not shown on a form, one plain sentence for every reason', () => {
    const all = (['none', 'names', 'rows', 'start', 'round'] as const).map(noFormText); expect(new Set(all).size).toBe(5); for (const t of all) { expect(t).toMatch(/\.$/); expect(t).not.toMatch(/—|undefined|NaN/); }
    // the line it gives as an example is one that is understood
    expect(parseForms(/"form: (.*?)"/.exec(noFormText('none'))![1])).toBeDefined(); expect(renderToStaticMarkup(<NotOnAForm reason="rows" />)).toContain('worked in rows');
  });
  it('the worker solves it from the text alone and sends the report with the finished picture', async () => {
    const p = compilePattern(TEXT).pattern!, params = paramsFor(p), form = formOptions(p, params)!; expect(form.forms[0].kind).toBe('cone'); expect(form.thread).toBeGreaterThan(0.3);
    const last = await new Promise<SimFrame>((resolve, reject) => {
      const d = createDriver({ budget: 50, schedule: (fn) => setTimeout(fn, 0), emit: (f) => { if (f.step.done) resolve(f); }, error: (_j, m) => reject(new Error(m)) });
      d.handle({ type: 'init', job: 1, graph: p.graph, params, config: simConfig, uptoRound: p.graph.rounds.length - 1, blocked: false, start: 'form', form });
    });
    expect(last.form!.parts[0].size).toBeGreaterThan(0.8); expect(last.form!.parts[0].size).toBeLessThan(1.25); expect(last.ball).toBeUndefined(); expect(last.metric).toBeUndefined(); expect(modeText('form', pieceKind(p.graph, null))).toMatch(/^On a form: /);
  });
  it('is offered only where the pattern names a form that its stitches go on, and opens there', () => {
    expect(formOptions(compilePattern(TEXT.replace(/^form:.*\n/m, '')).pattern!, paramsFor(compilePattern(TEXT).pattern!))).toBeNull(); expect(formOptions(compilePattern(TEXT.replace(/^form:.*$/m, 'form: my own words')).pattern!, paramsFor(compilePattern(TEXT).pattern!))).toBeNull();
    for (const f of ['SimView.tsx', 'index.tsx']) { const src = readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8'); expect(src, f).toMatch(/\.\.\.\((fits\?\.ok|status\?\.hasForm) \? \[\{ value: 'form' as const, label: 'On a form'/); }
  });
  it('a form is light under dark or blue thread, blue-grey under light thread', () => {
    const of = (hex: string) => formColor(compilePattern(TEXT.replace('notation: 2', `notation: 2\ncolors: A Test ${hex}`)).pattern!); expect(of('#f6f3ec')).toBe(of('#ecd98a')); expect(of('#3f6a55')).not.toBe(of('#f6f3ec')); expect(of('#a9c3d6')).toBe(of('#3f6a55')); expect(of('#3f6a55; B White #f6f3ec')).toBe(of('#f6f3ec')); expect(of('#3f6a55; B Red #a83232')).toBe(of('#3f6a55'));
  });
});

describe('the form as it is drawn', () => {
  it('its outline turned round, drawn in by the thread, standing where the lace stands', () => {
    const f = parseForms(TREE)![0], I = [1, 0, 0, 0, 1, 0, 0, 0, 1], m = turned(f, (x, y, z) => [x, y, z + 125], I, 0.5), P = m.position, r = (i: number) => Math.hypot(P[3 * i], P[3 * i + 1]), n = P.length / 3; let most = 0; for (let i = 0; i < n; i++) { most = Math.max(most, r(i)); expect(P[3 * i + 2]).toBeGreaterThan(-0.01); expect(P[3 * i + 2]).toBeLessThan(125.01); }
    expect(most).toBeCloseTo(40 - 0.5, 3); expect(m.index.length % 3).toBe(0); expect(Math.max(...m.index)).toBeLessThan(n); expect(outline(f, 90)).toHaveLength(91);
  });
});
