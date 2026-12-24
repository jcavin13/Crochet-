/**
 * Comprehensive unit & integration tests for `app/src/core/pixel/` (Round 2: A1–A7, B1–B3, C1–C5, D1–D3, E1, E8–E10).
 *
 * Uses the real notation compiler (`compilePattern`), graph validator (`validateGraph`),
 * analytic flatness rule (`analyzeFlatness` v0.4.4), and cell-by-cell graph reconstructor
 * (`verifyPixelGraph`, backed by `layoutChart` for physical round stitch placement).
 * Every test documents the specific bug it catches.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PALETTES, paletteFrom } from '../blanket/colors';
import { analyzeFlatness } from '../flatness';
import { stripSrc, validateGraph } from '../graph';
import { compilePattern } from '../notation';
import { paramSetById, paramsFile, stitchParam } from '../params';
import {
  CARRIED_BAND_GAP_ROWS,
  DEFAULT_CHECK_THRESHOLDS,
  FILET_HDC_MAX_START_SECTORS,
  FILET_HOLD_BEFORE_SPLIT,
  FILET_SPLIT_NEXT_TOL,
  FILET_SPLIT_NEXT_TOL_EARLY,
  FILET_SPLIT_NOW_TOL,
  FILET_SOLVER_OPEN_SWITCH,
  FLOATED_BAND_GAP_ROWS,
  PIXEL_EXAMPLES,
  PIXEL_GENERATOR_VERSION,
  PIXEL_STITCH_KINDS,
  PIXEL_TECHNIQUES,
  RECT_PATTERN_KINDS,
  ROUND_PATTERN_KINDS,
  buildPixelExample,
  buildRowByRowGuide,
  checkPixelGrid,
  createRectGrid,
  createRoundGrid,
  deserializeGrid,
  generatePixelDesign,
  generateRectPixel,
  generateRoundPixel,
  gridMaskSimilarity,
  gridPictureSimilarity,
  isSeparableFiller,
  uniformRingShare,
  GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE,
  imageToRectGrid,
  reliefIncreaseTargets,
  imageToRoundGrid,
  isPlainBullseye,
  minSolidStartSectors,
  pixelChartToSvg,
  planRoundFilet,
  planRoundSolid,
  rectCellAspect,
  rectReliefRowMap,
  resizeRectGrid,
  resizeRoundGrid,
  serializeGrid,
  validSeamSpokes,
  validSymmetryFolds,
  validateRoundPlanOptions,
  writePixelPattern,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from './index';
import { verifyPixelGraph } from './verify';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;
const THREAD = paramSetById('thread-10_1.5mm')!;
const PAL = paletteFrom(PALETTES[0].colors);

/** Compile text and assert 0 errors, 0 warnings, and 0 graph-validation errors. */
function compileClean(text: string, label = 'pattern') {
  const res = compilePattern(text);
  const errs = res.diagnostics.filter((d) => d.severity === 'error');
  const warns = res.diagnostics.filter((d) => d.severity === 'warning');
  expect(errs, `${label} errors:\n${errs.map((e) => e.message).join('\n')}\n---\n${text}`).toEqual([]);
  expect(warns, `${label} warnings:\n${warns.map((w) => w.message).join('\n')}\n---\n${text}`).toEqual([]);
  expect(res.pattern, `${label} compiled pattern`).toBeDefined();
  const issues = validateGraph(res.pattern!.graph).filter((i) => i.severity === 'error');
  expect(issues, `${label} graph validation errors`).toEqual([]);
  return res.pattern!;
}

/** Deterministic 32-bit FNV-1a hex hash for golden generator tests (C2). */
function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('A1: round flatness planner, adaptive radial filet, solid validation & taut-chain counting', () => {
  it('passes v0.4.4 flatness with 0 taut-chain rounds on all reviewer A1 reproductions (catches ring-13/14 dc cupping, hdc ring-3 cupping, and dc-8 alternating cupping)', () => {
    // 1. worsted, dc, 6 starting sectors, 14 rings, odd/even rings filled
    for (const parity of [0, 1]) {
      const g = createRoundGrid({ rings: 14, mode: 'filet', baseStitch: 'dc', startSectors: 6, params: WORSTED });
      for (let r = 0; r < 14; r++) {
        for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'filet', filled: r % 2 === parity };
      }
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `dc-6-14r-p${parity}`);
      const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
      expect(flat.rounds.filter((r) => r.class !== 'flat')).toEqual([]);
      expect(flat.rounds.filter((r) => r.slackOnly)).toEqual([]);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }

    // 2. hdc, 6 starting sectors, 3 rings, all filled
    {
      const g = createRoundGrid({ rings: 3, mode: 'filet', baseStitch: 'hdc', startSectors: 6, params: WORSTED, fill: { kind: 'filet', filled: true } });
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, 'hdc-6-3r-fill');
      const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
      expect(flat.rounds.filter((r) => r.class !== 'flat')).toEqual([]);
      expect(flat.rounds.filter((r) => r.slackOnly)).toEqual([]);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }

    // 3. dc, 8 starting sectors, 5 rings, alternate rings filled
    for (const parity of [0, 1]) {
      const g = createRoundGrid({ rings: 5, mode: 'filet', baseStitch: 'dc', startSectors: 8, params: WORSTED });
      for (let r = 0; r < 5; r++) {
        for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'filet', filled: r % 2 === parity };
      }
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `dc-8-5r-p${parity}`);
      const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
      expect(flat.rounds.filter((r) => r.class !== 'flat')).toEqual([]);
      expect(flat.rounds.filter((r) => r.slackOnly)).toEqual([]);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
  });

  it('refuses invalid solid and filet starting counts with a plain reason instead of cupping Round 1 (catches sc 5-start cupping)', () => {
    expect(minSolidStartSectors('sc', WORSTED)).toBe(6);
    expect(minSolidStartSectors('hdc', WORSTED)).toBe(8);
    expect(minSolidStartSectors('dc', WORSTED)).toBe(11);

    const vBad = validateRoundPlanOptions({ mode: 'color', rings: 4, baseStitch: 'sc', startSectors: 5, params: WORSTED });
    expect(vBad.ok).toBe(false);
    if (!vBad.ok) expect(vBad.reason).toContain('6');
    expect(() => planRoundSolid(4, WORSTED, { stitch: 'sc', startSectors: 5 })).toThrow(/at least 6/i);

    const vBadFilet = validateRoundPlanOptions({ mode: 'filet', rings: 6, baseStitch: 'dc', startSectors: 4, params: WORSTED });
    expect(vBadFilet.ok).toBe(false);
    expect(() => planRoundFilet(6, WORSTED, { stitch: 'dc', startSectors: 4 })).toThrow(/between 6 and 16/i);

    // Valid non-default starts pass flatness on every round
    for (const [st, s0] of [['sc', 6], ['sc', 8], ['hdc', 8], ['dc', 11], ['dc', 12]] as const) {
      const g = createRoundGrid({ rings: 6, mode: 'color', baseStitch: st, startSectors: s0, params: WORSTED });
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `solid-${st}-${s0}`);
      const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
      expect(flat.rounds.every((r) => r.class === 'flat')).toBe(true);
    }
  });

  it('counts REAL taut-chain rounds separately and refuses to show OK when any round is slackOnly (catches R5 synthetic-only taut test)', () => {
    // Real taut-chain round from compiling an unadapted alternating radial filet grid (no synthetic mock!)
    const g = createRoundGrid({ rings: 6, mode: 'filet', baseStitch: 'dc', startSectors: 6, params: WORSTED });
    for (let r = 0; r < 6; r++) {
      for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'filet', filled: r % 2 === 0 };
    }
    const unadapted = writePixelPattern(g, { params: WORSTED, adaptFlatness: false });
    expect(unadapted.flatnessConverged).toBe(false);
    const pat = compileClean(unadapted.text, 'real-taut');
    const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
    const realTaut = flat.rounds.filter((r) => r.class === 'flat' && r.slackOnly && r.e < 0);
    expect(realTaut.length).toBeGreaterThanOrEqual(1);

    const chk = checkPixelGrid(g, WORSTED, { flatness: flat, flatnessConverged: unadapted.flatnessConverged });
    expect(chk.metrics.tautChainRounds).toBeGreaterThanOrEqual(1);
    expect(chk.ok).toBe(false);
    expect(chk.warnings.some((w) => w.code === 'ROUND_TAUT_CHAINS' && w.severity === 'warning')).toBe(true);
    expect(chk.warnings.some((w) => w.code === 'SOLVER_NOT_CONVERGED' && w.severity === 'warning')).toBe(true);
  });

  it('refuses hdc radial filet with startSectors > 14 and reports convergence flag cleanly (catches R3 silent solver failure)', () => {
    expect(FILET_HDC_MAX_START_SECTORS).toBe(14);
    const bad = validateRoundPlanOptions({ mode: 'filet', rings: 3, baseStitch: 'hdc', startSectors: 16, params: WORSTED });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toContain('14');
    expect(() => planRoundFilet(3, WORSTED, { stitch: 'hdc', startSectors: 16 })).toThrow(/14/);

    // hdc 14 and dc 16 both converge cleanly across alternating rings
    for (const [st, s0] of [['hdc', 14], ['dc', 16]] as const) {
      const g = createRoundGrid({ rings: 4, mode: 'filet', baseStitch: st, startSectors: s0, params: WORSTED });
      for (let r = 0; r < 4; r++) {
        for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'filet', filled: r % 2 === 0 };
      }
      const w = writePixelPattern(g, { params: WORSTED });
      expect(w.flatnessConverged, `${st} s0=${s0}`).toBe(true);
      const pat = compileClean(w.text, `r3-${st}-${s0}`);
      const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
      expect(flat.rounds.every((r) => r.class === 'flat' && !r.slackOnly)).toBe(true);
    }
  });

  it('pins FILET_HOLD_BEFORE_SPLIT = 5 and FILET_SOLVER_OPEN_SWITCH = 0.7 against silent mutation (catches R5)', () => {
    expect(FILET_HOLD_BEFORE_SPLIT).toBe(5);
    expect(FILET_SOLVER_OPEN_SWITCH).toBe(0.7);

    // 1. Mutating FILET_HOLD_BEFORE_SPLIT from 5 -> 3 splits dc s0=8 early at Ring 11 (64 instead of 32)
    //    and hdc s0=8 early at Ring 7 (32 instead of 16).
    const pDcDefault = planRoundFilet(12, WORSTED, { stitch: 'dc', startSectors: 8 });
    const pDcMut3 = planRoundFilet(12, WORSTED, { stitch: 'dc', startSectors: 8, maxFilledBeforeSplit: 3 });
    expect(pDcDefault[10].sectors).toBe(32);
    expect(pDcMut3[10].sectors).toBe(64);

    const pHdcDefault = planRoundFilet(8, WORSTED, { stitch: 'hdc', startSectors: 8 });
    const pHdcMut3 = planRoundFilet(8, WORSTED, { stitch: 'hdc', startSectors: 8, maxFilledBeforeSplit: 3 });
    expect(pHdcDefault[6].sectors).toBe(16);
    expect(pHdcMut3[6].sectors).toBe(32);

    // 2. Mutating FILET_SOLVER_OPEN_SWITCH from 0.7 -> 0.3 flips Ring 5 of hdc s0=8 R=5
    //    (14 filled, 2 open; |delta| / (nFilled * w) ≈ 0.43) from adjusting openChains (3 -> 8,
    //    keeping filledInterior = 2) to adjusting filledInterior instead!
    const g = createRoundGrid({ rings: 5, mode: 'filet', baseStitch: 'hdc', startSectors: 8, params: WORSTED });
    for (let r = 0; r < 5; r++) {
      const S = g.cells[r].length;
      const k = Math.round(S * 0.9);
      for (let s = 0; s < S; s++) {
        g.cells[r][s] = { kind: 'filet', filled: r === 4 ? s < k : r % 2 === 0 };
      }
    }
    const w = writePixelPattern(g, { params: WORSTED });
    expect(w.flatnessConverged).toBe(true);
    expect(w.effectivePlan![4].filledInterior).toBe(2);
    expect(w.effectivePlan![4].openChains).toBeGreaterThan(g.plan[4].openChains);
  });

  it('passes v0.4.4 flatness across all 4 parameter sets for dc and hdc up to 14 rings (catches parameter-set scaling drift)', () => {
    for (const ps of paramsFile.sets) {
      for (const st of ['dc', 'hdc'] as const) {
        for (const s0 of [6, 8, 12]) {
          const g = createRoundGrid({ rings: 14, mode: 'filet', baseStitch: st, startSectors: s0, finishingRound: true, params: ps });
          for (let r = 0; r < 14; r++) {
            for (let s = 0; s < g.cells[r].length; s++) g.cells[r][s] = { kind: 'filet', filled: (r + s) % 2 === 0 };
          }
          const pat = compileClean(writePixelPattern(g, { params: ps }).text, `${ps.id}-${st}-${s0}`);
          const flat = analyzeFlatness(pat.graph, ps, { rule: 'v0.4.4' });
          expect(flat.rounds.filter((r) => r.class !== 'flat')).toEqual([]);
          expect(flat.rounds.filter((r) => r.slackOnly)).toEqual([]);
          expect(verifyPixelGraph(pat.graph, g, ps).wrongCells).toBe(0);
        }
      }
    }
  });
});

