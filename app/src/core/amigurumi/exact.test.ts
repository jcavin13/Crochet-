// Exact cases for the surface-of-revolution generator: shapes whose round counts are known in closed
// form, checked against the formulas, plus the realised shape read back from the counts.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { analyzeFlatness } from '../flatness';
import { paramSetById } from '../params';
import {
  amigurumiGauge, classifyRounds, coneAngleBand, coneHalfAngleDeg, presetProfile, realiseAt, revolve, sampleProfile,
  MIN_RING, type Profile, type RevolveResult,
} from './index';

const worsted = paramSetById('worsted-4_5.0mm')!;
// a second gauge with a different h/w (short stitches): 20 sts and 25 rnds / 10 cm → w 5, h 4
const short = amigurumiGauge(worsted, 'sc', { mode: 'sample', stitchesPer5cm: 10, roundsPer5cm: 12.5 }).params;
const TAU = 2 * Math.PI;
const deg = Math.PI / 180;

function compiles(r: RevolveResult) {
  const c = compilePattern(r.text);
  expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message), r.text).toEqual([]);
  expect(c.pattern!.graph.rounds.filter((x) => x.stitchCount > 0).map((x) => x.stitchCount)).toEqual(r.rounds.map((x) => x.count));
}
const changes = (r: RevolveResult) => r.rounds.slice(1).map((x) => x.change);
/** A dense polyline (corners < 45°, so no back-loop rounds), open/closed as the curve says. */
const polyline = (f: (t: number) => { r: number; z: number }, n = 600): Profile =>
  ({ points: Array.from({ length: n + 1 }, (_, i) => f(i / n)), smooth: false });

