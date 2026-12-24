// one choice changed at a time, for every species: does it plan, compile and stay clean?
const A = process.env.APP!;
const T = await import(`${A}/src/core/animal/index.ts`);
const { compilePattern } = await import(`${A}/src/core/notation/index.ts`);
let n = 0, bad = 0; const seen = new Set<string>();
const go = (d: any, what: string) => { n++; try { const p = T.planAnimal(d), c = compilePattern(p.text); for (const q of c.diagnostics) { bad++; const k = `${what} ${q.code} ${q.message.replace(/[\d.]+/g, '#')}`; if (!seen.has(k)) { seen.add(k); console.log(`${d.species} ${what}: ${q.severity} ${q.code} line ${q.line} ${q.message}`); } } if (Math.abs(p.heightCm / d.sizeCm - 1) > 0.05) { bad++; console.log(`${d.species} ${what}: ${d.sizeCm} cm asked, ${p.heightCm} planned`); } } catch (e) { bad++; console.log(d.species, what, 'ERROR', (e as Error).message.slice(0, 200)); } };
for (const s of T.SPECIES) {
  const b = () => T.animal(s);
  const own = !['turtle', 'whale', 'octopus'].includes(s);
  if (own) {
    for (const v of ['sitting', 'standing', 'fours']) go({ ...b(), posture: v, legs: 'legs' }, `posture ${v}`);
    go({ ...b(), onePiece: true, posture: 'sitting' }, 'one piece');
    for (const v of T.EARS) go({ ...b(), ears: v }, `ears ${v}`);
    for (const v of T.MUZZLES) go({ ...b(), muzzle: v }, `muzzle ${v}`);
    for (const v of T.ARMS) go({ ...b(), arms: v }, `arms ${v}`);
    for (const v of T.LEGS) go({ ...b(), legs: v }, `legs ${v}`);
    for (const v of T.TAILS) go({ ...b(), tail: v }, `tail ${v}`);
    for (const v of T.EXTRAS) go({ ...b(), extras: [v] }, `extra ${v}`);
  }
  go({ ...b(), eyes: 'stitched' }, 'stitched eyes');
  for (const k of ['head', 'body', 'ears', 'muzzle', 'arms', 'legs', 'tail', 'eyes']) for (const f of [0.7, 1.4]) go({ ...b(), proportions: { ...b().proportions, [k]: f } }, `${k} x ${f}`);
}
console.log(n, 'designs,', bad, 'faults');
