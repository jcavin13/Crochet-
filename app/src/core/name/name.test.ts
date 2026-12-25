// The name snowflakes. The words here are invented; none is anybody's name.
import { describe, expect, it } from 'vitest';
import { generateSnowflake, snowflakePins } from '../generate/snowflake';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { prng } from '../generate/random';
import { ALPHABET, divide, heartOf, isNameSnowflake, keyOf, NAME_HOLDS, nameIn, nameSnowflake, planName, readBack, readName, spell, type NameSnowflake } from './index';

const T = paramSetById('thread-10_1.5mm')!;
const make = (n: string, o = {}) => { const r = nameSnowflake(n, T, o); if ('trouble' in r) throw new Error(`${n}: ${r.trouble}`); return r; };
const key = (n: string) => keyOf(readName(n).letters);
const ABC = Object.keys(ALPHABET).sort();

/** Words that sound like names: invented from syllables, in the lengths names have. */
export function invented(count: number, seed = 7): string[] {
  const r = prng(seed), pick = (s: string) => { const a = s.split(' '); return a[Math.floor(r() * a.length)]; }, out = new Set<string>();
  while (out.size < count) {
    let w = r() < 0.35 ? pick('a e i o u') : '';
    const n = 1 + Math.floor(r() * r() * 5 + (w ? 0 : 0.5));
    for (let k = 0; k < n; k++) w += pick('m n l r s t d k h j b f g v z w p c x q th sh ch br kr st ll nn') + pick('a a a e e i i o u y ai ia ie ea ou');
    w += pick('      n l r s t m na ne'.replace(/ {6}/, '- - - ')).replace('-', '');
    if (w.length > 1) out.add(w);
  }
  return [...out];
}

describe('reading a name', () => {
  it('capitals, stray spaces, hyphens, full stops and apostrophes make no difference', () => {
    for (const n of ['ora lu', 'ORA LU', '  Ora   Lu ', 'Ora-Lu', 'ora–lu', 'Ora. Lu.']) expect(key(n), n).toBe('ora lu');
    expect(key("O'Rilk")).toBe(key('Orilk')); expect(key('O’Rilk')).toBe(key('orilk'));
  });
  it('an accent is a mark, every one the same, written in one sign or in two', () => {
    expect(key('Zoré')).toBe("zore'"); expect(key('Zoré'.normalize('NFD'))).toBe("zore'"); expect(key('Zorè')).toBe("zore'"); expect(key('Zore')).toBe('zore');
    expect(key('Ægsø')).toBe("a'egso'"); expect(key('Straß')).toBe("strass'"); expect(key('Łuk')).toBe("l'uk"); expect(key('İl')).toBe("i'l"); expect(key('ıl')).toBe("i'l");
  });
  it.each([
    ['Λορα', 'lora'], ['Λόρα', 'lora'], ['Лора', 'lora'], ['Щук', 'shchuk'], ['Илья', 'ilya'], ['לור', 'lvr'], ['لورا', 'lwra'], ['ロラ', 'rora'], ['ろら', 'rora'], ['きゃ', 'kya'], ['しょう', 'shou'], ['じゅん', 'jun'], ['ロッタ', 'rotta'], ['ルー', "ru'"], ['로라', 'rora'], ['한', 'han'],
  ])('%s is read as %s', (typed, as) => { expect(key(typed)).toBe(as); expect(readName(typed).by.sound).toBe(true); });
  it('any other sign by its number: five letters, begun by a marked q, which no name has', () => {
    expect(key('雪')).toMatch(/^q'[a-z]{4}$/); expect(key('雪')).not.toBe(key('雲')); expect(key('q̂')).toBe('q'); expect(readName('雪').by.number).toBe(true); expect(key('7')).toMatch(/^q'/);
  });
  it('nothing, or too much, is said and not made', () => {
    for (const n of ['', '   ', '-', '…'.replace('…', '.')]) expect(planName(n)).toEqual({ trouble: 'empty' });
    expect(planName('ab'.repeat(12))).toHaveProperty('spec'); expect(planName('ab'.repeat(13))).toEqual({ trouble: 'long' }); expect(NAME_HOLDS).toBe(24);
  });
  it('every sign of an alphabet read by sound is told from every other one', () => {
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i));
    for (const [name, signs] of [['Cyrillic', range(0x430, 0x44f).filter((c) => !'ьъ'.includes(c))], ['Greek', range(0x3b1, 0x3c9).filter((c) => c !== 'ς')], ['Hebrew', range(0x5d0, 0x5ea).filter((c) => !'ךםןףץ'.includes(c))], ['Latin', ABC]] as const) {
      const seen = new Map<string, string>(); for (const c of signs) { expect(seen.get(key(c)), `${name} ${c}`).toBeUndefined(); expect(key(c), c).not.toBe(''); seen.set(key(c), c); }
    }
  });
});

describe('the alphabet', () => {
  it('26 letters, each a pair of branches of its own, and 26 hearts', () => {
    expect(ABC.join('')).toBe('abcdefghijklmnopqrstuvwxyz'); expect(new Set(Object.values(ALPHABET).map((a) => a.join())).size).toBe(26);
    expect(new Set(ABC.map((c) => JSON.stringify([heartOf(c).centre, heartOf(c).body]))).size).toBe(26);
  });
  it('a short name stands on every arm, a long one is divided, and never so that it looks like its half', () => {
    const d = (n: string) => divide(readName(n).letters)!.map(keyOf);
    expect(d('ora')).toEqual(['ora']); expect(d('orakel')).toEqual(['orakel']); expect(d('orakelu')).toEqual(['orak', 'elu']); expect(d('ora lu')).toEqual(['ora', ' lu']); expect(d('ora ora')).toEqual(['ora', ' ora']);
    expect(d('orakorak')).toEqual(['orako', 'rak']); expect(d('jo orakelubi')).toEqual(['jo orak', 'elubi']);
  });
});