describe('exact cases', () => {
  for (const params of [worsted, short]) {
    const w = params.stitches.sc.width, h = params.stitches.sc.height;
    const rate = (TAU * h) / w;

    describe(`${params.id} (h/w = ${(h / w).toFixed(3)})`, () => {
      it('cone of half-angle α: constant Δn = 2π(h/w)·sin α within rounding; the realised angle is asin(Δn·w/2πh)', () => {
        for (const a of [15, 30, 45, 60]) {
          const H = 120, R = H * Math.tan(a * deg);
          const r = revolve({ profile: { points: [{ r: 0, z: H }, { r: R, z: 0 }], smooth: false }, params });
          const d = rate * Math.sin(a * deg);
          // away from the tip (held at the minimum ring) every change is ⌊d⌋ or ⌈d⌉: per-round rounding, no drift
          const body = r.rounds.filter((x) => x.n > 3 && !x.clamped);
          for (const x of body) {
            expect([Math.floor(d), Math.ceil(d)], `α ${a} Rnd ${x.n}`).toContain(x.change);
            expect(Math.abs(x.count - x.exact)).toBeLessThanOrEqual(0.5 + 1e-9);
          }
          // mean over the body = d to within one stitch spread over the run
          const mean = (body[body.length - 1].count - body[0].prev) / body.length;
          expect(Math.abs(mean - d), `α ${a}`).toBeLessThan(1.01 / body.length + 1e-9);
          // read back: the realised meridian leaves the axis at asin(mean Δn·w/2πh) ≈ α
          const a0 = r.rounds[3].realised, a1 = r.rounds[r.rounds.length - 2].realised;
          const angle = Math.atan2(Math.abs(a1.r - a0.r), Math.abs(a1.z - a0.z)) / deg;
          expect(Math.abs(angle - a), `realised α ${a}`).toBeLessThan(2.5);
          expect(Math.abs(coneHalfAngleDeg(mean, w, h)! - a)).toBeLessThan(2);
          // the schedule says "cone" for the body
          const cone = r.sections.find((s) => s.kind === 'cone' || s.kind === 'flat');
          expect(cone, `α ${a}: ${r.sections.map((s) => s.text).join(' | ')}`).toBeDefined();
          expect(cone!.to - cone!.from).toBeGreaterThan(body.length - 4);
          if (a < 60) expect(Math.abs(cone!.angleDeg! - a)).toBeLessThan(3);
          compiles(r);
        }
      });

      it('cylinder (tube): Δn = 0 every round; a straight tube', () => {
        const r = revolve({ profile: { points: [{ r: 25, z: 0 }, { r: 25, z: 80 }], smooth: false }, params });
        expect(changes(r).every((c) => c === 0)).toBe(true);
        expect(r.rounds[0].count).toBe(Math.round((TAU * 25) / w));
        expect(r.sections.slice(1).map((s) => s.kind)).toEqual(['tube']);
        for (const p of r.realised) expect(p.r).toBeCloseTo((r.rounds[0].count * w) / TAU, 9);
        compiles(r);
      });

      it('flat disc: N_k = round(k·2πh/w), realised flat or the shallow cone the counts make', () => {
        const R = 15 * h;
        const r = revolve({ profile: { points: [{ r: 0, z: 0 }, { r: R, z: 0 }], smooth: false }, params });
        r.rounds.forEach((x, i) => expect(x.count, `Rnd ${i + 1}`).toBe(Math.round(((i + 1) * TAU * h) / w)));
        // the flatness checker (with its compliance band) calls every round flat. The drawing is the
        // rigid band model with no flat slack (audit 2026-12-08): a rate of 5.03 worked as +5 is
        // 0.6 % short and is drawn as the shallow cone that makes, √(h² − Δρ²) a round; real fabric
        // that close to flat usually lies flat (it stretches that much), which the drawing does not
        // model. (This replaced "every point within 0.1 R of flat", which the 1 % slack produced.)
        const f = analyzeFlatness(compilePattern(r.text).pattern!.graph, params);
        expect(f.rounds.every((x) => x.class === 'flat')).toBe(true);
        let rigid = 0;
        r.rounds.forEach((x) => { const d = (x.change * w) / TAU; rigid += Math.sqrt(Math.max(0, h * h - d * d)); });
        for (const p of r.realised) expect(Math.abs(p.z)).toBeLessThanOrEqual(1.05 * rigid + 0.01 * R);
        if (rigid < 0.01 * R) for (const p of r.realised) expect(Math.abs(p.z)).toBeLessThan(0.02 * R);
        expect(r.sections[1].kind).toBe('flat');
        compiles(r);
      });

      it('sphere: N_k = round(2πR·sin(k·h′/R)/w) with h′ = πR/G (closed end lands on a whole round)', () => {
        const R = 40;
        const r = revolve({ profile: polyline((t) => ({ r: R * Math.sin(Math.PI * t), z: R * (1 - Math.cos(Math.PI * t)) })), params });
        const L = sampleProfile(polyline((t) => ({ r: R * Math.sin(Math.PI * t), z: R * (1 - Math.cos(Math.PI * t)) }))).length;
        const G = Math.round(L / h), hp = L / G;
        expect(r.closedEnd).toBe(true);
        for (const x of r.rounds) {
          if (x.exact === 0 || x.clamped) continue;
          const f = (TAU * R * Math.sin((x.n * hp) / R)) / w;
          expect(Math.abs(x.exact - f), `Rnd ${x.n}`).toBeLessThan(0.02);
          if (x.n > 1 && x.n < G - 1) expect(Math.abs(x.count - f), `Rnd ${x.n}`).toBeLessThanOrEqual(0.5 + 0.02);
        }
        const counts = r.rounds.map((x) => x.count);
        expect(counts).toEqual([...counts].reverse());
        expect(r.sections.map((s) => s.kind)).toEqual(['start', 'dome', 'closing']);
        // realised: the poles come out flat. Near a pole the sphere asks for the flat rate minus
        // rate·θ²/2 a round, which rounds to the flat rate until that is half a stitch (θ² ≈ 1/rate),
        // so the cap of the ball is worked as a flat circle: a sag of about R(1 − cos θ) ≈ R/(2·rate)
        // that integer counts cannot express. Beyond that, within about a round.
        const sag = R / (2 * rate);
        expect(r.maxDistance).toBeLessThan(1.25 * h + sag);
        expect(Math.abs(r.dims.heightMm - 2 * R)).toBeLessThan(2 * (h + sag));
        expect(Math.abs(r.dims.diameterMm - 2 * R)).toBeLessThan(w);
        compiles(r);
      });

      it('frustum (open both ends): constant Δn from a chain ring', () => {
        const a = 25;
        const H = 70, r0 = 20, r1 = r0 + H * Math.tan(a * deg);
        const r = revolve({ profile: { points: [{ r: r0, z: 0 }, { r: r1, z: H }], smooth: false }, params });
        expect(r.start.kind).toBe('chain');
        expect(r.start.count).toBe(Math.round((TAU * r0) / w));
        const d = rate * Math.sin(a * deg);
        for (const x of r.rounds.slice(2)) expect([Math.floor(d), Math.ceil(d)]).toContain(x.change);
        for (const x of r.rounds.slice(1)) expect(Math.abs(x.count - (TAU * (r0 + x.s * Math.sin(a * deg))) / w)).toBeLessThanOrEqual(0.5 + 1e-6);
        compiles(r);
      });

      it('torus-like overhang (outer half of a torus, going past the top and back down): N_k = round(2π(c + ρ·cos θ_k)/w)', () => {
        const c = 40, rho = 20, t0 = -Math.PI / 2, t1 = (3 * Math.PI) / 4;
        const prof = polyline((t) => { const th = t0 + (t1 - t0) * t; return { r: c + rho * Math.cos(th), z: rho * Math.sin(th) }; });
        const r = revolve({ profile: prof, params });
        expect(r.warnings.find((x) => x.code === 'overhang')).toBeUndefined();
        for (const x of r.rounds.slice(1)) {
          const th = t0 + (x.n * h) / rho;
          if (th > t1) continue; // past the drawn end: follows the end tangent
          expect(Math.abs(x.count - (TAU * (c + rho * Math.cos(th))) / w), `Rnd ${x.n}`).toBeLessThanOrEqual(0.5 + 0.02);
        }
        // it climbs, then turns back down: the realised meridian has both directions
        expect(r.rounds.some((x) => x.dir > 0) && r.rounds.some((x) => x.dir < 0)).toBe(true);
        compiles(r);
      });
    });
  }
});

