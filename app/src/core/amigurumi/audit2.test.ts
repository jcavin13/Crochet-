// Fixes for the second independent audit of 2026-12-08 (docs/audit/2026-12-08-independent-audit-2.md
// §7 problem 3, §7.2 and §2 problem 3). Each block names the item; each test was written first and
// failed on the code before the fix, except where a comment says otherwise.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { validateGraph } from '../graph/validate';
import { pieceGraph } from '../project/pieces';
import { paramsFile, paramSetById, stitchParam } from '../params';
import {
  PRESETS, SKIRT0, amigurumiGauge, generatePart, partPieceName, presetProfile, realiseCounts, revolve, sampleProfile, startCountFor,
  type LoopMark, type PartSpec, type Profile, type RevolveOptions,
} from './index';

const worsted = paramSetById('worsted-4_5.0mm')!;
const TAU = 2 * Math.PI;

describe('audit-2 §7.3: the doubling and halving caps name the right one', () => {
  it('repeats of 12 from a ring of 3: the doubling round says "doubling", never "halving"', () => {
    const sphere = presetProfile('sphere');
    for (const stitch of ['sc', 'hdc', 'dc'] as const) {
      const r = revolve({ profile: sphere, params: worsted, stitch, repeat: 12, startCount: 3 });
      const halve = r.warnings.find((x) => x.code === 'halve');
      for (const n of halve?.rounds ?? []) expect(r.rounds[n - 1].count, `${stitch} Rnd ${n}`).toBeLessThan(r.rounds[n - 2].count);
      const dbl = r.warnings.find((x) => x.code === 'double');
      for (const n of dbl?.rounds ?? []) expect(r.rounds[n - 1].count, `${stitch} Rnd ${n}`).toBeGreaterThan(r.rounds[n - 2].count);
      expect(r.rounds[1].count, stitch).toBe(6); // 3 → 6: a doubling round
    }
  });
  it('a narrow tube with repeats of 12 is not ballooned to 12 stitches', () => {
    // 6 stitches around (r = 6w/2π), open both ends: without repeats it is 6 a round
    const { width: w } = stitchParam(worsted, 'dc');
    const r6 = (6 * w) / TAU;
    const tube: Profile = { points: [{ r: r6, z: 0 }, { r: r6, z: 60 }], smooth: false };
    const plain = revolve({ profile: tube, params: worsted, stitch: 'dc' });
    expect(plain.rounds.every((x) => x.count === 6)).toBe(true);
    const rep = revolve({ profile: tube, params: worsted, stitch: 'dc', repeat: 12 });
    expect(rep.start.count).toBeLessThan(12);
    for (const x of rep.rounds) expect(x.count, `Rnd ${x.n}`).toBeLessThan(12);
    // and the pattern says the repeats were left
    expect(rep.warnings.some((x) => x.code === 'repeat')).toBe(true);
  });
  it('a narrow neck between wider parts keeps its width with repeats', () => {
    const { width: w } = stitchParam(worsted, 'dc');
    const rn = (5 * w) / TAU;
    const neck: Profile = { points: [{ r: 0, z: 0 }, { r: 40, z: 40 }, { r: rn, z: 70 }, { r: rn, z: 110 }, { r: 40, z: 140 }, { r: 0, z: 180 }], smooth: false };
    const rep = revolve({ profile: neck, params: worsted, stitch: 'dc', repeat: 12 });
    const narrowest = Math.min(...rep.rounds.slice(3, -3).map((x) => x.count));
    expect(narrowest).toBeLessThan(12);
  });
});

describe('audit-2 §7.3: loop rounds placed on the outline stay there with a taller loop height', () => {
  const { height: h } = stitchParam(worsted, 'sc');
  for (const loopHeight of [1.3, 1.6, 2]) {
    it(`a texture band from 20 % to 70 % and a ridge at 75 %, loop rounds ×${loopHeight}`, () => {
      const loops: LoopMark[] = [
        { at: { t: 0.2 }, until: { t: 0.7 }, loop: 'blo', use: 'texture' },
        { at: { t: 0.75 }, loop: 'blo', use: 'ridge', for: 'skirt' },
      ];
      const profile = presetProfile('cylinder');
      const sp = sampleProfile(profile);
      const r = revolve({ profile, params: worsted, loops, loopHeight });
      const ridge = r.rounds.find((x) => x.loopUse === 'ridge')!;
      expect(ridge).toBeDefined();
      // the ridge round's bottom edge (top of the round below) is where it was placed, within a round
      const below = r.rounds[ridge.n - 2].s;
      expect(Math.abs(below - 0.75 * sp.length), `ridge at s = ${below.toFixed(1)} of ${sp.length.toFixed(1)}`).toBeLessThan(loopHeight * h);
      const band = r.rounds.filter((x) => x.loopUse === 'texture');
      expect(Math.abs(band[band.length - 1].s - 0.7 * sp.length)).toBeLessThan(loopHeight * h);
    });
  }
  it('loopHeight 1 places them as before (no adjustment)', () => {
    const loops: LoopMark[] = [{ at: { t: 0.75 }, loop: 'blo', use: 'ridge', for: 'skirt' }];
    const a = revolve({ profile: presetProfile('cylinder'), params: worsted, loops });
    const b = revolve({ profile: presetProfile('cylinder'), params: worsted, loops, loopHeight: 1 });
    expect(b.text).toBe(a.text);
  });
});

