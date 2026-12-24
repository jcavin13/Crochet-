/** Pieces sewn together: places resolved to rounds and stitches, what is checked, and what the rest of the app makes of it. */
import { describe, expect, it } from 'vitest';
import Ajv from 'ajv/dist/2020';
import schema from '@spec/pattern.schema.json';
import { compilePattern } from '../notation';
import { validateGraph } from '../graph/validate';
import { paramsFor, stitchParam } from '../params';
import { estimateYarn } from '../yarn';
import { layoutChart } from '../chart';
import { buildSteps, sewingSteps } from '../counter';
import { graphProblem } from '../../store/validGraph';
import { pieceHeader } from './describe';
import { ringsOf, roundStitches, spotAngle } from './sewing';

const PIECES = `title: T
colors: A Honey #d59a58; K Black #2a2624
notation: 2

piece Body:
Rnd 1 (A): mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
Rnd 4: *2 sc, inc* x6. (24)
Rnds 5-12: sc in each st around. (24)
Rnd 13: *2 sc, dec* x6. (18)
piece Arm:
Rnd 1 (A): mr, 6 sc in ring. (6)
Rnd 2: *sc, inc* x3. (9)
Rnds 3-8: sc in each st around. (9)

make Body: Body.
make Left arm: Arm.
make Right arm: Arm.
`;
const SEWN = 'hold Body: Rnd 1 at the bottom, st 13 of Rnd 8 at the front.\nsew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.\nsew Right arm to Body: over Rnds 9-11, centred on st 19 of Rnd 9.\n';
const say = (text: string) => compilePattern(PIECES + text).diagnostics.map((d) => `${d.code}: ${d.message}`);

describe('graph.sewing', () => {
  const p = compilePattern(`${PIECES}${SEWN}eyes on Body: 6 mm, between Rnds 7 and 8, either side of sts 12-14.\n`);

  it('names global rounds and the stitches of the piece', () => {
    expect(p.diagnostics).toEqual([]);
    const g = p.pattern!.graph, arm = g.pieces![1];
    expect(g.sewing).toEqual({
      hold: { piece: 0, first: 'bottom', turn: { spot: { round: 7, st: 13 }, side: 'front' } },
      parts: [{ piece: 1, to: 0, how: 'open', rounds: [8, 10], at: { round: 8, st: 7 } }, { piece: 2, to: 0, how: 'open', rounds: [8, 10], at: { round: 8, st: 19 } }],
      details: [{ piece: 0, what: 'eyes', kind: 'eye', mm: 6, lines: [[{ round: 6, st: 11.5 }], [{ round: 6, st: 14.5 }]] }],
    });
    // a turn names a round of the piece itself, which starts further on in the graph
    const q = compilePattern(PIECES + SEWN.replace('st 7 of Rnd 9.', 'st 7 of Rnd 9, st 2 of Rnd 5 at the front.')).pattern!.graph.sewing!.parts[0];
    expect(q.turn).toEqual({ spot: { round: arm.firstRound + 4, st: 2 }, side: 'front' });
  });

  it('changes no stitch, and passes the schema, the validator and the check of stored patterns', () => {
    const bare = compilePattern(PIECES).pattern!.graph, { sewing, ...rest } = p.pattern!.graph;
    expect(sewing).toBeDefined();
    expect(rest).toEqual(bare);
    expect(bare).not.toHaveProperty('sewing');
    expect(validateGraph(p.pattern!.graph).filter((d) => d.severity === 'error')).toEqual([]);
    const ok = new Ajv({ strict: false }).compile(schema as object);
    expect(ok(JSON.parse(JSON.stringify(p.pattern))), JSON.stringify(ok.errors)).toBe(true);
    const whole = JSON.parse(JSON.stringify(p.pattern)), g = whole.graph;
    expect(graphProblem(whole)).toBeNull();
    // a broken one is caught by both
    g.sewing.parts[0].at.round = 14;
    expect(validateGraph(g).map((d) => d.message).join()).toContain('is not a round of Body');
    g.sewing.parts[0].to = 9;
    expect(graphProblem(whole)).toBe('sewing: parts');
  });

  it('tells the yarn estimate, the chart and the counter', () => {
    const params = paramsFor(p.pattern), bare = compilePattern(PIECES).pattern!, a = estimateYarn(p.pattern!, params), b = estimateYarn(bare, params), w = stitchParam(params, 'sc').width;
    // whip stitch round two open edges of nine stitches
    expect(1000 * (a.net.meters - b.net.meters)).toBeCloseTo(3 * 18 * w, 6);
    expect(a.seams).toBeCloseTo((3 * 18 * w) / 1000, 9);
    expect(Object.values(a.byColor!).reduce((s, v) => s + v.meters, 0)).toBeCloseTo(a.net.meters, 9);
    expect(layoutChart(p.pattern!.graph, params).project!.problems).toEqual([]);
    expect(layoutChart(bare.graph, params).project!.problems).toHaveLength(2);
    expect(pieceHeader(p.pattern!.graph, 1)).toBe('Left arm (2 of 3) — Arm, sewn to Body');
    expect(buildSteps(p.pattern!).steps).toEqual(buildSteps({ ...bare, notation: p.pattern!.notation }).steps);
    expect(sewingSteps(p.pattern!)).toEqual(['Hold Body: Rnd 1 at the bottom, st 13 of Rnd 8 at the front', 'Sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9', 'Sew Right arm to Body: over Rnds 9-11, centred on st 19 of Rnd 9', 'Eyes on Body: 6 mm, between Rnds 7 and 8, either side of sts 12-14']);
    expect(sewingSteps(bare)).toEqual([]);
  });
});

