// The 3D view after the whole-app pass of 2026-12-10 (docs/app_pass_2026-12-10.md; tracker A1, A2, A4, A6):
// a big piece is held back with its size and "Run anyway"; the worker sends a big piece's frames only
// as fast as the page draws them; a blocked verdict its own readings do not support is shown as
// "can't judge this piece"; rows pieces get row words and are drawn upright; 3D forms get no
// flat-lace words.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Pattern } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { analyzeFlatness } from '@/core/flatness';
import { paramsFor, simConfig } from '@/core/params';
import { blockFlat, blockingConfig, buildNetwork, type FlatBlockSummary } from '@/core/sim';
import { createDriver } from './driver';
import type { SimFrame } from './protocol';
import { BlockVerdict } from './BlockVerdict';
import { ClosedAssembly } from './ClosedAssembly';
import { LargePieceNotice } from './SimView';
import { cameraAt, needsFit } from './Scene3D';
import {
  APPROX_FAST, BLOCKED_SHAPE_NOTE, CANT_JUDGE, checkAgrees, checkName, explainDisagreement, largePieceText, modeText, pieceKind, pinsSentence, SENSITIVITY_NOTE, STANDING_NOTE,
  shapeMeasures, shapeRowLabel, SIM_AUTO_MAX_NODES, sizeWords, verdictReliability,
} from './explain';
import { chartStepLabel } from '@/features/chart/stepLabel';
import { rotationToY, uprightRows } from './topology';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const corpus = (n: string) => compilePattern(readFileSync(`${root}data/corpus/${n}.cro`, 'utf8')).pattern!;
const fixture = (n: string) => JSON.parse(readFileSync(`${root}spec/fixtures/${n}.graph.json`, 'utf8')) as Pattern;
const t2 = blockingConfig(simConfig).t2;

describe('A1: a big piece is not started on its own', () => {
  it('the threshold lies between the largest corpus piece and the default throw', () => {
    expect(corpus('vintage-hnm-1915-pinwheel-centrepiece-8').graph.nodes.length).toBeLessThan(SIM_AUTO_MAX_NODES);
    expect(49_349).toBeGreaterThan(SIM_AUTO_MAX_NODES);
  });
  it('the notice gives the size, says what would be slow and offers Run anyway', () => {
    const html = renderToStaticMarkup(<LargePieceNotice stitches={49349} blocked onRun={() => {}} />);
    expect(html).toContain('This piece has 49,349 stitches; the blocked simulation would take a long time');
    expect(html).toContain('>Run anyway</button>');
    expect(largePieceText(12000, false)).toMatch(/^This piece has 12,000 stitches; the 3D simulation/);
  });
  it('with backpressure the driver sends one in-between frame until the page acknowledges it', async () => {
    const pat = fixture('sc_cone');
    const run = (ackEach: boolean) => new Promise<SimFrame[]>((resolve) => {
      const frames: SimFrame[] = [];
      const driver = createDriver({
        budget: 2, backpressure: true,
        schedule: (fn) => setTimeout(fn, 0),
        emit: (f) => {
          frames.push(f);
          if (f.step.done) resolve(frames);
          else if (ackEach) setTimeout(() => driver.handle({ type: 'ack', job: 1 }), 0);
        },
        error: (_j, m) => { throw new Error(m); },
      });
      driver.handle({ type: 'init', job: 1, graph: pat.graph, params: paramsFor(pat), config: simConfig, uptoRound: 7, blocked: false });
    });
    const held = await run(false);
    expect(held.filter((f) => !f.step.done).length).toBe(1);
    expect(held[held.length - 1].step.done).toBe(true);
    const acked = await run(true);
    expect(acked.filter((f) => !f.step.done).length).toBeGreaterThan(1);
    // the finished state is the same either way (display only)
    expect(Array.from(acked[acked.length - 1].positions)).toEqual(Array.from(held[held.length - 1].positions));
  }, 120_000);
});

/** The summary fields the reliability rule reads, from a solver result. */
const summary = (b: ReturnType<typeof blockFlat>): Pick<FlatBlockSummary, 'verdict' | 's' | 'shownS' | 'natural' | 'naturalBound' | 'notJudged' | 'rounds' | 'disagrees' | 'convergence'> =>
  ({ verdict: b.verdict, s: b.s, shownS: b.shownS, natural: b.natural, naturalBound: b.naturalBound, notJudged: b.notJudged, rounds: b.rounds, disagrees: b.disagrees, convergence: b.convergence });

