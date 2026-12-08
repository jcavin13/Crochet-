import { readFileSync, appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
import { blockFlat, chainBars, barStrain, loopRounds } from './blockflat';

const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const OUT = '/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/sim/probe2.txt';
const names = (process.env.PROBE ?? '').split(',').filter(Boolean);
it('probe2', () => {
  for (const n of names) {
    const pat = compilePattern(readFileSync(CORPUS + n, 'utf8')).pattern!;
    const net = buildNetwork(pat, paramsFor(pat));
    const g = net.graph;
    const dump = (tag: string, b: ReturnType<typeof blockFlat>) => {
      const inc = new Uint8Array(net.nParticles);
      for (let p = 0; p < net.nParticles; p++) inc[p] = Number.isNaN(b.positions[3 * p]) ? 0 : 1;
      const Y = new Float64Array(2 * net.nParticles);
      for (let p = 0; p < net.nParticles; p++) { Y[2 * p] = b.positions[3 * p]; Y[2 * p + 1] = b.positions[3 * p + 1]; }
      const bars = chainBars(net, inc);
      const lr = loopRounds(net);
      appendFileSync(OUT, `== ${n} ${tag} verdict=${b.verdict} s=${b.s} shownS=${b.shownS} nat=${b.natural} needed=${b.needed.toFixed(3)} nr=${b.neededRound} comp=${b.compression.toFixed(3)}@${b.compressionRound} st=${b.stretch.toFixed(3)}@${b.stretchRound}\n  msg=${b.message}\n`);
      for (const r of b.rounds) appendFileSync(OUT, `  round ${r.round} ${g.rounds[r.round]?.label} course=${r.course?.toFixed(3)} bars=${(r as any).bars?.toFixed?.(3)} loopRound=${lr.has(r.round)}\n`);
      for (const [r, list] of bars) {
        const rows = list.map(({ a, b: bb, rest }) => {
          const [x, w] = barStrain(net, Y, a, bb, rest);
          const ch = bb - a - 1;
          const chord = Math.hypot(Y[2 * bb] - Y[2 * a], Y[2 * bb + 1] - Y[2 * a + 1]);
          return `${g.nodes[a].type}${a}-${ch}ch-${g.nodes[bb].type}${bb} rest=${rest.toFixed(2)} wa=${net.width[a].toFixed(2)} wb=${net.width[bb].toFixed(2)} chord=${chord.toFixed(2)} x=${x.toFixed(2)} w=${w.toFixed(2)}`;
        });
        appendFileSync(OUT, `  bars round ${r} (${g.rounds[r].label}): ${list.length}\n    ` + rows.slice(0, 12).join('\n    ') + '\n');
      }
    };
    const b = blockFlat(net);
    dump('shown', b);
    const cfg = { ...simConfig, blocking: { ...(simConfig as any).blocking, s_max: b.natural } };
    dump('at-natural', blockFlat(net, { config: cfg as any }));
  }
}, 1800000);
