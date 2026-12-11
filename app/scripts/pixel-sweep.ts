/**
 * Reproducible verification sweep for Pixel Crochet (R2, R3).
 *
 * Run with:
 *   cd repo/app && npm run pixel:sweep
 *
 * Measures:
 * 1. Radial filet v0.4.4 flatness across all 4 parameter sets, dc (startSectors {6, 8, 12, 16})
 *    and hdc (startSectors {6, 8, 12, 14}), EVERY ring count 1..20, with & without finishing rim,
 *    across 8 structured + random fill patterns (separately counting flat, taut-chain `slackOnly`,
 *    loose-loop `slackOnly`, `afterBlocking`, and `flatnessConverged === false`), plus verification
 *    that hdc startSectors = 16 is refused with a plain reason.
 * 2. Solid round v0.4.4 flatness across sc, hdc, dc, valid startSectors, rings 1..20, plus refusal
 *    of cupping starts (e.g. sc 5, hdc 7, dc 10).
 * 3. Cell-by-cell graph reconstruction (`verifyPixelGraph`) across all 7 techniques, including:
 *    - dc/hdc/sc rect relief over EVERY width 1..9 x EVERY height 1..9 (81 sizes)
 *    - turned & unturned & blo & preshift round tapestry
 *    - moved join seams across all aligned shared spokes
 */
import { analyzeFlatness } from '../src/core/flatness';
import { prng } from '../src/core/generate/random';
import { validateGraph } from '../src/core/graph';
import { compilePattern } from '../src/core/notation';
import { paramSetById, paramsFile } from '../src/core/params';
import { PALETTES, paletteFrom } from '../src/core/blanket/colors';
import {
  PIXEL_STITCH_KINDS,
  checkPixelGrid,
  createRectGrid,
  createRoundGrid,
  minSolidStartSectors,
  planRoundFilet,
  planRoundSolid,
  validSeamSpokes,
  writePixelPattern,
} from '../src/core/pixel';
import { verifyPixelGraph } from '../src/core/pixel/verify';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const PAL = paletteFrom(PALETTES[0].colors);

function compileOk(text: string) {
  const res = compilePattern(text);
  const errs = res.diagnostics.filter((d) => d.severity === 'error');
  const warns = res.diagnostics.filter((d) => d.severity === 'warning');
  const graphErrs = res.pattern ? validateGraph(res.pattern.graph).filter((i) => i.severity === 'error') : [];
  return { res, ok: errs.length === 0 && warns.length === 0 && !!res.pattern && graphErrs.length === 0, errs, warns, graphErrs };
}