describe('tips', () => {
  it('a smooth two-point cone: rounded by default (meets the axis square), pointed on request', () => {
    const pts = [{ r: 0, z: 100 }, { r: 30, z: 0 }];
    const round = sampleProfile({ points: pts, smooth: true });
    const point = sampleProfile({ points: pts, smooth: true, ends: { start: 'pointed' } });
    const slopeAt = (sp: typeof round, s: number) => { const p = sp.pts.find((q) => q.s >= s)!; return p.r / (100 - p.z || 1e-9); };
    expect(slopeAt(round, 3)).toBeGreaterThan(1);        // leaves the axis sideways
    expect(slopeAt(point, 3)).toBeCloseTo(0.3, 1);       // along the cone: tan α = 30/100
    const rr = revolve({ profile: { points: pts, smooth: true }, params: worsted });
    const rp = revolve({ profile: { points: pts, smooth: true, ends: { start: 'pointed' } }, params: worsted });
    expect(rr.tips.start).toBe('rounded');
    expect(rp.tips.start).toBe('pointed');
    expect(rp.sections.find((s) => s.kind === 'cone')).toBeDefined();
  });

  it('a polyline cone with a rounded tip gets a fillet: the first rounds widen like a dome', () => {
    const pts = [{ r: 0, z: 100 }, { r: 30, z: 0 }];
    const sp = sampleProfile({ points: pts, smooth: false, ends: { start: 'rounded' } });
    expect(sp.pts.length).toBeGreaterThan(10);
    expect(sp.pts[sp.pts.length - 1]).toMatchObject({ r: 30, z: 0 });
    const r = revolve({ profile: { points: pts, smooth: false, ends: { start: 'rounded' } }, params: worsted });
    expect(r.rounds[0].count).toBeGreaterThan(4);
  });

  it('the Cone preset is pointed and says so; the 4-stitch minimum is reported with its size', () => {
    const r = revolve({ profile: presetProfile('cone'), params: worsted });
    expect(r.tips.start).toBe('pointed');
    expect(r.rounds[0].count).toBe(MIN_RING);
    const note = r.warnings.find((x) => x.code === 'tip');
    expect(note?.message).toMatch(/fewest a round can have/);
    expect(note?.message).toMatch(/0\.8 cm across/); // 4 × 6.5 mm / π
    expect(r.sections[0].text).toMatch(/pointed tip/);
  });

  it('a pointed start is not snapped to the flat-circle count', () => {
    const H = 100, R = H * Math.tan(55 * deg);
    const r = revolve({ profile: { points: [{ r: 0, z: H }, { r: R, z: 0 }], smooth: false }, params: worsted });
    expect(r.rounds[0].count).toBe(5); // 2π·h·sin 55°/w = 4.9; a rounded start would snap to 6
  });
});

