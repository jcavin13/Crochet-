import { designMotif, randomMotif } from '../src/core/motif';
import { paramSetById } from '../src/core/params';
const W = paramSetById('worsted-4_5.0mm')!, DK = paramSetById('dk-3_4.0mm')!;
const show = process.argv[2];
for (const kind of ['granny', 'moss', 'vstitch', 'crunch', 'lace']) {
  let flat = 0, tot = 0; const bad: string[] = [];
  for (const P of [W, DK]) for (const start of ['granny-start', 'solid-start', 'ring', 'band']) {
    const layers: any[] = start === 'ring' ? [{ kind: 'ring' }, { kind: 'shape-granny' }] : start === 'band' ? [{ kind: 'ring' }, { kind: 'band' }, { kind: 'shape-graded' }] : [{ kind: start }];
    for (let r = 0; r < 4; r++) layers.push({ kind });
    layers.push({ kind: kind === 'granny' ? 'edge-granny' : 'edge' });
    const d = designMotif({ v: 1, shape: 'octagon', repeats: 16, layers }, P);
    tot++; if (d.flat) flat++; else bad.push(`${P.id}/${start}: ${d.warnings.join(' | ').slice(0, 300)}`);
    if (show === kind && start === 'granny-start' && P === W) console.log(d.text, d.extras.flatness?.rounds.map((r) => r.message));
  }
  console.log(kind, `${flat}/${tot}`, bad.slice(0, 3));
}