describe('audit-2 §7.2: the realised fit', () => {
  it('rounding noise of one stitch is smoothed at full weight (its change of curvature is 2 stitches)', () => {
    // a 45° cone that rounds +4, +5, +4, +5 …: drawn as a straight line, every band rising alike
    const { width: w, height: h } = stitchParam(worsted, 'sc');
    const counts = [6];
    for (let k = 1; k < 16; k++) counts.push(counts[k - 1] + (k % 2 ? 4 : 5));
    const pts = realiseCounts({ counts, w, h, closedStart: true, closedEnd: false, startRadius: 0, z0: 0, dirs: counts.map(() => 1) });
    const dz = pts.slice(3).map((p, i) => p.z - pts[i + 2].z);
    const mean = dz.reduce((a, b) => a + b, 0) / dz.length;
    for (const d of dz.slice(0, -2)) expect(Math.abs(d - mean) / h, dz.map((x) => x.toFixed(2)).join(' ')).toBeLessThan(0.02);
  });
  it('radii are never negative and no band widens by more than its height (constraints, not a clamp)', () => {
    const { width: w, height: h } = stitchParam(worsted, 'sc');
    // a steep flare into a pole: the unconstrained fit overshoots
    const cases = [
      [6, 12, 18, 24, 30, 36, 42, 36, 24, 12, 6],
      [6, 12, 24, 48, 48, 24, 12, 6],
      [12, 6, 3, 6, 12, 24, 12, 6],
    ];
    for (const counts of cases) {
      for (const closedEnd of [false, true]) {
        const pts = realiseCounts({ counts, w, h, closedStart: true, closedEnd, startRadius: 0, z0: 0, dirs: counts.map(() => 1) });
        for (let k = 1; k <= counts.length; k++) {
          expect(pts[k].r, `${counts} r_${k}`).toBeGreaterThanOrEqual(0);
          expect(Math.abs(pts[k].r - pts[k - 1].r), `${counts} Δr_${k}`).toBeLessThanOrEqual(h + 1e-9);
        }
      }
    }
  });
  it('every band is one round height long and the closing gather is flat (the model revolve() places rounds for)', () => {
    const r = revolve({ profile: presetProfile('sphere'), params: worsted });
    const { height: h } = stitchParam(worsted, 'sc');
    const p = r.realised;
    for (let k = 1; k < p.length - 1; k++) expect(Math.hypot(p[k].r - p[k - 1].r, p[k].z - p[k - 1].z)).toBeCloseTo(h, 6);
    expect(p[p.length - 1].z).toBe(p[p.length - 2].z);
    expect(p[p.length - 1].r).toBe(0);
  });
});

