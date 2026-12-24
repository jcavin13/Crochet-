// A design worked out on its form: what the planner makes of it, and what is written down. Every design by its text: recorded.test.ts.
import { describe, expect, it } from 'vitest';
import { chs, each, inRing, inSp, inSt, skSp, skSt, st, ch } from '../ball/weave';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { FormBuild, named, profileOf } from './build';
import { dressForm, FORM_STYLES, formsOf, makingUp, onTriedForm, pieceText, planForm, sketchForm, type FormPlan, type FormStyle } from './index';

const styleOf = (id: string): FormStyle => FORM_STYLES.find((s) => s.id === id)!, plans = new Map<string, FormPlan>();
const plan = (id: string): FormPlan => plans.get(id) ?? plans.set(id, planForm(styleOf(id).design)).get(id)!;

describe('the planner', () => {
  it('other sizes come out as asked, or say that they do not', () => {
    const at = (id: string, size: FormStyle['design']['size'], tries?: number) => planForm({ ...styleOf(id).design, size }, tries);
    for (const [id, size] of [['garland-tree', { wide: 60, high: 90 }], ['petal-egg', { wide: 45, high: 60 }]] as const) { const p = at(id, size); expect(p.warnings, id).toEqual([]); for (const x of p.pieces) expect(Math.abs(x.size - 1), id).toBeLessThan(0.03); }
    // (after a single draft)
    const odd = at('shell-egg', { wide: 45, high: 60 }, 1); expect(odd.pieces.some((x) => Math.abs(x.size - 1) > 0.03)).toBe(true); expect(odd.warnings.join(' ')).toMatch(/(Blunt|Pointed) half: it fits a form \d+\.\d % larger than asked for; the rounds do not divide any closer\./);
    expect(() => at('star-bell', { ball: 60, wide: 98, high: 95 })).toThrow('This cannot be worked out in this size.');
  });
  it('every design has a form for each of its pieces, as large as asked', () => { for (const s of FORM_STYLES) for (const f of formsOf(s.design)) { const z = s.design.size; expect([f.wide ?? f.around, f.high]).toEqual([z.wide ?? z.around, z.high]); } });
  it('the sketch is the same design with the pencil only: the same stitches or nearly, nothing tried on', () => {
    let n = 0; onTriedForm(() => n++); const p = sketchForm(styleOf('garland-tree').design); expect(n).toBe(0); expect(p.pieces[0].size).toBe(1); expect(p.warnings).toEqual([]); expect(Math.abs(p.stitches / plan('garland-tree').stitches - 1)).toBeLessThan(0.15); expect(n).toBeGreaterThan(0); onTriedForm(() => {});
  });
  it('a draft tried once is not tried again, whatever its colours', () => {
    let n = 0; onTriedForm(() => n++); const d = styleOf('garland-tree').design, a = planForm(d), before = n, b = planForm({ ...d, color: { name: 'Other', hex: '#112233' } }); onTriedForm(() => {}); expect(n).toBe(before); expect(b.text.replace(/^colors:.*$/m, '')).toBe(a.text.replace(/^colors:.*$/m, '')); expect(b.text).toContain('Other #112233');
  });
});

describe('the written pattern', () => {
  it('an angel takes its ball before the head closes, and its head is closed over nothing', () => {
    const p = plan('pleated-angel'), k = p.pieces[0].rounds.findIndex((r) => r.before?.[0].startsWith('Put the ball')), n = p.pieces[0].rounds.map((r) => r.count);
    expect(k).toBeGreaterThan(3); expect(n[k]).toBeLessThan(n[k - 1]); expect(Math.max(...n.slice(0, k))).toBe(n[k - 1]); expect(p.text).toMatch(/make Left wing: Wing\.\nmake Right wing: Wing\.\nmake Halo: Halo\./);
  });
  it('a picture on a lantern: its windows are closed by stitches in their loops, and it stands on the band below', () => {
    const rs = plan('little-town').pieces[0].rounds, k = rs.findIndex((r) => /dc in next 2 sts, ch 5, sk next ch-5 sp, dc in next 3 sts, ch 5, sk next ch-5 sp, dc in next 2 sts/.test(r.text));
    expect(k).toBeGreaterThan(4); expect(rs[k + 1].text).toContain('dc in next 2 sts, 3 dc in next ch-5 sp, dc in next 3 sts, 3 dc in next ch-5 sp, dc in next 2 sts'); expect(rs[k + 4].text).not.toMatch(/ch 5/); expect(rs[k + 4].count).toBeGreaterThan(80);
    for (const r of rs) for (const m of r.text.matchAll(/ch (\d+)/g)) expect(Number(m[1])).toBeLessThan(r.n === 1 ? 100 : 21);
  });
  it('a flounce goes into loops that were left for it: the round after takes the back loops, and there are three to every shell', () => {
    const rs = plan('petticoat-tree').pieces[0].rounds, at = rs.filter((r) => r.flounce).map((r) => Number(/flo of next st of Rnd (\d+)/.exec(r.text)![1]));
    expect(at.length).toBeGreaterThanOrEqual(4);
    for (const t of at) { expect(rs[t].text, `Rnd ${t + 1}`).toMatch(/ in blo of /); expect(rs[t - 1].count % 3).toBe(0); expect(rs.filter((r) => r.flounce)[at.indexOf(t)].count).toBe((2 * rs[t - 1].count) / 3); }
    expect(rs[at[0]].before![0]).toContain(`Rnds ${at.map((t) => t + 1).join(', ')} go into the back loops`);
  });
  it('steps name the parts of the edge there is; none where the lace ends at the foot', () => {
    const steps = (id: string) => { const p = plan(id); return makingUp(p.design, p).steps.join(' '); };
    expect(steps('chapel-bell')).toContain('a pin in every scallop'); expect(steps('needle-icicle')).not.toContain('Leave the edge free'); expect(steps('petticoat-tree')).toContain('under each flounce'); expect(steps('church-windows')).toContain('a pin in every scallop');
  });
  it('in another colour, or under another name, only two lines change; a piece by itself is a pattern', () => {
    const p = plan('petal-egg'), t = dressForm(p.text, { ...p.design, title: 'Mine', color: { name: 'Red', hex: '#aa2222' } }), diff = t.split('\n').filter((l, k) => l !== p.text.split('\n')[k]); expect(diff).toEqual(['title: Mine', 'colors: A Red #aa2222']);
    for (const k of [0, 1]) { const c = compilePattern(pieceText(p, k)); expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]); expect(c.pattern!.graph.rounds.length).toBe(p.pieces[k].rounds.length); }
    const tree = compilePattern(pieceText(plan('petticoat-tree'))); expect(tree.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]); expect(tree.pattern!.graph.rounds.length).toBeLessThan(plan('petticoat-tree').pieces[0].rounds.length);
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
