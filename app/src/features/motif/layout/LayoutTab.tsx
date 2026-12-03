/**
 * CONTRACT STUB — the layout planner tab of the motif designer: arrange saved / current motifs
 * into a project (tiling, colourways, counts, yarn, joining). Replaced by the real
 * implementation; the page shell embeds it only through these props.
 */
import type { MotifDesign } from '@/core/motif/types';

export interface LayoutTabProps {
  /** The motif currently open in the Design tab, if any (offered first in the motif picker). */
  current?: MotifDesign;
  /** Ask the shell to open a motif in the Design tab. */
  onEditMotif?: (design: MotifDesign) => void;
}

export function LayoutTab(_props: LayoutTabProps) {
  return <div>Layout planner pending.</div>;
}
export default LayoutTab;
