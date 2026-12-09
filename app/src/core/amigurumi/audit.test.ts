// Fixes for the independent audit of 2026-12-08 (docs/audit/2026-12-08-independent-audit.md §2).
// Each block names the audit item it checks. Written before the fixes; each failed on the old code
// except where noted.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFile, paramSetById, stitchParam } from '../params';
import {
  AXIS_MM, PRESETS, amigurumiGauge, classifyRounds, hat, presetProfile, realiseCounts, revolve, sampleProfile, spreadEvenly, startCountFor,
  type LoopMark, type Profile, type RevolveOptions,
} from './index';

const worsted = paramSetById('worsted-4_5.0mm')!;
const TAU = 2 * Math.PI;

function clean(text: string) {
  const c = compilePattern(text);
  const bad = c.diagnostics.filter((d) => d.severity !== 'info');
  expect(bad.map((d) => `${d.code} ${d.message}`), text).toEqual([]);
  return c.pattern!;
}
/** Every round is a legal step from the one before: at most doubling, at most halving. */
function legal(counts: number[]) {
  for (let i = 1; i < counts.length; i++) {
    expect(counts[i], `${counts[i - 1]} → ${counts[i]}`).toBeLessThanOrEqual(2 * counts[i - 1]);
    expect(2 * counts[i], `${counts[i - 1]} → ${counts[i]}`).toBeGreaterThanOrEqual(counts[i - 1]);
  }
}

describe('audit 2.1/1: loopHeight counts rounds by their real heights', () => {
  const { height: h } = stitchParam(worsted, 'sc');
  // an open tube exactly 20 round heights long
  const tube = (L: number): Profile => ({ points: [{ r: 30, z: 0 }, { r: 30, z: L }], smooth: false });
  it('20-round tube with Rnds 2–20 at ×1.3: 16 rounds whose heights add up to the drawn length (the old code made 14)', () => {
    const loops: LoopMark[] = [{ from: 2, to: 20, loop: 'blo', use: 'texture' }];
    const r = revolve({ profile: tube(20 * h), params: worsted, loops, loopHeight: 1.3 });
    expect(r.rounds.length).toBe(16);
    const total = r.rounds.reduce((a, x) => a + h * (x.heightFactor ?? 1), 0);
    expect(Math.abs(total - 20 * h)).toBeLessThanOrEqual(0.65 * h);
    // round tops sit at the accumulated heights
    let s = 0;
    r.rounds.forEach((x) => { s += h * (x.heightFactor ?? 1); expect(x.s).toBeCloseTo(s, 6); });
  });
  it('a closed piece: the accumulated heights land on the end of the drawing', () => {
    const sphere = presetProfile('sphere');
    const L = sampleProfile(sphere).length;
    const loops: LoopMark[] = [{ from: 3, to: 9, loop: 'flo', use: 'texture' }];
    for (const lh of [0.9, 1.15, 1.3]) {
      const r = revolve({ profile: sphere, params: worsted, loops, loopHeight: lh });
      const inside = r.rounds.filter((x) => x.exact > 0);
      const last = inside[inside.length - 1];
      // the gather closes one (stretched) plain round height after the last round
      const hs = (L - last.s);
      expect(hs).toBeGreaterThan(0.5 * h);
      expect(hs).toBeLessThan(1.5 * h);
      for (const x of r.rounds) if (x.n >= 3 && x.n <= 9) expect(x.heightFactor).toBe(lh);
    }
  });
  it('a tall round may add more stitches: the rate cap scales with its height', () => {
    // a flat disc with every round tall: each round adds about 1.3 × the flat rate, no "steep" warning
    const disc: Profile = { points: [{ r: 0, z: 0 }, { r: 80, z: 0 }], smooth: false };
    const r = revolve({ profile: disc, params: worsted, crispCorners: false, loops: [{ from: 2, to: 60, loop: 'blo', use: 'texture' }], loopHeight: 1.3 });
    expect(r.warnings.find((w) => w.code === 'steep')).toBeUndefined();
    const rate = r.flatRate;
    const ch = r.rounds.slice(3, -1).map((x) => x.change);
    for (const c of ch) expect(Math.abs(c - 1.3 * rate)).toBeLessThanOrEqual(1);
  });
  it('closing rounds beyond the drawing keep the nominal height of a marked round', () => {
    const cone: Profile = { points: [{ r: 0, z: 0 }, { r: 40, z: 10 }, { r: 0, z: 14 }], smooth: false };
    // a caller asks to close down to 3 stitches: closing rounds beyond the drawing
    const r = revolve({ profile: cone, params: worsted, loops: [{ from: 2, to: 40, loop: 'blo', use: 'texture' }], loopHeight: 1.2, endMax: 3 });
    const closing = r.rounds.filter((x) => x.exact === 0);
    expect(closing.length).toBeGreaterThan(0);
    for (const x of closing) expect(x.heightFactor).toBe(1.2);
  });
  it('section angles use the height of the rounds they describe', () => {
    const rate = 6;
    // +3 a round at the flat rate 6 is a 30° cone; at ×1.3 tall rounds +3.9 is the same 30°
    const rounds = [{ n: 1, count: 6, change: 6 }, ...Array.from({ length: 6 }, (_, i) => ({ n: i + 2, count: 6 + 4 * (i + 1), change: 4, heightFactor: 4 / 3 }))];
    const s = classifyRounds(rounds, rate);
    expect(s[1].title).toBe('cone, about 30°');
  });
  it('loopHeight 1 is no adjustment at all (same text, sections, warnings and drawing)', () => {
    for (const p of PRESETS) {
      const loops: LoopMark[] = [{ from: 3, to: 5, loop: 'flo', use: 'texture' }];
      const a = revolve({ profile: presetProfile(p.id), params: worsted, loops });
      const b = revolve({ profile: presetProfile(p.id), params: worsted, loops, loopHeight: 1 });
      expect(b.text).toBe(a.text);
      expect(b.realised).toEqual(a.realised);
    }
  });
});

