// Blocked view, round 8b (2026-12-10): side fullness, twin pins as a blocker places them, padding rings.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, WALE } from './network';
import { referenceEmbedding, selectPins, TWIN_MAX_REPEATS } from './embedding';
import { blockFlat, sideRuns } from './blockflat';

const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;

const ROWS = 'params: dk_4.0mm\nnotation: 2\n\nRow 1: ch 8, sc in 2nd ch from hook, sc in each ch across. (7)\nRow 2: ch 1, sc in each st across. (7)\nRow 3: ch 1, sc in each st across. (7)\nRow 4: ch 1, sc in each st across. (7)\n';

describe('a row worked along row ends with more stitches than the side is long is too full along it', () => {
  it('one sc in each sc row end blocks flat; two (side_edge) would ruffle', () => {
    const one = net(`${ROWS}Row 5: ch 1, sc in each row end across, fasten off. (4)\n`);
    expect(sideRuns(one).map((r) => [r.round, r.ids.length, r.anchors.length])).toEqual([[4, 4, 4]]);
    expect(blockFlat(one).verdict).toBe('blocks flat');
    const two = net(readFileSync(`${N8}side_edge.cro`, 'utf8'));
    expect(sideRuns(two).map((r) => [r.round, r.ids.length, r.anchors.length])).toEqual([[4, 8, 4]]);
    const b = blockFlat(two);
    expect(b.verdict).toBe('will not block flat');
    expect(b.reason).toBe('ruffle');
  }, 120_000);
});

const PICOT_SCALLOPS = `params: thread-10_1.5mm
notation: 2

Rnd 1: mr, ch 4 (counts as dc, ch 1), *dc in ring, ch 1* x9, join. (10 dc, 10 ch-1 sps)
Rnd 2: sl st in next ch-1 sp, ch 1, sc in same sp, ch 6, sk next ch-1 sp, *sc in next ch-1 sp, ch 6, sk next ch-1 sp* x4, join. (5 sc, 5 ch-6 sps)
Rnd 3: sl st in next ch-6 sp, ch 1, sc in same sp, ch 10, *sc in next ch-6 sp, ch 10* x4, join. (5 sc, 5 ch-10 sps)
Rnd 4: ch 1, sc in same st, ch 1, (2 sc, ch-5 picot, 2 sc, ch-5 picot, 2 sc, ch-5 picot, 2 sc) in next ch-10 sp, ch 1, *sc in next st, ch 1, (2 sc, ch-5 picot, 2 sc, ch-5 picot, 2 sc, ch-5 picot, 2 sc) in next ch-10 sp, ch 1* x4, join, fasten off. (45 sc, 15 picot, 10 ch-1 sps)
`;

describe('twin points: the other points of a repeat, pinned as a blocker would', () => {
  const pinsOf = (text: string) => { const nt = net(text); return { nt, pins: selectPins(nt, referenceEmbedding(nt)) }; };
  it('each of the three picots of a scallop (5 repeats): 15 pins, not a pentagon of 5', () => {
    const { nt, pins } = pinsOf(PICOT_SCALLOPS);
    expect(pins.repeats).toBe(5);
    expect(pins.nodes.length).toBe(15);
    expect(pins.nodes.every((i) => nt.graph.nodes[i].type === 'picot')).toBe(true);
  });
  it('the two picots of a fan (Rundall fan medallion): both', () => {
    const { nt, pins } = pinsOf(readFileSync(`${CORPUS}vintage-rundall-fan-medallion-4.cro`, 'utf8'));
    expect(pins.repeats).toBe(4);
    expect(pins.nodes.length).toBe(8);
    expect(pins.nodes.every((i) => nt.graph.nodes[i].type === 'picot')).toBe(true);
  });
  it(`an edge of more than ${TWIN_MAX_REPEATS} repeats keeps one pin a repeat`, () => {
    // 32 repeats of two picots each
    const { pins } = pinsOf('params: worsted-4_5.0mm\nnotation: 2\n\nRnd 1: mr, 8 sc in ring, join. (8)\nRnd 2: ch 1, 2 sc in each st around, join. (16)\nRnd 3: ch 1, 2 sc in each st around, join. (32)\nRnd 4: ch 1, *(sc, picot, sc, picot, sc) in next st* x32, join. (96 sc, 64 picots)\n');
    expect(pins.repeats).toBeGreaterThan(TWIN_MAX_REPEATS);
    expect(pins.nodes.length).toBe(pins.repeats);
  });
});

describe('a padding ring: the stitches stand on its bundle', () => {
  it('Rnd 1 of the Clark button: each stitch held its height plus half the bundle out from the centre', () => {
    const p = compilePattern(readFileSync(`${CORPUS}vintage-clark-button-5.cro`, 'utf8')).pattern!;
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const pr = p.graph.spaces.find((s) => s.padding)!;
    const c = nt.spaceParticle.get(pr.id)!;
    const R = p.graph.rounds[0];
    let n = 0;
    for (let q = 0; q < nt.m; q++) {
      if (nt.kind[q] !== WALE || nt.J[q] !== c) continue;
      const i = nt.I[q];
      expect(i).toBeGreaterThanOrEqual(R.first);
      expect(nt.L[q]).toBeGreaterThan(nt.height[i]);
      n++;
    }
    expect(n).toBe(15);
  });
});