describe('A2, A3, A6, A7: relief writers preserve cell 0, compile across W=1..8 & alternating ranges, swap blo/flo on WS, and warn on Ring 1', () => {
  it('preserves cell 0 on dc rect relief (5x1 all bp) and dc round relief (catches A2 counting turning chain overwriting cell 0)', () => {
    // Reviewer's exact A2 repro: 5x1 grid of back-post stitches in dc
    const gRect = createRectGrid({ width: 5, height: 1, mode: 'stitch', baseStitch: 'dc', fill: { kind: 'stitch', stitch: 'bp' } });
    const pRect = compileClean(writePixelPattern(gRect, { params: WORSTED }).text, 'A2-rect-5x1-bp');
    expect(verifyPixelGraph(pRect.graph, gRect, WORSTED).wrongCells).toBe(0);

    // Round dc relief with fp/bp/bobble at cell 0 of Rings 2..4
    const gRnd = createRoundGrid({ rings: 4, mode: 'stitch', baseStitch: 'dc', params: WORSTED });
    gRnd.cells[1][0] = { kind: 'stitch', stitch: 'bp' };
    gRnd.cells[2][0] = { kind: 'stitch', stitch: 'fp' };
    gRnd.cells[3][0] = { kind: 'stitch', stitch: 'bobble' };
    const pRnd = compileClean(writePixelPattern(gRnd, { params: WORSTED }).text, 'A2-round-dc');
    expect(verifyPixelGraph(pRnd.graph, gRnd, WORSTED).wrongCells).toBe(0);
  });

  it('compiles 3x7 all-fp hdc (no E_AFTER_FASTEN_OFF) and W=1 relief grids across sc/hdc/dc (catches A3)', () => {
    // Reviewer's exact A3a repro: 3 wide x 7 high, all front-post, hdc
    const gA3a = createRectGrid({ width: 3, height: 7, mode: 'stitch', baseStitch: 'hdc', fill: { kind: 'stitch', stitch: 'fp' } });
    const pA3a = compileClean(writePixelPattern(gA3a, { params: WORSTED }).text, 'A3a-3x7-fp-hdc');
    expect(verifyPixelGraph(pA3a.graph, gA3a, WORSTED).wrongCells).toBe(0);

    // Reviewer's exact A3b repro: W = 1 across sc (1-row & 2-row), hdc, dc
    for (const base of ['sc', 'hdc', 'dc'] as const) {
      for (const rowsPerCell of [1, 2] as const) {
        const g = createRectGrid({
          width: 1, height: 5, mode: 'stitch', baseStitch: base, reliefRowsPerCell: rowsPerCell,
          fill: { kind: 'stitch', stitch: 'fp' },
        });
        const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `A3b-1x5-${base}-${rowsPerCell}r`);
        expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
      }
    }
  });

  it('swaps blo <-> flo on even (WS) rows when rightSideAware is true and preserves them when false (catches A6)', () => {
    const gSwap = createRectGrid({ width: 4, height: 2, mode: 'stitch', baseStitch: 'sc', reliefRowsPerCell: 1, rightSideAware: true });
    for (let r = 0; r < 2; r++) {
      gSwap.cells[r][0] = { kind: 'stitch', stitch: 'blo' };
      gSwap.cells[r][1] = { kind: 'stitch', stitch: 'blo' };
      gSwap.cells[r][2] = { kind: 'stitch', stitch: 'flo' };
      gSwap.cells[r][3] = { kind: 'stitch', stitch: 'flo' };
    }
    const wSwap = writePixelPattern(gSwap, { params: WORSTED });
    // Row 1 (RS, worked right to left): cols 3..0 = flo, flo, blo, blo; Row 2 (WS, worked left to right
    // as seen from the RS): cols 0,1 are logical blo -> written as flo, cols 2,3 are logical flo -> written as blo!
    const pSwap = compileClean(wSwap.text, 'A6-swap');
    expect(verifyPixelGraph(pSwap.graph, gSwap, WORSTED).wrongCells).toBe(0);
    const row2Nodes = pSwap.graph.nodes.slice(pSwap.graph.rounds[2].first, pSwap.graph.rounds[2].last + 1).filter((n) => n.type === 'sc');
    expect(row2Nodes.map((n) => n.loop)).toEqual(['flo', 'flo', 'blo', 'blo']);

    // When rightSideAware is false, WS row does NOT swap
    const gNoSwap = { ...gSwap, rightSideAware: false };
    const pNoSwap = compileClean(writePixelPattern(gNoSwap, { params: WORSTED }).text, 'A6-noswap');
    expect(verifyPixelGraph(pNoSwap.graph, gNoSwap, WORSTED).wrongCells).toBe(0);
    const row2NoSwap = pNoSwap.graph.nodes.slice(pNoSwap.graph.rounds[2].first, pNoSwap.graph.rounds[2].last + 1).filter((n) => n.type === 'sc');
    expect(row2NoSwap.map((n) => n.loop)).toEqual(['blo', 'blo', 'flo', 'flo']);
  });

  it('warns explicitly when post or loop stitches are painted on Ring 1 of round relief (catches A7 silent fallback)', () => {
    const g = createRoundGrid({ rings: 3, mode: 'stitch', baseStitch: 'dc', params: WORSTED });
    g.cells[0][0] = { kind: 'stitch', stitch: 'fp' };
    g.cells[0][1] = { kind: 'stitch', stitch: 'blo' };
    const chk = checkPixelGrid(g, WORSTED);
    expect(chk.ok).toBe(false);
    expect(chk.metrics.ring1FallbackCount).toBe(2);
    expect(chk.warnings.some((w) => w.code === 'RING1_RELIEF_FALLBACK')).toBe(true);
    const written = writePixelPattern(g, { params: WORSTED });
    expect(written.ring1FallbackCount).toBe(2);
    expect(written.text).toMatch(/Round 1.*magic ring/i);
  });
});