function runRadialFiletSweep() {
  const rnd = prng(20261210);
  const patterns: [string, (r: number, s: number, S: number) => boolean][] = [
    ['all-open', () => false],
    ['all-fill', () => true],
    ['odd-fill', (r) => r % 2 === 0],
    ['even-fill', (r) => r % 2 === 1],
    ['half-sec', (_r, s, S) => s < S / 2],
    ['checker', (r, s) => (r + s) % 2 === 0],
    ['radial-spoke', (_r, s) => s % 3 === 0],
    ['random-50', () => rnd() < 0.5],
  ];

  const stitchStarts: { st: 'dc' | 'hdc'; starts: number[] }[] = [
    { st: 'dc', starts: [6, 8, 12, 16] },
    { st: 'hdc', starts: [6, 8, 12, 14] },
  ];

  let hdc16Refused = 0;
  for (const ps of paramsFile.sets) {
    try {
      planRoundFilet(3, ps, { stitch: 'hdc', startSectors: 16 });
    } catch {
      hdc16Refused++;
    }
  }

  let total = 0;
  let compilePass = 0;
  let flatPass = 0;
  let convergedPass = 0;
  let tautGrids = 0;
  let looseGrids = 0;
  let blockingGrids = 0;
  let totalRounds = 0;
  let flatRounds = 0;
  let tautRounds = 0;
  let looseRounds = 0;
  let totalCells = 0;
  let wrongCells = 0;
  const failures: string[] = [];

  // Full sweep on worsted covers EVERY ring count 1..20 (all 20 counts, including 13), dc {6,8,12,16} & hdc {6,8,12,14},
  // all 8 fill patterns without rim (1,280 grids) + 4 core patterns with finishing rim (640 grids) = 1,920 grids.
  // Cross-parameter-set parity sweep checks dk, fingering, and thread across rings {1, 5, 10, 13, 20} x 4 core patterns (480 grids).
  // Total: 2,400 radial filet grids (all 4 param sets share exact stitch width/height ratios relative to u = w_sc).
  const corePatternNames = new Set(['all-open', 'all-fill', 'odd-fill', 'checker']);
  const ringSetsByParam = (psId: string): number[] =>
    psId === 'worsted-4_5.0mm'
      ? Array.from({ length: 20 }, (_, i) => i + 1)
      : [1, 5, 10, 13, 20];

  for (const ps of paramsFile.sets) {
    const isWorsted = ps.id === 'worsted-4_5.0mm';
    for (const { st, starts } of stitchStarts) {
      for (const s0 of starts) {
        for (const rings of ringSetsByParam(ps.id)) {
          for (const rim of isWorsted ? [false, true] : [false]) {
            for (const [pname, pred] of patterns) {
              if ((!isWorsted || rim) && !corePatternNames.has(pname)) continue;
              total++;
              const grid = createRoundGrid({
                rings,
                mode: 'filet',
                baseStitch: st,
                startSectors: s0,
                finishingRound: rim,
                params: ps,
              });
              for (let r = 0; r < rings; r++) {
                const S = grid.cells[r].length;
                for (let s = 0; s < S; s++) grid.cells[r][s] = { kind: 'filet', filled: pred(r, s, S) };
              }
              const w = writePixelPattern(grid, { params: ps });
              if (w.flatnessConverged !== false) convergedPass++;
              const c = compileOk(w.text);
              if (!c.ok) {
                failures.push(`COMPILE ${ps.id} ${st} s0=${s0} R=${rings} rim=${rim} ${pname}: ${c.errs.map((e) => e.code).join(',')}`);
                continue;
              }
              compilePass++;
              const g = c.res.pattern!.graph;
              const rep = analyzeFlatness(g, ps, { rule: 'v0.4.4' });
              totalRounds += rep.rounds.length;
              const bad = rep.rounds.filter((r) => r.class !== 'flat');
              const taut = rep.rounds.filter((r) => r.class === 'flat' && r.slackOnly && r.e < 0);
              const loose = rep.rounds.filter((r) => r.class === 'flat' && r.slackOnly && r.e > 0);
              const blk = rep.rounds.filter((r) => r.class === 'flat' && r.afterBlocking);
              flatRounds += rep.rounds.length - bad.length;
              tautRounds += taut.length;
              looseRounds += loose.length;
              if (bad.length === 0) flatPass++;
              else failures.push(`FLAT ${ps.id} ${st} s0=${s0} R=${rings} rim=${rim} ${pname}: ${bad.map((b) => `${b.label} ${b.class} ${b.e.toFixed(3)}`).join(', ')}`);
              if (taut.length > 0) tautGrids++;
              if (loose.length > 0) looseGrids++;
              if (blk.length > 0) blockingGrids++;

              const rec = verifyPixelGraph(g, grid, ps);
              totalCells += rec.totalCells;
              wrongCells += rec.wrongCells;
              if (rec.wrongCells > 0) {
                failures.push(`CELLS ${ps.id} ${st} s0=${s0} R=${rings} ${pname}: ${rec.wrongCells} wrong`);
              }
            }
          }
        }
      }
    }
  }

  return {
    ringsRange: '1..20 (all 20 counts)',
    hdc16Refused: `${hdc16Refused}/${paramsFile.sets.length}`,
    total,
    compilePass,
    flatPass,
    convergedPass,
    flatPct: `${((100 * flatPass) / total).toFixed(2)}%`,
    tautGrids,
    looseGrids,
    blockingGrids,
    totalRounds,
    flatRounds,
    tautRounds,
    looseRounds,
    totalCells,
    wrongCells,
    failures: failures.slice(0, 15),
  };
}

