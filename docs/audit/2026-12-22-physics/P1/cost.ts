// Where the other start's time goes: per round, energy and iterations; today's growth for comparison. cost.ts <file...>
import { file, compile, paramsFor, buildNetwork, simConfig, root } from './lib';
import { startFor, Grower } from '../../../../app/src/core/sim/index';
for (const p of process.argv.slice(2)) {
  const pat = file(p), net = buildNetwork(pat, paramsFor(pat)), s = startFor(net, simConfig); const ref = net.nNodes <= 600;
  const o = ref ? { gtolRound: 1e-6, gtolFinal: 1e-8 } : { gtolRound: 1e-4, gtolFinal: 1e-5 };
  for (const [w, pl] of [['today', undefined], ['other', s?.placer]] as const) {
    if (w === 'other' && !pl) continue;
    const g = new Grower(net, simConfig, { ...o, placer: pl }); let it = 0, last = 0; const t0 = Date.now(), log: string[] = [];
    while (!g.advance(performance.now() + 5)) if (g.snapshots.length > last) { last = g.snapshots.length; log.push(`${g.roundEnergies[last - 1].toPrecision(3)}/${g.iterations - it}`); it = g.iterations; }
    console.log(p.split('/').pop(), net.nNodes, w, `${Date.now() - t0} ms, ${g.iterations} iterations, E ${g.energy.toFixed(4)}`, log.join(' '), 'last', g.iterations - it);
  }
}