describe('audit-2 §7.3: parts', () => {
  const { width: w, height: h } = stitchParam(worsted, 'sc');
  const part = (spec: PartSpec, loops = 36) =>
    generatePart({ spec, name: 'Skirt', of: 10, ridge: 11, loop: 'blo', loops, attach: { r: (loops * w) / TAU, z: 100 }, w, h, stitch: 'sc', stagger: true });
  it('past 90° the part is drawn on the far side of horizontal (it turns back)', () => {
    for (const down of [true, false]) {
      const p = part({ ...SKIRT0, flareDeg: 120, lengthMm: 50, down });
      const end = p.realised[p.realised.length - 1], tgt = p.target[1];
      expect(Math.sign(end.z - 100), `down ${down}`).toBe(Math.sign(tgt.z - 100));
    }
  });
  it('the counts follow the whole drawn length: the last round sits at the end of the line', () => {
    for (const flareDeg of [0, 30, 60, 90]) {
      const p = part({ ...SKIRT0, flareDeg, lengthMm: 60 });
      const K = p.rounds.length;
      // what the rounds make reaches the end of the line, within a round (it used to stop one short)
      const end = p.realised[p.realised.length - 1];
      // (a flat brim's first round is a collar: it cannot widen, so it stands h off the line; the brim
      // then reaches as far out as drawn)
      if (flareDeg < 90) expect(Math.hypot(end.r - p.target[1].r, end.z - p.target[1].z), `${flareDeg}°`).toBeLessThan(h);
      else expect(Math.abs(end.r - p.target[1].r), `${flareDeg}°`).toBeLessThan(h);
      // the last round's count is the one for the end of the line (within the rate cap's lag)
      const rEnd = p.target[1].r;
      const want = Math.round((TAU * rEnd) / w);
      if (flareDeg <= 60) expect(Math.abs(p.rounds[K - 1].count - want), `${flareDeg}°`).toBeLessThanOrEqual(1);
    }
  });
  it('a reverse-sc edge is a cord on the edge, not another band a round tall', () => {
    const plain = part({ ...SKIRT0, flareDeg: 90, lengthMm: 40 });
    const corded = part({ ...SKIRT0, flareDeg: 90, lengthMm: 40, edge: 'rsc' });
    const a = plain.realised[plain.realised.length - 1], b = corded.realised[corded.realised.length - 1];
    expect(Math.hypot(b.r - a.r, b.z - a.z)).toBeLessThan(0.6 * h);
  });
  it('piece names: cut to 24 characters, then trimmed (no space before the colon)', () => {
    const n = partPieceName('a very long name for a part that goes on', ['Body']);
    expect(n.length).toBeLessThanOrEqual(24);
    expect(n).toBe(n.trim());
    expect(partPieceName('abcdefghijklmnopqrstuvw xyz', ['Body'])).toBe('Abcdefghijklmnopqrstuvw');
  });
  it('the totals, yarn and size include the parts', () => {
    const loops: LoopMark[] = [{ at: { t: 0.6 }, loop: 'blo', use: 'ridge', for: 'skirt', part: { ...SKIRT0, flareDeg: 90, lengthMm: 40 } }];
    const plain = revolve({ profile: presetProfile('cylinder'), params: worsted, loops: [{ ...loops[0], part: undefined }] });
    const r = revolve({ profile: presetProfile('cylinder'), params: worsted, loops });
    const partSts = r.parts.reduce((a, p) => a + p.rounds.reduce((b, x) => b + x.count, 0), 0);
    expect(r.totalStitches).toBe(plain.totalStitches + partSts);
    expect(r.yarnMm).toBeGreaterThan(plain.yarnMm);
    const rMax = Math.max(...r.parts.flatMap((p) => p.realised.map((x) => x.r)));
    expect(r.dims.diameterMm).toBeCloseTo(Math.max(plain.dims.diameterMm, 2 * rMax), 6);
  });
});

/**
 * Errors of validateGraph on one piece's standalone view (project/pieces.ts pieceGraph).
 *
 * KNOWN, OUTSIDE THIS MODULE (reported 2026-12-08): pieceGraph keeps the stitches of a round worked
 * into another piece (`sc in flo of each st of Rnd 11 of Body`) but drops their anchors, which are in
 * the body, so validateGraph reports `G_ANCHOR_COUNT "sc 0 is not worked into anything"` for every
 * stitch of the part's first round. The spec's own fixture spec/fixtures/extra/n10/skirt_free_loops.cro
 * gives the same 12 errors. Exactly that, and nothing else, is set aside here: those errors on the
 * view's first round only. Every other error fails the test, and the full project graph is
 * validated with no exception above.
 */
function pieceErrors(g: ReturnType<typeof pieceGraph>) {
  return validateGraph(g, { limit: 100000 })
    .filter((x) => x.severity === 'error')
    .filter((x) => !(x.code === 'G_ANCHOR_COUNT' && x.node !== undefined && g.nodes[x.node].round === 0 && g.nodes[x.node].into.length === 0 && /is not worked into anything/.test(x.message)))
    .map((x) => `${x.code} ${x.message}`);
}