describe('audit 2.1/1: only a fold suppresses the automatic corner fold', () => {
  const box: Profile = { points: [{ r: 0, z: 0 }, { r: 30, z: 0 }, { r: 30, z: 40 }, { r: 0, z: 40 }], smooth: false };
  const plain = revolve({ profile: box, params: worsted });
  const auto = plain.rounds.filter((r) => r.loopUse === 'corner').map((r) => r.n);
  it('the box: an automatic fold after the base corner, an offer at the top corner (its rounds decrease)', () => {
    expect(auto.length).toBe(1);
    expect(plain.loopProposals.length).toBe(1);
  });
  it('a texture round or a ridge on the corner round leaves the corner to be folded on the next even round', () => {
    for (const use of ['texture', 'ridge'] as const) {
      const r = revolve({ profile: box, params: worsted, loops: [{ from: auto[0], loop: 'flo', use }] });
      expect(r.rounds[auto[0] - 1].loopUse).toBe(use);
      expect(r.rounds.filter((x) => x.loopUse === 'corner').map((x) => x.n), use).toEqual([auto[0] + 1]);
      expect(r.loopProposals.length).toBe(1);
    }
  });
  it('a fold placed there is the corner\'s fold: no second one', () => {
    const r = revolve({ profile: box, params: worsted, loops: [{ from: auto[0], loop: 'blo', use: 'fold' }] });
    expect(r.rounds.filter((x) => x.loopUse === 'corner').length).toBe(0);
    expect(r.loopProposals.length).toBe(1);
  });
});

