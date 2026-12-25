/** Which stitch belongs to which letter, so that a letter can be shown on the snowflake. */
import type { Graph } from '../graph';
import type { ArmTwig } from '../generate/snowflake';
import { armGroups } from '../generate/snowflake/build';
import { twigOf } from './letters';
import type { Letter } from './read';

/** What is no letter: the heart, the tips, and the rest (bare stretches and the bridges between the arms). */
export const HEART = -1, TIP = -2, REST = -3;

/** Stitches of a pair of branches: its chains, and the slip stitches back along them. */
const stitchesOf = (t: ArmTwig) => 2 * (t.form === 'loop' ? t.size + 1 : t.form === 'twig' ? 2 * t.size + 1 : 2 * t.size + 3);

/** For every stitch: the letter it makes (counted through the name from 0), or HEART, TIP, REST. */
export function partsOf(g: Graph, arms: readonly (readonly Letter[])[]): Int16Array {
  const last = g.rounds.length - 1, out = new Int16Array(g.nodes.length).fill(REST);
  g.nodes.forEach((n, i) => { if (n.round < last) out[i] = HEART; });
  armGroups(g, last).filter((a) => a.last - a.first > 1).forEach((a, k) => {
    const l = arms[k % arms.length], from = k % arms.length ? arms[0].length : 0;
    let i = a.last - 1;
    // from the foot of the arm outwards, against the way it is worked
    l.forEach((x, j) => { const t = twigOf(x); i -= t.gap; for (let m = stitchesOf(t); m > 0; m--) out[i--] = from + j; });
    i -= 3;
    while (i > a.first) { const n = g.nodes[i]; if (n.type !== 'ch' || isTip(g, i)) out[i] = TIP; i--; }
  });
  return out;
}
/** The chains of the tip's own loop: nothing is worked into them on the way back. */
const isTip = (g: Graph, c: number) => { for (let i = c + 1; i < g.nodes.length && g.nodes[i].type === 'ch'; i++) if (into(g, i)) return false; return !into(g, c); };
const into = (g: Graph, c: number) => { for (let i = c + 1; i < Math.min(g.nodes.length, c + 400) && g.nodes[i].round === g.nodes[c].round; i++) if (g.nodes[i].into.some((a) => 'node' in a && a.node === c)) return true; return false; };
