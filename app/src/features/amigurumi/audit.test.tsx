// Shape and Gauge tabs: fixes for the independent audit of 2026-12-08 (§2). Pure helpers and
// static renders; no browser.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { paramSetById } from '@/core/params';
import { amigurumiGauge, presetProfile, revolve, type LoopMark } from '@/core/amigurumi';
import { CalibrationCard } from './CalibrationCard';
import { GAUGE0, fromPreset, gaugeKey, gaugeSpecFor, insertRoundMark, revolveOptionsOf, typeGaugeField, type GaugeInputs, type ShapeState } from './shapeState';
import { GAUGE_TAB_INITIAL, MAX_CM, gaugeTabResults } from './GaugeTab';
import { SphereNote } from './ShapeTab';
import { latheItems } from './LathePreview';
import { saveLabel } from './PatternOutput';

const worsted = paramSetById('worsted-4_5.0mm')!;
const dk = paramSetById('dk-3_4.0mm')!;

describe('gauge card: a number is measured only if typed for this stitch and yarn', () => {
  const sc = gaugeKey('sc', worsted.id), dc = gaugeKey('dc', worsted.id), scDk = gaugeKey('sc', dk.id);
  // what the card does when "Stuffed sample" is picked: prefill nominal numbers, recorded as not typed
  const prefilled: GaugeInputs = { ...GAUGE0, mode: 'sample', sts5: 9.6, rnds5: 10.1, entered: { key: sc, fields: [] } };
  it('prefilled numbers are not a measurement: nominal gauge, no "measured" badge', () => {
    const g = gaugeSpecFor(prefilled, sc);
    expect(g.status.kind).toBe('prefilled');
    expect(g.spec).toEqual({ mode: 'nominal' });
    const html = renderToStaticMarkup(<CalibrationCard inputs={prefilled} onChange={() => {}} gauge={amigurumiGauge(worsted, 'sc', g.spec)}
      nominal={amigurumiGauge(worsted, 'sc', { mode: 'nominal' })} stitch="sc" result={null} band={null} gaugeKey={sc} status={g.status} />);
    expect(html).not.toContain('>measured<');
    expect(html).toContain('Prefilled with the typical values');
    // plain words (issue A5): the badge says "typical", not the internal "nominal"
    expect(html).toContain('>typical<');
    expect(html).not.toContain('>nominal<');
  });
  it('typed numbers are a measurement for that stitch and yarn only', () => {
    let g = typeGaugeField(prefilled, sc, 'sts5', 11);
    expect(gaugeSpecFor(g, sc).status).toEqual({ kind: 'partial', missing: ['rnds5'] });
    g = typeGaugeField(g, sc, 'rnds5', 12);
    expect(gaugeSpecFor(g, sc)).toEqual({ spec: { mode: 'sample', stitchesPer5cm: 11, roundsPer5cm: 12 }, status: { kind: 'measured' } });
    // switching the stitch to dc, or the yarn: the sc numbers are stale, the pattern uses nominal
    for (const k of [dc, scDk]) {
      const s = gaugeSpecFor(g, k);
      expect(s.status).toEqual({ kind: 'stale', key: sc });
      expect(s.spec).toEqual({ mode: 'nominal' });
      const nominal = amigurumiGauge(worsted, 'dc', { mode: 'nominal' });
      const html = renderToStaticMarkup(<CalibrationCard inputs={g} onChange={() => {}} gauge={amigurumiGauge(worsted, 'dc', s.spec)}
        nominal={nominal} stitch="dc" result={null} band={null} gaugeKey={k} status={s.status} />);
      expect(html).not.toContain('>measured<');
      expect(html).toContain('These numbers were entered for sc');
    }
    // typing one number again for dc does not bring back the other sc number
    const g2 = typeGaugeField(g, dc, 'sts5', 7);
    expect(gaugeSpecFor(g2, dc).status).toEqual({ kind: 'partial', missing: ['rnds5'] });
  });
  it('a design saved before this was tracked keeps its numbers (byte-identical pattern)', () => {
    const legacy: GaugeInputs = { mode: 'sample', sts5: 11, rnds5: 12, flat: 0, tubeSts: 0, tubeCm: 0, band: false };
    const s = gaugeSpecFor(legacy, sc);
    expect(s.status.kind).toBe('measured');
    const before = amigurumiGauge(worsted, 'sc', { mode: 'sample', stitchesPer5cm: 11, roundsPer5cm: 12 });
    const st: ShapeState = { ...fromPreset('sphere'), stitch: 'sc', paramsId: '', stagger: true, repeat: false, crisp: true, snap: true, gauge: legacy };
    expect(revolve(revolveOptionsOf(st, amigurumiGauge(worsted, 'sc', s.spec).params, 'T')).text).toBe(revolve(revolveOptionsOf(st, before.params, 'T')).text);
    // and once edited, its other numbers still stand
    expect(gaugeSpecFor(typeGaugeField(legacy, sc, 'sts5', 10.5), sc).status.kind).toBe('measured');
  });
  it('the hook the user gives goes into the pattern', () => {
    const g = typeGaugeField(typeGaugeField({ ...prefilled, hookMm: 3.25 }, sc, 'sts5', 11), sc, 'rnds5', 12);
    const ag = amigurumiGauge(worsted, 'sc', gaugeSpecFor(g, sc).spec);
    expect(ag.params.hook_mm).toBe(3.25);
    expect(ag.params.status).toBe('fitted');
  });
});