describe('audit 2.1/2: no crash with symmetric repeats and a small start', () => {
  for (const [stitch, n1] of [['sc', 3], ['hdc', 3], ['hdc', 5], ['dc', 3], ['dc', 5]] as const) {
    it(`${stitch}, start ${n1}, repeats of ${startCountFor(worsted, stitch)}`, () => {
      for (const p of PRESETS) {
        const r = revolve({ profile: presetProfile(p.id), params: worsted, stitch, repeat: startCountFor(worsted, stitch), startCount: n1 });
        legal([r.start.count, ...r.rounds.map((x) => x.count)].slice(r.start.kind === 'ring' ? 1 : 0));
        clean(r.text);
      }
    });
  }
});

describe('audit 2.1/2: a closed end with repeats larger than the closing size still closes', () => {
  it('dc with repeats of 12 closes to at most 8 stitches, and says the last round leaves the repeats', () => {
    for (const p of PRESETS) {
      const r = revolve({ profile: presetProfile(p.id), params: worsted, stitch: 'dc', repeat: 12 });
      if (!r.closedEnd) continue;
      const last = r.rounds[r.rounds.length - 1].count;
      expect(last, p.id).toBeLessThanOrEqual(8);
      legal(r.rounds.map((x) => x.count));
      clean(r.text);
      expect(r.warnings.some((w) => w.code === 'end' && /multiple of 12/.test(w.message)), p.id).toBe(true);
    }
  });
  it('every preset, stitch and repeat setting closes to at most 8 stitches', () => {
    for (const ps of paramsFile.sets) for (const p of PRESETS) for (const stitch of ['sc', 'hdc', 'dc'] as const) for (const rep of [1, startCountFor(ps, stitch)]) {
      const r = revolve({ profile: presetProfile(p.id), params: ps, stitch, repeat: rep });
      if (r.closedEnd) expect(r.rounds[r.rounds.length - 1].count, `${ps.id} ${p.id} ${stitch} ${rep}`).toBeLessThanOrEqual(8);
    }
  });
  it('if an opening is ever left larger than asked (a caller asks for endMax 0), the pattern says how large it is', () => {
    const r = revolve({ profile: presetProfile('sphere'), params: worsted, endMax: 0 });
    expect(r.rounds[r.rounds.length - 1].count).toBe(1);
    expect(r.text).toMatch(/\(1 stitch, an opening about 0\.\d cm across\)/);
  });
});

describe('audit 2.1/2: the hat finish steps down', () => {
  const g = { stitches: 14, rows: 10 };
  it('hdc and dc: hdc, sc, then sl st', () => {
    for (const stitch of ['hdc', 'dc'] as const) {
      const r = hat({ gauge: g, headCm: 50, heightCm: 18, stitch });
      expect(r.text).toContain('Finish with hdc, sc, then sl st');
      expect(r.text).not.toContain('sc, hdc, then sl st');
      clean(r.text);
    }
  });
  it('sc: just a sl st', () => {
    const r = hat({ gauge: { stitches: 18, rows: 20 }, headCm: 50, heightCm: 18, stitch: 'sc' });
    expect(r.text).toContain('Finish with a sl st in the next st');
    expect(r.text).not.toMatch(/Finish with sc/);
  });
});

describe('audit 2.1/2: equal-height stepping follows a polyline between its corners', () => {
  it('a polyline cone gets rounds all the way up, not all at its base', () => {
    const cone: Profile = { points: [{ r: 40, z: 0 }, { r: 0, z: 60 }], smooth: false };
    const r = revolve({ profile: cone, params: worsted, stepping: 'height' });
    const zs = r.rounds.map((x) => x.target.z);
    for (let i = 1; i < zs.length; i++) expect(zs[i]).toBeGreaterThan(zs[i - 1]);
    const counts = r.rounds.map((x) => x.count);
    expect(counts[counts.length - 1]).toBeLessThan(counts[0]);
  });
});