describe('A4 & A5: round seam alignment and physical stitch-position registration', () => {
  it('preserves every cell with 0 drift when moving seamSpoke across all aligned spokes on round filet and round tapestry (catches A4 inter-ring rounding shear)', () => {
    const gf = createRoundGrid({ rings: 7, mode: 'filet', baseStitch: 'dc', startSectors: 6, params: WORSTED });
    for (let r = 0; r < gf.rings; r++) {
      for (let s = 0; s < gf.cells[r].length; s++) gf.cells[r][s] = { kind: 'filet', filled: (r * 2 + s) % 3 === 0 };
    }
    const spokes = validSeamSpokes(gf.plan);
    expect(spokes).toEqual([0, 4, 8, 12, 16, 20]);
    for (const sp of spokes) {
      gf.seamSpoke = sp;
      const pat = compileClean(writePixelPattern(gf, { params: WORSTED }).text, `A4-filet-seam-${sp}`);
      expect(verifyPixelGraph(pat.graph, gf, WORSTED).wrongCells).toBe(0);
    }

    // Passing an off-spoke seam (1 on 24-sector outer ring) warns SEAM_OFF_SPOKE and still keeps rings aligned
    gf.seamSpoke = 1;
    const chkOff = checkPixelGrid(gf, WORSTED);
    expect(chkOff.warnings.some((w) => w.code === 'SEAM_OFF_SPOKE')).toBe(true);
    const patOff = compileClean(writePixelPattern(gf, { params: WORSTED }).text, 'A4-filet-seam-off');
    expect(verifyPixelGraph(patOff.graph, gf, WORSTED).wrongCells).toBe(0);
  });

  it('rebuilds turned, unturned, blo, and preshift round tapestry cell-by-cell from physical chart positions with 0 off-by-one errors (catches A5)', () => {
    for (const remedy of ['turn', 'none', 'blo', 'preshift'] as const) {
      for (const base of ['sc', 'hdc', 'dc'] as const) {
        const g = createRoundGrid({ rings: 6, mode: 'color', baseStitch: base, leanRemedy: remedy, palette: PAL, params: WORSTED });
        // Paint asymmetric 3-wedge pattern so ANY 1-stitch rotation or flip immediately fails!
        for (let r = 0; r < g.rings; r++) {
          const S = g.cells[r].length;
          for (let s = 0; s < S; s++) {
            const frac = (s + 0.5) / S;
            const key = frac < 1 / 6 ? PAL[1].key : frac < 1 / 2 ? PAL[2].key : PAL[0].key;
            g.cells[r][s] = { kind: 'color', key };
          }
        }
        const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `A5-${remedy}-${base}`);
        const rec = verifyPixelGraph(pat.graph, g, WORSTED);
        expect(rec.wrongCells, `${remedy} ${base} mismatch: ${JSON.stringify(rec.mismatches.slice(0, 3))}`).toBe(0);
      }
    }
  });
});

describe('B1–B3: yarn-handling checks, per-colour yardage, OK badge strictness, and carried-colour limit', () => {
  it('computes ends, floats, and carried-colour limits per yarnHandling mode and returns per-colour yardage (catches B1/B2/B3)', () => {
    // 2-colour chevron carried tapestry: 4 ends (NOT hundreds!), longestFloat = 0, NO LONG_FLOAT, ok = true
    const chevron = buildPixelExample('rect-tapestry-chevron-runner')!;
    const patChev = compileClean(writePixelPattern(chevron, { params: DK }).text, 'B1-chevron');
    const chkCarried = checkPixelGrid(chevron, DK, { pattern: patChev });
    expect(chkCarried.metrics.yarnHandling).toBe('carried');
    expect(chkCarried.metrics.estimatedEnds).toBe(4);
    expect(chkCarried.metrics.longestFloat).toBe(0);
    expect(chkCarried.warnings).toEqual([]);
    expect(chkCarried.ok).toBe(true);
    expect(chkCarried.metrics.yarnByColor.length).toBe(2);
    expect(chkCarried.metrics.totalYarnMeters).toBeGreaterThan(1);
    expect(chkCarried.metrics.totalYarnYards).toBeGreaterThan(1);

    // Same pattern in floated mode with long gaps fires LONG_FLOAT
    const longFloatGrid = createRectGrid({ width: 16, height: 4, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'floated' });
    for (let r = 0; r < 4; r++) {
      longFloatGrid.cells[r][0] = { kind: 'color', key: PAL[1].key };
      longFloatGrid.cells[r][1] = { kind: 'color', key: PAL[1].key };
      longFloatGrid.cells[r][14] = { kind: 'color', key: PAL[1].key };
      longFloatGrid.cells[r][15] = { kind: 'color', key: PAL[1].key };
    }
    const chkFloat = checkPixelGrid(longFloatGrid, WORSTED);
    expect(chkFloat.metrics.longestFloat).toBe(12);
    expect(chkFloat.warnings.some((w) => w.code === 'LONG_FLOAT')).toBe(true);
    expect(chkFloat.ok).toBe(false);

    // B3: 3 colours carried in one row warns CARRIED_COLORS (limit = 2)
    expect(DEFAULT_CHECK_THRESHOLDS.maxCarriedColors).toBe(2);
    const threeCol = createRectGrid({ width: 12, height: 4, mode: 'color', palette: PAL.slice(0, 3), yarnHandling: 'carried' });
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) threeCol.cells[r][c] = { kind: 'color', key: PAL[0].key };
      for (let c = 4; c < 8; c++) threeCol.cells[r][c] = { kind: 'color', key: PAL[1].key };
      for (let c = 8; c < 12; c++) threeCol.cells[r][c] = { kind: 'color', key: PAL[2].key };
    }
    const chk3 = checkPixelGrid(threeCol, WORSTED);
    expect(chk3.warnings.some((w) => w.code === 'CARRIED_COLORS')).toBe(true);
    expect(chk3.ok).toBe(false);

    // Same 3-colour stripes with bobbins does NOT warn CARRIED_COLORS
    const chk3Bob = checkPixelGrid({ ...threeCol, yarnHandling: 'bobbins' }, WORSTED);
    expect(chk3Bob.warnings.some((w) => w.code === 'CARRIED_COLORS')).toBe(false);
    expect(chk3Bob.ok).toBe(true);

    // B2 / R4: filet corner-only cells MUST warn and block ok
    const badFilet = createRectGrid({ width: 6, height: 6, mode: 'filet' });
    badFilet.cells[1][1] = { kind: 'filet', filled: true };
    badFilet.cells[2][2] = { kind: 'filet', filled: true };
    const chkFilet = checkPixelGrid(badFilet, WORSTED);
    expect(chkFilet.metrics.filetCornerOnlyCells).toBe(2);
    expect(chkFilet.warnings.find((w) => w.code === 'FILET_CORNER_ONLY')?.severity).toBe('warning');
    expect(chkFilet.warnings.find((w) => w.code === 'ISOLATED_CELLS')?.severity).toBe('warning');
    expect(chkFilet.ok).toBe(false);
  });

  it('pins per-technique check severities (R4 & R5: MANY_ENDS/ISOLATED_CELLS cannot silently downgrade to info, relief bobbles stay info, 1-cell lines stay info)', () => {
    // 1. MANY_ENDS must be 'warning' and set ok = false (catches R5 MANY_ENDS -> info)
    const manyEnds = createRectGrid({ width: 20, height: 14, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'bobbins' });
    // 16 disconnected 2x2 islands of colour B (spaced by 1-cell gaps) -> 32+2 = 34 ends (> 30) with 0 isolated cells
    for (let br = 0; br < 4; br++) {
      for (let bc = 0; bc < 4; bc++) {
        const r0 = br * 3 + 1;
        const c0 = bc * 4 + 1;
        manyEnds.cells[r0][c0] = { kind: 'color', key: PAL[1].key };
        manyEnds.cells[r0][c0 + 1] = { kind: 'color', key: PAL[1].key };
        manyEnds.cells[r0 + 1][c0] = { kind: 'color', key: PAL[1].key };
        manyEnds.cells[r0 + 1][c0 + 1] = { kind: 'color', key: PAL[1].key };
      }
    }
    const chkMany = checkPixelGrid(manyEnds, WORSTED);
    expect(chkMany.metrics.estimatedEnds).toBeGreaterThan(30);
    expect(chkMany.warnings.find((w) => w.code === 'MANY_ENDS')?.severity).toBe('warning');
    expect(chkMany.ok).toBe(false);

    // 2. Colourwork isolated single cells must be 'warning' and set ok = false (catches R5 ISOLATED_CELLS -> info)
    const strayColor = createRectGrid({ width: 8, height: 8, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'carried' });
    strayColor.cells[3][3] = { kind: 'color', key: PAL[1].key };
    const chkStrayColor = checkPixelGrid(strayColor, WORSTED);
    expect(chkStrayColor.warnings.find((w) => w.code === 'ISOLATED_CELLS')?.severity).toBe('warning');
    expect(chkStrayColor.ok).toBe(false);

    // 3. Relief scattered single bobbles are standard texture -> ISOLATED_CELLS must be 'info' and keep ok = true (R4)
    const bobbles = createRectGrid({ width: 8, height: 6, mode: 'stitch', baseStitch: 'sc', reliefRowsPerCell: 2 });
    bobbles.cells[1][2] = { kind: 'stitch', stitch: 'bobble' };
    bobbles.cells[1][5] = { kind: 'stitch', stitch: 'bobble' };
    bobbles.cells[4][3] = { kind: 'stitch', stitch: 'bobble' };
    const chkBob = checkPixelGrid(bobbles, WORSTED);
    expect(chkBob.warnings.find((w) => w.code === 'ISOLATED_CELLS')?.severity).toBe('info');
    expect(chkBob.ok).toBe(true);

    // 4. 1-cell-wide line in colourwork/filet is legible -> NARROW_FEATURE is 'info' and keeps ok = true (R4)
    const thinLine = createRectGrid({ width: 10, height: 6, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'carried' });
    for (let r = 1; r < 5; r++) thinLine.cells[r][4] = { kind: 'color', key: PAL[1].key };
    const chkThin = checkPixelGrid(thinLine, WORSTED);
    expect(chkThin.warnings.find((w) => w.code === 'NARROW_FEATURE')?.severity).toBe('info');
    expect(chkThin.ok).toBe(true);

    // 5. SEAM_CUTS_MOTIF: 'warning' when a cleaner aligned spoke exists, 'info' on concentric bullseye (Q3 & R4)
    const movable = createRoundGrid({ rings: 5, mode: 'color', baseStitch: 'sc', startSectors: 6, seamSpoke: 0, palette: PAL.slice(0, 2), params: WORSTED });
    for (let r = 0; r < 5; r++) {
      movable.cells[r][0] = { kind: 'color', key: PAL[1].key };
      movable.cells[r][1] = { kind: 'color', key: PAL[1].key };
    }
    const chkMov = checkPixelGrid(movable, WORSTED);
    expect(chkMov.warnings.find((w) => w.code === 'SEAM_CUTS_MOTIF')?.severity).toBe('warning');
    expect(chkMov.ok).toBe(false);

    const bullseye = buildPixelExample('round-color-by-ring-bullseye')!;
    const chkBull = checkPixelGrid(bullseye, DK);
    expect(chkBull.warnings.find((w) => w.code === 'SEAM_CUTS_MOTIF')?.severity).toBe('info');
    expect(chkBull.ok).toBe(true);
  });

  it('handles yarn-mode band gaps, carried/floated travel yardage, effectivePlan fallback, and round bobbins refusal (catches R6)', () => {
    expect(CARRIED_BAND_GAP_ROWS).toBe(2);
    expect(FLOATED_BAND_GAP_ROWS).toBe(1);

    // 1. Gap of 2 rows between colour B bands: carried bridges <= 2 rows (4 ends total), floated splits > 1 row (6 ends total)
    const gapGrid = createRectGrid({ width: 8, height: 6, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'carried' });
    for (const r of [0, 1, 4, 5]) {
      for (let c = 2; c < 6; c++) gapGrid.cells[r][c] = { kind: 'color', key: PAL[1].key };
    }
    const chkGapCarried = checkPixelGrid(gapGrid, WORSTED);
    const chkGapFloated = checkPixelGrid({ ...gapGrid, yarnHandling: 'floated' }, WORSTED);
    expect(chkGapCarried.metrics.estimatedEnds).toBe(4);
    expect(chkGapFloated.metrics.estimatedEnds).toBe(6);

    // 2. Carried and floated travel yarn both strictly exceed bobbins on the same 2-colour motif
    const motif = createRectGrid({ width: 16, height: 8, mode: 'color', palette: PAL.slice(0, 2), yarnHandling: 'bobbins' });
    for (let r = 1; r < 7; r++) {
      for (let c = 2; c < 6; c++) motif.cells[r][c] = { kind: 'color', key: PAL[1].key };
      for (let c = 10; c < 14; c++) motif.cells[r][c] = { kind: 'color', key: PAL[1].key };
    }
    const mBob = checkPixelGrid(motif, WORSTED).metrics.totalYarnMeters;
    const mCar = checkPixelGrid({ ...motif, yarnHandling: 'carried' }, WORSTED).metrics.totalYarnMeters;
    const mFlo = checkPixelGrid({ ...motif, yarnHandling: 'floated' }, WORSTED).metrics.totalYarnMeters;
    expect(mCar).toBeGreaterThan(mBob);
    expect(mFlo).toBeGreaterThan(mBob);
    expect(mFlo).not.toBe(mCar);

    // 3. Round filet yardage fallback uses solver effectivePlan when pattern is not passed
    const rf = createRoundGrid({ rings: 10, mode: 'filet', baseStitch: 'dc', startSectors: 6, params: WORSTED });
    for (let r = 0; r < 10; r++) {
      for (let s = 0; s < rf.cells[r].length; s++) rf.cells[r][s] = { kind: 'filet', filled: r % 2 === 0 };
    }
    const wRf = writePixelPattern(rf, { params: WORSTED });
    expect(wRf.effectivePlan).toBeDefined();
    const fallbackOrig = checkPixelGrid(rf, WORSTED).metrics.totalYarnMeters;
    const fallbackEff = checkPixelGrid(rf, WORSTED, { effectivePlan: wRf.effectivePlan }).metrics.totalYarnMeters;
    expect(fallbackEff).not.toBe(fallbackOrig);

    // 4. Bobbins on round colourwork emits ROUND_BOBBINS_IMPRACTICAL warning
    const rndBob = createRoundGrid({ rings: 4, mode: 'color', baseStitch: 'sc', palette: PAL.slice(0, 2), yarnHandling: 'bobbins', params: WORSTED });
    const chkRndBob = checkPixelGrid(rndBob, WORSTED);
    expect(chkRndBob.warnings.find((w) => w.code === 'ROUND_BOBBINS_IMPRACTICAL')?.severity).toBe('warning');
    expect(chkRndBob.ok).toBe(false);
  });
});

