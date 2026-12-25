// "Surprise me" for the animals: released 2026-12-25. A change here means that other animals are drawn: undo it, or give the generator its next number.
import { describe, expect, it } from 'vitest';
import { ANIMAL_GENERATOR_VERSION, planAnimal, randomAnimal, SPECIES, type AnimalKeep } from './index';

/** FNV-1a (32 bit), as in the other generators' tests. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('an animal from a number', () => {
  it('version 1: same number, same text, for good: golden hashes', () => {
    expect(ANIMAL_GENERATOR_VERSION).toBe(1);
    expect(Array.from({ length: 16 }, (_, k) => { const d = randomAnimal(k + 1); return `${k + 1} ${d.species} ${fnv1a(planAnimal(d).text)}`; })).toMatchInlineSnapshot(`
      [
        "1 dragon 8e87110d",
        "2 turtle ca18a0c5",
        "3 turtle 43630b7a",
        "4 octopus 38a020ff",
        "5 turtle e18d45f3",
        "6 sheep af2f7709",
        "7 bear af03eb8e",
        "8 cat 90f3cefc",
        "9 dog e2ed412c",
        "10 sheep 32bf6b40",
        "11 sheep b3e4f85d",
        "12 fox 972e253a",
        "13 frog c33e59c2",
        "14 elephant 2ac6a6e9",
        "15 dog 0102988e",
        "16 dragon a28c6cea",
      ]
    `);
  });
  it('version 1, every animal: golden hashes', () => {
    expect(SPECIES.map((species) => `${species} ${[101, 102].map((s) => fnv1a(planAnimal(randomAnimal(s, { species })).text)).join(' ')}`)).toMatchInlineSnapshot(`
      [
        "bear cffdcf9c 90084dd4",
        "bunny 72dbda46 7a99b852",
        "cat 818391d0 37d5205e",
        "dog b0e59cd8 e71974b7",
        "fox 1ee824f7 fc1bba07",
        "pig fc05b8c2 9484ed48",
        "mouse b54b4da1 e972dce3",
        "elephant fb815fc8 e3c3e90a",
        "sheep 266060dd fe751192",
        "frog e831277f e68beee1",
        "dragon ae41ebf7 00b8ec84",
        "turtle 1465fc09 bdd43645",
        "penguin b902d6a4 55086723",
        "duck 7a8c970b 361224ec",
        "octopus ae027c92 cdfc5ea8",
        "whale 2d7c76cd 5305c3c0",
      ]
    `);
  });
  it('version 1, with things settled: golden hashes', () => {
    const kept: AnimalKeep[] = [{ sizeCm: 17 }, { species: 'cat', eyes: 'stitched' }, { species: 'dragon', yarn: { yarnId: 'worsted-4_5.0mm', gauge: { stitches: 15, rows: 17 } } }];
    expect(kept.map((k) => [21, 22].map((s) => fnv1a(planAnimal(randomAnimal(s, k)).text)).join(' '))).toMatchInlineSnapshot(`
      [
        "c0f37c78 47653646",
        "a042fb8f c5fa3d63",
        "9023e0e0 3ca08862",
      ]
    `);
  });
});