describe('audit 2.2/6: one threshold for "on the axis"', () => {
  it('a rounded end 0.3 mm off the axis is treated as on the axis (meets it square)', () => {
    const at = (r: number) => sampleProfile({ points: [{ r: 0, z: 0 }, { r: 30, z: 15 }, { r, z: 30 }], smooth: true, ends: { end: 'rounded' } });
    const a = at(0), b = at(0.3);
    const tan = (sp: typeof a) => { const p = sp.pts, q = p[p.length - 2], e = p[p.length - 1]; return Math.atan2(e.z - q.z, q.r - e.r); };
    expect(AXIS_MM).toBe(0.5);
    expect(Math.abs(tan(b) - tan(a))).toBeLessThan(0.05);
  });
});

describe('audit 2.2/6: a held pointed start does not swallow loop rounds', () => {
  it('a texture round inside the held start is listed', () => {
    const spike: Profile = { points: [{ r: 0, z: 0 }, { r: 2, z: 30 }, { r: 25, z: 45 }, { r: 25, z: 70 }], smooth: false };
    const base = revolve({ profile: spike, params: worsted });
    // held at 4 for four rounds, then an automatic fold at the corner: the old code put Rnds 1–5 in
    // the start and so never listed that fold
    expect(base.sections[0].to).toBe(4);
    expect(base.sections[1]).toMatchObject({ from: 5, to: 5, kind: 'corner' });
    const r = revolve({ profile: spike, params: worsted, loops: [{ from: 2, loop: 'flo', use: 'texture' }] });
    const all = r.sections.flatMap((s) => s.loops ?? []);
    expect(all.join(' ')).toMatch(/Rnd 2: front loops only/);
    expect(r.text).toMatch(/Rnd 2: front loops only \(texture\)/);
  });
  it('a fold inside the held start becomes its own section', () => {
    const spike: Profile = { points: [{ r: 0, z: 0 }, { r: 2, z: 30 }, { r: 25, z: 45 }, { r: 25, z: 70 }], smooth: false };
    const r = revolve({ profile: spike, params: worsted, loops: [{ from: 3, loop: 'blo', use: 'fold' }] });
    expect(r.sections.some((s) => s.kind === 'corner' && s.from === 3)).toBe(true);
  });
});