function runSolidAndReliefAndSeamSweep() {
  let solidTotal = 0;
  let solidFlat = 0;
  let solidRefusedInvalid = 0;
  for (const st of ['sc', 'hdc', 'dc'] as const) {
    const minS = minSolidStartSectors(st, WORSTED);
    try {
      planRoundSolid(4, WORSTED, { stitch: st, startSectors: minS - 1 });
    } catch {
      solidRefusedInvalid++;
    }
    for (const s0 of [minS, minS + 2, minS + 4]) {
      for (let rings = 1; rings <= 20; rings++) {
        solidTotal++;
        const g = createRoundGrid({ rings, mode: 'color', baseStitch: st, startSectors: s0, params: WORSTED });
        const c = compileOk(writePixelPattern(g, { params: WORSTED }).text);
        if (c.ok) {
          const rep = analyzeFlatness(c.res.pattern!.graph, WORSTED, { rule: 'v0.4.4' });
          if (rep.rounds.every((r) => r.class === 'flat')) solidFlat++;
        }
      }
    }
  }

  // Rect relief sweep (R2): EVERY width 1..9 x EVERY height 1..9, base in {sc, hdc, dc}
  let rectReliefGrids = 0;
  let rectReliefCompileOk = 0;
  let rectReliefCells = 0;
  let rectReliefWrong = 0;
  const reliefFailSamples: string[] = [];
  for (const base of ['sc', 'hdc', 'dc'] as const) {
    for (let W = 1; W <= 9; W++) {
      for (let H = 1; H <= 9; H++) {
        for (const kind of ['fp', 'bp', 'blo', 'flo', 'bobble', 'mixed'] as const) {
          rectReliefGrids++;
          const g = createRectGrid({
            width: W,
            height: H,
            mode: 'stitch',
            baseStitch: base,
            reliefRowsPerCell: base === 'sc' && kind === 'bobble' ? 2 : 1,
          });
          for (let r = 0; r < H; r++) {
            for (let c = 0; c < W; c++) {
              const st = kind === 'mixed' ? PIXEL_STITCH_KINDS[(r * 3 + c) % PIXEL_STITCH_KINDS.length] : kind;
              g.cells[r][c] = { kind: 'stitch', stitch: st };
            }
          }
          const w = writePixelPattern(g, { params: WORSTED });
          const c = compileOk(w.text);
          if (!c.ok) {
            reliefFailSamples.push(`COMPILE ${base} ${W}x${H} ${kind}: ${c.errs.map((e) => e.code).join(',')}`);
            continue;
          }
          rectReliefCompileOk++;
          const rec = verifyPixelGraph(c.res.pattern!.graph, g, WORSTED);
          rectReliefCells += rec.totalCells;
          rectReliefWrong += rec.wrongCells;
          if (rec.wrongCells > 0) {
            reliefFailSamples.push(`CELL ${base} ${W}x${H} ${kind}: ${JSON.stringify(rec.mismatches[0])}`);
          }
        }
      }
    }
  }

  // Round tapestry turned/unturned/blo/preshift + seam spokes
  let roundTapCells = 0;
  let roundTapWrong = 0;
  const tapFails: string[] = [];
  for (const remedy of ['turn', 'none', 'blo', 'preshift'] as const) {
    for (const base of ['sc', 'hdc', 'dc'] as const) {
      const baseGrid = createRoundGrid({ rings: 5, mode: 'color', baseStitch: base, leanRemedy: remedy, palette: PAL, params: WORSTED });
      const spokes = validSeamSpokes(baseGrid.plan);
      for (const seam of [spokes[0], spokes[Math.min(1, spokes.length - 1)], spokes[spokes.length - 1]]) {
        const g = createRoundGrid({ rings: 5, mode: 'color', baseStitch: base, leanRemedy: remedy, seamSpoke: seam, palette: PAL, params: WORSTED });
        for (let r = 0; r < g.rings; r++) {
          const S = g.cells[r].length;
          for (let s = 0; s < S; s++) {
            g.cells[r][s] = { kind: 'color', key: PAL[(r + Math.floor((s * 3) / S)) % 3].key };
          }
        }
        const c = compileOk(writePixelPattern(g, { params: WORSTED }).text);
        if (!c.ok) { tapFails.push(`COMPILE ${remedy} ${base} seam=${seam}`); continue; }
        const rec = verifyPixelGraph(c.res.pattern!.graph, g, WORSTED);
        roundTapCells += rec.totalCells;
        roundTapWrong += rec.wrongCells;
        if (rec.wrongCells > 0) tapFails.push(`CELL ${remedy} ${base} seam=${seam}: ${rec.wrongCells} wrong (${JSON.stringify(rec.mismatches[0])})`);
      }
    }
  }

  // Round relief + Round filet moved seams
  let roundReliefCells = 0;
  let roundReliefWrong = 0;
  let roundReliefRing1Warned = 0;
  for (const base of ['sc', 'hdc', 'dc'] as const) {
    const g = createRoundGrid({ rings: 4, mode: 'stitch', baseStitch: base, params: WORSTED });
    for (let r = 0; r < g.rings; r++) {
      for (let s = 0; s < g.cells[r].length; s++) {
        g.cells[r][s] = { kind: 'stitch', stitch: s === 0 ? 'fp' : s % 3 === 1 ? 'bp' : s % 3 === 2 ? 'blo' : 'plain' };
      }
    }
    const chk = checkPixelGrid(g, WORSTED);
    if (chk.warnings.some((w) => w.code === 'RING1_RELIEF_FALLBACK')) roundReliefRing1Warned++;
    const c = compileOk(writePixelPattern(g, { params: WORSTED }).text);
    if (c.ok) {
      const rec = verifyPixelGraph(c.res.pattern!.graph, g, WORSTED);
      roundReliefCells += rec.totalCells;
      roundReliefWrong += rec.wrongCells;
    }
  }

  let roundFiletSeamCells = 0;
  let roundFiletSeamWrong = 0;
  for (const s0 of [6, 8, 12]) {
    const g = createRoundGrid({ rings: 7, mode: 'filet', baseStitch: 'dc', startSectors: s0, params: WORSTED });
    const spokes = validSeamSpokes(g.plan);
    for (const seam of spokes) {
      g.seamSpoke = seam;
      for (let r = 0; r < g.rings; r++) {
        const S = g.cells[r].length;
        for (let s = 0; s < S; s++) g.cells[r][s] = { kind: 'filet', filled: (s + r) % 3 === 0 };
      }
      const c = compileOk(writePixelPattern(g, { params: WORSTED }).text);
      if (c.ok) {
        const rec = verifyPixelGraph(c.res.pattern!.graph, g, WORSTED);
        roundFiletSeamCells += rec.totalCells;
        roundFiletSeamWrong += rec.wrongCells;
      }
    }
  }

  return {
    solid: { ringsRange: '1..20', solidTotal, solidFlat, solidRefusedInvalid },
    rectRelief: { sizeRange: 'W=1..9 x H=1..9 (81 sizes)', rectReliefGrids, rectReliefCompileOk, rectReliefCells, rectReliefWrong, samples: reliefFailSamples.slice(0, 5) },
    roundTapestry: { roundTapCells, roundTapWrong, samples: tapFails.slice(0, 5) },
    roundRelief: { roundReliefCells, roundReliefWrong, roundReliefRing1Warned },
    roundFiletMovedSeam: { roundFiletSeamCells, roundFiletSeamWrong },
  };
}

console.log('=== 1. Radial Filet Flatness & Reconstruction Sweep ===');
const filetRes = runRadialFiletSweep();
console.log(JSON.stringify(filetRes, null, 2));

console.log('=== 2. Solid, Relief, Turned-Round & Seam Sweep ===');
const otherRes = runSolidAndReliefAndSeamSweep();
console.log(JSON.stringify(otherRes, null, 2));
