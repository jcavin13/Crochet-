/** Stitches worked into one place (on a leaf's edge, or round a fan): the chains between two of them open them by up to this much more (radians)… */
const LEAF_V_OPEN = 0.3;
/** …and they fan no wider than this (radians). */
const LEAF_FAN_MAX = 2.6;
/** The turn of each of the stitches `mem` (ids in working order) worked into one place, about their middle. */
export function fanAngles(mem: number[], step = 0.45): number[] {
  const off = [0];
  for (let q = 1; q < mem.length; q++) off.push(off[q - 1] + step + Math.min(LEAF_V_OPEN, (LEAF_V_OPEN / 3) * (mem[q] - mem[q - 1] - 1)));
  const all = off[off.length - 1], shut = Math.min(1, LEAF_FAN_MAX / Math.max(1e-9, all));
  return off.map((o) => (o - all / 2) * shut);
}
