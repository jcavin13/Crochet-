import { readFileSync, appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Pattern } from '../graph';
import { buildNetwork } from './network';
import { blockFlat } from './blockflat';

const SPEC = new URL('../../../../spec/fixtures/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const names = (process.env.PROBE ?? 'hyperbolic_plane').split(',');
it('probe', () => {
  for (const n of names) {
    const pat: Pattern = n.endsWith('.cro') ? compilePattern(readFileSync(CORPUS + n, 'utf8')).pattern : JSON.parse(readFileSync(`${SPEC}${n}.graph.json`, 'utf8'));
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    const o = { n, v: b.verdict, msg: b.message, s: b.s, shownS: b.shownS, nat: b.natural, natB: b.naturalBound, needed: b.needed, nr: b.neededRound,
      st: [b.stretch, b.stretchRound], comp: [b.compression, b.compressionRound], wave: [b.wave, b.waveRound], natWave: [b.naturalWave, b.naturalWaveRound],
      rounds: b.rounds.map((r) => [r.round, r.course?.toFixed?.(3) ?? r.course, (r as any).bars?.toFixed?.(3) ?? (r as any).bars]) };
    appendFileSync('/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/sim/probe.txt', JSON.stringify(o) + '\n');
  }
}, 900000);
