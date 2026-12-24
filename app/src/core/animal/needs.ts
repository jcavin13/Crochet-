/** What is needed beside the yarn: eyes, stuffing, hook, needle. */
import type { Def } from './maker';
import { ROLE_KEY } from './looks';
import type { AnimalPlan } from './types';

/**
 * Grams of toy stuffing in a cubic centimetre of a firmly filled part. ASSUMED: polyester fibre pressed in by hand comes to about
 * 0.03 to 0.05; not measured here. A part that is stuffed lightly takes about half.
 */
const FIRM_G = 0.04, LIGHT_SHARE = 0.5;

export interface Needs {
  hookMm: number;
  eyes: { mm: number; count: number; stitched: boolean } | null;
  /** black (or other) thread for eyes, nose and mouth */
  thread: string | null;
  /** grams, rounded to 5 */
  stuffingG: number;
}

const volume = (d: Def): number => { let v = 0, a = 0, z = 0; for (const q of d.out) { v += ((Math.PI / 3) * (q.z - z) * (a * a + a * q.r + q.r * q.r)); a = q.r; z = q.z; } return Math.abs(v) / 1000; };

export function needsOf(p: AnimalPlan): Needs {
  const count = new Map<string, number>();
  for (const m of p.makes) count.set(m.def, (count.get(m.def) ?? 0) + 1);
  let g = 0;
  for (const d of p.defs) {
    const words = d.before.join(' ');
    if (d.flat || /leave it empty/i.test(words)) continue;
    g += volume(d as Def) * FIRM_G * (/lightly\./.test(words) && !/firmly/.test(words) ? LIGHT_SHARE : 1) * (count.get(d.name) ?? 0);
  }
  const eyes = p.sewing.flatMap((s) => { const m = /^eyes? on [^:]+: ([\d.]+) mm/.exec(s.text); return m ? [{ mm: Number(m[1]), n: s.text.startsWith('eyes ') ? 2 : 1 }] : []; });
  const drawn = p.sewing.some((s) => new RegExp(`\\bin ${ROLE_KEY.thread}\\b`).test(s.text));
  return {
    hookMm: p.design.hookMm ?? p.params.hook_mm,
    eyes: eyes.length ? { mm: eyes[0].mm, count: eyes.reduce((s, e) => s + e.n, 0), stitched: p.design.eyes === 'stitched' } : null,
    thread: drawn ? p.design.colours.thread.name : null,
    stuffingG: Math.max(5, 5 * Math.round(g / 5)),
  };
}
