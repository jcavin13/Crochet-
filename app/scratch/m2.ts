import { designMotif, randomMotif, SIDES_OF } from '../src/core/motif';
import { paramSetById } from '../src/core/params';
const W = paramSetById('worsted-4_5.0mm')!, DK = paramSetById('dk-3_4.0mm')!;
const seeds = process.argv.slice(2).map(Number);
let flat = 0, total = 0; const bad: string[] = []; const unrec: string[] = [];
for (const P of [W, DK]) for (let seed = 1; seed <= 150; seed++) {
  if (seeds.length && !seeds.includes(seed)) continue;
  const spec = randomMotif(seed, { rounds: [2, 8] });
  const d = designMotif(spec, P);
  total++; if (d.flat) flat++; else bad.push(`${seed}/${P.id}/${spec.shape}`);
  if (SIDES_OF[spec.shape] && !d.extras.flatness?.polygon) unrec.push(`${seed}/${P.id}/${spec.shape}/${d.rounds?.length}`);
  if (seeds.length) { console.log(d.text); console.log(d.warnings); console.log(d.extras.flatness?.rounds.map(r => r.message)); }
}
console.log(`${flat}/${total}`, bad, 'unrecognised', unrec);
