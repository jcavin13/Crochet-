// The blocked view's verdict line (3D page, Blocking card): the verdict badge, the stitch-count
// rule's disagreement and (2026-12-10) a plain note when the shown solve did not settle.
import type { FlatBlockSummary } from '@/core/sim';
import { ShapeBadge } from '@/ui';
import { blockedMessage, CANT_JUDGE, pinnedOut, pinsSentence, VERDICT_WORD, verdictReliability, type PieceKind } from './explain';

/** (N54) Under the verdict of a strip that closes into a frame: the seam is the picture's, not the pattern's. */
export const SEWN_NOTE = 'Shown with the ends sewn together. The seam is not part of the pattern’s stitches.';

/** Beside a blocked verdict whose shown solve did not converge (FlatBlockResult.convergence). */
export const UNSETTLED_NOTE = 'the solve did not settle; treat this verdict as uncertain';
const UNSETTLED_TITLE = 'The blocked solve stopped before the forces balanced, so the shape shown and the verdict drawn from it may change with a better solve.';

type VerdictInput = Pick<FlatBlockSummary, 'verdict' | 'disagrees' | 'convergence'> & Partial<Pick<FlatBlockSummary, 's' | 'shownS' | 'natural' | 'naturalBound' | 'notJudged' | 'rounds' | 'byLength'>>;

/** (A2, 2026-12-10) The reliability rule needs the pin-out sizes and the rounds judged; without them, none. */
export function reliabilityOf(flat: VerdictInput) {
  const { s, shownS, natural, naturalBound, rounds } = flat;
  if (s === undefined || shownS === undefined || natural === undefined || naturalBound === undefined || !rounds) return null;
  return verdictReliability({ verdict: flat.verdict, s, shownS, natural, naturalBound, rounds, notJudged: flat.notJudged ?? [], byLength: flat.byLength });
}

export function BlockVerdict({ flat }: { flat: VerdictInput }) {
  // (A2) a verdict the solver's own readings do not support is shown as "can't judge this piece";
  // the note under it says why (the page renders it from the same rule)
  const unreliable = reliabilityOf(flat);
  return (
    <p className="sim-verdict sim-verdict--big" data-verdict={flat.verdict} data-unreliable={unreliable?.why} data-testid="sim-block-verdict">
      {unreliable
        ? <em>{CANT_JUDGE}</em>
        : flat.verdict === 'not judged'
        ? <em>{VERDICT_WORD['not judged']}</em>
        : <ShapeBadge shape={flat.verdict === 'blocks flat' ? 'flat' : flat.verdict === 'firm pinning' ? 'cup' : 'ruffle'} qualifier="tendency">{VERDICT_WORD[flat.verdict]}</ShapeBadge>}
      {!unreliable && flat.disagrees?.length ? <span className="small muted" data-testid="sim-block-disputed" title="The simulation and the stitch-count check give different answers for this piece; a swatch would settle it."> — the stitch-count check disagrees</span> : null}
      {flat.convergence?.converged === false ? <span className="small sim-unsettled" data-testid="sim-block-unsettled" title={UNSETTLED_TITLE}> — {UNSETTLED_NOTE}</span> : null}
    </p>
  );
}

/**
 * The lines under the verdict: why it cannot be judged (if so), the solver's message, the pins and the
 * stretch it needs. The stretch is a verdict too, so it is not given when nothing could be judged.
 */
export function BlockExplain({ flat, kind }: { flat: FlatBlockSummary; kind: PieceKind }) {
  const unreliable = verdictReliability(flat);
  const message = blockedMessage(flat);
  const need = Math.round(flat.needed * 100);
  return (
    <>
      {unreliable && <p className="sim-explain sim-unreliable" role="note" data-testid="sim-block-unreliable">{unreliable.note}</p>}
      {message && <p className="sim-explain">{message}</p>}
      {flat.sewnEnds && <p className="sim-explain" role="note" data-testid="sim-block-sewn">{SEWN_NOTE}</p>}
      <p className="small muted">
        {pinsSentence(flat, kind)}
        {!unreliable && flat.verdict !== 'not judged' && <>
          {' '}{need === 0 ? 'Needs no stretch to block' : `Needs ${need} % stretch to block`}
          {flat.s !== null ? ` (${pinnedOut(flat.s, flat.natural, flat.naturalBound)})` : ''}.
        </>}
      </p>
    </>
  );
}