describe('audit 2.1/3: the realised drawing has no flat dead zone and no phantom gather', () => {
  const w = 5.2, h = 5;
  const band = (deg: number, K = 10) => {
    // counts whose radius steps by exactly h·sin(deg) a round, from a chain ring
    const d = h * Math.sin((deg * Math.PI) / 180);
    const counts = Array.from({ length: K }, (_, k) => ((50 + (k + 1) * d) * TAU) / w);
    return realiseCounts({ counts, w, h, closedStart: false, closedEnd: false, startRadius: 50, z0: 0, dirs: counts.map(() => 1) });
  };
  for (const deg of [60, 75, 85, 88]) {
    it(`a ${deg}° band rises by h·cos ${deg}° a round (within 3 %)`, () => {
      const p = band(deg);
      const rise = (p[p.length - 1].z - p[0].z) / (p.length - 1);
      const want = h * Math.cos((deg * Math.PI) / 180);
      expect(Math.abs(rise - want) / want).toBeLessThan(0.03);
    });
  }
  it('a band that would need more than h of radius per round lies flat (it would ruffle)', () => {
    const counts = Array.from({ length: 8 }, (_, k) => ((50 + (k + 1) * 1.2 * h) * TAU) / w);
    const p = realiseCounts({ counts, w, h, closedStart: false, closedEnd: false, startRadius: 50, z0: 0, dirs: counts.map(() => 1) });
    expect(Math.abs(p[p.length - 1].z)).toBeLessThan(1e-6);
  });
  it('rounding noise is smoothed: a +1/+2 cone is drawn as one straight cone', () => {
    const counts: number[] = [];
    for (let k = 0; k < 16; k++) counts.push(30 + Math.round(1.5 * (k + 1)));
    const p = realiseCounts({ counts: counts.map((c) => c), w, h, closedStart: false, closedEnd: false, startRadius: (30 * w) / TAU, z0: 0, dirs: counts.map(() => 1) });
    const ang = p.slice(1).map((q, i) => Math.atan2(q.z - p[i].z, q.r - p[i].r));
    const mid = ang.slice(3, -3);
    expect(Math.max(...mid) - Math.min(...mid)).toBeLessThan((4 * Math.PI) / 180);
  });
  it('the closing gather adds no height: the end point sits level with the last round', () => {
    const r = revolve({ profile: presetProfile('sphere'), params: worsted });
    const e = r.realised[r.realised.length - 1], q = r.realised[r.realised.length - 2];
    expect(e.r).toBe(0);
    expect(e.z).toBeCloseTo(q.z, 9);
  });
  it('the radii stay what the counts make (within a fraction of a stitch width)', () => {
    for (const p of PRESETS) {
      const r = revolve({ profile: presetProfile(p.id), params: worsted });
      for (const x of r.rounds) expect(Math.abs(x.realised.r - (x.count * r.w) / TAU), `${p.id} Rnd ${x.n}`).toBeLessThan(0.35 * r.w);
    }
  });
  it('each band of the drawing is one round height long', () => {
    for (const p of PRESETS) {
      const r = revolve({ profile: presetProfile(p.id), params: worsted });
      const pts = r.realised;
      const last = r.closedEnd ? pts.length - 2 : pts.length - 1;
      for (let i = 1; i <= last; i++) {
        const L = Math.hypot(pts[i].r - pts[i - 1].r, pts[i].z - pts[i - 1].z);
        // a band that would need more than h of radius is drawn flat and longer (it ruffles)
        const need = Math.abs(((r.rounds[i - 1].count - (i > 1 ? r.rounds[i - 2].count : r.start.kind === 'ring' ? 0 : r.start.count)) * r.w) / TAU);
        if (need < r.h * 0.999) expect(Math.abs(L - r.h), `${p.id} band ${i}`).toBeLessThan(0.02 * r.h);
      }
    }
  });
});

describe('audit 2.1/1: a measured gauge says so in its parameters', () => {
  it('status is "fitted" and the hook is the one entered', () => {
    const g = amigurumiGauge(worsted, 'sc', { mode: 'sample', stitchesPer5cm: 11, roundsPer5cm: 12, hookMm: 3.5 });
    expect(g.measured).toBe(true);
    expect(g.params.status).toBe('fitted');
    expect(g.params.hook_mm).toBe(3.5);
    expect(revolve({ profile: presetProfile('sphere'), params: g.params }).text).toContain('hook: 3.5mm');
  });
  it('without a hook, the source says the hook was not given (the yarn preset\'s is kept in the header)', () => {
    const g = amigurumiGauge(worsted, 'sc', { mode: 'checks', flatPerRound: 6, tubeStitches: 24, tubeCm: 12 });
    expect(g.params.status).toBe('fitted');
    expect(g.source).toMatch(/hook not given/);
    expect(g.params.hook_mm).toBe(worsted.hook_mm);
  });
  it('the nominal gauge stays nominal', () => {
    const g = amigurumiGauge(worsted, 'sc', { mode: 'nominal' });
    expect(g.params.status).toBe('nominal');
    expect(g.params).toBe(worsted);
  });
});

