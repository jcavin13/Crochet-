// The forms themselves: what a header says, how they are measured, and the card a cone is cut from.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { cardOf, formText, outline, parseForms, Profile, type FormSpec } from './shape';

const ALL: Record<string, string> = {
  tree: 'cone, 78 mm wide, 118 mm high, 3 mm tip, to Rnd 25', icicle: 'cone, 26 mm wide, 125 mm high, 3 mm tip, tip down', bell: 'bell, 50 mm ball, 82 mm wide, 78 mm high, to Rnd 20',
  egg: 'Blunt half: egg, 60 mm wide, 80 mm high, blunt end; Pointed half: egg, 60 mm wide, 80 mm high, pointed end', jar: 'jar, 230 mm around, 85.5 mm high', angel: 'Body: doll, 24 mm ball, 76 mm wide, 120 mm high; Left wing: flat; Halo: flat',
};
const one = (id: string): FormSpec => parseForms(ALL[id])![0];
/** Lengths walked along an outline. */
const walk = (f: FormSpec) => { const p = outline(f, 4000); let l = 0; for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return { p, l }; };

describe('the header form:', () => {
  it('is read, and written again word for word', () => { for (const [id, t] of Object.entries(ALL)) expect(formText(parseForms(t)!), id).toMatch(new RegExp(`^${t.replace(/, (?:to Rnd \d+|tip down)/g, '')}`)); expect(one('tree')).toEqual({ kind: 'cone', wide: 78, high: 118, tip: 3, to: 25 }); expect(formText([one('icicle')])).toContain('tip down'); });
  it('is not taken where something is missing, unknown or cannot be', () => {
    for (const t of ['', 'cone', 'cone, 78 mm wide', 'hexagon, 40 mm wide, 40 mm high', 'cone, 78 cm wide, 118 mm high', 'cone, 78 mm wide, 118 mm high, green', 'cone, 5 mm wide, 118 mm high, 9 mm tip', 'bell, 90 mm ball, 82 mm wide, 78 mm high', 'egg, 60 mm wide, 80 mm high', 'jar, 0 mm around, 85 mm high', 'Bell shape, worked in the round']) expect(parseForms(t), t).toBeUndefined();
  });
  it('a pattern keeps it without a message; one not understood is an unknown header, as before', () => {
    const text = (v: string) => compilePattern(`${v}yarn: thread-10\nnotation: 2\n\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\n`), was = text('# no form\n'), now = text(`form: ${ALL.tree}\n`), odd = text('form: my own words\n');
    expect(now.diagnostics).toEqual(was.diagnostics); expect((now.pattern!.meta.extra as Record<string, string>).form).toBe(ALL.tree); expect(now.pattern!.graph.nodes).toEqual(was.pattern!.graph.nodes);
    expect(odd.diagnostics.filter((d) => !was.diagnostics.some((w) => w.code === d.code)).map((d) => d.code)).toEqual(['W_UNKNOWN_HEADER']);
  });
  it('no pattern that was there before has such a line, so none compiles or looks otherwise', () => {
    const at = fileURLToPath(new URL('../../../../', import.meta.url)); let read = 0;
    for (const dir of ['data', 'spec']) for (const f of readdirSync(at + dir, { recursive: true }) as string[]) if (f.endsWith('.cro')) { read++; expect(readFileSync(`${at}${dir}/${f}`, 'utf8'), f).not.toMatch(/^\s*form\s*:/im); }
    expect(read).toBeGreaterThan(400);
  });
});

