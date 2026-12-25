/** From a drawing or a 3D model to a pattern: it can be worked, it is the same on both sides, and it comes out like what was wished for. */
import { describe, expect, it } from 'vitest';
import { STUFF0, stuffOptions } from '@/features/sim/stuffed';
import { animal, planAnimal } from '../animal';
import { compilePattern } from '../notation';
import { setupStuffing } from '../sim';
import { isUneven } from '../sim/bent';
import { hatYarn } from '../hat/yarns';
import { compareOutline, compareSurface, layAsPlanned, modelOf, planDrawing, planModel, readBack, readModel, shadow, ShapeError, shaping, SHAPES, skin, stoodUp, type AnyPlan, type Making, type P2 } from '.';
import { distancesFrom, gridOf, nearestTo, pointAt, skinOf, volumeOf } from './skinmesh';
import { workedOver } from './uneven';

const making = (over: Partial<Making> = {}): Making => ({ title: 'Test', sizeCm: 18, yarnId: 'dk-3_4.0mm', colours: [{ name: 'Brown', hex: '#a06a3a' }, { name: 'Cream', hex: '#f0e0c0' }], ...over });
const drawn = new Map(SHAPES.map((s) => [s.id, planDrawing(s.line, making({ title: s.label }))]));
/** Every round can be worked: at most twice, at least half as many stitches as the one below, and begun with 4 to 8. */
const workable = (p: AnyPlan) => { for (const d of p.defs) { const c = d.rounds.map((r) => r.count); expect(c[0], d.name).toBeGreaterThanOrEqual(4); expect(c[0]).toBeLessThanOrEqual(8); c.slice(1).forEach((n, k) => { expect(n, `${d.name} Rnd ${k + 2}`).toBeLessThanOrEqual(2 * c[k]); expect(2 * n, `${d.name} Rnd ${k + 2}`).toBeGreaterThanOrEqual(c[k]); }); } };
const solved = (p: AnyPlan) => { const j = shaping(readBack(p.text).pattern, p.params); j.run(Infinity); return layAsPlanned(j.result(), p.parts.length === 1 ? p.parts[0].at : undefined); };
const like = (d: ReturnType<typeof planDrawing>) => compareOutline(d.outline.line.map(d.toView), shadow(skin(solved(d.plan)), d.view === 'front' ? 0 : 1, 2)).likeness;