describe('what is wrong is said', () => {
  const cases: [string, string, RegExp][] = [
    ['a round that is not there', 'sew Left arm to Body: over Rnds 20-22, centred on st 7 of Rnd 21.', /E_SEW_PLACE: sew Left arm to Body: Body has no Rnd 20 \(it has Rnd 1 to Rnd 13\)/],
    ['a stitch that is not there', 'sew Left arm to Body: over Rnds 9-11, centred on st 25 of Rnd 9.', /E_SEW_PLACE: .*Rnd 9 of Body has 24 stitches, so there is no st 25/],
    ['a middle outside the rounds', 'sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 4.', /E_SEW_PLACE: .*the middle, Rnd 4, does not lie in Rnds 9-11/],
    ['a piece that is not there', 'sew Tail to Body: over Rnds 9-11, centred on st 7 of Rnd 9.', /E_UNKNOWN_PIECE: .*no piece named "Tail"/],
    ['a piece sewn twice', 'sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.\nsew Left arm to Right arm: edge to edge.', /E_SEW_PLACE: .*Left arm is already sewn to Body/],
    ['a piece sewn to itself', 'sew Left arm to Left arm: edge to edge.', /E_SEW_PLACE: .*cannot be sewn to itself/],
    ['a ring of pieces', 'sew Left arm to Right arm: edge to edge.\nsew Right arm to Body: edge shut, from st 7 of Rnd 9 to st 11 of Rnd 9.\nsew Body to Left arm: edge to edge.', /E_SEW_PLACE: sew Body to Left arm: Left arm is itself sewn to Body, so neither has a place/],
    ['holding a piece that is sewn on', 'hold Left arm: Rnd 1 at the bottom.\nsew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.', /E_SEW_PLACE: hold Left arm: Left arm is sewn to Body/],
    ['a ring over too many rounds', 'sew Left arm to Body: over Rnds 5-12, centred on st 7 of Rnd 8.', /W_SEW_FIT: Left arm to Body: the open edge is 1\.9 cm across, but Rnds 5-12 are 4\.9 cm\. About 3 rounds would fit/],
    ['a shut edge over too long a line', 'sew Left arm to Body: edge shut, from st 7 of Rnd 9 to st 15 of Rnd 9.', /W_SEW_FIT: Left arm to Body: the edge is 2\.9 cm wide when flat, but the two ends are 4\.\d cm apart/],
    ['edges of other counts', 'sew Left arm to Body: edge to edge.', /W_SEW_FIT: Left arm to Body: the edge has 9 stitches and Rnd 13 has 18/],
    ['two parts in one place', 'sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.\nsew Right arm to Body: over Rnds 8-10, centred on st 9 of Rnd 8.', /W_SEW_OVERLAP: Right arm and Left arm are sewn to the same place on Body/],
    ['a part that is left over', 'sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.', /W_PIECE_UNJOINED: Right arm is not sewn to any other piece: add a line "sew Right arm to …"/],
  ];
  for (const [name, text, want] of cases) it(name, () => { expect(say(text).join('\n')).toMatch(want); });

  it('two arms side by side are no overlap, and a cupped edge may be wider than its line', () => {
    expect(say('sew Left arm to Body: over Rnds 9-11, centred on st 7 of Rnd 9.\nsew Right arm to Body: over Rnds 9-11, centred on st 11 of Rnd 9.')).toEqual([]);
    const line = (cup: string) => say(`sew Left arm to Body: flat, from st 7 of Rnd 9 to st 10 of Rnd 9${cup}.\nsew Right arm to Body: over Rnds 9-11, centred on st 19 of Rnd 9.`).join();
    expect(line('')).toMatch(/W_SEW_FIT/);
    expect(line(', cupped')).toBe('');
  });
});

describe('the rough form of a piece', () => {
  it('lays each round over the one below, a spiral falling back a little', () => {
    const g = compilePattern(PIECES).pattern!.graph, params = paramsFor(undefined), R = ringsOf(g, g.pieces![0], params), n = R[8].count;
    expect(R.map((q) => q.count)).toEqual([6, 12, 18, 24, 24, 24, 24, 24, 24, 24, 24, 24, 18]);
    expect(R[8].r).toBeCloseTo((24 * 6.5) / (2 * Math.PI), 9);
    // plain rounds: one height apart, turned by the climb of one round in a turn
    expect(R[8].z - R[7].z).toBeCloseTo(6.175, 6);
    const back = R[7].turn - R[8].turn;
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan((2 * Math.PI) / n / 4);
    expect(spotAngle(R[8], 13) - spotAngle(R[8], 1)).toBeCloseTo(Math.PI, 9);
    expect(roundStitches(g, 8)).toHaveLength(24);
  });
});
