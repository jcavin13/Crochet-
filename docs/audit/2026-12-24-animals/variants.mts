import { writeFileSync } from 'node:fs';
const A = process.env.APP!, { animal, planAnimal } = await import(`${A}/src/core/animal/index.ts`);
const V: Record<string, any> = {
  'v-bear-standing': animal('bear', { posture: 'standing', extras: ['belly'] }), 'v-bear-onepiece': animal('bear', { onePiece: true, eyes: 'stitched', extras: ['innerears', 'cheeks'] }),
  'v-cat-fours': animal('cat', { posture: 'fours', sizeCm: 18 }), 'v-dog-fours': animal('dog', { posture: 'fours', sizeCm: 18 }), 'v-elephant-fours': animal('elephant', { posture: 'fours', sizeCm: 18, extras: ['tusks'] }),
  'v-bunny-small': animal('bunny', { sizeCm: 12, proportions: { head: 1.15, body: 0.95, ears: 0.8, muzzle: 1, arms: 1, legs: 0.9, tail: 1, eyes: 1.1 } }), 'v-mouse-worsted': animal('mouse', { yarnId: 'worsted-4_5.0mm' }), 'v-fox-standing': animal('fox', { posture: 'standing' }),
};
for (const [k, d] of Object.entries(V)) { const p = planAnimal(d); writeFileSync(`${process.env.OUT}/${k}.cro`, p.text); console.log(k, p.heightCm, p.stitches, p.warnings.join(' ')); }
