// The blocked view's verdict line (3D page, Blocking card): the verdict badge, the stitch-count
// rule's disagreement and (2026-12-10) a plain note when the shown solve did not settle.
import type { FlatBlockSummary } from '@/core/sim';
import { ShapeBadge } from '@/ui';
import { VERDICT_WORD } from './explain';

/** Beside a blocked verdict whose shown solve did not converge (FlatBlockResult.convergence). */
export const UNSETTLED_NOTE = 'the solve did not settle; treat this verdict as uncertain';
const UNSETTLED_TITLE = 'The blocked solve stopped before the forces balanced, so the shape shown and the verdict drawn from it may change with a better solve.';

export function BlockVerdict({ flat }: { flat: Pick<FlatBlockSummary, 'verdict' | 'disagrees' | 'convergence'> }) {
  return (
    <p className="sim-verdict sim-verdict--big" data-verdict={flat.verdict} data-testid="sim-block-verdict">
      {flat.verdict === 'not judged'
        ? <em>{VERDICT_WORD['not judged']}</em>
        : <ShapeBadge shape={flat.verdict === 'blocks flat' ? 'flat' : flat.verdict === 'firm pinning' ? 'cup' : 'ruffle'} qualifier="tendency">{VERDICT_WORD[flat.verdict]}</ShapeBadge>}
      {flat.disagrees?.length ? <span className="small muted" data-testid="sim-block-disputed" title="The simulation and the stitch-count rule give different answers for this piece; a swatch would settle it."> — the stitch-count check disagrees</span> : null}
      {flat.convergence?.converged === false ? <span className="small sim-unsettled" data-testid="sim-block-unsettled" title={UNSETTLED_TITLE}> — {UNSETTLED_NOTE}</span> : null}
    </p>
  );
}