describe('schedule in plain words', () => {
  const R = (cs: number[], blo: number[] = []) => cs.map((count, i) => ({ n: i + 1, count, change: i ? count - cs[i - 1] : count, blo: blo.includes(i + 1) || undefined }));
  it('cone, dome, tube, flat base, narrowing', () => {
    const cone = classifyRounds(R([3, 6, 9, 12, 15, 18, 21, 24]), 6);
    expect(cone[1].text).toBe('Rnds 2–8: cone, about 30° — +3 every round');
    const noisy = classifyRounds(R([4, 5, 7, 8, 10, 11, 13, 14]), 6);
    expect(noisy[1].text).toBe('Rnds 2–8: cone, about 14° — +1 or +2 a round (about +1.4)');
    const dome = classifyRounds(R([6, 12, 17, 22, 25, 26, 26]), 6);
    expect(dome[1].kind).toBe('dome');
    expect(dome[1].rule).toBe('increases taper 6, 5, 5, 3, 1, 0');
    const cyl = classifyRounds(R([6, 12, 18, 24, 30, 30, 30, 30, 30], [6]), 6);
    expect(cyl.map((s) => `${s.from}-${s.to} ${s.kind}`)).toEqual(['1-1 start', '2-5 flat', '6-6 corner', '7-9 tube']);
    expect(cyl[1].title).toBe('flat base');
    const nar = classifyRounds(R([30, 27, 24, 21, 18, 15, 12]), 6);
    expect(nar[1].kind).toBe('narrowing');
    expect(nar[1].rule).toBe('−3 every round');
  });
  it('comment lines go into the pattern and it still compiles', () => {
    const r = revolve({ profile: presetProfile('cone'), params: worsted });
    expect(r.text).toMatch(/^# Rnds 3–\d+: cone, about 1[67]° — /m);
    compiles(r);
    const s = revolve({ profile: presetProfile('sphere'), params: worsted });
    expect(s.text).toMatch(/^# Rnds 2–\d+: dome — increases taper/m);
    expect(s.text).toMatch(/^# Stuff firmly/m);
    compiles(s);
  });
});

describe('amigurumi gauge', () => {
  it('flat-circle check: +N a round lies flat ⇒ h/w = N/2π; tube check gives w', () => {
    const g = amigurumiGauge(worsted, 'sc', { mode: 'checks', flatPerRound: 5, tubeStitches: 30, tubeCm: 15 });
    expect(g.w).toBeCloseTo(5, 9);
    expect(g.ratio).toBeCloseTo(5 / TAU, 9);
    expect(g.flatRate).toBeCloseTo(5, 9);
    expect(g.measured).toBe(true);
    // a flat circle at that gauge adds exactly +5 a round
    const disc = revolve({ profile: { points: [{ r: 0, z: 0 }, { r: 60, z: 0 }], smooth: false }, params: g.params });
    expect(disc.rounds.slice(1, 8).every((x) => x.change === 5)).toBe(true);
    compiles(disc);
  });
  it('a measured sample: 5 cm / count; nominal stays nominal', () => {
    const g = amigurumiGauge(worsted, 'sc', { mode: 'sample', stitchesPer5cm: 10, roundsPer5cm: 11 });
    expect(g.w).toBeCloseTo(5, 9);
    expect(g.h).toBeCloseTo(50 / 11, 9);
    const n = amigurumiGauge(worsted, 'sc', { mode: 'nominal' });
    expect(n.measured).toBe(false);
    expect(n.source).toMatch(/not measured/);
    expect(amigurumiGauge(worsted, 'sc', { mode: 'sample', stitchesPer5cm: 0, roundsPer5cm: 11 }).error).toBeDefined();
  });
  it('a ±10 % error in h/w moves a +3 cone between about 27° and 34°', () => {
    const b = coneAngleBand(3, 6.5, 6.175, 10);
    expect(b.nominal).toBeCloseTo(30.2, 0);
    expect(b.highRatio!).toBeLessThan(b.nominal!);
    expect(b.lowRatio!).toBeGreaterThan(b.nominal!);
    expect(b.highRatio).toBeCloseTo(27.2, 0);
    expect(b.lowRatio).toBeCloseTo(34.1, 0);
    expect(coneHalfAngleDeg(7, 6.5, 6.175)).toBeNull(); // more than flat: ruffles
  });
  it('realiseAt: same counts, taller stitches ⇒ a taller, narrower-angled piece; size scales with w', () => {
    const r = revolve({ profile: presetProfile('cone'), params: worsted });
    const tall = realiseAt(r, r.w, r.h * 1.1), same = realiseAt(r, r.w, r.h);
    const H = (p: { z: number }[]) => Math.max(...p.map((q) => q.z)) - Math.min(...p.map((q) => q.z));
    expect(H(same)).toBeCloseTo(r.dims.heightMm, 6);
    expect(H(tall)).toBeGreaterThan(H(same) * 1.08);
    const big = realiseAt(r, r.w * 2, r.h * 2);
    expect(H(big)).toBeCloseTo(2 * H(same), 6);
  });
});