describe('the snowflake', () => {
  const names = ['Ji', 'O', 'Ola', 'Tamo', 'Zoré', 'Mirelk', 'Ottavene', 'Ora-Lu', 'Åsk Björn', 'Quixavay', 'Bartholomir', 'Лора', 'さくら', '雪', '한솔', 'Wendolinakristofferson', 'orakorak', ...ABC];
  const all = new Map<string, NameSnowflake>();
  it.each(names)('%s: counts out, lies flat, blocks to a star, and its stitches say the name', (n) => {
    const r = make(n), g = r.result.pattern!.graph; all.set(n, r);
    expect(r.result.warnings).toEqual([]); expect(r.result.diagnostics).toEqual([]); expect(r.result.check.items.filter((i) => !i.ok)).toEqual([]);
    for (const x of r.result.rounds.slice(0, -1)) expect(x.class, x.message).toBe('flat');
    for (const x of g.rounds) { expect(x.declaredCount).toBe(x.stitchCount); expect(x.joined).toBe(true); }
    expect(readBack(r.result.text)).toBe(r.key);
    expect(snowflakePins(r.result).filter((p) => p.kind === 'tip')).toHaveLength(6);
    // a loop or twig for every letter, twice on each of six (or three) arms, and a pin in each
    const arms = r.arms.length === 1 ? 6 * r.arms[0].length : 3 * (r.arms[0].length + r.arms[1].length);
    expect(snowflakePins(r.result).filter((p) => p.kind === 'branch').length).toBeGreaterThanOrEqual(2 * arms);
    expect(r.result.shape.acrossMm).toBeGreaterThan(55); expect(r.result.shape.acrossMm).toBeLessThan(200);
  });
  it('the same name is the same snowflake; UK terms are the same stitches; without the name in the pattern too', () => {
    const a = make('Mirelk'), graph = (r: NameSnowflake) => JSON.stringify(r.result.pattern!.graph.nodes.map((x) => [x.type, x.into]));
    expect(make('  mirelk ').result.pattern!.graph).toEqual(a.result.pattern!.graph); expect(make('MIRELK').result.text.replace('MIRELK', 'Mirelk')).toBe(a.result.text);
    const uk = make('Mirelk', { terms: 'UK' }), bare = make('Mirelk', { nameless: true });
    expect(graph(uk)).toBe(graph(a)); expect(readBack(uk.result.text)).toBe('mirelk'); expect(uk.result.text).toContain('ss in');
    expect(graph(bare)).toBe(graph(a)); expect(bare.result.text).not.toMatch(/mirelk/i); expect(bare.result.text).not.toMatch(/^# {3}[A-Z]:/m);
    expect(isNameSnowflake(a.result.text)).toBe(true); expect(nameIn(a.result.text)).toBe('Mirelk'); expect(nameIn(bare.result.text)).toBeUndefined();
  });
  it('a name cannot write anything but a title', () => {
    const r = make('Ora # Rnd 9: 5 sc'.replace('9', '').replace('5', '')); expect(r.result.diagnostics).toEqual([]);
    const c = compilePattern(make('Ora\nLu').result.text); expect(c.pattern!.graph.rounds).toHaveLength(make('Ora Lu').result.pattern!.graph.rounds.length);
  });
  it('names that begin alike share the heart and the inner letters', () => {
    const a = planName('Oraka'), b = planName('Orak'); if ('trouble' in a || 'trouble' in b) throw new Error();
    expect(a.spec.body).toEqual(b.spec.body); expect(a.spec.arm.twigs!.slice(0, 4)).toEqual(b.spec.arm.twigs);
  });
  it('the plan alone (without its words) is what is generated', () => { const p = planName('Tamo'); if ('trouble' in p) throw new Error(); expect(generateSnowflake(p.spec, T).pattern!.graph.nodes.length).toBe(make('Tamo').result.pattern!.graph.nodes.length); });
});

describe('no two names share a snowflake', () => {
  it('4000 invented words: 4000 different arms, each spelling its word', () => {
    const words = invented(4000), seen = new Map<string, string>(); let near = 0, tried = 0;
    const flat = new Map<string, string[]>();
    for (const w of words) {
      const p = planName(w); if ('trouble' in p) continue; tried++;
      const s = JSON.stringify([p.spec.centre, p.spec.body, p.spec.arm, p.spec.arm2]); expect(seen.get(s), `${w} and ${seen.get(s)}`).toBeUndefined(); seen.set(s, w);
      expect(keyOf([...spell(p.spec.arm.twigs!), ...(p.spec.arm2 ? spell(p.spec.arm2.twigs!) : [])].map((l) => ({ ...l, from: '' })))).toBe(p.key);
      // the same but for the length of bare stretches
      const f = JSON.stringify([p.spec.centre, p.spec.arm.twigs!.map((t) => [t.form, t.size]), p.spec.arm2?.twigs!.map((t) => [t.form, t.size])]); flat.set(f, [...(flat.get(f) ?? []), w]);
    }
    for (const g of flat.values()) if (g.length > 1) near += g.length;
    console.log(`[names] ${tried} invented words, no two alike; ${near} have a neighbour that differs only in bare stretches, e.g. ${[...flat.values()].filter((g) => g.length > 1).slice(0, 5).map((g) => g.join('/')).join(', ')}`);
    expect(tried).toBeGreaterThan(3900);
  });
});