describe('A2: a blocked verdict its own readings do not support', () => {
  const judged = [{ round: 0, course: 0.01, wale: 0, judged: true }] as FlatBlockSummary['rounds'];
  const base = { verdict: 'blocks flat' as const, s: 0.92, shownS: 0.92, natural: 0.92, naturalBound: null, notJudged: [], rounds: judged };
  it('none of the rules: the verdict stands', () => {
    expect(verdictReliability(base)).toBeNull();
    expect(verdictReliability({ ...base, verdict: 'will not block flat', s: null, shownS: 1.35, natural: 1.0 })).toBeNull();   // 35 % > t2
  });
  it('floor: blocks at the smallest size tried, taut there', () => {
    expect(verdictReliability({ ...base, naturalBound: 'min' })?.why).toBe('floor');
    expect(verdictReliability({ ...base, verdict: 'firm pinning', naturalBound: 'min' })?.why).toBe('floor');
    // pulled out beyond the floor: not the shown state at the floor
    expect(verdictReliability({ ...base, naturalBound: 'min', s: 0.95 })).toBeNull();
    // "will not" at the floor: the stretch is a lower bound, which supports it
    expect(verdictReliability({ ...base, verdict: 'will not block flat', naturalBound: 'min' })).toBeNull();
  });
  it('ceiling: still too full at s_max, no more than t2 beyond the natural size', () => {
    const r = verdictReliability({ ...base, verdict: 'will not block flat', s: null, shownS: 1.35, natural: 1.35 / (1 + t2) });
    expect(r?.why).toBe('ceiling');
    expect(verdictReliability({ ...base, verdict: 'will not block flat', s: null, shownS: 1.35, natural: 1.35 / (1 + t2) / 1.001 })).toBeNull();
  });
  it('unjudged: blocks, with every round not judged or only partly', () => {
    const rounds = [{ round: 0, course: null, wale: null, judged: false }, { round: 1, course: 0, wale: 0, judged: true }] as FlatBlockSummary['rounds'];
    expect(verdictReliability({ ...base, rounds, notJudged: [{ round: 0, why: 'ring' }, { round: 1, why: 'taut chains' }] })?.why).toBe('unjudged');
    expect(verdictReliability({ ...base, rounds, notJudged: [{ round: 0, why: 'ring' }] })).toBeNull();
  });
  it('the Riego vine leaf: "blocks flat" at the floor (55 %) with no round fully judged — can’t judge', () => {
    const p = corpus('vintage-riego-vine-leaf-3');
    const b = blockFlat(buildNetwork(p, paramsFor(p), simConfig));
    // the solver's verdict is unchanged (lab parity): blocks flat, at the floor of the range
    expect(b.verdict).toBe('blocks flat');
    expect(b.naturalBound).toBe('min');
    expect(b.s).toBeCloseTo(0.5523, 3);
    const f = summary(b);
    expect(verdictReliability(f)?.why).toBe('floor');
    // and independently of the floor, no round is fully judged
    expect(verdictReliability({ ...f, naturalBound: null })?.why).toBe('unjudged');
    const html = renderToStaticMarkup(<BlockVerdict flat={f} />);
    expect(html).toContain(CANT_JUDGE);
    expect(html).toContain('data-unreliable="floor"');
    expect(html).not.toContain('should block flat');
  }, 60_000);
  it('an ordinary doily keeps its verdict', () => {
    const p = fixture('simple_doily');
    const f = summary(blockFlat(buildNetwork(p, paramsFor(p), simConfig)));
    expect(verdictReliability(f)).toBeNull();
    expect(renderToStaticMarkup(<BlockVerdict flat={f} />)).toContain('should block flat');
  }, 60_000);
});

const rowsText = 'title: rows\nnotation: 2\n\nRow 1: ch 5, sc in 2nd ch from hook, sc in each ch across, turn. (4)\nRows 2-10: ch 1, sc in each st across, turn. (4)\n';

