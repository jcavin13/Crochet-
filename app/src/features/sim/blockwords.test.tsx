// The words under a blocked verdict (audit P2 2026-12-22, B3, B4, B10): "can't judge" is not followed by
// a verdict or a stretch figure, the stitch-count note reads a project's border, a one-point join says
// its length is not tested.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { analyzeFlatness } from '@/core/flatness';
import { paramsFor } from '@/core/params';
import { blockFlat, buildNetwork, joinReport, simulate, type FlatBlockSummary } from '@/core/sim';
import { BlockExplain, BlockVerdict } from './BlockVerdict';
import { blockedMessage, joinCount, pieceKind, verdictReliability } from './explain';

const ROOT = new URL('../../../../', import.meta.url);
const text = (rel: string) => readFileSync(new URL(rel, ROOT), 'utf8');
const pat = (t: string) => { const c = compilePattern(t); expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]); return c.pattern!; };
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const judged = [{ round: 0, course: 0.13, wale: 0, judged: true }] as FlatBlockSummary['rounds'];
const NOT = 'Not judged: Rnd 1 (worked into a ring, its stitches slide on it).';
const base = {
  verdict: 'blocks flat', reason: '', message: 'Blocks flat.', needed: 0.13, s: 0.9, shownS: 0.9, natural: 0.9, naturalBound: null,
  rounds: judged, notJudged: [], disagrees: [], pins: [{ node: 0, x: 0, y: 0 }], repeats: 0, valleys: false, symmetric: false, convergence: { converged: true },
} as unknown as FlatBlockSummary;
const kind = { rows: false, border: false, closed: false, lace: true };
const card = (f: FlatBlockSummary) => plain(renderToStaticMarkup(<><BlockVerdict flat={f} /><BlockExplain flat={f} kind={kind} /></>));

describe('N54: a strip drawn sewn into a frame', () => {
  it('says that the ends are drawn sewn and that the pattern has no such seam; nothing for another piece', () => {
    expect(card({ ...base, sewnEnds: true })).toContain('Shown with the ends sewn together. The seam is not part of the pattern’s stitches.');
    expect(card(base)).not.toContain('sewn');
  });
});

describe('B4: "can’t judge" is not followed by a verdict', () => {
  const cases: [string, Partial<FlatBlockSummary>][] = [
    ['floor', { naturalBound: 'min', message: `Blocks flat with firm pinning: Rnd 7 stretches 13 %. ${NOT}`, verdict: 'firm pinning' }],
    ['floor', { naturalBound: 'min', message: 'Blocks flat. The stitch-count rule reads Rnd 4 as 57 % over flat (ruffles); the simulation finds room for it in the plane. The two disagree — a swatch would settle it.', disagrees: [{ round: 3, countClass: 'ruffle', e: 0.57 }] }],
    ['ceiling', { verdict: 'will not block flat', s: null, shownS: 1.2, natural: 1.1, needed: 0.09, message: 'Rnd 5 stays 14 % too full even when pinned out 9 % beyond its natural size: it would ruffle.' }],
    ['unjudged', { rounds: [{ round: 0, course: null, wale: null, judged: false }] as FlatBlockSummary['rounds'], message: `Blocks flat. ${NOT}`, notJudged: [{ round: 0, why: 'ring' }] }],
  ];
  it.each(cases)('%s: says what could not be judged, and no verdict or stretch figure', (why, over) => {
    const f = { ...base, ...over };
    expect(verdictReliability(f)?.why).toBe(why);
    const t = card(f);
    expect(t).toContain('can’t judge this piece');
    expect(t).toContain(verdictReliability(f)!.note);
    expect(t).not.toMatch(/Blocks flat|firm pinning:|would ruffle|Needs .* stretch|disagree|simulation finds/);
    if (over.message!.includes(NOT)) expect(t).toContain(NOT);
    if (over.disagrees) expect(t).toContain('The stitch-count rule reads Rnd 4 as 57 % over flat (ruffles).');
    expect(t).toContain('1 pins evenly round the edge.');
  });
  it('a verdict that can be relied on keeps its message, its stretch and the disagreement', () => {
    const t = card({ ...base, message: `Blocks flat. ${NOT}`, disagrees: [{ round: 3, countClass: 'ruffle', e: 0.57 }] });
    expect(t).toContain('should block flat');
    expect(t).toContain('the stitch-count check disagrees');
    expect(t).toContain(`Blocks flat. ${NOT}`);
    expect(t).toContain('Needs 13 % stretch to block (pinned out to 90 % of the chart size, where the pins come taut).');
  });
  it('"not judged" by the solver gives no stretch figure either', () => {
    expect(card({ ...base, verdict: 'not judged', needed: 0, message: 'Not judged: no round of this piece can be judged blocked.' })).not.toMatch(/stretch/);
  });
  it('a real piece at the floor: the Riego vine leaf', () => {
    const p = pat(text('data/corpus/vintage-riego-vine-leaf-3.cro'));
    const b = blockFlat(buildNetwork(p, paramsFor(p)));
    expect(b.message).toMatch(/^Blocks flat/);   // the solver's message is unchanged
    const t = card(b as unknown as FlatBlockSummary);
    expect(t).not.toMatch(/Blocks flat|Needs/);
    expect(t).toMatch(/Not judged: Rnd 1/);
  }, 60_000);
});

