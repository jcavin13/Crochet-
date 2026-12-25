/** What one tap counts: the choice under the counter, in the words of the piece in hand. */
import type { Granularity } from '@/core/counter';
import type { Graph } from '@/core/graph';

/**
 * Is round `r` a row? The round itself says so, so that in a project each piece has its own word, and a blanket worked in rows says "round"
 * once its border is reached. A foundation chain goes by what is worked on it.
 */
export function isRow(graph: Pick<Graph, 'rounds'>, r: number): boolean {
  const R = graph.rounds;
  let k = Math.max(0, Math.min(R.length - 1, r));
  while (R[k]?.kind === 'foundation' && k + 1 < R.length && R[k + 1].piece === R[r]?.piece) k++;
  return R[k]?.kind === 'row';
}
/** (what is stored stays 'round' either way) */
export const countBy = (rows: boolean): { value: Granularity; label: string; title: string }[] => [
  { value: 'stitch', label: 'Stitch', title: 'One tap per stitch' },
  { value: 'group', label: 'Group', title: 'One tap per step of the pattern (ch 3, 3 dc in next sp, a shell…); long runs count down' },
  rows ? { value: 'round', label: 'Row', title: 'One tap per row' } : { value: 'round', label: 'Round', title: 'One tap per round' },
];

/** What the list of the whole pattern is called: it shows every round there is, so a blanket in rows with a border has both. */
export function jumpTo(graph: Pick<Graph, 'rounds'>): string {
  const rows = graph.rounds.map((_, r) => isRow(graph, r));
  return `Jump to ${rows.every(Boolean) && rows.length ? 'row' : rows.some(Boolean) ? 'row or round' : 'round'}`;
}
