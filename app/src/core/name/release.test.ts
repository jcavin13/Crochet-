// The name snowflakes, released 2026-12-25. A change here means that a name gets another snowflake: undo it, or give NAME_VERSION its next number.
import { describe, expect, it } from 'vitest';
import { NAME_VERSION, nameText } from '.';

const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };

describe('a name keeps its snowflake', () => {
  it('version 1: golden hashes', () => {
    expect(NAME_VERSION).toBe(1);
    expect(['Ada', 'Bo', 'Anna', 'Maximilian', 'Zoë', 'Олена', 'Jean-Luc', 'Winter', 'Li', 'Christopher', 'Quincy', 'Wolfgang', 'Ελένη', 'Xavier', 'abcdefghijklmnopqrstuvwx'].map((n) => `${n} ${fnv(nameText(n, {}))}`)).toMatchInlineSnapshot(`
      [
        "Ada 46de2d03",
        "Bo c3118951",
        "Anna e6ef044a",
        "Maximilian e4f3dc8e",
        "Zoë c6169b68",
        "Олена 7a190ace",
        "Jean-Luc a479b591",
        "Winter 96e1f816",
        "Li d089d055",
        "Christopher 983d4025",
        "Quincy b012fde6",
        "Wolfgang 1bb06fd3",
        "Ελένη 2562b0ff",
        "Xavier 01d83cf1",
        "abcdefghijklmnopqrstuvwx 3941b35d",
      ]
    `);
  });
  it('capitals, hyphen or space, apostrophes and the kind of accent make no other snowflake; an accent and a new word do', () => {
    const rounds = (n: string) => nameText(n, { nameless: true });
    for (const [a, b] of [['ZOE', 'Zoe'], ['Jean Luc', 'jean-luc'], ["O'Neil", 'Oneil'], ['Zoë', 'Zoé']]) expect(rounds(a), a).toBe(rounds(b));
    for (const [a, b] of [['Zoe', 'Zoë'], ['JeanLuc', 'Jean-Luc']]) expect(rounds(a), a).not.toBe(rounds(b));
  });
});
