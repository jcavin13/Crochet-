import { writeFileSync } from 'node:fs';
const A = process.env.APP!, { animal, planAnimal } = await import(`${A}/src/core/animal/index.ts`);
const V: Record<string, any> = {
  'm-bear-longears-longtail': animal('bear', { ears: 'long', tail: 'long' }), 'm-cat-floppy-bushy': animal('cat', { ears: 'floppy', tail: 'bushy' }), 'm-dog-pointed-snout': animal('dog', { ears: 'pointed', muzzle: 'snout', tail: 'curl' }),
  'm-bunny-trunk-big': animal('bunny', { ears: 'big', muzzle: 'trunk', extras: ['tusks'] }), 'm-frog-wings-spikes': animal('frog', { extras: ['eyebumps', 'spikes', 'wings', 'belly'], tail: 'thick' }), 'm-bear-beak-flippers': animal('bear', { muzzle: 'beak', arms: 'flippers', legs: 'feet', ears: 'pointed', extras: ['belly'] }),
  'm-dragon-fours': animal('dragon', { posture: 'fours', extras: ['horns', 'cheeks'] }), 'm-mouse-wool': animal('mouse', { extras: ['wool', 'cheeks'], ears: 'side', tail: 'ball', posture: 'fours' }),
};
for (const [k, d] of Object.entries(V)) { const p = planAnimal(d); writeFileSync(`${process.env.OUT}/${k}.cro`, p.text); console.log(k, p.heightCm, p.stitches, p.warnings.join(' ')); }