describe('C1: strong cell-by-cell reconstruction, real aspect compensation, real UK terms, and polar quadrant mapping', () => {
  it('reconstructs rect tapestry, rect C2C, and rect filet (2-col & 3-col) cell-by-cell with 0 wrong cells', () => {
    // Rect tapestry (sc, hdc, dc)
    for (const st of ['sc', 'hdc', 'dc'] as const) {
      const g = createRectGrid({ width: 10, height: 6, mode: 'color', baseStitch: st, palette: PAL.slice(0, 3) });
      for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) g.cells[r][c] = { kind: 'color', key: PAL[(r * 2 + c) % 3].key };
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `rect-tap-${st}`);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
    // Rect C2C non-square 9x6
    {
      const g = createRectGrid({ width: 9, height: 6, mode: 'color', c2c: true, palette: PAL.slice(0, 3) });
      for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) g.cells[r][c] = { kind: 'color', key: PAL[(r + c * 2) % 3].key };
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, 'rect-c2c-9x6');
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
    // Rect filet 2-col and 3-col
    for (const mw of [2, 3] as const) {
      const g = createRectGrid({ width: 10, height: 7, mode: 'filet', filetMeshWidth: mw });
      for (let r = 0; r < 7; r++) for (let c = 0; c < 10; c++) g.cells[r][c] = { kind: 'filet', filled: ((r + 1) * (c + 2)) % 3 === 0 };
      const pat = compileClean(writePixelPattern(g, { params: THREAD }).text, `rect-filet-${mw}`);
      expect(verifyPixelGraph(pat.graph, g, THREAD).wrongCells).toBe(0);
    }
  });

  it('proves aspect-ratio compensation preserves physical circularity on tall dc stitches while uncompensated distorts by ~47% (catches C1 broken aspect test)', () => {
    const N = 120;
    const rgba = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = x - (N - 1) / 2;
        const dy = y - (N - 1) / 2;
        const inside = dx * dx + dy * dy <= (N * 0.36) ** 2;
        const v = inside ? 20 : 240;
        const idx = (y * N + x) * 4;
        rgba[idx] = v; rgba[idx + 1] = v; rgba[idx + 2] = v; rgba[idx + 3] = 255;
      }
    }
    // Square 24x24 cell grid in dc (aspect w/h = 0.526):
    // WITH aspect compensation (`fit: 'contain'`), circle occupies ~18 cols x ~10 rows -> physical w/h ≈ 0.95
    // WITHOUT aspect compensation (`compensateAspect: false`), circle occupies ~18 cols x ~18 rows -> physical w/h ≈ 0.53!
    const comp = imageToRectGrid(rgba, N, N, {
      width: 24, height: 24, mode: 'color', baseStitch: 'dc', params: WORSTED,
      palette: PAL.slice(0, 2), fit: 'contain', compensateAspect: true, despeckle: false,
    });
    const uncomp = imageToRectGrid(rgba, N, N, {
      width: 24, height: 24, mode: 'color', baseStitch: 'dc', params: WORSTED,
      palette: PAL.slice(0, 2), fit: 'contain', compensateAspect: false, despeckle: false,
    });

    const physicalAspectOfDark = (g: RectGrid) => {
      const darkKey = g.cells[Math.floor(g.height / 2)][Math.floor(g.width / 2)];
      let minR = g.height, maxR = -1, minC = g.width, maxC = -1;
      for (let r = 0; r < g.height; r++) {
        for (let c = 0; c < g.width; c++) {
          if (JSON.stringify(g.cells[r][c]) === JSON.stringify(darkKey)) {
            if (r < minR) minR = r; if (r > maxR) maxR = r;
            if (c < minC) minC = c; if (c > maxC) maxC = c;
          }
        }
      }
      const a = rectCellAspect(g, WORSTED);
      return ((maxC - minC + 1) * a) / (maxR - minR + 1);
    };

    const aspectComp = physicalAspectOfDark(comp);
    const aspectUncomp = physicalAspectOfDark(uncomp);
    expect(aspectComp).toBeGreaterThan(0.88);
    expect(aspectComp).toBeLessThan(1.12);
    // Without compensation, circle spans equal fraction of W and H in cell-space -> physical aspect ~0.53 (far from 1.0!)
    expect(aspectUncomp).toBeLessThan(0.65);
    expect(Math.abs(aspectComp - 1)).toBeLessThan(Math.abs(aspectUncomp - 1) - 0.25);
  });

  it('maps a 4-quadrant colour image to the exact angular quadrant on every round ring (catches C1 polar mapping bug)', () => {
    const N = 120;
    const rgba = new Uint8ClampedArray(N * N * 4);
    // 4 unmistakable RGB quadrants: Q1 (+x, top-right) red, Q2 (-x, top-left) green, Q3 (-x, bottom-left) blue, Q4 (+x, bottom-right) yellow
    const quadPal = [
      { key: 'A', name: 'Red', hex: '#d62828' },
      { key: 'B', name: 'Green', hex: '#2a9d4f' },
      { key: 'C', name: 'Blue', hex: '#1d4ed8' },
      { key: 'D', name: 'Yellow', hex: '#f4c430' },
    ];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const right = x >= N / 2;
        const top = y < N / 2; // image y=0 is top (+sin angle!)
        const rgb = top && right ? [214, 40, 40] : top && !right ? [42, 157, 79] : !top && !right ? [29, 78, 216] : [244, 196, 48];
        const idx = (y * N + x) * 4;
        rgba[idx] = rgb[0]; rgba[idx + 1] = rgb[1]; rgba[idx + 2] = rgb[2]; rgba[idx + 3] = 255;
      }
    }
    const g = imageToRoundGrid(rgba, N, N, {
      rings: 6, mode: 'color', baseStitch: 'sc', startSectors: 8, params: WORSTED,
      palette: quadPal, despeckle: false,
    });
    for (let r = 0; r < g.rings; r++) {
      const S = g.cells[r].length;
      for (let s = 0; s < S; s++) {
        const midAngle = (s + 0.5) / S; // [0, 0.25)=Q1, [0.25, 0.5)=Q2, [0.5, 0.75)=Q3, [0.75, 1)=Q4
        // Skip sectors straddling an axis boundary
        if (Math.min(midAngle % 0.25, 0.25 - (midAngle % 0.25)) < 0.04) continue;
        const expKey = midAngle < 0.25 ? 'A' : midAngle < 0.5 ? 'B' : midAngle < 0.75 ? 'C' : 'D';
        expect(g.cells[r][s], `ring ${r + 1} sector ${s}`).toEqual({ kind: 'color', key: expKey });
      }
    }
  });

  it('converts both SVG chart legends and written patterns to genuine UK terms compiling to identical stitch graphs (catches C1 UK test & E1)', () => {
    const g = createRectGrid({ width: 6, height: 4, mode: 'stitch', baseStitch: 'dc', reliefRowsPerCell: 1 });
    g.cells[1][1] = { kind: 'stitch', stitch: 'fp' };
    g.cells[1][2] = { kind: 'stitch', stitch: 'bp' };
    g.cells[2][1] = { kind: 'stitch', stitch: 'short' };
    g.cells[2][2] = { kind: 'stitch', stitch: 'tall' };

    const svgUS = pixelChartToSvg(g, { params: WORSTED, terms: 'US' });
    const svgUK = pixelChartToSvg(g, { params: WORSTED, terms: 'UK' });
    expect(svgUS).toContain('fpdc');
    expect(svgUK).toContain('fptr');
    expect(svgUK).toContain('bptr');
    expect(svgUK).not.toEqual(svgUS);

    const wUS = writePixelPattern(g, { params: WORSTED, terms: 'US' });
    const wUK = writePixelPattern(g, { params: WORSTED, terms: 'UK' });
    expect(wUK.text).toContain('terms: UK');
    expect(wUK.text).toMatch(/\bfptr\b/);
    const pUS = compileClean(wUS.text, 'E1-US');
    const pUK = compileClean(wUK.text, 'E1-UK');
    expect(pUK.graph.nodes.map((n) => [n.type, n.loop, n.tag])).toEqual(
      pUS.graph.nodes.map((n) => [n.type, n.loop, n.tag]),
    );
  });

  it('matches written pattern row numbers in chart SVG and row-by-row guide for 2-row relief and C2C (catches E9/E10)', () => {
    const bobble = buildPixelExample('rect-relief-sc-bobble-grid')! as RectGrid;
    const { hasSetupRow, visualToPatternRow } = rectReliefRowMap(bobble);
    expect(hasSetupRow).toBe(true);
    expect(visualToPatternRow[0]).toBe(2);
    expect(visualToPatternRow[1]).toBe(4);
    const svgRelief = pixelChartToSvg(bobble, { params: WORSTED });
    expect(svgRelief).toContain('>2</text>');
    expect(svgRelief).toContain('>4</text>');
    const guideRelief = buildRowByRowGuide(bobble);
    expect(guideRelief[0].rowNumber).toBe(1);
    expect(guideRelief[1].rowNumber).toBe(2);

    const c2c = buildPixelExample('rect-c2c-nested-square')!;
    const svgC2c = pixelChartToSvg(c2c, { params: WORSTED });
    expect(svgC2c).toContain('>R1</text>');
    expect(svgC2c).toContain('>R23</text>');
    const guideC2c = buildRowByRowGuide(c2c);
    expect(guideC2c.length).toBe(23);
    expect(guideC2c[0].rowNumber).toBe(1);
    expect(guideC2c[22].rowNumber).toBe(23);
  });
});