describe('loop rounds by number: a ridge inside a texture band splits the band', () => {
  it('keeps the band on both sides', () => {
    const band: LoopMark = { from: 3, to: 9, loop: 'flo', use: 'texture' };
    const ridge: LoopMark = { from: 6, loop: 'blo', use: 'ridge', for: 'hair' };
    expect(insertRoundMark([band], ridge)).toEqual([{ ...band, to: 5 }, { ...band, from: 7 }, ridge]);
    // at the band's end: one piece; over all of it: replaced
    expect(insertRoundMark([band], { ...ridge, from: 9 })).toEqual([{ ...band, to: 8 }, { ...ridge, from: 9 }]);
    expect(insertRoundMark([band], { ...band, from: 2, to: 10, loop: 'blo' })).toEqual([{ ...band, from: 2, to: 10, loop: 'blo' }]);
    // a one-round remainder has no `to`
    expect(insertRoundMark([band], { ...ridge, from: 4, to: 9 } as LoopMark)).toEqual([{ from: 3, loop: 'flo', use: 'texture' }, { ...ridge, from: 4, to: 9 }]);
    // entries placed on the outline are not touched
    const anchored: LoopMark = { at: { point: 2 }, loop: 'blo', use: 'fold' };
    expect(insertRoundMark([anchored, band], ridge)[0]).toBe(anchored);
  });
});

describe('Save button: "Saved" only for the text that was saved', () => {
  it('a changed text is not saved', () => {
    expect(saveLabel(null, 'a')).toBe('Save to my patterns');
    expect(saveLabel({ text: 'a' }, 'a')).toBe('Saved');
    expect(saveLabel({ text: 'a' }, 'b')).toBe('Save to my patterns');
  });
});

describe('Gauge tab: zero and negative inputs are caught card by card', () => {
  const base = GAUGE_TAB_INITIAL;
  it('the defaults all work', () => {
    const r = gaugeTabResults(base, worsted);
    for (const k of ['rect', 'circle', 'tube', 'hat', 'conv'] as const) expect(r[k].ok, k).toBe(true);
  });
  it('a zero pattern gauge, a negative diameter or a zero head stop only their own card', () => {
    const r = gaugeTabResults({ ...base, conv: { ...base.conv, ps: 0 }, circle: { ...base.circle, d: -5 }, hat: { ...base.hat, head: 0 } }, worsted);
    expect(r.conv.ok).toBe(false);
    expect(r.circle.ok).toBe(false);
    expect(r.hat.ok).toBe(false);
    expect(r.rect.ok && r.tube.ok).toBe(true);
    if (!r.conv.ok) expect(r.conv.error).toMatch(/above zero/);
  });
  it('no result shows Infinity or NaN over a grid of awkward inputs', () => {
    for (const v of [-10, -1, 0, 0.001, 1e6]) {
      const r = gaugeTabResults({
        ...base, rect: { ...base.rect, w: v, ease: v }, circle: { ...base.circle, d: v }, tube: { ...base.tube, c: v, ease: v, h: v },
        hat: { ...base.hat, head: v, ease: v, h: v }, conv: { ...base.conv, ps: v, pr: v, hook: v, sts: v, rows: v },
      }, worsted);
      for (const k of ['rect', 'circle', 'tube', 'hat', 'conv'] as const) {
        const x = r[k];
        if (x.ok) expect(JSON.stringify(x.value), `${k} ${v}`).not.toMatch(/Infinity|NaN|null/);
      }
    }
  });
  it('a huge size is refused rather than freezing the tab (a 100 m circle took minutes to plan)', () => {
    const r = gaugeTabResults({ ...base, circle: { ...base.circle, d: 1e4 }, rect: { ...base.rect, ease: 1e4 }, tube: { ...base.tube, h: MAX_CM + 1 } }, worsted);
    expect(r.circle.ok || r.rect.ok || r.tube.ok).toBe(false);
    expect(gaugeTabResults({ ...base, circle: { ...base.circle, d: MAX_CM } }, worsted).circle.ok).toBe(true);
  });
});

