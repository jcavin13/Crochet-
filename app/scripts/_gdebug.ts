import { generateDoily, randomSpec } from '../src/core/generate/index';
import { analyzeFlatness, roundTypeOf } from '../src/core/flatness/index';
import { paramSetById } from '../src/core/params/index';
const THREAD = paramSetById('thread-10_1.5mm')!;
const tally = new Map<string, number>();
let tot = 0;
const verbose = process.argv.includes('-v');
for (let seed = 1; seed <= 60; seed++) {
  const r = generateDoily(randomSpec(seed, { rounds: [4, 12] }), THREAD);
  const g = r.pattern!.graph;
  const v3 = analyzeFlatness(g, THREAD, { rule: 'v0.3' }), v4 = analyzeFlatness(g, THREAD);
  r.rounds.forEach((x, i) => {
    if (x.aim !== 'flat') return;
    tot++;
    const a = v3.rounds[i], b = v4.rounds[i];
    const k = `${a.class}${a.slackOnly ? '~' : ''} -> ${b.class}${b.slackOnly ? (b.fit?.packed ? '~pack' : '~') : ''}${b.afterBlocking ? '+AB' : ''} | ${roundTypeOf(g, i)} ${b.fit?.kind}`;
    tally.set(k, (tally.get(k) ?? 0) + 1);
    if (verbose && (b.slackOnly || b.class !== 'flat') && !a.slackOnly) console.log(seed, x.motif, b.label, k, 'e3', a.e.toFixed(3), 'e4', b.e.toFixed(3), b.eMin.toFixed(3), b.eMax.toFixed(3), b.fit && `need ${b.fit.need.toFixed(1)} max ${b.fit.needMax.toFixed(1)} base ${b.fit.base.toFixed(1)} v3rho ${a.rho.toFixed(1)} v3prev`, b.message);
  });
}
console.log(tot);
for (const [k, v] of [...tally].sort((a, b) => b[1] - a[1])) console.log(v, k);