describe('C2, R5 & Q1: deterministic seeded generators, variety gate & 40 golden hashes', () => {
  it('enforces Q1 variety gate across 24 seeds per technique (0 bullseyes, <= 20% family & Jaccard-0.85 cluster cap) and compiles cleanly', () => {
    expect(PIXEL_GENERATOR_VERSION).toBe(3);
    for (const tech of PIXEL_TECHNIQUES) {
      const grids: PixelGrid[] = [];
      const famCounts = new Map<string, number>();
      for (let seed = 1; seed <= 24; seed++) {
        const g1 = generatePixelDesign({ seed, technique: tech, params: WORSTED });
        if (seed <= 3) {
          const g2 = generatePixelDesign({ seed, technique: tech, params: WORSTED });
          expect(g1).toEqual(g2);
        }
        grids.push(g1);
        expect(isPlainBullseye(g1), `${tech}#${seed} bullseye`).toBe(false);
        const fam = (g1.title ?? '').replace(/ #\d+$/, '');
        famCounts.set(fam, (famCounts.get(fam) ?? 0) + 1);

        const chkQuick = checkPixelGrid(g1, WORSTED);
        expect(chkQuick.ok, `${tech}#${seed} warnings: ${chkQuick.warnings.map((x) => `${x.code}:${x.severity}`).join(',')}`).toBe(true);

        if (seed <= 5) {
          const w = writePixelPattern(g1, { params: WORSTED });
          const pat = compileClean(w.text, `${tech}#${seed}`);
          const flat = g1.shape === 'round' ? analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' }) : undefined;
          if (flat) {
            expect(flat.rounds.every((r) => r.class === 'flat' && !r.slackOnly)).toBe(true);
          }
          expect(verifyPixelGraph(pat.graph, g1, WORSTED).wrongCells).toBe(0);
        }
      }
      const maxFam = Math.max(...famCounts.values());
      expect(maxFam / 24, `${tech} max family share`).toBeLessThanOrEqual(0.2);

      let maxCluster = 1;
      for (let i = 0; i < grids.length; i++) {
        let cluster = 1;
        for (let j = 0; j < grids.length; j++) {
          if (i !== j && gridMaskSimilarity(grids[i], grids[j]) >= 0.85) cluster++;
        }
        if (cluster > maxCluster) maxCluster = cluster;
      }
      expect(maxCluster / 24, `${tech} max Jaccard>=0.85 cluster share`).toBeLessThanOrEqual(0.2);
    }

    // Check explicit kind overrides across all 10 rect and 8 round kinds
    for (const kind of RECT_PATTERN_KINDS) {
      const g = generateRectPixel({ seed: 3, technique: 'rect-tapestry', kind, params: WORSTED });
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `rect-${kind}`);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
    for (const kind of ROUND_PATTERN_KINDS) {
      const g = generateRoundPixel({ seed: 3, technique: 'round-filet', kind, params: WORSTED });
      const pat = compileClean(writePixelPattern(g, { params: WORSTED }).text, `round-${kind}`);
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
  });

  it('gives visibly different pictures across 40 seeds per technique: <= 20% near-duplicates and no plaid/checker/frame/bullseye filler (round-3 fix 1)', () => {
    for (const tech of PIXEL_TECHNIQUES) {
      const grids: PixelGrid[] = [];
      for (let seed = 1; seed <= 40; seed++) grids.push(generatePixelDesign({ seed, technique: tech, params: WORSTED }));
      // seed n and seed n + 10 (rect) / n + 8 (round) used to be the same picture
      const period = tech.startsWith('rect-') ? RECT_PATTERN_KINDS.length : ROUND_PATTERN_KINDS.length;
      for (let seed = 1; seed <= 10; seed++) {
        expect(gridPictureSimilarity(grids[seed - 1], grids[seed - 1 + period]), `${tech} seed ${seed} vs ${seed + period}`).toBeLessThan(0.95);
      }
      let withTwin = 0;
      for (let i = 0; i < grids.length; i++) {
        if (grids.some((g, j) => j !== i && gridPictureSimilarity(grids[i], g) >= 0.95)) withTwin++;
      }
      expect(withTwin / grids.length, `${tech} near-duplicate share`).toBeLessThanOrEqual(0.2);
      const filler = grids.filter((g) =>
        g.shape === 'rect' ? isSeparableFiller(g) : uniformRingShare(g) >= GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE,
      ).length;
      expect(filler / grids.length, `${tech} filler share`).toBeLessThanOrEqual(0.2);
      // readable titles, never a raw id
      for (const g of grids) expect(g.title ?? '', `${tech} title`).toMatch(/^[A-Z][a-z]+( [a-z-]+)+$/);
    }
  }, 120_000);

  it('matches 40 golden generator hashes (5 seeds x 8 techniques) within PIXEL_GENERATOR_VERSION = 3 (R5 tripwire)', () => {
    const actual: Record<string, string[]> = {};
    for (const tech of PIXEL_TECHNIQUES) {
      actual[tech] = [];
      for (let seed = 1; seed <= 5; seed++) {
        const g = generatePixelDesign({ seed, technique: tech, params: WORSTED });
        const w = writePixelPattern(g, { params: WORSTED });
        actual[tech].push(fnv1a(`${serializeGrid(g)}\n---\n${w.text}`));
      }
    }
    // rect-c2c: new hashes 2026-12-21, the wording only (shorter rows; same grids, same stitches);
    // rect-relief 3 to 5: 2026-12-22, the notes only (which side bobbles and popcorns stand out on)
    expect(actual).toEqual({
      'rect-tapestry': ['22e7623a', 'df6772c0', '41bbf812', '65fde048', '77866926'],
      'rect-c2c': ['a9708802', 'b3735335', '6d0ce83d', '5df01fb2', '62403806'],
      'rect-filet': ['d958d5ef', 'a0f43531', 'dbbbd903', '6862d7f3', 'cfd8827e'],
      'rect-relief': ['f51163ef', '3c91de2f', 'b649b3ff', '5e787cb3', 'eaf92506'],
      'round-tapestry': ['9d079f9e', '45fa416b', '0957a2c4', '6704c0af', '3ac792ab'],
      'round-filet': ['c90baf60', '21327a92', 'c1a8cc3c', '2e547b3f', '9bddbd78'],
      'round-relief': ['c53474ce', 'a36858f7', '68ac4b46', 'f949618c', '4831668a'],
      // new 2026-12-23, with its own version number (MOSAIC_GENERATOR_VERSION = 1)
      'rect-mosaic': ['1fee991b', 'c8fe3612', '1d5566c5', 'f1f5bfd4', '561a0f8a'],
    });
  });
});

describe('W2: readable written pattern compression, combined split stitches, uniform syntax & special-stitch notes', () => {
  it('combines round-filet split-into-open-space stitches, compresses both sides of Pine Row 2 with *...* xN, unifies plain rows, and defines bobble/pc/puff', () => {
    // 1. Round filet split into open space writes "3 dc in next ch-2 sp" instead of "dc in next ch-2 sp, dc in same sp, dc in same sp"
    const rf = createRoundGrid({ rings: 3, mode: 'filet', baseStitch: 'dc', startSectors: 6, params: WORSTED });
    for (let s = 0; s < rf.cells[0].length; s++) rf.cells[0][s] = { kind: 'filet', filled: false };
    for (let s = 0; s < rf.cells[1].length; s++) rf.cells[1][s] = { kind: 'filet', filled: true };
    const rfText = writePixelPattern(rf, { params: WORSTED }).text;
    expect(rfText).toContain('3 dc in next ch-2 sp');
    expect(rfText).not.toContain('dc in same sp, dc in same sp');
    compileClean(rfText, 'w2-rf-split');

    // 2. Pine silhouette Row 2 compresses both sides cleanly (*...* x6 and *...* x7) with no ( ... ) xN brackets
    const pine = buildPixelExample('rect-filet-pine-silhouette')!;
    const pineText = writePixelPattern(pine, { params: THREAD }).text;
    const row2 = pineText.split('\n').find((l) => l.startsWith('Row 2:'))!;
    expect(row2).toContain('*ch 2, sk next 2 sts, dc in next st* x6');
    expect(row2).toContain('*ch 2, sk next 2 sts, dc in next st* x7');
    expect(pineText).not.toMatch(/\([^)]+\) x\d/);

    // 3. Plain relief rows use uniform "in each st across" wording and bobble/pc/puff grids define special stitches in US & UK
    const bobble = buildPixelExample('rect-relief-sc-bobble-grid')!;
    const bobUs = writePixelPattern(bobble, { params: WORSTED, terms: 'US' }).text;
    const bobUk = writePixelPattern(bobble, { params: WORSTED, terms: 'UK' }).text;
    expect(bobUs).toContain('sc in each st across');
    expect(bobUs).toContain('Special stitch — bobble: 5-dc cluster');
    expect(bobUk).toContain('Special stitch — bobble: 5-tr cluster');
    compileClean(bobUs, 'w2-bob-us');
    compileClean(bobUk, 'w2-bob-uk');

    // 4. C2C adds per-row tile guide comments
    const c2c = buildPixelExample('rect-c2c-hourglass-panel')!;
    const c2cText = writePixelPattern(c2c, { params: WORSTED }).text;
    expect(c2cText).toContain('# Row 1 tiles:');
    compileClean(c2cText, 'w2-c2c');

    // 5. Flat and round relief row-by-row guides use consistent stitch names in US and UK
    const rndRel = buildPixelExample('round-relief-ribbed-wheel')!;
    const guideRndUs = buildRowByRowGuide(rndRel, 'US');
    const guideRndUk = buildRowByRowGuide(rndRel, 'UK');
    expect(guideRndUs.some((e) => e.runs.includes('fpdc'))).toBe(true);
    expect(guideRndUk.some((e) => e.runs.includes('fptr'))).toBe(true);
  });
});

describe('C5, Q2 & Q3: frozen example patterns on disk (data/pixel/)', () => {
  const DATA_DIR = fileURLToPath(new URL('../../../../data/pixel/', import.meta.url));

  it('loads all 25 frozen examples identically to disk with 0 errors, 0 wrong cells, 0 blocking warnings, 0 taut rounds, and clean Q3 seams', () => {
    expect(PIXEL_EXAMPLES.length).toBe(25);
    // Verify required additions & Q2 retitled examples are present
    const ids = new Set(PIXEL_EXAMPLES.map((e) => e.id));
    expect(ids.has('round-color-by-ring-bullseye')).toBe(true);
    expect(ids.has('round-tapestry-preshift-compass')).toBe(true);
    expect(ids.has('rect-tapestry-mountain-sunset-42')).toBe(true);
    expect(ids.has('rect-filet-pine-silhouette')).toBe(true);

    let roundCleanSeams = 0;
    let roundTotal = 0;

    for (const ex of PIXEL_EXAMPLES) {
      const ps = paramSetById(ex.paramsId)!;
      const diskCro = readFileSync(`${DATA_DIR}${ex.id}.cro`, 'utf8').trim();
      const diskGrid = deserializeGrid(readFileSync(`${DATA_DIR}${ex.id}.grid.json`, 'utf8'));
      const builtGrid = ex.build();
      // C5: runtime example equals frozen disk JSON identically
      expect(builtGrid, `${ex.id} frozen JSON parity`).toEqual(diskGrid);

      const written = writePixelPattern(builtGrid, {
        params: ps,
        title: ex.title,
        source: 'Original geometric pixel crochet pattern',
        license: 'CC0-1.0',
      });
      expect(written.text.trim(), `${ex.id} .cro parity`).toBe(diskCro);
      if (builtGrid.shape === 'round' && builtGrid.mode === 'filet') {
        expect(written.flatnessConverged, `${ex.id} flatnessConverged`).toBe(true);
      }

      const pat = compileClean(diskCro, ex.id);
      expect(verifyPixelGraph(pat.graph, builtGrid, ps).wrongCells, `${ex.id} reconstruction`).toBe(0);

      const flat = builtGrid.shape === 'round' ? analyzeFlatness(pat.graph, ps, { rule: 'v0.4.4' }) : undefined;
      if (flat) {
        expect(flat.rounds.every((r) => r.class === 'flat' && !r.slackOnly), `${ex.id} flatness`).toBe(true);
      }
      const chk = checkPixelGrid(builtGrid, ps, {
        flatness: flat,
        pattern: pat,
        effectivePlan: written.effectivePlan,
        flatnessConverged: written.flatnessConverged,
      });
      expect(chk.ok, `${ex.id} check warnings: ${chk.warnings.map((w) => `${w.code}:${w.severity}`).join(', ')}`).toBe(true);
      expect(chk.warnings.filter((w) => w.severity === 'warning'), `${ex.id} blocking warnings`).toEqual([]);

      if (builtGrid.shape === 'round') {
        roundTotal++;
        if (chk.metrics.seamMotifRings === 0) roundCleanSeams++;
        else {
          // Concentric bullseye cannot avoid crossing rings, so it must surface SEAM_CUTS_MOTIF as info
          expect(ex.id).toBe('round-color-by-ring-bullseye');
          expect(chk.warnings.some((w) => w.code === 'SEAM_CUTS_MOTIF' && w.severity === 'info')).toBe(true);
        }
      }
    }
    expect(roundTotal).toBe(8);
    expect(roundCleanSeams).toBe(7);
  });
});

describe('round-3 fix 3: round relief increases are worked as plain stitches, post stitches stay single', () => {
  it('the ribbed wheel never doubles a post stitch or works one into the same stitch, and still matches cell by cell and lies flat', () => {
    const g = buildPixelExample('round-relief-ribbed-wheel')!;
    const text = writePixelPattern(g, { params: WORSTED }).text;
    expect(text).not.toMatch(/\b\d+ (fp|bp)dc in (next|same) st/);
    expect(text).not.toMatch(/(fp|bp)dc in same st/);
    const pat = compileClean(text, 'ribbed-wheel');
    expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    const flat = analyzeFlatness(pat.graph, WORSTED, { rule: 'v0.4.4' });
    expect(flat.rounds.every((r) => r.class === 'flat' && !r.slackOnly)).toBe(true);
  });

  it('does not bunch increases into one plain gap (core review: bunched increases drift the picture)', () => {
    // 24 -> 30: six increases, even spacing 4. A single plain gap of 6 stitches must not take them all;
    // neighbouring increases stay at least 2 (half the spacing) apart.
    const kinds: PixelStitchKind[] = [];
    for (let i = 0; i < 30; i++) kinds.push(i >= 12 && i < 18 ? 'plain' : 'fp');
    const incs = [...reliefIncreaseTargets(kinds, 24, 30, 6)].sort((a, b) => a - b);
    expect(incs).toHaveLength(6);
    for (let q = 1; q < incs.length; q++) expect(incs[q] - incs[q - 1], `gap ${q}`).toBeGreaterThanOrEqual(2);
  });

  it('places increases on plain pairs when the round has room, textured stitch first otherwise', () => {
    // 10 -> 12 stitches: two increases; the new round is f f p p f f f f p p f f in stitch order
    const kinds = ['fp', 'fp', 'plain', 'plain', 'fp', 'fp', 'fp', 'fp', 'plain', 'plain', 'fp', 'fp'] as const;
    const incs = [...reliefIncreaseTargets([...kinds], 10, 12, 3)].sort((a, b) => a - b);
    expect(incs).toHaveLength(2);
    incs.forEach((t, q) => {
      expect(kinds[t + q]).toBe('plain');
      expect(kinds[t + q + 1]).toBe('plain');
    });
    // generated round relief: far fewer doubled post stitches than evenly spread increases would give
    let doubled = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const gg = generatePixelDesign({ seed, technique: 'round-relief', params: WORSTED });
      const t = writePixelPattern(gg, { params: WORSTED }).text;
      doubled += (t.match(/\b\d+ (fp|bp)dc in next st/g) ?? []).length;
      expect(verifyPixelGraph(compileClean(t, `relief#${seed}`).graph, gg, WORSTED).wrongCells, `relief#${seed}`).toBe(0);
    }
    expect(doubled).toBeLessThanOrEqual(12);
  });
});

