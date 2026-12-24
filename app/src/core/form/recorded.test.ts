// Every design as a crocheter gets it, from its recorded text (recorded.ts): it compiles, it can be followed, and it fits the form it names.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { followed } from '../ball/follow';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from '../sim/network';
import { formParts, setupForm } from '../sim/onForm';
import { categoryKey, diameterFor } from '../yarn';
import { cardOf, FORM_STYLES, NOT_A_TOY, LED_ONLY, parseForms, planForm, SHAPES } from './index';
import { pathOf, recorded } from './recorded';

/** The rounds of the main pieces as a person reads them: the ring of a sleeve is a ring like any other, a loop at the back is a stitch, "Rnds 3-5" are three rounds; without flounces. */
const pieces = (text: string) => (text.includes('\npiece ') ? text.split(/^piece /m).slice(1).filter((t) => !/^(?:Wing|Halo):/.test(t)) : [text]).map((t) => t.replace(/ch (\d+), join to form ring, ch 1, sc in each ch of ring/, 'mr, ch 1, $1 sc in ring').replace(/ in blo of (next|same)/g, ' in $1').replace(/^Rnds (\d+)-(\d+): (.*)$/gm, (_, a, b, x) => Array.from({ length: b - a + 1 }, (_v, k) => `Rnd ${+a + k}: ${x}`).join('\n')).replace(/^# The flounces, from the top[^]*$/m, ''));
/** Worked out in a second or two each: these are compared with what is recorded whenever the tests run. */
const QUICK = ['garland-tree', 'petticoat-tree', 'chapel-bell', 'petal-egg', 'needle-icicle', 'church-windows', 'pleated-angel'], ALL = process.env.FORMS === 'all', RECORD = !!process.env.RECORD;

if (RECORD) describe('recording', () => { for (const s of FORM_STYLES) it(s.id, { timeout: 300000 }, () => { writeFileSync(pathOf(s.id), planForm(s.design).text); }); });

describe('the designs, worked out again, come to the texts that are recorded', () => {
  for (const s of FORM_STYLES.filter((x) => ALL || QUICK.includes(x.id))) it(s.label, { timeout: 180000 }, () => { const p = planForm(s.design); expect(p.warnings).toEqual([]); for (const x of p.pieces) { expect(Math.abs(x.size - 1)).toBeLessThan(0.03); expect(x.worst).toBeLessThan(0.4); } expect(p.text).toBe(recorded(s.id)); });
});

describe('every design', () => {
  it('three or more of each shape, two angels; no two alike', () => {
    const of = (x: string) => FORM_STYLES.filter((s) => s.design.shape === x).length;
    for (const x of SHAPES) expect(of(x), x).toBeGreaterThanOrEqual(x === 'angel' ? 2 : 3);
    expect(FORM_STYLES.length).toBeGreaterThanOrEqual(18); expect(new Set(FORM_STYLES.map((s) => s.id)).size).toBe(FORM_STYLES.length); expect(new Set(FORM_STYLES.map((s) => s.design.title)).size).toBe(FORM_STYLES.length);
    expect(new Set(FORM_STYLES.map((s) => `${s.design.shape} ${s.design.idea} ${s.design.form ?? 0}`)).size).toBe(FORM_STYLES.length);
  });
  for (const s of FORM_STYLES) it(s.label, () => {
    const text = recorded(s.id), c = compilePattern(text), z = s.design.size; expect(c.diagnostics.filter((q) => q.severity !== 'info').map((q) => q.message)).toEqual([]); expect(text).toContain(`title: ${s.design.title}\n`);
    // as the 3D view gets it: the form its header names is the one it fits, and that is the one asked for
    const said = parseForms((c.pattern!.meta.extra as Record<string, string>).form)!, params = paramsFor(c.pattern!), net = buildNetwork(c.pattern!.graph, params, simConfig); expect(formParts(net, said).ok).toBe(true);
    for (const f of said) if (f.kind !== 'flat') { expect(Math.abs((f.wide ?? f.around)! / (z.wide ?? z.around)! - 1)).toBeLessThan(0.03); expect(Math.abs(f.high! / z.high! - 1)).toBeLessThan(0.03); }
    const job = setupForm(net, simConfig, { forms: said, thread: diameterFor(categoryKey(params.yarn_weight)), quick: true }); expect(job.run()).toBe('done'); expect(job.converged()).toBe(true);
    for (const q of job.report()!.parts) { expect(Math.abs(q.size - 1), 'as the 3D view finds it').toBeLessThan(0.01); expect(q.narrow).toEqual([]); expect(q.full).toEqual([]); expect(q.worst.stretch).toBeLessThan(0.4); if (q.tall) { expect(q.tall / z.high!).toBeGreaterThan(0.93); expect(q.tall / z.high!).toBeLessThan(1.05); } }
    // followed with a hook, without the compiler, up to the flounces; counts as written
    const g = c.pattern!.graph; pieces(text).forEach((t, k) => { const own = g.pieces?.[k], n = own ? own.lastRound - own.firstRound + 1 : g.rounds.length, hung = (text.match(/ in flo of /g) ?? []).length * 3; expect(followed(t).length).toBe(n - hung); });
  });
  it('says how the form is made, how the lace is starched, which way it comes off, and what it is not for', () => {
    const WAY = { tree: 'lift it off upwards', bell: 'lift it off upwards', angel: 'lift the angel off upwards', icicle: 'draw the form out at the wide end', egg: 'draw each half off over its own end', lantern: 'draw it off over the top' } as const;
    for (const s of FORM_STYLES) {
      const t = recorded(s.id), notes = /^notes: (.*)$/m.exec(t)![1], jar = s.design.shape === 'lantern', said = parseForms(/^form: (.*)$/m.exec(t)![1])![0], cut = cardOf(said, 10);
      expect(t, s.id).toContain(WAY[s.design.shape]); expect(t).toMatch(/stiffener, or with starch/); expect(t).toContain('cling film'); expect(t).toContain(jar ? LED_ONLY : NOT_A_TOY); expect(notes).toContain(jar ? 'For LED lights only, never over a flame.' : 'Not a toy.');
      // (the header is rounded to a tenth of a millimetre, the card's angle to a degree)
      if (cut) { const [, a, b, angle] = /point on thin card, (\d+) and (\d+) mm from it, and cut out (\d+) degrees/.exec(t)!; expect(Math.abs(Number(a) - cut.inner)).toBeLessThan(0.9); expect(Math.abs(Number(b) - cut.outer)).toBeLessThan(0.9); expect(Math.abs(Number(angle) - cut.angle)).toBeLessThan(0.7); expect(t).toContain(`pin Rnd ${said.to} to the line`); }
      // nothing is dried on a balloon here, so nothing is said of one
      expect(t).not.toMatch(/balloon/i); expect(t).not.toMatch(/undefined|NaN|\u2014/);
    }
  });
});
