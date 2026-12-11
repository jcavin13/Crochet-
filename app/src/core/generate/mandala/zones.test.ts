// The zone grammar of round ornament (docs/mandala_design_notes.md §3–4): every zone layer and every
// recipe preset compiles with zero diagnostics, round-trips through the notation printer (US and
// UK) to the same graph, makes the counts it says (every round a whole number of its repeats), is
// flat by the designers' rule, and declares the symmetry it intends — D<n>, or C<n> for a
// rotation-only design — which the symmetry check reports as intended, not as a defect.
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../../notation';
import { compile, stripSrc } from '../../graph';
import { analyzeSymmetry, declaredSymmetry } from '../../symmetry';
import { paramSetById } from '../../params';
import {
  MOTIFS, ZONE_GROUPS, ZONE_ORDER, generateDoily, intendedGroup, randomSpec, regroupEntries, type DoilySpec, type GenerateResult, type MotifId, type RoundSpec,
} from '..';
import { generateMandala, randomMandala } from '.';
import { DOILY_RECIPES, MANDALA_RECIPES, RECIPES_LEFT_OUT } from './recipes';
import { ringCover, waveHeights } from './zones';

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;

/** Zero diagnostics, counts, and the text survives parse → print → parse → compile (US and UK) to the same graph. */
function valid(r: GenerateResult, where: string) {
  expect(r.diagnostics, `${where}\n${r.text}`).toEqual([]);
  const res = compilePattern(r.text);
  expect(res.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`), `${where}\n${r.text}`).toEqual([]);
  const g = res.pattern!.graph;
  expect(g.rounds.length).toBe(r.rounds.length);
  g.rounds.forEach((round, i) => {
    expect(round.stitchCount % r.rounds[i].repeats, `${where} ${round.label} ${round.stitchCount} / ${r.rounds[i].repeats}`).toBe(0);
    expect(r.rounds[i].stitches, `${where} ${round.label}`).toBe(round.stitchCount);
    if (round.declaredCount !== undefined) expect(round.declaredCount, `${where} ${round.label}`).toBe(round.stitchCount);
    expect(r.rounds[i].text).toMatch(/\)\s*$/);
  });
  const base = stripSrc(r.pattern!).graph;
  const ast = parse(r.text).ast;
  for (const terms of ['US', 'UK'] as const) {
    const out = print(ast, { terms });
    const again = parse(out);
    expect(again.diagnostics.filter((d) => d.severity === 'error'), out).toEqual([]);
    const c = compile(again.ast);
    expect(c.diagnostics.filter((d) => d.severity !== 'info'), out).toEqual([]);
    expect(stripSrc(c.pattern!).graph).toEqual(base);
  }
}
const flat = (r: GenerateResult, where: string) => {
  const bad = r.rounds.filter((x) => x.class !== 'flat');
  expect(bad.map((b) => `${b.number} ${b.motif}: ${b.message}`), `${where}\n${r.warnings.join('\n')}`).toEqual([]);
};
/** The symmetry the pattern declares is the one the design intends, and the check reports it as intended. */
function intended(r: GenerateResult, mirror: boolean, where: string) {
  const p = r.pattern!;
  const declared = declaredSymmetry(p.meta);
  expect(declared, where).toBeDefined();
  expect(declared![0], where).toBe(mirror ? 'D' : 'C');
  const s = analyzeSymmetry(p.graph, { intended: declared });
  expect(s.intended?.group, where).toBe(declared);
  // a rotation-only design whose analysed rotation matches is "as declared", never a defect
  if (!mirror) {
    expect(s.order % Number(declared!.slice(1)), `${where}: ${s.group}`).toBe(0);
    expect(s.intended?.status, `${where}: ${s.group}`).toBe('as declared');
  }
  if (!mirror) expect(s.summary.join(' '), where).toMatch(/as designed/);
}

const R = (motif: MotifId, params?: RoundSpec['params'], extra: Partial<RoundSpec> = {}): RoundSpec => ({ motif, ...(params ? { params } : {}), ...extra });

/** One design per zone layer (and its leaning forms), thread and worsted. */
const ZONES: Record<string, { zone: MotifId; spec: DoilySpec; mandala?: boolean }> = {
  'hub: solid disc': { zone: 'hub', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('picot')] } },
  'hub: ring with picots': { zone: 'hub', spec: { symmetry: 6, mirror: true, rounds: [R('hub', { form: 'picots' }), R('mesh'), R('picot')] } },
  'hub: ring in ring': { zone: 'hub', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'ringring' }), R('filler'), R('solid')] }, mandala: true },
  'hub: small rosette': { zone: 'hub', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'rosette' }), R('mesh'), R('picot')] } },
  'hub: 4-part hub': { zone: 'hub', spec: { symmetry: 4, mirror: true, rounds: [R('hub', { form: 'parts' }), R('mesh'), R('picot')] } },
  'hub: whorl (rotation only)': { zone: 'hub', spec: { symmetry: 6, mirror: false, rounds: [R('hub', { form: 'whorl' }), R('solid'), R('picot')] }, mandala: true },
  'petal ring: ogee + back row': { zone: 'petalring', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'ringring' }), R('petalring', { form: 'ogee', per: 1 }), R('rose', { tiers: 2, petal: 'fan' }), R('filler')] }, mandala: true },
  'petal ring: broad and narrow': { zone: 'petalring', spec: { symmetry: 5, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('petalring', { form: 'trilobe', alt: 'broadnarrow' }), R('filler')] }, mandala: true },
  'petal ring: parallel-sided': { zone: 'petalring', spec: { symmetry: 6, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('petalring', { form: 'parallel' }), R('filler')] }, mandala: true },
  'rays': { zone: 'rays', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('rays', { rounds: 3 }), R('filler'), R('picot')] } },
  'wings: points (both sides)': { zone: 'wings', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('wings', { lean: 'both', rounds: 3 }), R('filler')] }, mandala: true },
  'wings: stepped pyramids': { zone: 'wings', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('wings', { lean: 'both', shape: 'steps', rounds: 3 }), R('picot')] }, mandala: true },
  'wings: leaning (rotation only)': { zone: 'wings', spec: { symmetry: 6, mirror: false, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('wings', { lean: 'oneway', rounds: 4 }), R('filler'), R('mesh'), R('picotloops')] } },
  'trellis: doubling': { zone: 'trellis', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'rosette' }), R('trellis', { knot: 'sc', rounds: 3 }), R('filler')] } },
  'trellis: dotted': { zone: 'trellis', spec: { symmetry: 12, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('solid'), R('trellis', { knot: 'pc', rounds: 2 }), R('solid', { st: 'sc' })] } },
  'chequer': { zone: 'chequer', spec: { symmetry: 12, mirror: true, rounds: [R('hub', { form: 'picots' }), R('mesh'), R('solid', { st: 'dc' }), R('chequer', { rounds: 2 }), R('filler'), R('fans', { form: 'shell' })] } },
  'wave band': { zone: 'waveband', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('waveband', { form: 'wave', rounds: 2 })] }, mandala: true },
  'zig-zag band': { zone: 'waveband', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('waveband', { form: 'zigzag', rounds: 2 })] }, mandala: true },
  'ramp band (rotation only)': { zone: 'waveband', spec: { symmetry: 8, mirror: false, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('waveband', { form: 'ramp', rounds: 2 })] }, mandala: true },
  'stations: 4 on the axes': { zone: 'stations', spec: { symmetry: 4, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('stations', { kind: 'pc7', sat: 0 }), R('solid', { st: 'sc' })] }, mandala: true },
  'stations: with satellites': { zone: 'stations', spec: { symmetry: 4, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('stations', { kind: 'pc7', sat: 1 }), R('solid', { st: 'sc' })] }, mandala: true },
  'tatting ring round': { zone: 'tatring', spec: { symmetry: 10, mirror: true, rounds: [R('hub', { form: 'disc' }), R('tatring', { per: 1 }), R('mesh'), R('picot')] } },
  'tatting rings, large and small': { zone: 'tatring', spec: { symmetry: 12, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('solid'), R('tatring', { alt: 1 }), R('picotloops')] } },
  'tatting rings made mid-round (… to form ring, in ring just made)': { zone: 'tatring', spec: { symmetry: 10, mirror: true, rounds: [R('hub', { form: 'disc' }), R('tatring', { form: 'ring' }), R('mesh'), R('picot')] } },
  'tatting rings made mid-round, joined picot to picot': { zone: 'tatring', spec: { symmetry: 6, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('tatring', { picots: 2, form: 'ring', join: 1 }), R('mesh'), R('picot')] } },
  'flame border (rotation only)': { zone: 'flames', spec: { symmetry: 8, mirror: false, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'sc' }), R('flames')] }, mandala: true },
  'regroup ×1.5 (8 → 12)': { zone: 'petalring', spec: { symmetry: 8, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('solid', { st: 'dc' }, { regroup: 12 }), R('petalring', { form: 'rounded' }), R('filler')] }, mandala: true },
};

describe('zone layers: compile, round-trip US/UK, counts, flat, intended symmetry', () => {
  for (const [name, { zone, spec, mandala }] of Object.entries(ZONES)) {
    it(name, () => {
      const ps = mandala ? WORSTED : THREAD;
      const r = generateDoily(mandala ? { ...spec, mode: 'mandala', style: { lacy: 0.15 } } : spec, ps);
      valid(r, name);
      flat(r, name);
      expect(r.rounds.some((x) => x.motif === zone), `${name}: ${r.warnings.join(' | ')}`).toBe(true);
      expect(r.warnings.filter((w) => /skipped|could not|stay/.test(w)), name).toEqual([]);
      intended(r, spec.mirror !== false, name);
      // the zone's sentence and provenance for the layer card
      const z = r.rounds.find((x) => x.motif === zone)!;
      expect(MOTIFS[zone].zone, name).toBeTruthy();
      expect(MOTIFS[zone].after, name).toMatch(/^after (traditional round ornament|Teneriffe Lace, Designs and Instructions \(1904\)|The Priscilla Tatting Book No\. 2 \(1915\))$/);
      expect(MOTIFS[zone].sentence!(z.params, z.repeats).length, name).toBeGreaterThan(3);
    }, 60_000);
  }
  it('every new zone layer is covered, and every zone group names real layers', () => {
    const covered = new Set(Object.values(ZONES).map((z) => z.zone));
    for (const id of ZONE_ORDER) expect(covered.has(id), id).toBe(true);
    for (const g of ZONE_GROUPS) for (const m of g.motifs) expect(MOTIFS[m as MotifId], m).toBeDefined();
  });
  it('the leaning forms are only offered with mirror symmetry off', () => {
    const solid: DoilySpec = { symmetry: 8, mode: 'mandala', style: { lacy: 0.15 }, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('wings', { rounds: 3 }), R('filler'), R('waveband'), R('flames')] };
    for (const mirror of [true, false]) {
      const r = generateDoily({ ...solid, mirror }, WORSTED);
      const wing = r.rounds.find((x) => x.motif === 'wings')!;
      if (mirror) expect(wing.params.lean).not.toBe('oneway');
      const wave = r.rounds.find((x) => x.motif === 'waveband')!;
      if (mirror) expect(wave.params.form).not.toBe('ramp');
      expect(r.text).toMatch(mirror ? /^symmetry: D8$/m : /^symmetry: C8 \(rotation only, by design\)$/m);
    }
    expect(MOTIFS.flames.leans).toBe(true);
  });
  it('wave heights rise and fall symmetrically; a ramp rises one way', () => {
    expect(waveHeights('wave', 7)).toEqual(['sc', 'hdc', 'dc', 'tr', 'dc', 'hdc', 'sc']);
    expect(waveHeights('zigzag', 5)).toEqual(['sc', 'dc', 'tr', 'dc', 'sc']);
    expect(waveHeights('ramp', 4)).toEqual(['sc', 'hdc', 'dc', 'tr']);
  });
  it('the tatting ring round writes the ring made mid-round only when asked (form: ring), joined when asked', () => {
    const at = (params: Record<string, string | number>) => generateDoily({ symmetry: 6, mirror: true, rounds: [R('hub', { form: 'disc' }), R('solid'), R('tatring', { per: 2, picots: 2, alt: 0, ...params }), R('mesh')] }, THREAD);
    const old = at({});
    expect(old.text).toMatch(/sl st in same st, \(\d+ sc, picot, \d+ sc, picot, \d+ sc\) in last ch-\d+ sp/);
    expect(old.text).not.toMatch(/to form ring|ring just made/);
    expect(old.rounds.find((x) => x.motif === 'tatring')!.params.form).toBeUndefined();
    const ring = at({ form: 'ring' });
    expect(ring.text).toMatch(/ch (\d+), sl st in \1th ch from hook to form ring, \(\d+ sc, picot, \d+ sc, picot, \d+ sc\) in ring just made/);
    expect(ring.text).not.toMatch(/last picot of/);
    const joined = at({ form: 'ring', join: 1 });
    expect(joined.text).toMatch(/\d+ sc in ring just made, sl st in last picot of 2nd last ring, \(\d+ sc, picot, \d+ sc\) in ring just made/);
    for (const r of [ring, joined]) {
      valid(r, r.text);
      const g = compilePattern(r.text).pattern!.graph;
      const rnd = r.rounds.findIndex((x) => x.motif === 'tatring');
      expect(g.spaces.filter((sp) => sp.round === rnd && sp.kind === 'ring' && sp.mid).length).toBe(12);
    }
    // the joins: each slip stitch is worked into a picot of the ring before it, one per repeat
    const g = compilePattern(joined.text).pattern!.graph;
    const joins = g.nodes.filter((n) => n.type === 'slst' && n.into.length === 1 && 'node' in n.into[0] && g.nodes[(n.into[0] as { node: number }).node].type === 'picot');
    expect(joins.length).toBe(6);
    // one picot fewer per joined ring
    expect(joined.text.match(/\((\d+) sc, (\d+) picot/)?.[2]).toBe('18');
  });
  it('a tatting ring is covered with about as many sc as it has chains, split by the picots', () => {
    expect(ringCover(8, 2)).toEqual([{ k: 'st', s: { t: 'sc' }, n: 4 }, { k: 'picot', n: 3 }, { k: 'st', s: { t: 'sc' }, n: 3 }, { k: 'picot', n: 3 }, { k: 'st', s: { t: 'sc' }, n: 3 }]);
  });
});

describe('order rules: regrouping the repeats', () => {
  const st = { kind: 'st', type: 'sc' } as const;
  const sp = { kind: 'sp', len: 3 } as const;
  it('re-cuts a round that repeats with the new period', () => {
    expect(regroupEntries([st, st, st], 8, 12)).toEqual([st, st]); // 24 sts: 8 × 3 → 12 × 2
    expect(regroupEntries([st, sp, st, sp], 4, 8)).toEqual([st, sp]); // ×2
    expect(regroupEntries([st, sp, st, sp], 8, 4)).toEqual([st, sp, st, sp, st, sp, st, sp]); // a coarse count returns
  });
  it('refuses what does not divide or does not repeat', () => {
    expect(regroupEntries([st, st, st, st, st], 8, 12)).toBeNull(); // 40 / 12
    expect(regroupEntries([st, sp, st], 8, 12)).toBeNull(); // 24 entries, period 2 does not repeat
    expect(regroupEntries([st], 8, 8)).toBeNull();
  });
  it('the intended group is the gcd of the repeats, D or C by the mirror', () => {
    expect(intendedGroup([{ reps: 10 }, { reps: 15 }], true)).toBe('D5');
    expect(intendedGroup([{ reps: 6 }, { reps: 12 }, { reps: 18 }], false)).toBe('C6');
  });
});

describe('recipes (§4) as presets', () => {
  it('cover 14 of the 18 recipes; the 4 left out say why', () => {
    const ns = [...MANDALA_RECIPES, ...DOILY_RECIPES].map((p) => p.recipe.n);
    expect(new Set(ns).size).toBe(ns.length);
    expect(ns.length + RECIPES_LEFT_OUT.length).toBe(18);
    for (const p of [...MANDALA_RECIPES, ...DOILY_RECIPES]) {
      // sources named only as traditional round ornament or the dated lace books
      expect(p.blurb, p.id).toMatch(/^After (traditional round ornament|Teneriffe Lace \(1904\)|The Priscilla Tatting Book No\. 2 \(1915\)|The New Maltese Crochet Designs \(1915\)|The Rundall Book \(1915\))\./);
      expect(p.blurb, p.id).not.toMatch(/D·M·C|DMC|Meyer|gate|sacred|lotus seat|deity/i);
    }
  });
  for (const p of MANDALA_RECIPES) {
    it(`mandala: ${p.label}`, () => {
      const r = generateMandala(p.spec, paramSetById(p.paramsId)!);
      valid(r, p.id);
      flat(r, p.id);
      expect(r.warnings.filter((w) => /skipped|could not|stay|cannot/.test(w)), p.id).toEqual([]);
      intended(r, p.spec.mirror !== false, p.id);
      expect(r.symmetry?.intended, p.id).toBe(intendedGroup(r.rounds.map((x) => ({ reps: x.repeats })), p.spec.mirror !== false));
      // one colour and one accent, on whole rounds only
      expect(new Set(r.colors).size, p.id).toBeLessThanOrEqual(2);
      // the zones are explained round by round
      expect(r.text).toMatch(/Zones after /);
      expect(r.stats.diameterMm / 10).toBeGreaterThan(p.sizeCm * 0.6);
      expect(r.stats.diameterMm / 10).toBeLessThan(p.sizeCm * 1.4);
    }, 120_000);
  }
  for (const p of DOILY_RECIPES) {
    it(`doily: ${p.label}`, () => {
      const r = generateDoily(p.spec, THREAD);
      valid(r, p.id);
      flat(r, p.id);
      expect(r.warnings.filter((w) => /skipped|could not|stay|cannot/.test(w)), p.id).toEqual([]);
      intended(r, p.spec.mirror !== false, p.id);
    }, 120_000);
  }
});

/**
 * The symmetry a sampled design declares is the symmetry its stitches have (engine 6 and later): a
 * rotation-only draw declares C<n> as designed; a draw that asked for a mirror declares D<n> where the
 * stitches keep it and C<n> where they could not.
 */
function declaredIsAnalysed(r: GenerateResult, mirror: boolean, where: string) {
  if (!mirror) { intended(r, false, where); return; }
  const p = r.pattern!;
  const declared = declaredSymmetry(p.meta);
  expect(declared, where).toBeDefined();
  expect(analyzeSymmetry(p.graph).group, where).toBe(declared);
}

// generators v7: the zone grammar's first draws (mandala v2, doily v4, on engine 2) were removed with
// their seeds; the same grammar is drawn by mandala v5 (engine 7) and doily v8 (engine 8), tested here the same way
describe('"surprise me" by the zone grammar (mandala v5, doily v8)', () => {
  it('mandala: valid, flat, deterministic, the symmetry it declares', () => {
    let flatDesigns = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const spec = randomMandala(seed, { sizeCm: 30, params: WORSTED });
      expect(randomMandala(seed, { sizeCm: 30, params: WORSTED })).toEqual(spec);
      expect(typeof spec.mirror).toBe('boolean');
      const r = generateMandala(spec, WORSTED);
      valid(r, `mandala seed ${seed}`);
      declaredIsAnalysed(r, spec.mirror!, `mandala seed ${seed}`);
      if (r.rounds.every((x) => x.class === 'flat')) flatDesigns++;
      // leaning zones only in rotation-only designs
      if (spec.mirror) expect(spec.rounds.some((x) => x.motif === 'flames' || x.params?.lean === 'oneway' || x.params?.form === 'whorl' || x.params?.form === 'ramp'), `seed ${seed}`).toBe(false);
    }
    expect(flatDesigns).toBeGreaterThanOrEqual(7);
  }, 1_200_000);
  it('mandala honours a fixed order, 7/9/11 included, and the mirror switch', () => {
    for (const n of [7, 9, 11]) {
      const spec = randomMandala(n, { symmetry: n, mirror: false, sizeCm: 24, params: WORSTED });
      expect(spec.symmetry).toBe(n);
      expect(spec.mirror).toBe(false);
      const r = generateMandala(spec, WORSTED);
      valid(r, `order ${n}`);
      intended(r, false, `order ${n}`);
    }
  }, 1_200_000);
  it('doily: valid, deterministic, the symmetry it declares', () => {
    let flatDesigns = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const spec = randomSpec(seed, { params: THREAD });
      expect(randomSpec(seed, { params: THREAD })).toEqual(spec);
      const r = generateDoily(spec, THREAD);
      valid(r, `doily seed ${seed}`);
      declaredIsAnalysed(r, spec.mirror!, `doily seed ${seed}`);
      if (r.rounds.every((x) => x.class === 'flat')) flatDesigns++;
    }
    expect(flatDesigns).toBeGreaterThanOrEqual(7);
  }, 1_200_000);
});