describe('round-3 fix 4: short written lines, consecutive identical instructions merged, honest rim count', () => {
  // whole rows: a C2C row wraps at each colour, its further lines indented
  const rowLines = (t: string) => t.replace(/\n {2}(?=\S)/g, ' ').split('\n').filter((l) => /^(Row|Rnd)s? /.test(l));

  it('C2C writes each tile as one bracket and runs of a colour as "in each of next N sps"', () => {
    for (const g of [buildPixelExample('rect-c2c-nested-square')!, generatePixelDesign({ seed: 4, technique: 'rect-c2c', params: WORSTED })]) {
      const text = writePixelPattern(g, { params: WORSTED }).text;
      expect(text).not.toContain('sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp');
      expect(text).toContain('(sl st, ch 3 (counts as dc, sp), 3 dc) in ');
      const pat = compileClean(text, 'c2c-compact');
      expect(verifyPixelGraph(pat.graph, g, WORSTED).wrongCells).toBe(0);
    }
    // one bracket per run of one colour (not one spelled-out tile per tile)
    const nested = writePixelPattern(buildPixelExample('rect-c2c-nested-square')!, { params: WORSTED }).text;
    for (const line of rowLines(nested)) {
      const brackets = (line.match(/\(sl st, ch 3/g) ?? []).length;
      const changes = (line.match(/change to /g) ?? []).length;
      expect(brackets, line.slice(0, 30)).toBeLessThanOrEqual(changes + 1);
    }
    const row2 = rowLines(nested).find((l) => l.startsWith('Row 2:') || l.startsWith('Row 2 ('))!;
    expect(row2.length).toBeLessThan(150); // 160 with the spelled-out tile
  });

  it('C2C rows are short lines, one per colour, that compile to the same stitches as the wording before', () => {
    const designs = PIXEL_EXAMPLES.map((e) => ({ name: e.id, grid: e.build(), params: paramSetById(e.paramsId)! }))
      .filter((d) => d.grid.shape === 'rect' && d.grid.c2c);
    expect(designs.length).toBeGreaterThanOrEqual(2);
    for (let seed = 1; seed <= 24; seed++) designs.push({ name: `seed ${seed}`, grid: generatePixelDesign({ seed, technique: 'rect-c2c', params: WORSTED }), params: WORSTED });
    for (const { name, grid, params } of designs) {
      const g = grid as RectGrid;
      // the wording before 2026-12-21: every row on one line, "ch-3 sp" and "skipped" in full
      const before = writePixelPattern(g, { params }).text
        .replace(/,\n {2}/g, ', ')
        .replace(/\(sk ch count as/g, '(skipped ch count as')
        .replace(/(3 dc\) in next|, sk next) sp\b/g, '$1 ch-3 sp')
        .replace(/(3 dc\) in each of next \d+) sps/g, '$1 ch-3 sps');
      const want = JSON.stringify(stripSrc(compileClean(before, `${name} before`)).graph);
      for (const terms of ['US', 'UK'] as const) {
        const text = writePixelPattern(g, { params, terms }).text;
        const pat = compileClean(text, `${name} ${terms}`);
        expect(JSON.stringify(stripSrc(pat).graph) === want, `${name} ${terms}: same stitches`).toBe(true);
        expect(verifyPixelGraph(pat.graph, g, params).wrongCells, `${name} ${terms}`).toBe(0);
        const lines = text.slice(text.search(/^# Row 1 /m)).split('\n').filter((l) => !l.startsWith('#'));
        expect(Math.max(...lines.map((l) => l.length)), `${name} ${terms}`).toBeLessThanOrEqual(120); // 611 before
        for (const l of lines) expect((l.match(/change to /g) ?? []).length, l).toBeLessThanOrEqual(1);
        expect(text.match(/^# Row \d+ tiles: /gm)).toHaveLength(g.width + g.height - 1);
        // the notes define the tile, in the text's own terms
        expect(text).toContain(terms === 'US' ? 'Special stitch — tile: (sl st, ch 3 (counts as dc, sp), 3 dc) in' : 'Special stitch — tile: (ss, ch 3 (counts as tr, sp), 3 tr) in');
      }
    }
  }, 120_000);

  it('in UK terms a pattern keeps the notes between its rows, at the same rows, with UK stitch names', () => {
    const at = (t: string) => t.split('\n').flatMap((l, k, all) => (l.startsWith('#') ? [`${all.slice(k).find((x) => x && !x.startsWith('#'))?.split(':')[0] ?? 'end'} ${l.replace(/\b(sc|dc|tr)\b/g, 'STITCH')}`] : []));
    let notes = 0;
    for (const e of PIXEL_EXAMPLES) {
      const [us, uk] = (['US', 'UK'] as const).map((terms) => writePixelPattern(e.build(), { params: paramSetById(e.paramsId)!, terms }).text);
      expect(at(uk), e.id).toEqual(at(us)); notes += at(us).length;
      if (us.includes("# Row 1's ch 3")) { expect(us, e.id).toContain('counts as the first dc,'); expect(uk, e.id).toContain('counts as the first tr,'); }
    }
    expect(notes).toBeGreaterThan(80); // 86 when written
  });

  it('never leaves two consecutive identical instructions unmerged, on any example or generated design', () => {
    const texts = PIXEL_EXAMPLES.map((e) => writePixelPattern(e.build(), { params: paramSetById(e.paramsId)! }).text);
    for (const tech of PIXEL_TECHNIQUES) {
      for (let seed = 1; seed <= 4; seed++) texts.push(writePixelPattern(generatePixelDesign({ seed, technique: tech, params: WORSTED }), { params: WORSTED }).text);
    }
    for (const t of texts) {
      for (const line of rowLines(t)) {
        expect(line, line).not.toMatch(/(?:^|, )([a-z][a-z ]*?) in next (?:\d+ sts|st), \1 in next (?:\d+ sts|st)(?=,|\.| join)/);
        expect(line, line).not.toMatch(/(?:^|, )(\d+ [a-z]+) in next st, \1 in next st(?=,|\.| join)/);
      }
    }
  });

  it('the block wheel rim is one short repeat and its count is what the flatness check asks for', () => {
    const g = buildPixelExample('round-filet-compass-medallion')!;
    const w = writePixelPattern(g, { params: THREAD });
    const lines = rowLines(w.text);
    for (const l of lines) expect(l.length, l.slice(0, 40)).toBeLessThan(450);
    const rim = lines[lines.length - 1];
    expect(rim).toMatch(/\*.*\* x\d/);
    const pat = compileClean(w.text, 'block-wheel');
    const flat = analyzeFlatness(pat.graph, THREAD, { rule: 'v0.4.4' });
    const last = flat.rounds[flat.rounds.length - 1];
    expect(last.class).toBe('flat');
    const need = last.fit?.need ?? 2 * Math.PI * last.rho;
    // within 2 sc of the flat count (it was 11 short, reported as lying flat)
    expect(Math.abs(need - last.c) / stitchParam(THREAD, 'sc').width).toBeLessThan(2.5);
  });
});

describe('grid model, serialisation, symmetry folds, and resizing', () => {
  it('round-trips rect and round grids through JSON and computes exact valid symmetry folds (catches E2 uneven fold bug)', () => {
    const rect = createRectGrid({ width: 6, height: 4, mode: 'color', palette: PAL, title: 'Test rect' });
    rect.cells[1][2] = { kind: 'color', key: 'B' };
    expect(deserializeGrid(serializeGrid(rect))).toEqual(rect);
    expect(resizeRectGrid(rect, 8, 6).cells[1][2]).toEqual({ kind: 'color', key: 'B' });

    const rnd = createRoundGrid({ rings: 7, mode: 'color', baseStitch: 'sc', startSectors: 6, params: WORSTED });
    // Rings have sectors 6, 12, 18, 24, 30, 36, 42 -> gcd is 6 -> valid folds are [2, 3, 6] (NOT 8!)
    const folds = validSymmetryFolds(rnd.plan);
    expect(folds).toEqual([2, 3, 6]);
    expect(folds.includes(8)).toBe(false);
    expect(resizeRoundGrid(rnd, 9, WORSTED).rings).toBe(9);
  });
});

describe('round-3 fix 5: image import snaps anti-aliased edges to the picture colours', () => {
  /** An N×N image drawn with 4×4 supersampled anti-aliasing (edge pixels are blends). */
  function antiAliased(N: number, inside: (x: number, y: number) => boolean, fg: RGBTuple, bg: RGBTuple): Uint8ClampedArray {
    const rgba = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let hit = 0;
        for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) if (inside((x + (sx + 0.5) / 4) / N, (y + (sy + 0.5) / 4) / N)) hit++;
        const t = hit / 16;
        const o = (y * N + x) * 4;
        for (let k = 0; k < 3; k++) rgba[o + k] = Math.round(fg[k] * t + bg[k] * (1 - t));
        rgba[o + 3] = 255;
      }
    }
    return rgba;
  }
  type RGBTuple = [number, number, number];
  const heart = (x: number, y: number) => {
    const u = (x - 0.5) * 2.4;
    const v = (0.45 - y) * 2.4;
    return (u * u + v * v - 1) ** 3 - u * u * v * v * v < 0;
  };
  const letterA = (x: number, y: number) => {
    const left = Math.abs(x - (0.5 - (y - 0.15) * 0.45)) < 0.07;
    const right = Math.abs(x - (0.5 + (y - 0.15) * 0.45)) < 0.07;
    const bar = Math.abs(y - 0.62) < 0.05 && x > 0.3 && x < 0.7;
    return y > 0.1 && y < 0.9 && (left || right || bar);
  };
  const usedKeys = (cells: { kind: string; key?: string }[][]) => new Set(cells.flat().map((c) => c.key));

  it('a red heart on white stays two colours (no pink edge colour), with and without dot smoothing', () => {
    const rgba = antiAliased(240, heart, [200, 30, 50], [255, 255, 255]);
    for (const despeckle of [true, false]) {
      const g = imageToRectGrid(rgba, 240, 240, { width: 24, height: 24, mode: 'color', params: WORSTED, maxColors: 4, despeckle });
      expect(g.palette.length).toBe(2);
      expect(usedKeys(g.cells).size).toBe(2);
      const r = imageToRoundGrid(rgba, 240, 240, { rings: 8, mode: 'color', params: WORSTED, maxColors: 4, despeckle });
      expect(r.palette.length).toBe(2);
    }
  });

  it('a black letter on white has no grey cells', () => {
    const rgba = antiAliased(200, letterA, [20, 20, 20], [250, 250, 250]);
    const g = imageToRectGrid(rgba, 200, 200, { width: 20, height: 20, mode: 'color', params: WORSTED, maxColors: 4 });
    expect(g.palette.length).toBe(2);
    expect(usedKeys(g.cells).size).toBe(2);
  });

  it('a real third colour that covers part of the picture is kept', () => {
    const rgba = antiAliased(200, (x) => x > 0.66, [30, 60, 200], [255, 255, 255]);
    const inner = antiAliased(200, (x) => x > 0.33 && x <= 0.66, [230, 200, 40], [255, 255, 255]);
    for (let i = 0; i < rgba.length; i += 4) if (inner[i] !== 255 || inner[i + 2] !== 255) for (let k = 0; k < 3; k++) rgba[i + k] = inner[i + k];
    const g = imageToRectGrid(rgba, 200, 200, { width: 18, height: 18, mode: 'color', params: WORSTED, maxColors: 4 });
    expect(usedKeys(g.cells).size).toBe(3);
  });
});

describe('round-3 fix 5: counts and labels agree', () => {
  it('filet foundation: every chain is used and the text says where the ch 3 sits (filled or open first mesh)', () => {
    let openFirst = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      for (const mw of [2, 3] as const) {
        const g = generateRectPixel({ seed, technique: 'rect-filet', filetMeshWidth: mw, params: WORSTED });
        const text = writePixelPattern(g, { params: WORSTED }).text;
        const W = mw * g.width + 1;
        expect(text).toContain(`Foundation: ch ${W}.`);
        expect(text).toContain(`the other ${W - 1} ch: no ch is left over.`);
        const first = g.cells[0][g.width - 1]; // Row 1 is RS, worked right to left
        if (!(first.kind === 'filet' && first.filled)) openFirst++;
        // The compiler warns when a foundation chain is left unworked; there must be none
        const res = compilePattern(text);
        expect(res.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message)).toEqual([]);
        expect(verifyPixelGraph(res.pattern!.graph, g, WORSTED).wrongCells).toBe(0);
      }
    }
    expect(openFirst).toBeGreaterThan(0);
  });

  it('bobble chart labels each square with its two rows, ending on the last pattern row', () => {
    const g = buildPixelExample('rect-relief-sc-bobble-grid')! as RectGrid;
    const text = writePixelPattern(g, { params: WORSTED }).text;
    const lastRow = Math.max(...[...text.matchAll(/^Rows? (\d+)(?:-(\d+))?/gm)].map((m) => Number(m[2] ?? m[1])));
    expect(lastRow).toBe(2 * g.height + 1);
    expect(text).toContain(`Each chart square takes two rows: a bobble row, then a plain row back.`);
    const svg = pixelChartToSvg(g, {});
    expect(svg).toContain(`>${2 * g.height}-${2 * g.height + 1}</text>`);
    expect(svg).toContain('>2-3</text>');
  });

  it('the colour key names only the colours (no stitch abbreviation tacked onto colour A)', () => {
    const svg = pixelChartToSvg(buildPixelExample('rect-tapestry-diamond-coaster')!, {});
    expect(svg).not.toMatch(/A: [^<]*\((sc|hdc|dc|tile)\)/);
  });
});

