// The chart slider's label (issue A4): the step named by what it is. A piece all in rounds or all
// in rows keeps its own label ("Rnd 4 of 6", "Row 3 of 12"); a blanket's body rows and its border
// rounds are counted apart ("Row 4 of 250", then "Border round 1 of 4"), not as "Rnd 4 of 254".
import type { Round } from '@/core/graph';

export function chartStepLabel(rounds: Pick<Round, 'kind' | 'label'>[], v: number): string {
  const R = rounds[v];
  if (!R) return '';
  const rowCount = rounds.filter((r) => r.kind === 'row').length;
  const roundCount = rounds.filter((r) => r.kind === 'round').length;
  if (!rowCount || !roundCount) return `${R.label} of ${rounds.length}`;
  const k = rounds.slice(0, v + 1).filter((r) => r.kind === R.kind).length;
  if (R.kind === 'row') return `Row ${k} of ${rowCount}`;
  if (R.kind === 'round') {
    const firstRow = rounds.findIndex((r) => r.kind === 'row');
    return `${v > firstRow ? 'Border round' : 'Round'} ${k} of ${roundCount}`;
  }
  return R.label;
}