describe('from a drawing', () => {
  it.each(SHAPES.map((s) => s.id))('%s: compiles without a word, with the counts it was planned with', (id) => {
    const { plan } = drawn.get(id)!, c = compilePattern(plan.text), g = c.pattern!.graph;
    expect(c.diagnostics.map((d) => d.message)).toEqual([]); expect(plan.notes).toEqual([]); workable(plan);
    expect(g.nodes.filter((n) => n.type !== 'ch').length).toBe(plan.stitches);
    if (g.pieces) for (const P of g.pieces) expect(g.rounds.slice(P.firstRound, P.lastRound + 1).map((r) => r.stitchCount), P.name).toEqual(plan.defs.find((d) => d.name === P.def)!.rounds.map((r) => r.count));
  });
  it('sees what is body and what is limb', () => {
    const names = (id: string) => drawn.get(id)!.plan.makes.map((m) => m.name).sort();
    expect(names('gingerbread')).toEqual(['Body', 'Left arm', 'Left leg', 'Right arm', 'Right leg']); expect(names('star')).toEqual(['Arm 1', 'Arm 2', 'Arm 3', 'Arm 4', 'Arm 5', 'Body']);
    expect(names('hand')).toHaveLength(6); expect(names('fish')).toHaveLength(3); expect(names('mushroom')).toEqual(['Body']); expect(names('tree')).toEqual(['Body']);
    // the five arms of a star are one pattern
    expect(drawn.get('star')!.plan.defs.map((d) => d.name)).toEqual(['Body', 'Arm']);
  });
  it('both sides of the gingerbread man are sewn on alike', () => {
    const { plan } = drawn.get('gingerbread')!, w = compilePattern(plan.text).pattern!.graph.sewing!, g = compilePattern(plan.text).pattern!.graph, by = (n: string) => w.parts.find((p) => g.pieces![p.piece].name === n)!;
    for (const k of ['arm', 'leg']) { const a = by(`Left ${k}`), b = by(`Right ${k}`), n = g.rounds[a.at!.round].stitchCount; expect(b.at!.round).toBe(a.at!.round); expect(b.rounds).toEqual(a.rounds); expect(b.ways).toEqual(a.ways); const m = (((a.at!.st + b.at!.st) / 2 - 1) % (n / 2)) / n; expect(Math.min(m, 0.5 - m)).toBeLessThan(0.09); }
  });
  it.each([['gingerbread', 0.022, 0.09], ['star', 0.018, 0.08], ['fish', 0.018, 0.09], ['hand', 0.035, 0.13]] as const)('%s, put together from its text alone, comes out like the drawing', (id, mean, worst) => {
    const l = like(drawn.get(id)!); expect(l.mean).toBeLessThan(mean); expect(l.worst).toBeLessThan(worst); expect(Math.abs(l.size - 1)).toBeLessThan(0.08);
  }, 60000);
  it('refuses what cannot be worked, and says what it changed', () => {
    const at = (l: P2[], o?: Partial<Making>) => () => planDrawing(l, making(o));
    expect(at([])).toThrow(ShapeError); expect(at([[0, 0], [1, 1], [2, 2]])).toThrow(ShapeError); expect(at([[0, 0], [5, 5], [10, 4], [5, 5.2]])).toThrow(/too few stitches/);
    const ring: P2[] = [...Array.from({ length: 41 }, (_, k): P2 => [10 * Math.cos((k * Math.PI) / 20), 10 * Math.sin((k * Math.PI) / 20)]), ...Array.from({ length: 41 }, (_, k): P2 => [5 * Math.cos((-k * Math.PI) / 20), 5 * Math.sin((-k * Math.PI) / 20)])];
    expect(planDrawing(ring, making()).plan.notes.join()).toMatch(/gap inside your drawing is filled/);
  });
  it('one piece or parts, as one asks', () => {
    const fish = SHAPES.find((s) => s.id === 'fish')!.line; expect(drawn.get('fish')!.both).toBe(true);
    expect(planDrawing(fish, making(), 'turned').plan.makes).toHaveLength(1); expect(planDrawing(SHAPES.find((s) => s.id === 'star')!.line, making(), 'turned').build).toBe('parts');
  });
});