describe('audit 2.2/3: invisible decreases as an option', () => {
  it('sc decreases written invdec compile with no diagnostics and keep the counts', () => {
    for (const p of PRESETS) {
      const a = revolve({ profile: presetProfile(p.id), params: worsted });
      const b = revolve({ profile: presetProfile(p.id), params: worsted, decrease: 'invdec' });
      expect(b.rounds.map((x) => x.count)).toEqual(a.rounds.map((x) => x.count));
      const c = clean(b.text), d = clean(a.text);
      expect(c.graph.nodes.length).toBe(d.graph.nodes.length);
      if (a.rounds.some((x) => x.units.includes('dec'))) expect(b.text, p.id).toMatch(/\binvdec\b/);
      expect(b.text).not.toMatch(/\bdec\b(?! blo| flo)/);
    }
  });
  it('one-loop rounds keep `dec blo` (an invisible decrease is itself worked through front loops)', () => {
    const mush = presetProfile('mushroom');
    const r = revolve({ profile: mush, params: worsted, decrease: 'invdec', loops: [{ at: { point: 3 }, loop: 'blo', use: 'fold' }] });
    clean(r.text);
    expect(r.text).toMatch(/dec blo/);
  });
  it('hdc and dc have no invisible decrease in the notation: unchanged, with a note', () => {
    const a = revolve({ profile: presetProfile('sphere'), params: worsted, stitch: 'hdc' });
    const b = revolve({ profile: presetProfile('sphere'), params: worsted, stitch: 'hdc', decrease: 'invdec' });
    expect(b.text).toBe(a.text);
    expect(b.warnings.some((w) => /invisible decrease/.test(w.message))).toBe(true);
  });
});

describe('audit 2.1/2: property test — no input the Shape tab allows throws', () => {
  // A small deterministic generator (no Math.random: reproducible).
  let seed = 20261208;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  it('300 random designs over the UI ranges', () => {
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rnd() * 5);
      const pts = Array.from({ length: n }, (_, i) => ({ r: +(rnd() < 0.25 && (i === 0 || i === n - 1) ? 0 : rnd() * 120).toFixed(1), z: +(i * (5 + rnd() * 60) - (rnd() < 0.15 ? 30 : 0)).toFixed(1), corner: rnd() < 0.3 }));
      const stitch = pick(['sc', 'hdc', 'dc'] as const);
      // the gauge card accepts any positive numbers; the yarn presets cover the rest
      const base = pick(paramsFile.sets);
      const gauge = rnd() < 0.4 ? amigurumiGauge(base, stitch, { mode: 'sample', stitchesPer5cm: 2 + rnd() * 18, roundsPer5cm: 2 + rnd() * 18 }) : amigurumiGauge(base, stitch, { mode: 'nominal' });
      const params = gauge.params;
      const loops: LoopMark[] = rnd() < 0.5 ? [] : Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => {
        const use = pick(['fold', 'ridge', 'texture'] as const);
        const m: LoopMark = { at: rnd() < 0.5 ? { point: Math.floor(rnd() * (n + 1)) } : { t: rnd() }, loop: pick(['blo', 'flo'] as const), use };
        if (use === 'texture') m.until = { t: rnd() };
        if (use === 'ridge' && rnd() < 0.6) m.part = { kind: 'skirt', lengthMm: 10 + rnd() * 140, flareDeg: rnd() * 100, down: rnd() < 0.5, edge: pick(['plain', 'rsc'] as const) };
        return m;
      });
      const o: RevolveOptions = {
        profile: { points: pts, smooth: rnd() < 0.6, ends: { start: pick(['pointed', 'rounded'] as const), end: pick(['pointed', 'rounded'] as const) } },
        params, stitch, stagger: rnd() < 0.7, crispCorners: rnd() < 0.7,
        repeat: rnd() < 0.4 ? startCountFor(params, stitch) : 1,
        ...(loops.length ? { loops } : {}),
        ...(rnd() < 0.3 ? { loopHeight: 0.9 + rnd() * 0.4 } : {}),
        ...(rnd() < 0.3 ? { cornerDeg: 20 + Math.round(rnd() * 20) * 5 } : {}),
      };
      let res: ReturnType<typeof revolve> | undefined;
      expect(() => { res = revolve(o); }, JSON.stringify(o.profile)).not.toThrow();
      legal(res!.rounds.map((x) => x.count));
      for (const part of res!.parts) legal(part.rounds.map((x) => x.count));
    }
  });
  it('spreadEvenly is only asked for legal steps', () => expect(() => spreadEvenly(3, 12)).toThrow());
});
