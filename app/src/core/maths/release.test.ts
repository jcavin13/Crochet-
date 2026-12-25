// The mathematical pieces, released 2026-12-25. A change here means that a choice or a number gives another pattern: undo it, or give the generator
// its next number.
import { describe, expect, it } from 'vitest';
import { MATHS_GENERATOR_VERSION, mathDesign, PIECES, planMaths } from '.';

const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };

describe('the same choice, the same pattern', () => {
  it('version 1, every piece in three sizes: golden hashes', () => {
    expect(MATHS_GENERATOR_VERSION).toBe(1);
    expect(PIECES.map((p) => `${p} ${[1, 2, 3].map((size) => fnv(planMaths(mathDesign(p, { size })).text)).join(' ')}`)).toMatchInlineSnapshot(`
      [
        "mobius ecda19a2 5b771b09 26fd3e62",
        "half 08386063 8a9bff0e 2266de9d",
        "third 6f5d2053 84eff705 d66da67d",
        "chain 0d8933b8 9b0bf1e5 4573fb3e",
        "klein c7a54677 5dee4b67 b169c6ee",
        "kleinhat 4a0d73cb b7b5e228 eb2d7182",
        "torus 95ec927d 8771c65f 61fcf32f",
        "double 5c214fc9 5ead8cfa 385d3842",
        "triple ee46f8ad b2560009 6f487728",
        "mug aada0a67 3c00155d eb10acea",
        "unknot f345efa4 7b9760a3 4e6d6e09",
        "trefoil ef945d9f b10147c6 94cc45f4",
        "trefoilleft 68097421 c86e0cf8 022dad52",
        "eight 4e2d685b 0acbdae2 77fc9eee",
        "hopf bb87ea55 3f312eec fd58c653",
        "solomon 656555f2 02bef647 e321f1e8",
        "borromean 1270bbeb 3800c763 82779dc4",
        "hopfband a8b7e453 9f349670 63c34511",
        "trefoilband d782b814 3be74783 9edb8574",
        "seifert 83dd0b13 68791ea6 7a03b4d3",
        "trousers 57747ff6 ae1028c5 1fd3f43a",
        "hyperbolic 8ab576f7 0d75d9e5 d5594c8d",
        "trumpet 372e72b0 310c8795 931e0d01",
        "coral 422768a5 19f20556 c6091b18",
        "reef 942c7dd3 f3911939 193295b4",
      ]
    `);
  });
  it('version 1, reefs and corals from a number: golden hashes', () => {
    expect([2, 3, 7, 12, 21].map((seed) => `${seed} ${fnv(planMaths(mathDesign('reef', { seed })).text)} ${fnv(planMaths(mathDesign('coral', { seed })).text)}`)).toMatchInlineSnapshot(`
      [
        "2 b1ea59f0 d4675f83",
        "3 89d71340 c5975f9c",
        "7 f3911939 e53fd6d8",
        "12 c5ef240b f84b73fe",
        "21 8b2b1b9e 4a4f2448",
      ]
    `);
  });
});