describe('rounds over a bent surface', () => {
  const yarn = hatYarn('dk-3_4.0mm')!, tube = (deg: number, r: number, R: number) => skinOf(gridOf(Array.from({ length: 40 }, (_, k) => { const a = ((k / 39) * deg * Math.PI) / 180; return { p: [R * Math.cos(a), 0, R * Math.sin(a)] as [number, number, number], r }; }), 2));
  it('distances along a ball are those of a globe, within 2 %', () => {
    const s = skinOf(gridOf([{ p: [0, 0, 0], r: 30 }], 2)), from = nearestTo(s, [0, 0, -30]), D = distancesFrom(s, from), o = pointAt(s, from), lo = Math.hypot(...o);
    expect(volumeOf(s) / ((4 / 3) * Math.PI * 27000)).toBeGreaterThan(0.97);
    for (let i = 0; i < s.X.length / 3; i += 7) { const p = pointAt(s, i), l = Math.hypot(...p), a = 30 * Math.acos(Math.max(-1, Math.min(1, (p[0] * o[0] + p[1] * o[1] + p[2] * o[2]) / l / lo))); if (a > 5) expect(Math.abs(D[i] / a - 1)).toBeLessThan(0.02); }
  });
  it('a bent tube has its increases on the inner side, where the rounds fan out, and its decreases on the outer one', () => {
    const s = tube(120, 20, 60), W = workedOver(s, nearestTo(s, [60, 0, -20]), yarn, { start: [0, 1, 0] }); let inc = 0, dec = 0, n = 0, m = 0;
    W.rounds.forEach((r, k) => { if (k < 9 || k > W.rounds.length - 8) return; let i = 0, j = 0; for (const u of r.units) { const p = W.at[k][j], far = Math.hypot(p[0], p[2]) - 60; if (u === 'inc') { inc += far; n++; } if (u === 'dec') { dec += far; m++; } i += u === 'dec' ? 2 : 1; j += u === 'inc' ? 2 : 1; } expect(i).toBe(W.rounds[k - 1].count); expect(j).toBe(r.count); });
    expect(n).toBeGreaterThan(5); expect(m).toBeGreaterThan(5); expect(inc / n).toBeLessThan(-6); expect(dec / m).toBeGreaterThan(6);
  });
  it('the stitches alone bend it: stuffed from a straight start it comes near the model, which the usual reckoning does not', () => {
    const T = stoodUp({ T: modelOf('bend')!.make(), up: 'z' }, { up: 'z', turn: 0 }, 16), d = planModel(T, making({ sizeCm: 16 })), r = readBack(d.plan.text); expect(r.problems).toEqual([]); workable(d.plan);
    expect(isUneven(r.pattern.graph)).toBe(true);
    const near = compareSurface(d.wish, skin(solved(d.plan))).likeness.mean, j = shaping(r.pattern, d.plan.params, setupStuffing); j.run(Infinity); const usual = compareSurface(d.wish, skin(layAsPlanned(j.result(), d.plan.parts[0].at))).likeness.mean;
    expect(near).toBeLessThan(0.035); expect(usual).toBeGreaterThan(1.3 * near);
  }, 60000);
  it('only patterns from this page are stuffed that way, in the 3D view too', () => {
    const d = drawn.get('star')!.plan; expect(stuffOptions(STUFF0, readBack(d.text).pattern.meta.source).asWorked).toBe(true);
    for (const s of ['bear', 'sheep'] as const) expect(stuffOptions(STUFF0, compilePattern(planAnimal(animal(s)).text).pattern!.meta.source)).toEqual(stuffOptions(STUFF0));
  });
});

