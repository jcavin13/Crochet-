// What a finished piece is shown as beside the counter: the same view that the 3D page opens it in.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { animal, planAnimal } from '@/core/animal';
import { FORM_STYLES } from '@/core/form';
import { recorded } from '@/core/form/recorded';
import { HAT_STYLES, planHat } from '@/core/hat';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork } from '@/core/sim';
import { kindOf } from './shape';

const root = fileURLToPath(new URL('../../../../../', import.meta.url)), kind = (text: string) => { const p = compilePattern(text).pattern!, params = paramsFor(p); return kindOf(p, params, buildNetwork(p.graph, params, simConfig)); };
const balls = readdirSync(`${root}data/presets/ball`).filter((f) => f.endsWith('.cro')).slice(0, 4);

describe('what the finished piece is shown as', () => {
  it('lace on the form it names, a lace ball on its balloon, an animal stuffed, a doily flat, a hat filled out', () => {
    for (const s of FORM_STYLES) expect(kind(recorded(s.id)), s.id).toBe('form');
    for (const f of balls) expect(kind(readFileSync(`${root}data/presets/ball/${f}`, 'utf8')), f).toBe('ball');
    for (const a of ['bear', 'whale'] as const) expect(kind(planAnimal(animal(a)).text), a).toBe('stuffed');
    expect(kind(readFileSync(`${root}spec/fixtures/simple_doily.cro`, 'utf8'))).toBe('flat'); for (const h of HAT_STYLES) expect(kind(planHat(h.design).text), h.id).toBe('hat');
  });
  it('a pattern that names a form its stitches cannot go on is shown as it was before forms were known', () => {
    const doily = readFileSync(`${root}spec/fixtures/simple_doily.cro`, 'utf8'); expect(kind(doily.replace(/^(title: .*)$/m, '$1\nform: Skirt: cone, 80 mm wide, 120 mm high'))).toBe('flat');
  });
});