describe('audit-2 §2.3: 300 random designs over the UI ranges compile, and their graphs validate', () => {
  let seed = 20261208;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  it('every pattern compiles with no warnings or errors; every piece is a valid graph; parts are joined to the body', () => {
    let withParts = 0;
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rnd() * 5);
      const pts = Array.from({ length: n }, (_, i) => ({ r: +(rnd() < 0.25 && (i === 0 || i === n - 1) ? 0 : rnd() * 120).toFixed(1), z: +(i * (5 + rnd() * 60) - (rnd() < 0.15 ? 30 : 0)).toFixed(1), corner: rnd() < 0.3 }));
      const stitch = pick(['sc', 'hdc', 'dc'] as const);
      const base = pick(paramsFile.sets);
      const gauge = rnd() < 0.4 ? amigurumiGauge(base, stitch, { mode: 'sample', stitchesPer5cm: 2 + rnd() * 18, roundsPer5cm: 2 + rnd() * 18 }) : amigurumiGauge(base, stitch, { mode: 'nominal' });
      const params = gauge.params;
      const loops: LoopMark[] = rnd() < 0.5 ? [] : Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => {
        const use = pick(['fold', 'ridge', 'texture'] as const);
        const m: LoopMark = { at: rnd() < 0.5 ? { point: Math.floor(rnd() * (n + 1)) } : { t: rnd() }, loop: pick(['blo', 'flo'] as const), use };
        if (use === 'texture') m.until = { t: rnd() };
        if (use === 'ridge' && rnd() < 0.6) m.part = { kind: 'skirt', lengthMm: 10 + rnd() * 140, flareDeg: rnd() * 120, down: rnd() < 0.5, edge: pick(['plain', 'rsc'] as const) };
        return m;
      });
      const o: RevolveOptions = {
        profile: { points: pts, smooth: rnd() < 0.6, ends: { start: pick(['pointed', 'rounded'] as const), end: pick(['pointed', 'rounded'] as const) } },
        params, stitch, stagger: rnd() < 0.7, crispCorners: rnd() < 0.7,
        repeat: rnd() < 0.4 ? startCountFor(params, stitch) : 1,
        ...(loops.length ? { loops } : {}),
        ...(rnd() < 0.3 ? { loopHeight: 0.9 + rnd() * 0.4 } : {}),
        ...(rnd() < 0.3 ? { cornerDeg: 20 + Math.round(rnd() * 20) * 5 } : {}),
        ...(rnd() < 0.2 ? { decrease: 'invdec' as const } : {}),
      };
      const res = revolve(o);
      const c = compilePattern(res.text);
      const label = `design ${t}: ${JSON.stringify(o.profile.points)}\n${res.text}`;
      expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.line}:${d.col} ${d.code} ${d.message}`), label).toEqual([]);
      const g = c.pattern!.graph;
      // the compiled rounds have the counts the generator meant
      // the body's worked rounds (an open start's foundation chain is a round of its own, with no count)
      const body = (g.pieces ? g.rounds.filter((x) => x.piece === 0) : g.rounds).filter((x) => x.stitchCount > 0);
      expect(body.map((x) => x.stitchCount), label).toEqual(res.rounds.map((x) => x.count));
      expect(validateGraph(g).filter((x) => x.severity === 'error'), label).toEqual([]);
      if (res.parts.length) {
        withParts++;
        expect(g.pieces!.length, label).toBe(1 + res.parts.length);
        res.parts.forEach((p, k) => {
          const pc = g.pieces![k + 1];
          expect(pc.worksInto, label).toEqual([{ piece: 0, round: body[p.of - 1].index }]);
          // the round worked into the body is the part's own (no join stitch, nothing dropped)
          const own = g.nodes.filter((x) => x.round === g.rounds.filter((r) => r.piece === k + 1 && r.stitchCount > 0)[0].index);
          expect(own.length, label).toBe(p.loops);
          expect(own.filter((x) => x.joinAt !== undefined).map((x) => `${x.id} joinAt ${x.joinAt}`), label).toEqual([]);
          expect(pieceErrors(pieceGraph(g, k + 1)), `${label}\npiece ${p.name}`).toEqual([]);
          expect(g.rounds.filter((x) => x.piece === k + 1 && x.stitchCount > 0).map((x) => x.stitchCount), label).toEqual(p.rounds.map((x) => x.count));
        });
        expect(pieceErrors(pieceGraph(g, 0)), label).toEqual([]);
      }
    }
    expect(withParts).toBeGreaterThan(10);
  });
  it('every preset with a skirt and a brim compiles, joined, in every stitch', () => {
    for (const name of PRESETS.map((x) => x.id)) {
      for (const stitch of ['sc', 'hdc', 'dc'] as const) {
        const loops: LoopMark[] = [
          { at: { t: 0.35 }, loop: 'flo', use: 'ridge', for: 'brim', part: { ...SKIRT0, flareDeg: 90, edge: 'rsc' } },
          { at: { t: 0.65 }, loop: 'blo', use: 'ridge', for: 'skirt', part: SKIRT0 },
        ];
        const res = revolve({ profile: presetProfile(name), params: worsted, stitch, loops });
        const c = compilePattern(res.text);
        expect(c.diagnostics.map((d) => `${d.code} ${d.message}`), `${name} ${stitch}\n${res.text}`).toEqual([]);
        const g = c.pattern!.graph;
        for (let k = 0; k < (g.pieces?.length ?? 1); k++) expect(pieceErrors(pieceGraph(g, k)), `${name} ${stitch} piece ${k}`).toEqual([]);
      }
    }
  });
});