describe('from a model', () => {
  const T = stoodUp({ T: modelOf('cat')!.make(), up: 'z' }, { up: 'z', turn: 0 }, 18), names = (t: Float64Array) => planModel(t, making()).plan.makes.map((m) => m.name).sort(), CAT = ['Body', 'Head', 'Left ear', 'Leg 1', 'Leg 2', 'Leg 3', 'Leg 4', 'Right ear', 'Tail'];
  it('a cat: body, head, two ears, four legs and a tail, and it comes out like it', () => {
    const d = planModel(T, making()), r = readBack(d.plan.text); expect(d.plan.makes.map((m) => m.name).sort()).toEqual(CAT); expect(r.problems).toEqual([]); workable(d.plan);
    const l = compareSurface(d.wish, skin(solved(d.plan))).likeness; expect(l.mean).toBeLessThan(0.04); expect(l.worst).toBeLessThan(0.22);
  }, 60000);
  it('a spout is bent in its stitches, and the pattern says that this is calculated and not tried', () => {
    const { plan } = planModel(stoodUp({ T: modelOf('teapot')!.make(), up: 'z' }, { up: 'z', turn: 0 }, 18), making()), spout = plan.defs.find((d) => d.name === 'Side part')!;
    expect(spout.rounds.filter((r) => /inc/.test(r.text) && /dec/.test(r.text)).length).toBeGreaterThan(2); expect(plan.text).toMatch(/That bend is calculated and has not been tried in yarn\./); expect(plan.text).toMatch(/Part of its slant comes from how you sew it on/);
    expect(drawn.get('star')!.plan.text).not.toMatch(/calculated/);
  }, 30000);
  it('the same with triangles missing, or turned inside out', () => {
    expect(names(T.filter((_, i) => (Math.floor(i / 9) * 7919) % 100 >= 3) as Float64Array)).toEqual(CAT);
    expect(names(Float64Array.from(T, (_, i) => T[9 * Math.floor(i / 9) + [0, 1, 2, 6, 7, 8, 3, 4, 5][i % 9]]))).toEqual(CAT);
  }, 60000);
  it('a sheet and a stick are refused with a reason', () => {
    const plate = (x: number, y: number, z: number) => { const c = (i: number) => [i & 1 ? x : 0, i & 2 ? y : 0, i & 4 ? z : 0]; return Float64Array.from([[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([p, q, r, s]) => [...c(p), ...c(q), ...c(r), ...c(p), ...c(r), ...c(s)])); };
    expect(() => planModel(plate(4, 4, 180), making())).toThrow(ShapeError); expect(() => planModel(Float64Array.from([0, 0, 0, 90, 0, 0, 0, 180, 60]), making())).toThrow(ShapeError);
    // a box is one piece, its corners are no limbs
    expect(names(plate(120, 84, 180))).toEqual(['Body']);
  }, 30000);
});

describe('files', () => {
  const T = modelOf('fork')!.make().slice(0, 9 * 200), n = 200, bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer, near = (s: Float64Array) => { expect(s.length).toBe(T.length); for (let i = 0; i < T.length; i += 11) expect(s[i]).toBeCloseTo(T[i], 4); };
  it('STL, both kinds', () => {
    const b = new DataView(new ArrayBuffer(84 + 50 * n)); b.setUint32(80, n, true); for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) b.setFloat32(84 + 50 * t + 12 + 4 * k, T[9 * t + k], true);
    near(readModel('a.stl', b.buffer as ArrayBuffer).T); expect(readModel('a.STL', b.buffer as ArrayBuffer).up).toBe('z');
    near(readModel('a.stl', bytes(`solid x\n${Array.from({ length: n }, (_, t) => `facet normal 0 0 0\nouter loop\n${[0, 1, 2].map((k) => `vertex ${T[9 * t + 3 * k]} ${T[9 * t + 3 * k + 1]} ${T[9 * t + 3 * k + 2]}`).join('\n')}\nendloop\nendfacet`).join('\n')}\nendsolid x`)).T);
  });
  it('OBJ, with four-sided faces and counting from the end', () => {
    near(readModel('a.obj', bytes(Array.from({ length: n }, (_, t) => `${[0, 1, 2].map((k) => `v ${T[9 * t + 3 * k]} ${T[9 * t + 3 * k + 1]} ${T[9 * t + 3 * k + 2]}`).join('\n')}\nf ${3 * t + 1}/1/1 ${3 * t + 2}/1/1 -1/1/1`).join('\n'))).T);
    expect(readModel('b.obj', bytes('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 1\nf 1 2 3 4\nf 1 2 5\nf 2 3 5\nf 3 4 5\nf 4 1 5\n')).T.length).toBe(54);
  });
  it('GLB, its parts moved to their places', () => {
    const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ children: [1], translation: [1, 2, 3] }, { mesh: 0, scale: [2, 2, 2] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3 * n, type: 'VEC3' }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 * n }], buffers: [{ byteLength: 36 * n }] }), J = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4)), all = new Uint8Array(12 + 8 + J.length + 8 + 36 * n), v = new DataView(all.buffer);
    [0x46546c67, 2, all.length, J.length, 0x4e4f534a].forEach((x, k) => v.setUint32(4 * k, x, true)); all.set(J, 20); v.setUint32(20 + J.length, 36 * n, true); v.setUint32(24 + J.length, 0x004e4942, true); for (let i = 0; i < 9 * n; i++) v.setFloat32(28 + J.length + 4 * i, T[i], true);
    const s = readModel('a.glb', all.buffer as ArrayBuffer).T; for (let i = 0; i < s.length; i += 7) expect(s[i]).toBeCloseTo(2 * T[i] + (i % 3) + 1, 3);
  });
  it('what cannot be read is said plainly', () => {
    for (const [name, data, why] of [['a.png', bytes('x'.repeat(40)), /\.stl, \.obj or \.glb/], ['a.stl', bytes('x'.repeat(40)), /damaged/], ['a.obj', bytes('v 0 0 0\nv 1 0 0\nf 1 2 9\n'), /damaged/], ['a.glb', bytes('x'.repeat(40)), /not a GLB/], ['a.obj', bytes('# nothing here at all'), /No triangles/], ['a.gltf', bytes('{"asset":{"version":"2.0"}}'), /other files/], ['a.stl', new ArrayBuffer(3), /empty/]] as const) expect(() => readModel(name, data), name).toThrow(why);
  });
});
