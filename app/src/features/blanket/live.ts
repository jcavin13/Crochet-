// What a change of colour does to the picture, at once: the stitches are there, so the rows and rounds of the blanket that is shown take
// the colours asked for while the pattern is still being written. Anything else that changes waits for the design.
import { C2C_ID, planStripes, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { c2cTileColors } from '@/core/blanket/c2c';
import { stableStringify } from '@/app/frozen/key';

/** What the stitches of a blanket depend on. */
const stitchesOf = ({ palette: _p, stripes: _s, c2c: _c, spm: _m, terms: _t, ...rest }: BlanketSpec) => stableStringify(rest);
export const sameStitches = (a: BlanketSpec, b: BlanketSpec) => stitchesOf(a) === stitchesOf(b);

/** The design and settings to draw: `made` is what the design was made from, `now` what is asked for. */
export function livePicture(design: BlanketDesign, made: BlanketSpec, now: BlanketSpec): { design: BlanketDesign; spec: BlanketSpec } {
  // (a colour that has been taken away stays on what is still worked in it)
  const palette = [...now.palette, ...made.palette.filter((c) => !now.palette.some((n) => n.key === c.key))], spec = { ...made, palette };
  if (!sameStitches(made, now) || stableStringify([made.stripes, made.c2c, made.palette.map((c) => c.key)]) === stableStringify([now.stripes, now.c2c, now.palette.map((c) => c.key)])) return { design, spec };
  const keys = now.palette.map((c) => c.key), of = (n: number) => planStripes(now.stripes, n, keys);
  if (now.construction === 'rect' && now.body.pattern === C2C_ID && design.c2c) {
    const { W, H } = design.c2c;
    return { design: { ...design, c2c: { ...design.c2c, tiles: c2cTileColors(W, H, now.c2c?.colorBy ?? 'diagonal', of) } }, spec };
  }
  if (now.construction === 'motif') return { design, spec };
  const word = now.construction === 'rect' ? 'Row' : 'Rnd', mine = (l: BlanketDesign['lines'][number]) => l.label === word && l.section !== 'border';
  const colours = of(design.lines.filter(mine).length); let k = 0;
  return { design: { ...design, lines: design.lines.map((l) => (mine(l) ? { ...l, color: colours[k++] } : l)) }, spec };
}