describe('core review pins: severities, seam wording, split tolerance', () => {
  it('WIDE_RELIEF is a warning (adjacent popcorns, and a row more than 10% too wide)', () => {
    const adj = createRectGrid({ width: 8, height: 4, mode: 'stitch', baseStitch: 'dc' });
    adj.cells[1][3] = { kind: 'stitch', stitch: 'popcorn' };
    adj.cells[1][4] = { kind: 'stitch', stitch: 'popcorn' };
    const a = checkPixelGrid(adj, WORSTED);
    expect(a.warnings.find((w) => w.code === 'WIDE_RELIEF')?.severity).toBe('warning');
    expect(a.ok).toBe(false);

    const wide = createRectGrid({ width: 8, height: 4, mode: 'stitch', baseStitch: 'dc' });
    for (const c of [0, 2, 4, 6]) wide.cells[1][c] = { kind: 'stitch', stitch: 'popcorn' }; // +20%, none adjacent
    const w = checkPixelGrid(wide, WORSTED);
    const found = w.warnings.find((x) => x.code === 'WIDE_RELIEF');
    expect(found?.severity).toBe('warning');
    expect(found?.message).toMatch(/expand a row by \+\d+%/);
  });

  it('RING1_RELIEF_FALLBACK is a warning', () => {
    const g = createRoundGrid({ rings: 3, mode: 'stitch', baseStitch: 'dc', params: WORSTED });
    g.cells[0][0] = { kind: 'stitch', stitch: 'bp' };
    const found = checkPixelGrid(g, WORSTED).warnings.find((w) => w.code === 'RING1_RELIEF_FALLBACK');
    expect(found?.severity).toBe('warning');
  });

  it('filet split tolerances: the hdc 14-spoke plan holds 14 spokes through Round 7 (a 0.10 "split now" tolerance would split a round early)', () => {
    expect([FILET_SPLIT_NOW_TOL, FILET_SPLIT_NEXT_TOL_EARLY, FILET_SPLIT_NEXT_TOL, FILET_HOLD_BEFORE_SPLIT]).toEqual([0.08, 0.08, 0.14, 5]);
    const sectors = (st: 'dc' | 'hdc', S: number) => planRoundFilet(20, WORSTED, { stitch: st, startSectors: S }).map((r) => r.sectors);
    // Round 7 -> 8 is the first split: at Round 7, |e'| lies between 0.08 and 0.10
    expect(sectors('hdc', 14)).toEqual([...Array(7).fill(14), ...Array(9).fill(28), ...Array(4).fill(56)]);
  });

  it('seam crossing every-round-full-ring case: info with the full-ring wording; a part ring with no better spoke: info with the other wording', () => {
    // Every round one colour all round (rounds 2 and 4 in colour B): no join position avoids them
    const full = createRoundGrid({ rings: 5, mode: 'color', baseStitch: 'sc', startSectors: 6, palette: PAL.slice(0, 2), params: WORSTED });
    for (const r of [1, 3]) for (let s = 0; s < full.cells[r].length; s++) full.cells[r][s] = { kind: 'color', key: PAL[1].key };
    const f = checkPixelGrid(full, WORSTED).warnings.find((w) => w.code === 'SEAM_CUTS_MOTIF');
    expect(f?.severity).toBe('info');
    expect(f?.message).toMatch(/^Every round is a full ring of one colour, so the join seam runs through the colour on 2 rounds\.$/);

    // Round 2 all B except one cell: not every round is full, but no aligned spoke crosses fewer rounds
    const part = createRoundGrid({ rings: 5, mode: 'color', baseStitch: 'sc', startSectors: 6, palette: PAL.slice(0, 2), params: WORSTED });
    for (let s = 0; s < part.cells[1].length; s++) part.cells[1][s] = { kind: 'color', key: PAL[1].key };
    part.cells[2][3] = { kind: 'color', key: PAL[1].key };
    const p = checkPixelGrid(part, WORSTED).warnings.find((w) => w.code === 'SEAM_CUTS_MOTIF');
    expect(p?.severity).toBe('info');
    expect(p?.message).toMatch(/every aligned join position crosses at least as many/);
  });
});
