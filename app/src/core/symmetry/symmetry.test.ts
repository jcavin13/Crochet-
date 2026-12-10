import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generateDoily, PRESETS } from '../generate';
import { grammarDoily } from '../generate/testing/fuzz';
import { compilePattern } from '../notation';
import { paramSetById, paramsFile } from '../params';
import { analyzeSymmetry, buildSequences, type SymmetryReport } from './index';

const FIX = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));

function analyze(text: string): { report: SymmetryReport; graph: NonNullable<ReturnType<typeof compilePattern>['pattern']>['graph'] } {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.line}:${d.col} ${d.message}`).join('\n'));
  return { report: analyzeSymmetry(r.pattern.graph), graph: r.pattern.graph };
}
const fixture = (n: string) => readFileSync(`${FIX}${n}.cro`, 'utf8');

/** Whole-piece group of every fixture and corpus pattern (intended symmetry from names / notes). */
const EXPECTED: Record<string, string> = {
  // fixtures
  chain_space_motif: 'D8',
  flat_dc_circle: 'C12', // stacked increases twist: rotation without mirror
  flat_sc_circle: 'C6',
  hyperbolic_plane: 'C3', // x6, x12, x12, x18, x27 → gcd 3
  sc_cone: 'C3',
  sc_sphere: 'C6',
  simple_doily: 'D16',
  // corpus
  'bobble-flower-coaster-6': 'D6',
  'granny-square-motif': 'D4',
  'hexagon-motif-6': 'D6',
  'petal-doily-12': 'C12',
  // "24-fold" names the picot edge; the dc centre below it is 12-fold (pairs of dc in each st)
  'picot-coaster-24': 'C12',
  'popcorn-ridge-mat-8': 'C8',
  'puff-star-coaster-5': 'D5',
  'rep-from-star-rosette-8': 'D8',
  // the 24-repeat border sits on a 12-fold solid centre ("24-fold border")
  'solid-centre-lace-border-24': 'C12',
  'spiderweb-doily-10': 'C10',
  'spiral-sc-mat-fan-edge': 'C6',
  // Rnd 8 puts its first fan in the V's ch-3 sp but the other 19 in the sp after the sc (a
  // transcription slip in the corpus file, reported): 20-fold up to Rnd 7, a defect in Rnd 8
  'sunburst-dtr-doily-20': 'D20',
  'teaching-cup-basket': 'C6',
  'teaching-ruffle-shell-doily': 'C12',
  'uk-terms-wheel-16': 'D16',
  'wheel-mesh-centrepiece-8': 'C8',
  // vintage (public domain, 1847–1915; detected values recorded as they are)
  'vintage-beeton-doyley-rosette-11': 'C11',
  // genuine: the 4-fold centre (Rnds 1–4, 24 → 68 sts) ends in a 34-mesh edge with 17 loops; 17 is odd → C1
  'vintage-beeton-doyley-rosette-4': 'C1',
  // genuine, as the notes say: 6-fold to Rnd 4, then 39 loops round 156 sts (39 = 3 · 13) → C3
  'vintage-beeton-doyley-rosette-6': 'C3',
  'vintage-beeton-doyley-rosette-8': 'C8',
  // genuine: 14 → 21 sts (7-fold), Rnd 3's 9 increases over 21 (editorial spread), a 6-fold body,
  // 16 points in Rnd 10 — 7, 6 and 16 have no common repeat; "16" names the star's points
  'vintage-beeton-doyley-star-16': 'C1',
  'vintage-beeton-doyley-trefoil-3': 'C3',
  'vintage-beeton-doyley-wheel-10': 'D10',
  'vintage-dillmont-coloured-star-6': 'C6',
  'vintage-kerzman-rosette-8': 'C8',
  'vintage-lambert-star-bottom-7': 'C7',
  // printer's error kept (Rnd 2 "Ch 5" where every other space is ch 3, notes item 1) and the
  // printed round starts of Rnds 3 and 5 ("Ch 3, 3 t over first ch": the counting ch 3 stands on the
  // join, beside the space the others fill with 4 t) are reported as defects; even without them the
  // 10/20-fold centre and the 16 points of Rnd 6 on would only share a 2-fold repeat
  'vintage-priscilla-irish-doily-16': 'C1',
  // genuine: 15-fold to Rnd 14 (240 sts), then 48 ch-12 loops (48 = 3 · 16) → C3
  'vintage-priscilla-plate-doily-15': 'C3',
  'vintage-priscilla-star-medallion-8': 'C8',
  // vintage batch 2 (2026-12-04; detected values recorded as they are)
  'vintage-beeton-doyley-fan-rosette-6': 'D6',
  'vintage-beeton-doyley-flower-4': 'D4',
  'vintage-beeton-doyley-petal-5': 'D5',
  // spiral rounds whose loops are anchored on the first dc of each petal: rotation without mirror
  'vintage-beeton-doyley-petal-rosette-6': 'C6',
  'vintage-beeton-doyley-picot-rosette-6': 'D6',
  // 24 dtr with a chain after each, then 24-fold to the end; spiral rounds: no mirror
  'vintage-beeton-doyley-wheel-24': 'C24',
  'vintage-white-cosy-rosette-8': 'C8',
  // vintage batch 3 (2026-12-04; each checked against its printed source)
  // Rnd 5 "1 long into the 1st double crochet" of each 9-st scallop: the loops hang off-centre → no mirror
  'vintage-beeton-antimacassar-circle-8': 'C8',
  'vintage-beeton-doyley-layered-rose-6': 'D6',
  'vintage-beeton-doyley-loop-rose-5': 'D5',
  // genuine, as printed and noted (choice 1): Round 1 "dc, 9 ch × 8, 1 dc, unite" leaves a 9th dc
  // between two loops — reported as "Rnd 1 is 8-fold except near stitch 9: there is 1 extra item";
  // the rest is 8-fold (Rnds 3–7 repeat 8 / 44 times)
  'vintage-beeton-doyley-mesh-wheel-8': 'C1',
  // each petal is worked back along its own chain and anchored at its far end: chiral, no mirror
  'vintage-beeton-doyley-star-petals-8': 'C8',
  // the printed piece is D11: Rnd 6 "join between 3rd and 4th d" is a slip stitch into the gap
  // between the 3rd and 4th of the 6 sc (notation 3.13, notes choice 3), the middle of the six
  'vintage-clark-coaster-doily-11': 'D11',
  // genuine, as printed and noted (choice 2): Rnd 2 opens "Ch. 5 d. c. into same stitch" (a ch-2 V)
  // where the other eleven V's have ch 1 — reported as "Rnd 2 is 12-fold except near stitches 1–2"
  'vintage-white-wheel-12': 'C1',
  // vintage batch 4 (2026-12-04; each checked against its printed source)
  // 7 points, each worked back along its own chain and finished up its other side: chiral, no mirror
  'vintage-beeton-doyley-cone-star-7': 'C7',
  // 12-fold centre (12 tr, 48 dc), then 6 points worked back along their chains: chiral → C6
  'vintage-beeton-doyley-point-star-6': 'C6',
  // genuine, as printed and noted (choices 5, 8, 9): 8-fold leaves to Rnd 9, but Rnd 7 "stops at
  // the point of the last leaf" (its 11 sc down that leaf are not worked: "one repeat lacks 11
  // items"), Rnd 10 closes its last loop with "ch 1, dc" (20 V's: 4-fold with the 8 leaves) and
  // Rnd 11 ends in a slip stitch where its other repeats have sc — near-symmetry C4, strictly C1
  'vintage-kerzman-leaf-rosette-8': 'C1',
  // genuine, as printed and noted (choice 1): Rows 2 and 6 open "Chain 5" (dc + ch 2) where their
  // repeats have ch 3 / ch 1; without them the 12-fold centre and the 20 leaves share a 4-fold repeat
  'vintage-white-fringe-wheel-20': 'C1',
  // genuine, as printed and noted (choices 6, 7): Row 8's opening "ch. 4" leaves a ch-1 space where
  // the others are ch 2, and Row 9's first V "ch. 4 d. c. into same stitch" has ch 1 where the
  // others have ch 2; otherwise 8-fold (two tiers of 8 leaves, 24 little leaves)
  'vintage-white-mat-leaves-8': 'C1',
  // vintage batch 5 (2026-12-05; each checked against its printed source)
  // five points, each a tier of shells on 5-chain loops, the loops all opening to the same side: no mirror
  'vintage-lady-star-5': 'C5',
  // 25 doubles "between two stitches" round a 25-chain ring, then 25-fold to the end
  'vintage-lady-linked-ring-25': 'D25',
  // cross of dtr with 9-chain corner arcs, ridged and mesh rounds with their corners on the diagonals
  'vintage-kerzman-ridged-square-4': 'D4',
  // turned plain-stitch rounds, 3 stitches on the centre stitch of each of the 6 corners
  'vintage-dillmont-hexagon-6': 'D6',
  'vintage-irish-rosette-6': 'D6',
  // eleven points worked back along their own chains: chiral, no mirror
  'vintage-beeton-point-rosette-11': 'C11',
  // worked in rows: rotational symmetry does not apply (ROW_PIECES)
  'vintage-clark-popcorn-belt': 'C1',
  'vintage-kerzman-scallop-edging': 'C1',
  'vintage-kirchmaier-filet-insertion': 'C1',
  'vintage-kerzman-shell-stitch': 'C1',
  'vintage-dillmont-cluster-stitch': 'C1',
  'vintage-beeton-clover-border': 'C1',
  // vintage batch 6 (2026-12-05; each checked against its printed source)
  // genuine, as printed and noted (choices 2, 5, 6): Rnd 2's "Ch. 4" counting chain stands on a tr where
  // the other groups are in the spaces, Rnd 5 opens with 4 sc travelling round the first 7-chain loop
  // and Rnd 6's last sc skips Rnd 5's three travel sc; otherwise 8-fold (8 tr, 8 cluster points, 8 loops)
  'vintage-rundall-point-medallion-8': 'C1',
  // genuine, as printed and noted (choice 2): Rnd 3's counting chain rises from Rnd 2's last sc (Rnd 2 is
  // not joined, N7) where the other fans' first dc are in the loops. Rnd 4's beginning cluster names its
  // 4-chain as a leg (N8): 6 legs like the others, no defect since 2026-12-05.
  'vintage-rundall-fan-medallion-4': 'C1',
  // closed 3-D balls: 10 sc, 20 sc rounds, then "d in every other d" twice (10, 5)
  'vintage-priscilla-tatting-ball': 'C5',
  'vintage-priscilla-tatting-ornament': 'C5',
  // 8-fold head and body; the first "skipping each fourth st" round (16 → 12) leaves 4-fold
  'vintage-priscilla-tatting-butterfly-body': 'C4',
  // batch 7 (padding ring, notation 3.15): 5 bars on a 15-tr ring, as printed and noted (choice 2): the
  // first bar is the round's counting ch 7, standing on the join stitch where the other four stand in
  // gaps three stitches apart, so Rnd 2 is 5-fold but for that bar (1 defect)
  'vintage-clark-button-5': 'C1',
  // batch 7, second round: a five-wedge star (Rnds 2-21) that becomes an even 55-loop net and a
  // 20-point border; C1 because Rnd 2's and Rnd 24's counting chains (ch 1, ch 3) stand in a space
  // after the travel slip stitches, as printed (2 defects)
  'vintage-priscilla-star-mesh-doily-5': 'C1',
  'vintage-priscilla-pair-wheel-6': 'D6',
  'vintage-beeton-doyley-gap-wheel-28': 'C28',
  'vintage-priscilla-gap-shell-rosette-6': 'D6',
  // batch 8: a 6-fold three-layer rose (Rnds 1-7) under a 4-fold round of loops and dots (Rnd 8), so
  // the whole piece keeps only the half turn the two share
  'vintage-riego-medieval-rose-6': 'C2',
  // batch 9 (2026-12-08). Each value is derived from the piece: its rounds, its notes and the printed
  // text. The analysis agrees with every one.
  // An oval worked on both sides of a 95-chain foundation, with three points at each end: the
  // foundation is a line, not a ring, so the half turn takes it end for end; the half turn and the two
  // mirrors (along the foundation and across it) keep every round → D2
  'vintage-corticelli-1919-oval-cover': 'D2',
  // Caulfeild's raised roses: petals (dc, n tr, dc) in loops anchored on the middle of each petal
  // round below; the last round centres its anchors on each petal (rose 6: on its 5th st, and between
  // petals) → mirror symmetric
  'vintage-caulfeild-raised-rose-6': 'D6',
  'vintage-caulfeild-raised-rose-8': 'D8',
  // 12 picot petals per tier, each worked into one chain or stacked on one stitch below → D12
  'vintage-caulfeild-wool-aster-12': 'D12',
  // 9 cluster petals, then the printed round start: Rnd 6 opens with a travelling slip stitch ("sl st
  // in middle of next ch") that Rnd 7's first sc passes over (choice 1: no joins are added) → 2 defects;
  // otherwise 9-fold
  'vintage-coats-1920-medallion-9': 'C1',
  // printed "Ch. 8" in row 3 makes the first bar ch 5 where the other seven are ch 6 (notes choice 1):
  // a mirror through that bar survives, no rotation → D1, 1 defect; otherwise 8-fold mirror symmetric
  'vintage-corticelli-1919-wedge-wheel-8': 'D1',
  // a pinwheel: each wedge gains its 2 sts in the loop on its leading side only → chiral
  'vintage-hnm-1915-pinwheel-centrepiece-8': 'C8',
  // Rnd 2's counting ch 6 rises from the join stitch (a treble) where the other seven fans are in the
  // spaces (notes choice 3; as rundall-point-medallion-8) → 1 defect; otherwise D8
  'vintage-hnm-1916-rose-medallion-8': 'C1',
  // 9 solid blocks between growing loops; every block and loop centred on the one below → D9
  'vintage-mee-doily-block-wheel-9': 'D9',
  // Rnd 6 "6 long stitches into successive loops, beginning on the" dc: each column covers a dc and
  // the five chains on one side of it → chiral from Rnd 6
  'vintage-mee-doily-column-wheel-10': 'C10',
  // Rnd 2 "3 long stitches into the 2d of the 4 chain stitches" (of 4: off centre) → chiral
  'vintage-mee-doily-fan-wheel-8': 'C8',
  // Rnd 4 "dc, 4 chain, miss 2 loops" counted from the first stitch of each 6-st sector (2 tr, 4 ch)
  // sets the 20 loops one stitch off any axis of the 10 tr below → chiral
  'vintage-mee-doily-loop-wheel-10': 'C10',
  // wedges widened by 2 tr at both ends, the gaps' trebles in the 1st and 4th chains → D6
  'vintage-mee-doily-wedge-wheel-6': 'D6',
  // Rnd 7 on (the book's "17th row"): each mesh post stands on the 1st sc of the next wedge, at one
  // edge of the gap → chiral; 10 wedges throughout
  'vintage-orr-1915-star-doily-10': 'C10',
  // printed Rnd 2 (book row 1) opens with "ch 6" where the other five loops are ch 5: a mirror
  // through that loop survives → D1, 1 defect; otherwise six mirror-symmetric tiers (D6)
  'vintage-priscilla-1912-layered-rose-6': 'D1',
  // 16 trebles, 4 sc in each space, then 3 tr over 3 of each 4 sc with 1 passed: a group of 3 is
  // centred on a stitch where the spokes and spaces below are centred on gaps between stitches, half
  // a stitch apart, so no mirror axis is common to both → C16 (each round alone is mirror symmetric)
  'vintage-priscilla-1914-fan-medallion-16': 'C16',
  // one leaf of three divisions (5 + 10, 7 + 7, 10 + 5 trebles about each tip): no rotation. Round 3's
  // "miss 1, plain" runs the same way round both outer divisions, so their posts are not mirror
  // images (1st division: on the 2nd and 4th st after the tip; 3rd: on the 1st and 3rd before it) → C1.
  // No defects: the three divisions are deliberately unequal, and a "3-fold repeat" in which one copy
  // differs by more than half a repeat (22 and 20 extra items) is not a near-symmetry.
  'vintage-riego-vine-leaf-3': 'C1',
};

/** Pieces worked in rows: the analysis reports C1 and says it does not apply. */
const ROW_PIECES = [
  'vintage-clark-popcorn-belt', 'vintage-kerzman-scallop-edging', 'vintage-kirchmaier-filet-insertion',
  'vintage-kerzman-shell-stitch', 'vintage-dillmont-cluster-stitch', 'vintage-beeton-clover-border',
];

/** Files whose name's "-N" is not the order of the whole piece (see EXPECTED). */
const NAME_ORDER_EXCEPTIONS = [
  'picot-coaster-24', 'solid-centre-lace-border-24', 'vintage-beeton-doyley-rosette-4', 'vintage-beeton-doyley-rosette-6',
  'vintage-beeton-doyley-star-16', 'vintage-priscilla-irish-doily-16', 'vintage-priscilla-plate-doily-15',
  'vintage-beeton-doyley-mesh-wheel-8', 'vintage-white-wheel-12',
  'vintage-kerzman-leaf-rosette-8', 'vintage-white-fringe-wheel-20', 'vintage-white-mat-leaves-8',
  'vintage-rundall-point-medallion-8', 'vintage-rundall-fan-medallion-4', 'vintage-clark-button-5',
  'vintage-priscilla-star-mesh-doily-5', 'vintage-riego-medieval-rose-6',
  'vintage-coats-1920-medallion-9', 'vintage-corticelli-1919-wedge-wheel-8', 'vintage-hnm-1916-rose-medallion-8',
  'vintage-priscilla-1912-layered-rose-6', 'vintage-riego-vine-leaf-3',
];
/** Defects the analysis reports in corpus files (faithful copies of the original, see EXPECTED). */
const EXPECTED_DEFECTS: Record<string, number> = {
  'vintage-priscilla-irish-doily-16': 3, 'vintage-beeton-doyley-mesh-wheel-8': 1, 'vintage-white-wheel-12': 1,
  'vintage-kerzman-leaf-rosette-8': 3, 'vintage-white-fringe-wheel-20': 2, 'vintage-white-mat-leaves-8': 2,
  'vintage-rundall-point-medallion-8': 3, 'vintage-rundall-fan-medallion-4': 1, 'vintage-clark-button-5': 1,
  'vintage-priscilla-star-mesh-doily-5': 2,
  'vintage-coats-1920-medallion-9': 2, 'vintage-corticelli-1919-wedge-wheel-8': 1, 'vintage-hnm-1916-rose-medallion-8': 1,
  'vintage-priscilla-1912-layered-rose-6': 1,
};


describe('analyzeSymmetry on fixtures and corpus', () => {
  const files = [
    ...readdirSync(FIX).filter((f) => f.endsWith('.cro')).map((f) => FIX + f),
    ...readdirSync(CORPUS).filter((f) => f.endsWith('.cro')).map((f) => CORPUS + f),
  ];
  it('covers every file', () => {
    const names = files.map((f) => f.replace(/^.*\//, '').replace(/\.cro$/, '')).sort();
    expect(names).toEqual(Object.keys(EXPECTED).sort());
  });
  for (const f of files) {
    const name = f.replace(/^.*\//, '').replace(/\.cro$/, '');
    it(`${name} → ${EXPECTED[name]}`, () => {
      const { report } = analyze(readFileSync(f, 'utf8'));
      if (ROW_PIECES.includes(name)) {
        expect(report.applicable).toBe(false);
        expect(report.group).toBe(EXPECTED[name]);
        expect(report.summary[0]).toMatch(/^Worked in rows/);
        expect(report.defects).toHaveLength(0);
        return;
      }
      expect(report.applicable).toBe(true);
      expect(report.group).toBe(EXPECTED[name]);
      expect(report.summary[0]).toMatch(/^Whole piece/);
      // the name's "-N" is the order of the piece, except where documented above
      const m = /-(\d+)$/.exec(name);
      if (m && !NAME_ORDER_EXCEPTIONS.includes(name)) {
        expect(report.order).toBe(Number(m[1]));
      }
      expect(report.defects.length).toBe(EXPECTED_DEFECTS[name] ?? 0);
    });
  }

  it('documents the deviations: last-round order of the picot coaster; finds the slip the sunburst doily originally had', () => {
    const picot = analyze(readFileSync(`${CORPUS}picot-coaster-24.cro`, 'utf8')).report;
    expect(picot.rounds.at(-1)!.order).toBe(24);
    expect(picot.rounds.at(-1)!.cumulative).toBe(12);
    const border = analyze(readFileSync(`${CORPUS}solid-centre-lace-border-24.cro`, 'utf8')).report;
    expect(border.rounds.slice(6).map((r) => r.order)).toEqual([24, 24, 24, 24]);
    // The corpus file once lacked this skip in Rnd 8's repeat (found by this analysis, since fixed).
    const sunText = readFileSync(`${CORPUS}sunburst-dtr-doily-20.cro`, 'utf8');
    expect(sunText).toContain('*sk next ch-3 sp, (3 dc, picot, 3 dc)');
    const sun = analyze(sunText.replace('*sk next ch-3 sp, (3 dc, picot, 3 dc)', '*(3 dc, picot, 3 dc)')).report;
    expect(sun.rounds.slice(0, 7).every((r) => r.cumulative === 20)).toBe(true);
    expect(sun.defects).toHaveLength(1);
    expect(sun.defects[0].round).toBe(7);
    expect(sun.defects[0].order).toBe(20);
    expect(sun.rounds[7].nearOrder).toBe(20);
  });

  it('reports the printed irregularities of the two vintage wheels as near-symmetry defects', () => {
    const mesh = analyze(readFileSync(`${CORPUS}vintage-beeton-doyley-mesh-wheel-8.cro`, 'utf8')).report;
    expect(mesh.defects.map((d) => d.message)).toEqual(['Rnd 1 is 8-fold except near stitch 9: there is 1 extra item (sc) between two repeats.']);
    expect(mesh.rounds[0].nearOrder).toBe(8);
    expect(mesh.rounds.slice(2).map((r) => r.order)).toEqual([8, 8, 44, 44, 44]);
    const white = analyze(readFileSync(`${CORPUS}vintage-white-wheel-12.cro`, 'utf8')).report;
    expect(white.defects.map((d) => d.message)).toEqual(['Rnd 2 is 12-fold except near stitches 1–2: one repeat has ch 2 where the others have ch 1.']);
    // a last repeat cut short is reported at the order of the rounds round it, with what it lacks
    // (not as a 2-fold round with a 150-item diff)
    const leaf = analyze(readFileSync(`${CORPUS}vintage-kerzman-leaf-rosette-8.cro`, 'utf8')).report;
    expect(leaf.defects.map((d) => d.message)).toEqual([
      'Rnd 7 is 8-fold except near stitches 149–157 and 1: one repeat lacks 11 items (11 sc).',
      'Rnd 10 is 4-fold except near stitch 41: one repeat has ch 1, dc where the others have ch 3.',
      // Rnd 11 has its "1 s.c. in the d.c. last worked" back (L2): 20 more items before the last one
      'Rnd 11 is 4-fold except near stitches 59 and 1: one repeat has sl st where the others have sc.',
    ]);
    const mat = analyze(readFileSync(`${CORPUS}vintage-white-mat-leaves-8.cro`, 'utf8')).report;
    expect(mat.defects.map((d) => d.message)).toEqual([
      'Rnd 8 is 8-fold except near stitches 1–2: one repeat has ch 1 where the others have ch 2.',
      'Rnd 9 is 8-fold except near stitches 1–2: one repeat has ch 1 where the others have ch 2.',
    ]);
    const fringe = analyze(readFileSync(`${CORPUS}vintage-white-fringe-wheel-20.cro`, 'utf8')).report;
    expect(fringe.defects.map((d) => d.message)).toEqual([
      'Rnd 2 is 12-fold except near stitches 1–2: one repeat has ch 2 where the others have ch 3.',
      'Rnd 6 is 4-fold except near stitches 1–2: one repeat has ch 2 where the others have ch 1.',
    ]);
  });

  it('an extra stitch between two repeats is reported once (the round above is not blamed for its shift)', () => {
    const { report } = analyze('title: t\nRnd 1: ch 6, join to form ring, *sc in ring, ch 5* x8, sc in ring, join. (9 sc, 8 ch-5 sps)\nRnd 2: *5 dc in next ch-5 sp, ch 1* x8, join. (40 dc, 8 ch-1 sps)\nRnd 3: *sc in next ch-1 sp, ch 7* x8, join.\n');
    expect(report.defects).toHaveLength(1);
    expect(report.defects[0].round).toBe(0);
    expect(report.defects[0].order).toBe(8);
    expect(report.defects[0].message).toBe('Rnd 1 is 8-fold except near stitch 9: there is 1 extra item (sc) between two repeats.');
  });

  it('a round of chain loops and slip stitches only keeps its slip stitches as anchors', () => {
    // joined between the 3rd and 4th of each 6 sc (notes choice 3): rotation and mirror
    const coaster = analyze(readFileSync(`${CORPUS}vintage-clark-coaster-doily-11.cro`, 'utf8')).report;
    expect(coaster.rounds[5].order).toBe(11);
    expect(coaster.rounds[5].elements).toBe(44);
    expect(coaster.rounds[5].mirror).toBe(true);
    // joined into the 4th sc instead, half a stitch off-centre: rotation survives, the mirror does not
    // (the variants are in the file's notation 2, spec/notation.md 3.3.1: the first repeat starts on
    // the join stitch of Rnd 5)
    const off = readFileSync(`${CORPUS}vintage-clark-coaster-doily-11.cro`, 'utf8').replace(/^Rnd 6:.*$/m,
      'Rnd 6: sk next st of Rnd 4, ch 5, sk next 2 sts, sl st in next st, ch 5, sl st in next st of Rnd 4, sk next 2 sts, *ch 5, sk next 3 sts, sl st in next st, ch 5, sl st in next st of Rnd 4, sk next 2 sts* x9, ch 5, sk next 3 sts, sl st in next st, ch 5, sk next 2 sts, sl st in first st of Rnd 4. (22 ch-5 sps)');
    expect(analyze(off).report.group).toBe('C11');
    // the same round joined into the 3rd and 4th of each 6 alternately is centred too
    const centred = readFileSync(`${CORPUS}vintage-clark-coaster-doily-11.cro`, 'utf8').replace(/^Rnd 6:.*$/m,
      'Rnd 6: sk next st of Rnd 4, ch 5, sk next st, sl st in next st, sl st in next st, ch 5, sl st in next st of Rnd 4, sk next 2 sts, *ch 5, sk next 2 sts, sl st in next st, sl st in next st, ch 5, sl st in next st of Rnd 4, sk next 2 sts* x9, ch 5, sk next 2 sts, sl st in next st, sl st in next st, ch 5, sk next st, sl st in first st of Rnd 4. (22 ch-5 sps)');
    expect(analyze(centred).report.group).toBe('D11');
  });

  it('a stitch between two stitches mirrors about the gap, not about stitch a (notation 3.13)', () => {
    const EARLIER = `${FIX}extra/earlier/`;
    // eight loops slip-stitched into gaps of a dc ring, dc set between the petals: D8
    const flower = analyze(readFileSync(`${EARLIER}gap_flower.cro`, 'utf8'));
    expect(flower.report.group).toBe('D8');
    const legs = buildSequences(flower.graph).rounds[3].elems.filter((e) => e.kind === 'st').map((e) => e.legs[0]);
    expect(legs.every((l) => l.gap === 1)).toBe(true);
    // the same dc worked into the stitch before the gap: a half-stitch shift breaks the mirror
    const into = readFileSync(`${EARLIER}gap_flower.cro`, 'utf8').replace('Rnd 4: sk next 5 sts, dc between next 2 sts, ch 3, *sk next 6 sts, dc between next 2 sts, ch 3* x7', 'Rnd 4: sk next 5 sts, dc in next st, ch 3, *sk next 6 sts, dc in next st, ch 3* x7');
    expect(analyze(into).report.group).toBe('C8');
    // a gap at the join (the last stitch and the first) is one element on, across the round's start
    const ring = analyze('title: t\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 7 dc in ring, join. (8)\nRnd 2: *ch 4, sl st between next 2 sts* x8. (8 ch-4 sps)\n');
    expect(ring.report.group).toBe('D8');
    const last = buildSequences(ring.graph, { slipLoopAnchors: true }).rounds[1].elems.filter((e) => e.kind === 'st').at(-1)!;
    expect(last.legs[0]).toMatchObject({ pos: 7, gap: 1 });
  });

  it('a counting chain on a slip-loop round\'s join stands on the slip stitch the join is worked into (tall star: D6)', () => {
    const { report, graph } = analyze(readFileSync(`${FIX}extra/earlier/tall_star.cro`, 'utf8'));
    expect(report.group).toBe('D6');
    expect(report.defects).toHaveLength(0);
    const rnd3 = buildSequences(graph, { slipLoopAnchors: true }).rounds[2].elems;
    expect(rnd3.filter((e) => e.base === 'trtr').map((e) => e.legs[0].tl)).toEqual(Array(6).fill('slst'));
  });

  it('reports per-round own and cumulative orders (bobble coaster: 12 → 6)', () => {
    const { report } = analyze(readFileSync(`${CORPUS}bobble-flower-coaster-6.cro`, 'utf8'));
    expect(report.rounds.map((r) => r.order)).toEqual([12, 12, 12, 6, 6]);
    expect(report.rounds.map((r) => r.cumulative)).toEqual([12, 12, 12, 6, 6]);
    expect(report.summary).toContain('Rnds 1–3 are 12-fold; Rnd 4 reduces it to 6.');
    expect(report.rounds[0].period).toBe(1);
    expect(report.rounds[3].period).toBe(7);
  });

  it('a round that repeats more often than the round below (petal Rnd 11: 36 on 12)', () => {
    const { report } = analyze(readFileSync(`${CORPUS}petal-doily-12.cro`, 'utf8'));
    expect(report.rounds[10].order).toBe(36);
    expect(report.rounds[10].cumulative).toBe(12);
  });

  it('is cheap: the 15-round centrepiece in well under 100 ms', () => {
    const text = readFileSync(`${CORPUS}wheel-mesh-centrepiece-8.cro`, 'utf8');
    const g = compilePattern(text).pattern!.graph;
    // best of five: the claim is about the algorithm, not one wall-clock sample on a busy runner
    let best = Infinity;
    for (let i = 0; i < 5; i++) { const t0 = performance.now(); analyzeSymmetry(g); best = Math.min(best, performance.now() - t0); }
    console.log(`[symmetry] centrepiece analysis: best ${best.toFixed(1)} ms`);
    expect(best).toBeLessThan(100);
  });

  it('gives a drawing frame: order sector boundaries and 2·order mirror half-axes', () => {
    const { report, graph } = analyze(fixture('simple_doily'));
    const f = report.frame!;
    expect(f.round).toBe(graph.rounds.length - 1);
    expect(f.sectors).toHaveLength(16);
    expect(f.axes).toHaveLength(32);
    expect(f.elementNodes.length % 16).toBe(0);
    const c6 = analyze(fixture('flat_sc_circle')).report.frame!;
    expect(c6.sectors).toHaveLength(6);
    expect(c6.axes).toEqual([]);
  });
});

describe('designer output', () => {
  const params = paramSetById('thread-10_1.5mm') ?? paramsFile.sets[0];
  for (const p of PRESETS) {
    it(`preset ${p.id} is ${p.spec.symmetry}-fold`, () => {
      const g = generateDoily(p.spec, params);
      expect(analyzeSymmetry(g.pattern!.graph).order).toBe(p.spec.symmetry);
    });
  }
  it('seeded random designs are n-fold for their n', () => {
    for (let seed = 1; seed <= 25; seed++) {
      // the first "surprise me" grammar, kept as a test input (generate/testing/fuzz.ts)
      const spec = grammarDoily(seed, {});
      const g = generateDoily(spec, params);
      if (!g.pattern) continue;
      expect(analyzeSymmetry(g.pattern.graph).order, `seed ${seed}`).toBe(spec.symmetry);
    }
  });
});

describe('defects: almost-symmetric rounds', () => {
  it('one chain length changed in one repeat of the last round → localised to that repeat', () => {
    const text = fixture('simple_doily').replace(/Rnd 6:.*$/m,
      'Rnd 6: sl st in next ch-2 sp, ch 1, (sc, picot, sc) in same sp, ch 4, *(sc, picot, sc) in next ch-2 sp, ch 4* x6, (sc, picot, sc) in next ch-2 sp, ch 3, *(sc, picot, sc) in next ch-2 sp, ch 4* x8, join, fasten off.');
    const { report, graph } = analyze(text);
    expect(report.order).toBe(1);
    expect(report.defects).toHaveLength(1);
    const d = report.defects[0];
    expect(d.round).toBe(5);
    expect(d.order).toBe(16);
    expect(d.message).toBe('Rnd 6 is 16-fold except near stitches 16–17: one repeat has ch 3 where the others have ch 4.');
    // exactly the three chains of the short loop
    expect(d.nodes).toHaveLength(3);
    expect(d.nodes.every((n) => graph.nodes[n].type === 'ch')).toBe(true);
    expect(report.rounds[5].nearOrder).toBe(16);
  });

  it('a typo in a middle round is reported once (the next round is not blamed for it)', () => {
    const text = fixture('chain_space_motif')
      .replace(/Rnd 3:.*$/m, 'Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 5, *sc in next ch-3 sp, ch 5* x3, sc in next ch-3 sp, ch 4, *sc in next ch-3 sp, ch 5* x3, join.')
      .replace(/Rnd 4:.*$/m, 'Rnd 4: sl st in next sp, ch 1, (sc, ch 3, sc) in same sp, ch 5, *(sc, ch 3, sc) in next sp, ch 5* x7, join, fasten off.');
    const { report, graph } = analyze(text);
    expect(report.defects.map((d) => d.round)).toEqual([2]);
    const d = report.defects[0];
    expect(d.message).toMatch(/^Rnd 3 is 8-fold except near stitches 5–6: one repeat has ch 4 where the others have ch 5\.$/);
    expect(d.nodes).toHaveLength(4);
    expect(d.nodes.every((n) => graph.nodes[n].type === 'ch' && graph.nodes[n].round === 2)).toBe(true);
  });

  it('a stitch type typo, an extra stitch, a displaced increase', () => {
    const hdc = analyze(fixture('flat_sc_circle').replace(/Rnd 8:.*$/m, 'Rnd 8: *6 sc, inc* x2, 6 sc, 2 hdc in next st, *6 sc, inc* x3.')).report;
    expect(hdc.defects[0].message).toBe('Rnd 8 is 6-fold except near stitches 23–24: one repeat has hdc where the others have sc.');
    const extra = analyze(fixture('flat_sc_circle').replace(/Rnd 8:.*$/m, 'Rnd 8: *6 sc, inc* x2, 5 sc, inc, inc, *6 sc, inc* x3.')).report;
    expect(extra.defects[0].order).toBe(6);
    // (the stray stitch itself: the second stitch of the inc that is not in the other repeats)
    expect(extra.defects[0].message).toMatch(/^Rnd 8 is 6-fold except near stitch 2[3-6]: one repeat has 1 extra item \(sc\)\.$/);
    const moved = analyze(fixture('flat_sc_circle').replace(/Rnd 4:.*$/m, 'Rnd 4: *2 sc, inc* x2, sc, inc, 3 sc, inc, *2 sc, inc* x2.')).report;
    expect(moved.defects).toHaveLength(1);
    expect(moved.defects[0].round).toBe(3);
    expect(moved.defects[0].order).toBe(6);
  });

  it('no defects on a clean pattern, and no defect for a round that is just more finely repeated', () => {
    expect(analyze(fixture('simple_doily')).report.defects).toEqual([]);
    expect(analyze(readFileSync(`${CORPUS}teaching-ruffle-shell-doily.cro`, 'utf8')).report.defects).toEqual([]);
  });
});

describe('spirals and rows', () => {
  it('a spiral sc circle with staggered increases is 6-fold (rounds read as closed rings)', () => {
    const text = 'title: s\nRnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6.\nRnd 3: *sc, inc* x6.\nRnd 4: sc, inc, *2 sc, inc* x5, sc.\nRnd 5: 2 sc, inc, *3 sc, inc* x5, sc.\n';
    const { report } = analyze(text);
    expect(report.order).toBe(6);
    expect(report.rounds.map((r) => r.order)).toEqual([6, 6, 6, 6, 6]);
  });
  it('rows are not applicable', () => {
    const { report } = analyze('title: r\nFoundation: ch 11.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (10)\nRow 2: ch 1, sc in each st across. (10)\n');
    expect(report.applicable).toBe(false);
    expect(report.group).toBe('C1');
  });
});

describe('analyzeSymmetry on multi-piece patterns (projects)', () => {
  const PROJ = `${FIX}extra/projects/`;
  const proj = (n: string) => readFileSync(`${PROJ}${n}.cro`, 'utf8');
  const granny = proj('project_granny_2x2_jayg');
  const hexDef = proj('project_hex_3_jayg').replace(/make Motif[\s\S]*$/, '');
  const group = (text: string) => analyze(text).report;

  it('each definition: the group of the definition worked on its own (joins do not break it)', () => {
    for (const f of readdirSync(PROJ).filter((x) => x.endsWith('.cro'))) {
      const text = readFileSync(PROJ + f, 'utf8');
      const r = group(text);
      expect(r.pieces, f).toBeTruthy();
      // the definition compiled as a single-piece pattern
      for (const e of r.pieces!) {
        const lines = text.split('\n');
        const at = lines.indexOf(`piece ${e.def}:`);
        if (at < 0) continue;
        let end = at + 1;
        while (end < lines.length && !/^(piece |make |assembly:|seam|border)/.test(lines[end])) end++;
        if (lines.slice(at + 1, end).some((l) => /\balong side\b/.test(l))) continue; // explicit joins: not a pattern on its own
        const head = text.split(/^piece /m)[0].replace(/^join:.*$/m, '');
        const body = lines.slice(at + 1, end).filter((l) => !/^shape:\s*(half|quarter)/.test(l)).join('\n');
        const single = analyze(`${head}\n${body}\n`).report;
        expect(e.group, `${f} ${e.def}`).toBe(single.applicable ? single.group : 'rows');
      }
    }
  });
  it('grids, strips and honeycombs built with `assembly:` have the groups of their layouts', () => {
    const cases: [string, string][] = [
      ['grid 2 x 2', 'D4'], ['grid 3 x 3', 'D4'], ['grid 3 x 4', 'D2'], ['grid 4 x 1', 'D2'], ['grid 1 x 1', 'D4'],
    ];
    for (const [g, want] of cases) expect(group(granny.replace('grid 2 x 2', g)).assembly!.group, g).toBe(want);
    expect(group(granny.replace('grid 2 x 2 of Square, joined as you go.', 'grid 3 x 3 of Square; seams sc (C).')).group).toBe('D4');
    expect(group(`${hexDef}assembly: honeycomb 3 x 2 of Hexagon, joined as you go.\n`).group).toBe('D1');
    expect(group(`${hexDef}assembly: honeycomb 1 x 1 of Hexagon, joined as you go.\n`).group).toBe('D6');
    // three hexagons round a point: 3-fold; the different colourway of Motif 2 leaves one mirror
    const tri = group(proj('project_hex_3_jayg')).assembly!;
    expect(tri.group).toBe('D3');
    expect(tri.colorGroup).toBe('D1');
  });
  it('colourways: a checkerboard keeps D4 and repeats diagonally; a stray colourway is reported', () => {
    const corpus = group(readFileSync(`${CORPUS}projects/granny-blanket-3x3-jayg.cro`, 'utf8')).assembly!;
    expect(corpus.colorGroup).toBe('D4');
    expect(corpus.colorPeriods!.every((p) => Math.abs(p.across) === 1 && Math.abs(p.down) === 1)).toBe(true);
    // a 4 x 4 grid of make lines (placed by the planner's `place`), every motif plain but one
    const makes: string[] = [];
    const places: string[] = [];
    for (let i = 0; i < 16; i++) {
      const c = i % 4, r = Math.floor(i / 4);
      makes.push(`make Motif ${i + 1}: Square${i === 9 ? ', colours A=B B=A' : ''}.`);
      places.push(`Motif ${i + 1} at ${c * 80},${r * 80}`);
    }
    const t = `${granny.replace(/assembly:.*$/m, '')}\n${makes.join('\n')}\nassembly: place ${places.join('; ')}.\n`;
    const r = group(t);
    expect(r.assembly!.group).toBe('D4');
    // (Motif 10 sits on the anti-diagonal: that mirror survives)
    expect(r.assembly!.colorGroup).toBe('D1');
    expect(r.defects.map((d) => d.message)).toContain('Motif 10 breaks the colourway pattern (the others repeat regularly).');
  });
  it('a piece that touches a neighbour without being joined to it is a defect', () => {
    const t = granny.replace('assembly: grid 2 x 2 of Square, joined as you go.', [
      'make Motif 1: Square.', 'make Motif 2: Square, joining side 4 to side 2 of Motif 1.',
      'make Motif 3: Square, joining side 1 to side 3 of Motif 2.', 'make Motif 4: Square, joining side 2 to side 4 of Motif 3.',
      'assembly: place Motif 1 at 0,80; Motif 2 at 80,80; Motif 3 at 80,0; Motif 4 at 0,0.',
    ].join('\n'));
    const r = group(t);
    expect(r.defects.map((d) => d.message)).toContain('Motif 4 is not joined on side 1 to Motif 1, though they touch there.');
  });
  it('a single-piece report has no project fields', () => {
    const r = analyze(fixture('simple_doily')).report;
    expect(r.pieces).toBeUndefined();
    expect(r.assembly).toBeUndefined();
  });
});

describe('ovals and near-symmetry limits (2026-12-09)', () => {
  const corpus = (name: string) => compilePattern(readFileSync(`${CORPUS}${name}.cro`, 'utf8')).pattern!.graph;
  it('reads an oval\'s foundation chain as a line: the half turn runs it backwards, both mirrors keep it (D2)', () => {
    const g = corpus('vintage-corticelli-1919-oval-cover');
    const r = analyzeSymmetry(g);
    expect(r.group).toBe('D2');
    expect(r.defects).toEqual([]);
    // the foundation itself: order 2 with mirrors, whatever its 93 chains would give as a ring
    expect(r.rounds[0].label).toBe('Foundation');
    expect([r.rounds[0].order, r.rounds[0].mirror]).toEqual([2, true]);
    expect(r.rounds.every((x) => x.cumulative === 2 && x.cumulativeMirror)).toBe(true);
    // the older reading, as a ring of chains that can only be turned (the oval generator's header)
    const ring = analyzeSymmetry(g, { foundation: 'ring' });
    expect(ring.group).toBe('D1');
    expect(ring.rounds[0].order).toBe(93);
  });
  it('reports a near-symmetry only when at most a quarter of the round differs', () => {
    // kept: Rundall's point medallion Rnd 5, 4 of its 19 items differ (21 %) from a 2-fold repeat
    const kept = analyzeSymmetry(corpus('vintage-rundall-point-medallion-8'));
    const r5 = kept.rounds.find((x) => x.label === 'Rnd 5')!;
    expect(r5.elements).toBe(19);
    expect(r5.nearOrder).toBe(2);
    expect(kept.defects.some((d) => /^Rnd 5 is 2-fold except/.test(d.message))).toBe(true);
    // dropped: Riego's vine leaf, three deliberately unequal divisions — Rnd 2 has 41 of 64 items
    // differing from a 3-fold repeat, Rnd 3 20 of 60 (33 %): no near-symmetry is reported
    const dropped = analyzeSymmetry(corpus('vintage-riego-vine-leaf-3'));
    expect(dropped.rounds.map((x) => [x.elements, x.nearOrder])).toEqual([[6, undefined], [64, undefined], [60, undefined]]);
    expect(dropped.defects).toEqual([]);
  });
});
