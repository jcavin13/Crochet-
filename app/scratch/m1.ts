import { designMotif, MOTIF_PRESETS } from '../src/core/motif';
import { compilePattern } from '../src/core/notation';
import { paramSetById } from '../src/core/params';
const W = paramSetById('worsted-4_5.0mm')!;
for (const id of process.argv.slice(2)) {
  const d = designMotif(MOTIF_PRESETS.find((p) => p.id === id)!.spec, W);
  console.log(d.text);
  console.log(compilePattern(d.text).diagnostics.map((x) => x.code + ' ' + x.message));
  console.log(d.flat, d.warnings);
}
