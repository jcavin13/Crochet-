import { Planner } from '../src/core/motif/design';
import { randomMotif } from '../src/core/motif';
import { paramSetById } from '../src/core/params';
const W = paramSetById('worsted-4_5.0mm')!;
const seed = Number(process.argv[2]), upto = Number(process.argv[3]);
const spec = randomMotif(seed, { rounds: [2, 8] });
const pl = new Planner(spec, W);
// replicate expand roughly: add layers in order
for (let i = 0; i < upto; i++) pl.add({ kind: spec.layers[i].kind, params: spec.layers[i].params ?? {}, source: i });
const s = pl.candidates({ kind: spec.layers[upto].kind, params: {}, source: upto });
for (const x of s.filter(x => process.argv[4] ? String(x.cand.params.every) === process.argv[4] : true).slice(0, 8)) console.log(x.score.toFixed(2), x.pred.cls, x.pred.e.toFixed(3), JSON.stringify(x.pred.guided), JSON.stringify(x.cand.params), x.cand.plainRound ?? '', x.cand.round.text.slice(0, 90));