describe('A4: pieces in rows get row words and are drawn upright', () => {
  const p = compilePattern(rowsText).pattern!;
  const k = pieceKind(p.graph, analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }), 'worsted-4_5.0mm');
  it('row words: pins round the edge, row by row, no points and valleys', () => {
    expect(k).toMatchObject({ rows: true, border: false, closed: false });
    expect(pinsSentence({ pins: new Array(8).fill({ node: 0, x: 0, y: 0 }), repeats: 3, valleys: true, symmetric: false }, k)).toBe('8 pins round the edge.');
    expect(modeText('blocked', k)).toMatch(/pinned flat round its edge/);
    expect(modeText('free', k)).toMatch(/grown row by row/);
    expect(modeText('free', k)).not.toMatch(/lace/);
    // the thread note only for thread: a worsted piece with chain spaces (a moss throw) is not told about thread
    expect(pieceKind(p.graph, null, 'thread-10_1.5mm').thread).toBe(true);
    expect(pieceKind(p.graph, null, 'worsted-4_5.0mm').thread).toBe(false);
    expect(modeText('free', { rows: false, border: false, closed: false, lace: true, thread: true })).toMatch(/thread has almost no stiffness/);
    expect(modeText('free', { rows: false, border: false, closed: false, lace: true, thread: false })).not.toMatch(/thread/);
    // a round piece keeps its points and valleys
    const round = { rows: false, border: false, closed: false, lace: true };
    expect(pinsSentence({ pins: new Array(12).fill({ node: 0, x: 0, y: 0 }), repeats: 6, valleys: true, symmetric: true }, round)).toBe('12 pins at the 6 points and the valleys between them, placed symmetrically.');
  });
  it('upright: whatever way the layout lies, rows run across and Row 1 is at the bottom', () => {
    const R = rotationToY([0, 0, 1]);
    const rounds = p.graph.rounds;
    for (const ang of [0, 0.7, Math.PI / 2, 2.5, Math.PI, -1.2]) {
      // a 4 × 10 swatch laid out with its rows along the direction ang, growing at ang + 90°
      const pos = new Float64Array(3 * p.graph.nodes.length).fill(NaN);
      rounds.forEach((r, ri) => {
        for (let i = r.first; i <= r.last; i++) {
          const along = ri % 2 === 0 ? i - r.first : r.last - i;   // turned rows run back
          const x = along * 6, y = ri * 5;
          pos[3 * i] = x * Math.cos(ang) - y * Math.sin(ang); pos[3 * i + 1] = x * Math.sin(ang) + y * Math.cos(ang); pos[3 * i + 2] = 0;
        }
      });
      const U = uprightRows(rounds, pos, R)!;
      const screen = (i: number) => [U[0] * pos[3 * i] + U[1] * pos[3 * i + 1] + U[2] * pos[3 * i + 2], U[6] * pos[3 * i] + U[7] * pos[3 * i + 1] + U[8] * pos[3 * i + 2]];
      const r0 = rounds[0], rl = rounds[rounds.length - 1];
      const [ax, az] = screen(r0.first), [bx, bz] = screen(r0.last);
      expect(Math.abs(az - bz), `row 1 level at ${ang}`).toBeLessThan(1e-9);
      expect(Math.abs(ax - bx)).toBeGreaterThan(10);
      // later rows further up the screen (−Z is up, seen from the camera above)
      expect(screen(rl.first)[1]).toBeLessThan(az - 10);
      // still a rotation (no mirror): determinant +1
      const det = U[0] * (U[4] * U[8] - U[5] * U[7]) - U[1] * (U[3] * U[8] - U[5] * U[6]) + U[2] * (U[3] * U[7] - U[4] * U[6]);
      expect(det).toBeCloseTo(1, 9);
    }
  });
  it('the camera stands where it did unless a view asks for another side', () => {
    const c = [3, -20, 7] as const, el = 0.31;
    expect(cameraAt(c, 400, el)).toEqual([3, -20 + 400 * Math.sin(el), 7 + 400 * Math.cos(el)]);
    // a quarter turn: from the right (+x), as far away and as high
    const q = cameraAt(c, 400, el, Math.PI / 2);
    expect(q[0]).toBeCloseTo(3 + 400 * Math.cos(el), 9); expect(q[1]).toBe(-20 + 400 * Math.sin(el)); expect(q[2]).toBeCloseTo(7, 9);
  });
  it('the camera fit made before the orbit controls mount is made again once they do', () => {
    // the one fit of a piece solved at once came before the controls, which then aimed the camera at
    // the origin: the swatch was drawn off-centre and turned
    const early = { key: 'k', r: 30, controls: false };
    expect(needsFit(early, 'k', 30, true, true, false)).toBe('new');
    expect(needsFit({ ...early, controls: true }, 'k', 30, true, true, false)).toBe('none');
    // unchanged otherwise: a new key fits, a big growth fits unless the viewer moved the camera
    expect(needsFit(null, 'k', 30, false, true, false)).toBe('new');
    expect(needsFit({ ...early, controls: true }, 'k2', 30, true, true, true)).toBe('new');
    expect(needsFit({ ...early, controls: true }, 'k', 40, true, true, false)).toBe('grew');
    expect(needsFit({ ...early, controls: true }, 'k', 40, true, true, true)).toBe('none');
    expect(needsFit({ ...early, controls: true }, 'k', 40, true, false, false)).toBe('none');
  });
});

