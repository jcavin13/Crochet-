// "Surprise me" of the tiny village, released 2026-12-25. A change here means that a number gives another house or village: undo it, or give the
// generator its next number.
import { describe, expect, it } from 'vitest';
import { planPiece, randomHouse, randomVillage, VILLAGE_GENERATOR_VERSION } from '.';

const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };

describe('a number keeps its house and its village', () => {
  it('version 1, houses: golden hashes', () => {
    expect(VILLAGE_GENERATOR_VERSION).toBe(1);
    expect(Array.from({ length: 12 }, (_, k) => { const d = randomHouse(k + 1); return `${k + 1} ${d.kind} ${fnv(planPiece(d).text)}`; })).toMatchInlineSnapshot(`
      [
        "1 town 90ffe220",
        "2 church 63995bc5",
        "3 cottage ba448e99",
        "4 town bd5fe88d",
        "5 town 631b3b41",
        "6 shop c1277bd2",
        "7 shop d432165d",
        "8 cottage 1cafa684",
        "9 town f1c546e0",
        "10 cottage 5ebe5130",
        "11 town e0f85cca",
        "12 cottage a61bdcf0",
      ]
    `);
  });
  it('version 1, villages: golden hashes', () => {
    expect([1, 2, 3, 4, 5].map((n) => { const v = randomVillage(n); return `${n} ${v.title}, ${v.stands.length} pieces ${fnv(JSON.stringify(v.stands))} ${fnv(v.pieces.map((p) => planPiece(p).text).join('\n'))}`; })).toMatchInlineSnapshot(`
      [
        "1 Wool Bridge, 13 pieces 218f4502 b410c729",
        "2 Bobbin Dale, 10 pieces be29c263 eb87c0c0",
        "3 Wool Corner, 13 pieces 1ffeed8d 3e740ffd",
        "4 Thimble Common, 10 pieces 20916199 250bba59",
        "5 Lantern Nook, 13 pieces 50af64e5 fb592bc1",
      ]
    `);
  });
});