describe('B3: the stitch-count note reads a project’s border', () => {
  const g = text('spec/fixtures/extra/projects/project_granny_2x2_border.cro').replace(/ \((112|120)\)/g, '');
  const swap = (s: string, a: string, b: string) => { expect(s).toContain(a); return s.replace(a, b); };
  const one = '*3 sc in corner, sc in each st and sp across to corner* x4', two = '*3 sc in corner, 2 sc in each st and sp across to corner* x4';
  const block = (t: string) => { const p = pat(t); return { p, b: blockFlat(buildNetwork(p, paramsFor(p))) }; };
  it('as written: no note', () => {
    const { b } = block(g);
    expect(b.verdict).toBe('blocks flat');
    expect(b.disagrees).toEqual([]);
    expect(b.message).not.toContain('stitch-count');
  }, 60_000);
  it('2 sc in each stitch: the verdict is unchanged and the wavy sides are named', () => {
    const { p, b } = block(swap(g, one, two));
    expect(b.verdict).toBe('blocks flat');
    const first = p.graph.pieces!.find((x) => x.role === 'border')!.firstRound;
    expect(b.disagrees.map((d) => [d.round, d.countClass])).toEqual([[first, 'ruffle']]);
    expect(b.message).toMatch(/The stitch-count rule reads the border’s Rnd 1 as about [\d to]+ stitches too many along 4 of its 4 sides \(waves\); the simulation finds room for it/);
  }, 60_000);
  it('fuller still, "will not block": never says every round reads flat', () => {
    const { p, b } = block(swap(swap(g, one, two), '*3 sc in corner, sc in each st across to corner* x4', '*3 sc in corner, 2 sc in each st across to corner* x4'));
    expect(b.verdict).toBe('will not block flat');
    expect(analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).border!.runs.every((r) => r.class === 'wavy')).toBe(true);
    expect(b.message).not.toMatch(/reads every judged round as flat/);
    expect(b.disagrees).toEqual([]);
  }, 60_000);
});

describe('B10: a join at one point', () => {
  it('says its length is not tested; the class stays for the lab and the fixtures', () => {
    const p = pat(text('spec/fixtures/extra/projects/project_picot_squares.cro')), params = paramsFor(p);
    const net = buildNetwork(p, params), X = simulate(p, params, { gtolRound: 1e-3, gtolFinal: 1e-4 }).positions;
    const [picot, loops] = net.project!.joins.map((J) => joinReport(net, X, J));
    expect(picot).toMatchObject({ verdict: 'flat', strain: 0, onePoint: true, message: 'Join Motif 1 – Motif 2: held at one point, so its length is not tested' });
    expect(loops.onePoint).toBeUndefined();
  }, 60_000);
  it('the count keeps those joins apart', () => {
    expect(joinCount([{ verdict: 'flat' }, { verdict: 'puckers' }])).toBe('1 of 2 joins flat');
    expect(joinCount([{ verdict: 'flat', onePoint: true }, { verdict: 'flat' }])).toBe('1 of 1 joins flat · 1 join at one point, length not tested');
    expect(joinCount([{ verdict: 'flat', onePoint: true }, { verdict: 'flat', onePoint: true }])).toBe('2 joins at one point, length not tested');
    expect(joinCount([{ verdict: 'gapes', onePoint: true }])).toBe('0 of 1 joins flat');
  });
});

it('blockedMessage leaves a reliable message as the solver wrote it', () => {
  expect(blockedMessage({ ...base, message: 'Blocks flat.' })).toBe('Blocks flat.');
});
