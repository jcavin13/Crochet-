import { designMotif, randomMotif } from '../src/core/motif';
import { paramSetById } from '../src/core/params';
const W = paramSetById('worsted-4_5.0mm')!, DK = paramSetById('dk-3_4.0mm')!;
const ALT = ['granny', 'moss', 'vstitch', 'crunch', 'lace', 'edge-granny'];
let flat = 0, tot = 0, withAlt = 0, flatAlt = 0; const bad: string[] = [];
for (const P of [W, DK]) for (let seed = 1; seed <= 100; seed++) {
  const spec = randomMotif(seed, { shape: 'octagon', rounds: [3, 8] });
  const d = designMotif(spec, P);
  tot++; if (d.flat) flat++;
  const has = spec.layers.some((l) => ALT.includes(l.kind));
  if (has) { withAlt++; if (d.flat) flatAlt++; else bad.push(`${seed}/${P.id}: ${spec.layers.map(l=>l.kind).join(',')} :: ${d.warnings.slice(0,2).join(' | ').slice(0,200)}`); }
}
console.log(`octagons ${flat}/${tot}; with alternate layers ${flatAlt}/${withAlt}`); console.log(bad.join('\n'));