describe('sphere note: no stale "same 30"', () => {
  it('the nominal worsted sc sphere reaches 30, like the textbook ball', () => {
    const r = revolve({ profile: presetProfile('sphere'), params: worsted });
    const html = renderToStaticMarkup(<SphereNote result={r} />);
    expect(Math.max(...r.rounds.map((x) => x.count))).toBe(30);
    expect(html).toContain('the same 30');
  });
  it('a 20 cm dc sphere does not claim the same size', () => {
    const r = revolve({ profile: presetProfile('sphere', 200), params: worsted, stitch: 'dc' });
    const html = renderToStaticMarkup(<SphereNote result={r} />);
    const max = Math.max(...r.rounds.map((x) => x.count));
    expect(max).not.toBe(30);
    expect(html).not.toContain('same 30');
    expect(html).toContain(`This one reaches ${max} dc, not 30 sc`);
  });
});

describe('lathe preview: drawn back to front', () => {
  const inside = (p: [number, number], d: string) => {
    const v = d.replace('Z', '').split(/[ML]/).filter(Boolean).map((s) => s.split(',').map(Number) as [number, number]);
    let c = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      if ((v[i][1] > p[1]) !== (v[j][1] > p[1]) && p[0] < ((v[j][0] - v[i][0]) * (p[1] - v[i][1])) / (v[j][1] - v[i][1]) + v[i][0]) c = !c;
    }
    return c;
  };
  it('items come in order of depth, and the mushroom cap covers the stem behind it', () => {
    const r = revolve({ profile: presetProfile('mushroom'), params: worsted });
    const items = latheItems(r.realised, 'body', () => null, 1, false).sort((a, b) => a.depth - b.depth);
    for (let i = 1; i < items.length; i++) expect(items[i].depth).toBeGreaterThanOrEqual(items[i - 1].depth);
    // some facet is covered on screen by a facet drawn after it (the old drawing put every front
    // parallel on top, whatever was in front of it)
    const faces = items.filter((x) => x.kind === 'face');
    const centre = (d: string) => { const v = d.replace('Z', '').split(/[ML]/).filter(Boolean).map((s) => s.split(',').map(Number)); return [v.reduce((a, p) => a + p[0], 0) / v.length, v.reduce((a, p) => a + p[1], 0) / v.length] as [number, number]; };
    let covered = 0;
    for (let i = 0; i < faces.length && covered < 1; i += 7) {
      const c = centre(faces[i].d);
      for (let j = i + 1; j < faces.length; j++) if (faces[j].depth > faces[i].depth + 1 && inside(c, faces[j].d)) { covered++; break; }
    }
    expect(covered).toBeGreaterThan(0);
  });
});

describe('invisible decreases: an option of the saved state, off by default', () => {
  it('unset = unchanged; set = invdec in the sc text', () => {
    const st: ShapeState = { ...fromPreset('sphere'), stitch: 'sc', paramsId: '', stagger: true, repeat: false, crisp: true, snap: true };
    expect(revolveOptionsOf(st, worsted, 'T').decrease).toBeUndefined();
    const t = revolve(revolveOptionsOf({ ...st, decrease: 'invdec' }, worsted, 'T')).text;
    expect(t).toMatch(/invdec/);
  });
});
