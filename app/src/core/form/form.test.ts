// Every design worked out on its form, tried on, and read as a crocheter reads it.
import { describe, expect, it } from 'vitest';
import { followed } from '../ball/follow';
import { compilePattern } from '../notation';
import { paramSetById, paramsFor, simConfig } from '../params';
import { buildNetwork } from '../sim/network';
import { formParts, setupForm } from '../sim/onForm';
import { categoryKey, diameterFor } from '../yarn';
import { FormBuild, named, profileOf } from './build';
import { chs, each, inRing, inSp, inSt, skSp, skSt, st, ch } from '../ball/weave';
import { cardOf, fitted, FORM_STYLES, formsOf, makingUp, parseForms, planForm, SHAPES, type FormPlan, type FormStyle } from './index';

const plans = new Map<string, FormPlan>();
const plan = (s: FormStyle): FormPlan => plans.get(s.id) ?? plans.set(s.id, planForm(s.design)).get(s.id)!;
/** The rounds of the pattern's main pieces as a person reads them: the ring of a sleeve is a ring like any other, a loop at the back is a stitch. */
const pieces = (text: string) => (text.includes('\npiece ') ? text.split(/^piece /m).slice(1).filter((t) => !/^(?:Wing|Halo):/.test(t)) : [text]).map((t) => t.replace(/ch (\d+), join to form ring, ch 1, sc in each ch of ring/, 'mr, ch 1, $1 sc in ring').replace(/ in blo of (next|same)/g, ' in $1').replace(/^Rnds (\d+)-(\d+): (.*)$/gm, (_, a, b, x) => Array.from({ length: b - a + 1 }, (_v, k) => `Rnd ${+a + k}: ${x}`).join('\n')).replace(/^# The flounces, from the top[^]*$/m, ''));

describe('the designs', () => {
  it('three or more of each shape, two angels; no two alike', () => {
    const of = (x: string) => FORM_STYLES.filter((s) => s.design.shape === x).length;
    for (const x of SHAPES) expect(of(x), x).toBeGreaterThanOrEqual(x === 'angel' ? 2 : 3);
    expect(FORM_STYLES.length).toBeGreaterThanOrEqual(18); expect(new Set(FORM_STYLES.map((s) => s.id)).size).toBe(FORM_STYLES.length);
    expect(new Set(FORM_STYLES.map((s) => `${s.design.shape} ${s.design.idea} ${s.design.form ?? 0}`)).size).toBe(FORM_STYLES.length);
  });
  for (const s of FORM_STYLES) it(s.label, { timeout: 60000 }, () => {
    const p = plan(s), d = p.design, params = paramSetById(d.threadId)!;
    expect(p.warnings).toEqual([]);
    for (const x of p.pieces) { expect(Math.abs(x.size - 1), `${x.name} size`).toBeLessThan(0.03); expect(x.narrow).toEqual([]); expect(x.full).toEqual([]); expect(x.worst).toBeLessThan(0.4); }
    // the text alone, as the 3D view gets it: the form its header names is the one it fits
    const c = compilePattern(p.text); expect(c.diagnostics.filter((q) => q.severity !== 'info').map((q) => q.message)).toEqual([]);
    const said = parseForms((c.pattern!.meta.extra as Record<string, string>).form)!, net = buildNetwork(c.pattern!.graph, paramsFor(c.pattern!), simConfig); expect(formParts(net, said).ok).toBe(true);
    {
      const job = setupForm(net, simConfig, { forms: said, thread: diameterFor(categoryKey(params.yarn_weight)), quick: true }); expect(job.run()).toBe('done'); expect(job.converged()).toBe(true);
      for (const q of job.report()!.parts) { expect(Math.abs(q.size - 1), 'as the 3D view finds it').toBeLessThan(0.01); expect(q.narrow).toEqual([]); expect(q.full).toEqual([]); }
    }
    // followed with a hook, without the compiler, up to the flounces; counts as written
    pieces(p.text).forEach((t, k) => { const own = p.pieces[k].rounds, n = own.findIndex((r) => r.flounce); expect(followed(t).length).toBe(n < 0 ? own.length : n); });
  });
  it('other sizes come out as asked, or say that they do not', { timeout: 60000 }, () => {
    const at = (id: string, size: FormStyle['design']['size'], tries = 6) => planForm({ ...FORM_STYLES.find((s) => s.id === id)!.design, size }, tries);
    for (const [id, size] of [['garland-tree', { wide: 60, high: 90 }], ['chapel-bell', { ball: 60, wide: 98, high: 95 }], ['petal-egg', { wide: 45, high: 60 }], ['twisted-icicle', { wide: 30, high: 160 }]] as const) { const p = at(id, size); expect(p.warnings, id).toEqual([]); for (const x of p.pieces) expect(Math.abs(x.size - 1), id).toBeLessThan(0.03); }
    const odd = at('shell-egg', { wide: 45, high: 60 }, 2); expect(odd.pieces.some((x) => Math.abs(x.size - 1) > 0.03)).toBe(true); expect(odd.warnings.join(' ')).toMatch(/(Blunt|Pointed) half: it fits a form \d+\.\d % larger than asked for; the rounds do not divide any closer\./);
    expect(() => at('star-bell', { ball: 60, wide: 98, high: 95 })).toThrow('This cannot be worked out in this size.');
  });
  it('are as large as asked: card, ball, egg or jar', () => {
    for (const s of FORM_STYLES) for (const f of formsOf(s.design)) { const z = s.design.size; expect([f.wide ?? f.around, f.high]).toEqual([z.wide ?? z.around, z.high]); }
    for (const id of ['little-town', 'church-windows', 'diamond-panes', 'shell-lantern']) { const p = plan(FORM_STYLES.find((s) => s.id === id)!); expect(p.pieces[0].tall! / p.design.size.high!, id).toBeGreaterThan(0.93); expect(p.pieces[0].tall! / p.design.size.high!, id).toBeLessThan(1.05); }
  });
});

describe('the written pattern', () => {
  it('says how the form is made, how the lace is starched and which way it comes off, for every shape', () => {
    const WAY = { tree: 'lift it off upwards', bell: 'lift it off upwards', angel: 'lift the angel off upwards', icicle: 'draw the form out at the wide end', egg: 'draw each half off over its own end', lantern: 'draw it off over the top' } as const;
    for (const s of FORM_STYLES) {
      const p = plan(s), t = p.text, foot = fitted(p.pieces[0]), cut = cardOf(foot, 10);
      expect(t, s.id).toContain(WAY[s.design.shape]); expect(t).toMatch(/stiffener, or with starch/); expect(t).toContain('cling film');
      if (cut) { expect(t, s.id).toContain(`${Math.round(cut.inner)} and ${Math.round(cut.outer)} mm from it, and cut out ${Math.round(cut.angle)} degrees`); expect(t).toContain(`pin Rnd ${p.pieces[0].spec.to} to the line`); }
      // nothing is dried on a balloon here, so nothing is said of one
      expect(t).not.toMatch(/balloon/i); expect(t).not.toMatch(/undefined|NaN|—/);
    }
  });
  it('a lantern cover is for an LED light only, in the notes and at the end; every other shape is no toy', () => {
    for (const s of FORM_STYLES) {
      const t = plan(s).text, notes = /^notes: (.*)$/m.exec(t)![1];
      if (s.design.shape === 'lantern') { expect(notes).toContain('For LED lights only, never over a flame.'); expect(t).toMatch(/Only for an LED light, inside the glass\. Never over or beside a flame/); }
      else { expect(notes).toContain('Not a toy.'); expect(t).toContain('not within reach of children under 3'); }
    }
  });
  it('an angel takes its ball before the head closes, and its head is closed over nothing', () => {
    for (const s of FORM_STYLES.filter((x) => x.design.shape === 'angel')) {
      const p = plan(s), k = p.pieces[0].rounds.findIndex((r) => r.before?.[0].startsWith('Put the ball')), n = p.pieces[0].rounds.map((r) => r.count);
      expect(k).toBeGreaterThan(3); expect(n[k]).toBeLessThan(n[k - 1]); expect(Math.max(...n.slice(0, k))).toBe(n[k - 1]); expect(p.text).toMatch(/make Left wing: Wing\.\nmake Right wing: Wing\.\nmake Halo: Halo\./);
    }
  });
  it('a picture on a lantern: its windows are closed by stitches in their loops, and it stands on the band below', () => {
    const rs = plan(FORM_STYLES.find((s) => s.id === 'little-town')!).pieces[0].rounds, k = rs.findIndex((r) => /dc in next 2 sts, ch 5, sk next ch-5 sp, dc in next 3 sts, ch 5, sk next ch-5 sp, dc in next 2 sts/.test(r.text));
    expect(k).toBeGreaterThan(4); expect(rs[k + 1].text).toContain('dc in next 2 sts, 3 dc in next ch-5 sp, dc in next 3 sts, 3 dc in next ch-5 sp, dc in next 2 sts'); expect(rs[k + 4].text).not.toMatch(/ch 5/); expect(rs[k + 4].count).toBeGreaterThan(80);
    for (const r of rs) for (const m of r.text.matchAll(/ch (\d+)/g)) expect(Number(m[1])).toBeLessThan(r.n === 1 ? 100 : 21);
  });
  it('a flounce goes into loops that were left for it: the round after takes the back loops, and there are three to every shell', () => {
    const p = plan(FORM_STYLES.find((s) => s.design.idea === 'tiers')!), rs = p.pieces[0].rounds, at = rs.filter((r) => r.flounce).map((r) => Number(/flo of next st of Rnd (\d+)/.exec(r.text)![1]));
    expect(at.length).toBeGreaterThanOrEqual(4);
    for (const t of at) { expect(rs[t].text, `Rnd ${t + 1}`).toMatch(/ in blo of /); expect(rs[t - 1].count % 3).toBe(0); expect(rs.filter((r) => r.flounce)[at.indexOf(t)].count).toBe((2 * rs[t - 1].count) / 3); }
    expect(rs[at[0]].before![0]).toContain(`Rnds ${at.map((t) => t + 1).join(', ')} go into the back loops`);
  });
  it('steps name the parts of the edge there is; none where the lace ends at the foot', () => {
    const steps = (id: string) => { const p = plan(FORM_STYLES.find((s) => s.id === id)!); return makingUp(p.design, p).steps.join(' '); };
    expect(steps('chapel-bell')).toContain('a pin in every scallop'); expect(steps('fan-bell')).toContain('a pin in every fan'); expect(steps('snowy-fir')).not.toContain('Pull the edge out'); expect(steps('petticoat-tree')).toContain('under each flounce');
  });
});

describe('a loop passed over is named', () => {
  const params = paramSetById('thread-10_1.5mm')!, b = new FormBuild(profileOf({ kind: 'cone', wide: 80, high: 120, tip: 3 }), 6, params, 1);
  b.put([inRing(st('dc', 1)), ch(1)]); b.put([inSt(st('dc', 2)), ch(2)]);
  it('on the way to a stitch, between stitches skipped, and at the end of a repeat; what is named already stays as it is', () => {
    expect(b.rounds[1].ops).toEqual([inSt(st('dc', 2)), ch(2), skSp(1)]);
    const below = b.tier; expect(below.spots.map((x) => x.e.kind).join(' ')).toBe('st st sp');
    expect(named([inSt(st('dc')), skSt(1), ch(3)], below)).toEqual([inSt(st('dc')), skSt(1), ch(3), skSp(2)]);
    expect(named([each('dc', 2), ch(3), skSp(2)], below)).toEqual([each('dc', 2), ch(3), skSp(2)]);
    expect(named([skSt(1), inSt(st('dc'), chs(1), st('dc')), inSp(2, st('dc'))], below)).toEqual([skSt(1), inSt(st('dc'), chs(1), st('dc')), inSp(2, st('dc'))]);
  });
});