describe('A6: a 3D form made of pieces gets no flat-lace words', () => {
  it('an amigurumi body with a skirt: closed, no lace note in Free, no "lie flat" in the assembly card', () => {
    const text = 'title: ball with a skirt\nnotation: 2\n\npiece Body:\nRnd 1: mr, 6 sc in ring. (6)\nRnd 2: 2 sc in each st around. (12)\nRnd 3: (sc in next st, 2 sc in next st) x6. (18)\nRnd 4: sc in each st around. (18)\nRnd 5: (sc in next st, sc2tog) x6. (12)\nRnd 6: sc2tog x6. (6)\n';
    const p = compilePattern(text).pattern!;
    const k = pieceKind(p.graph, analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }), 'worsted-4_5.0mm');
    expect(k.closed).toBe(true);
    expect(modeText('free', k)).not.toMatch(/lace|thread/);
    expect(modeText('free', k)).toMatch(/empty bag/);
    const proj = {
      pieces: [{ piece: 0, name: 'Body', role: 'piece', metric: { class: 'cup' } }, { piece: 1, name: 'Skirt', role: 'piece', metric: { class: 'ruffle' } }],
      joins: [{ verdict: 'puckers', message: 'Join Body – Skirt: puckers along the join' }],
    } as unknown as Parameters<typeof ClosedAssembly>[0]['proj'];
    const html = renderToStaticMarkup(<ClosedAssembly proj={proj} focusJoin={null} setFocusJoin={() => {}} />);
    expect(html).toContain('2 pieces · 1 join');
    expect(html).toContain('Join Body – Skirt');
    expect(html).not.toMatch(/lie flat|lies flat|puckers|joins flat/);
  });
});

describe('S5/S6: the Shape card in plain words, numbers kept in the tooltip', () => {
  it('depth and edge wave as percentages; A and W in the title', () => {
    const m = shapeMeasures({ A: 0.13, W: 0.52 });
    expect(m.text).toBe('depth 13 % · edge wave 52 % of its size');
    expect(m.text).not.toMatch(/\bA\b|\bW\b/);
    expect(m.title).toContain('A (depth) 0.13');
    expect(m.title).toContain('W (edge wave) 0.52');
    const z = sizeWords({ Rg: 28, outer_radius: 31 });
    expect(z.text).toBe('about 6.2 cm across (simulated)');
    expect(z.text).not.toMatch(/Rg|radius/);
    expect(z.title).toBe('Rg (radius of gyration) 2.8 cm · edge radius 3.1 cm');
  });
  it('no "count rule", no "fast solve", and a row label that matches its value in each mode', () => {
    expect(checkName('circle')).toBe('Stitch count');
    expect(checkName('polygon')).toBe('Stitch count (corners)');
    expect(checkAgrees('circle', false)).toBe('The stitch-count check points the same way.');
    for (const s of ['flat', 'cup', 'ruffle'] as const) for (const a of ['flat', 'cup', 'ruffle', 'n/a'] as const) {
      expect(explainDisagreement(s, a) ?? '').not.toMatch(/count rule|\bA and W\b/i);
    }
    expect(SENSITIVITY_NOTE).not.toMatch(/count rule/i);
    expect(APPROX_FAST).not.toMatch(/fast solve/);
    expect(shapeRowLabel('blocked')).toBe('Unpinned shape');
    expect(BLOCKED_SHAPE_NOTE).toMatch(/Free or On a table/);
    expect(shapeRowLabel('free')).not.toMatch(/tendency/);
  });
  it("C5: a blanket's 3D slider counts body rows and border rounds apart, as the chart does", () => {
    const rounds = [...Array.from({ length: 250 }, (_, i) => ({ kind: 'row' as const, label: `Row ${i + 1}` })), ...[1, 2, 3, 4].map((i) => ({ kind: 'round' as const, label: `Rnd ${i}` }))];
    expect(chartStepLabel(rounds, 253)).toBe('Border round 4 of 4');
    expect(chartStepLabel(rounds, 3)).toBe('Row 4 of 250');
  });
});

describe('a hollow piece on a table (decision 128): its free shape, and said to be so', () => {
  const k = { rows: false, border: false, closed: true, lace: false };
  it('the label is the approved sentence', () => {
    expect(STANDING_NOTE).toBe("Free shape, set on a table. The app doesn't know yet how much it would slump.");
  });
  it('its words name the free shape and claim no resting on the table; other pieces keep theirs', () => {
    expect(modeText('table', k, true)).toMatch(/shape it has in Free .* solved empty and with no weight on it/);
    expect(modeText('table', k, true)).not.toMatch(/laid out flat|let go/);
    expect(modeText('table', k)).toBe('On a table: laid out flat and let go under a light weight — loose loops relax, cups and ruffles lift.');
    expect(modeText('free', k, true)).toBe(modeText('free', k));
    expect(shapeRowLabel('table', true)).toBe('Free shape');
    expect(shapeRowLabel('table')).toBe('On a table');
    expect(shapeRowLabel('free', true)).toBe('Free, in space');
  });
});