describe('the shapes', () => {
  it('are as wide and as high as they say', () => {
    for (const id of ['tree', 'bell', 'angel']) { const f = one(id), { p } = walk(f), [r, z] = p[p.length - 1]; expect(2 * r, id).toBeCloseTo(f.wide!, 3); expect(-z, id).toBeCloseTo(f.high!, 3); }
    // the two ends of an egg meet where it is widest, and make up its length
    const [a, b] = parseForms(ALL.egg)!.map((f) => walk(f).p.at(-1)!); expect(a[0]).toBeCloseTo(30, 6); expect(b[0]).toBeCloseTo(30, 6); expect(-a[1] - b[1]).toBeCloseTo(80, 6); expect(-a[1]).toBeLessThan(-b[1]);
    expect(2 * Math.PI * outline(one('jar'), 4)[2][0]).toBeCloseTo(230, 6);
  });
  it('have no step in them: a ball goes over into its cone without a corner, a doll narrows to a neck', () => {
    const { p } = walk(one('bell')), lean = p.slice(1).map(([r, z], k) => Math.atan2(r - p[k][0], p[k][1] - z)); for (let k = 1; k < lean.length; k++) expect(Math.abs(lean[k] - lean[k - 1])).toBeLessThan(0.01);
    const r = walk(one('angel')).p.map((q) => q[0]), top = Math.max(...r.slice(0, 700)), neck = Math.min(...r.slice(r.indexOf(top), 2000)); expect(top).toBeCloseTo(12, 1); expect(neck / top).toBeCloseTo(0.5, 1);
  });
  it('the table the lace is laid on gives the same shape to a tenth of a millimetre, and slopes that are its own', () => {
    for (const id of ['tree', 'bell', 'egg', 'angel']) {
      const f = one(id), { p, l } = walk(f), on = new Profile(f, 400), o = new Float64Array(4), q = new Float64Array(4); expect(on.foot, id).toBeCloseTo(l, 1);
      for (const share of [0.13, 0.31, 0.52, 0.74, 0.9]) {
        const s = share * on.foot, [r, z] = p[Math.round(share * 4000)]; on.read(s, o);
        // (round a doll's neck the corner is softened on purpose)
        if (id !== 'angel' || share > 0.35) { expect(o[0], `${id} ${share}`).toBeCloseTo(r, 0); expect(Math.abs(o[0] - r), `${id} ${share}`).toBeLessThan(0.12); expect(Math.abs(o[1] - z)).toBeLessThan(0.12); }
        on.read(s + 1e-5, q); expect((q[0] - o[0]) / 1e-5, `${id} ${share}`).toBeCloseTo(o[2], 3); expect((q[1] - o[1]) / 1e-5).toBeCloseTo(o[3], 3); expect(Math.hypot(o[2], o[3])).toBeCloseTo(1, 1);
      }
    }
  });
  it('past the foot an edge goes on at its angle', () => {
    const f = one('tree'), on = new Profile(f, 300, { edge: 0.8 }), a = new Float64Array(4), b = new Float64Array(4); on.read(on.foot + 5, a); on.read(on.foot + 15, b);
    expect((b[0] - a[0]) / 10).toBeCloseTo(Math.sin(0.8), 3); expect((a[1] - b[1]) / 10).toBeCloseTo(Math.cos(0.8), 3);
  });
});

describe('the card to cut out', () => {
  it('rolls up into the cone: its edges are as long as the cone is round, above and below', () => {
    const f = one('tree'), c = cardOf(f, 0)!, turn = (c.angle * Math.PI) / 180;
    expect(c.outer * turn).toBeCloseTo(Math.PI * 78, 3); expect(c.inner * turn).toBeCloseTo(Math.PI * 3, 3); expect(c.outer - c.inner).toBeCloseTo(Math.hypot(118, (78 - 3) / 2), 3);
    expect(cardOf(f, 10)!.outer).toBeCloseTo(c.outer + 10, 6); expect(cardOf(f, 10)!.angle).toBeCloseTo(c.angle, 6); expect(c.overlap).toBeGreaterThan(5);
  });
  it('a bell: the ball sits tight in it, and as high as the bell is high', () => {
    const f = one('bell'), c = cardOf(f, 0)!, half = Math.asin(c.angle / 360), point = 82 / 2 / Math.tan(half);
    // from the point the card rolls round to the middle of the ball, and from there square to the card: the ball's radius
    expect((point - (78 - 25)) * Math.sin(half)).toBeCloseTo(25, 2);
  });
  it('none for what is bought', () => { expect(cardOf(one('jar'), 0)).toBeNull(); expect(cardOf(one('egg'), 0)).toBeNull(); });
});
