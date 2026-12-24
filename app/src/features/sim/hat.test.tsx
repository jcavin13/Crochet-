// A hat of the designer in the 3D views: known from its pattern alone, shown as on the Hats page; everything else as before.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PRESETS, presetProfile, revolve } from '@/core/amigurumi';
import { animal, planAnimal } from '@/core/animal';
import { brimRound, flapsBarred, HAT_STYLES, planHat, randomHat, type HatDesign } from '@/core/hat';
import { compilePattern } from '@/core/notation';
import { paramSetById, paramsFile, paramsFor } from '@/core/params';
import { FLAPS_TURN, HAT_SOURCE, HatCard, hatView, readHat } from './hat';
import { modeShort, modeText, pieceKind, stuffedWord } from './explain';

const root = fileURLToPath(new URL('../../../../', import.meta.url)), of = (text: string) => compilePattern(text).pattern!, view = (text: string) => { const p = of(text); return hatView(p, paramsFor(p)); };
const plain = (id: string): HatDesign => HAT_STYLES.find((s) => s.id === id)!.design;

describe('a hat is known from its pattern', () => {
  it('the designs and fifty drawn ones: the brim begins where the design says, flaps are seen, the edge is named', () => {
    for (const p of [...HAT_STYLES.map((s) => planHat(s.design)), ...HAT_STYLES.filter((s) => !flapsBarred(s.design.brim)).map((s) => planHat({ ...s.design, flaps: {} })), ...Array.from({ length: 50 }, (_, k) => planHat(randomHat(k)))]) {
      const r = readHat(of(p.text))!, what = `${p.design.title} ${p.design.brim} ${!!p.flaps}`; expect(r, what).not.toBeNull(); expect(r.brim, what).toBe(brimRound(p)); expect(r.flaps, what).toBe(!!p.flaps); expect(r.edge, what).toBe(p.design.brim === 'folded' || p.design.brim === 'rolled' ? p.design.brim : undefined);
    }
  });
  it('is shown filled out, with its brim, and with its flaps from the front', () => {
    for (const s of HAT_STYLES) { const p = planHat(s.design), v = view(p.text)!; expect(v, s.id).not.toBeNull(); expect(v.brim, s.id).toBe(brimRound(p)); expect(v.turn).toBeUndefined(); }
    expect(view(planHat({ ...plain('beanie'), flaps: {} }).text)).toMatchObject({ flaps: true, turn: FLAPS_TURN });
  });
  it('everything else opens as it did: amigurumi, animals, bowls, a hat with another source line', () => {
    const P0 = paramSetById(paramsFile.default_set)!; for (const s of PRESETS) expect(view(revolve({ profile: presetProfile(s.id), params: P0 }).text), s.id).toBeNull(); expect(view(planAnimal(animal('bear')).text)).toBeNull();
    for (const d of ['spec/fixtures', 'data/corpus']) for (const f of readdirSync(`${root}${d}`).filter((x) => x.endsWith('.cro'))) expect(readHat(of(readFileSync(`${root}${d}/${f}`, 'utf8'))), f).toBeNull();
    const t = planHat(plain('beanie')).text; expect(t).toContain(`source: ${HAT_SOURCE}\n`); expect(view(t.replace(HAT_SOURCE, 'my grandmother'))).toBeNull();
  });
});

describe('a hat that somebody has changed', () => {
  const bucket = planHat(plain('bucket')), text = bucket.text, at = brimRound(bucket)!;
  it('the brim is found by its counts when its first round is worked in both loops', () => { const t = text.replace(/ flo( in)/g, '$1').replace(/ in flo of /g, ' in ').replace(/\bflo /g, ''); expect(t).not.toBe(text); expect(readHat(of(t))!.brim).toBe(at); expect(view(t)!.brim).toBe(at); });
  it('a hat cut off before its brim is a hat without one', () => {
    const lines = text.split('\n'), k = lines.findIndex((l) => l.startsWith('# Brim.')), t = `${lines.slice(0, k).join('\n')}\n`; expect(readHat(of(t))!.brim).toBeUndefined(); expect(view(t)).toEqual({ flaps: false });
  });
  it('one that can no longer be filled out is shown like any other piece', () => {
    const lines = text.split('\n'), first = lines.findIndex((l) => /^Rnd 1\b/.test(l)), t = [...lines.slice(0, first), 'Row 1: ch 21, sc in 2nd ch from hook, sc in next 19 chs, turn. (20)', ...[2, 3, 4, 5, 6].map((n) => `Row ${n}: ch 1, sc in each st across, turn. (20)`)].join('\n'); expect(view(`${t}\n`)).toBeNull();
  });
});

describe('the words suit a hat', () => {
  const words = (h: Parameters<typeof HatCard>[0]['hat']) => renderToStaticMarkup(<HatCard hat={h} report={{ width: 182, height: 210 } as never} />).replace(/<[^>]*>/g, ' ');
  it('its card says what is shown, and what is not known; nothing of stuffing or cupping', () => {
    expect(words({ flaps: false })).toContain('About 18 cm across and 21 cm tall'); expect(words({ flaps: false, brim: 28 })).toContain('The brim is drawn even all round'); expect(words({ flaps: true })).toContain('hanging straight down'); expect(words({ flaps: false, edge: 'folded' })).toContain('not folded up');
    for (const h of [{ flaps: false }, { flaps: false, brim: 28 }, { flaps: true }] as const) { expect(words(h)).toContain('not measured'); expect(words(h)).not.toMatch(/stuff|cup|undefined|NaN/i); }
  });
  it('the view is called Filled out, for a hat only', () => {
    const g = of(planHat(plain('beanie')).text).graph, k = pieceKind(g, null); expect(stuffedWord(k)).toBe('Stuffed'); expect(modeShort('stuffed', k)).toContain('toy'); expect(modeShort('stuffed', { ...k, hat: true })).toBe('Filled out: as when it is worn.'); expect(stuffedWord({ ...k, hat: true })).toBe('Filled out'); expect(modeText('stuffed', { ...k, hat: true })).toMatch(/^Filled out: the hat the right way up/); expect(modeText('stuffed', k)).toMatch(/^Stuffed:/);
  });
});
