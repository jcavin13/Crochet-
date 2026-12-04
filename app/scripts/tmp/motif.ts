import { designMotif, MOTIF_PRESETS } from '../../src/core/motif';
import { paramsFor } from '../../src/core/params';
const P = paramsFor();
for (const pr of MOTIF_PRESETS) {
  const d = designMotif(pr.spec, P);
  console.log(pr.id, d.shape, d.edge.stitchesPerSide, d.edge.cornerKind, d.edge.hasChainSpaces, d.edge.spacesPerSide);
}
console.log(designMotif(MOTIF_PRESETS[0].spec, P).text.split('\n').slice(0, 14).join('\n'));
