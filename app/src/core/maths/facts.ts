/** The numbers of a piece in words: what was counted from its stitches, and what was measured on its shape. */
import type { MathDesign } from './types';
import type { Numbers } from './shape';

export interface Fact { label: string; value: string; note?: string; /** counted from the stitch graph alone, or measured on the shape */ by: 'stitches' | 'shape' }
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'], num = (n: number) => NUM[n] ?? String(n), cap = (s: string) => s[0].toUpperCase() + s.slice(1), signed = (n: number) => (n < 0 ? `−${-n}` : String(n));

export function factsOf(d: MathDesign, n: Numbers): Fact[] {
  const t = n.topology, out: Fact[] = [], add = (label: string, value: string, by: Fact['by'], note?: string) => { out.push({ label, value, by, ...(note ? { note } : {}) }); };
  if (d.piece === 'reef') return [];
  const klein = d.piece === 'klein' || d.piece === 'kleinhat', bands = d.piece === 'third' || d.piece === 'chain';
  if (d.piece === 'third') add('Sides', 'the short band one, the long band two', 'stitches'); else if (d.piece === 'chain') add('Sides', 'one for every band', 'stitches'); else if (t.pieces === 1) add('Sides', t.twoSided ? 'two' : 'one', 'stitches');
  if (klein) add('Edges', 'one: the slit', 'stitches', 'Without the slit there would be none.');
  else if (d.piece === 'third') add('Edges', 'the short band one, the long band two', 'stitches'); else if (d.piece === 'chain') add('Edges', 'one for every band', 'stitches'); else add('Edges', num(t.edges), 'stitches', t.edges === 0 ? 'It closes all round.' : undefined);
  if (t.pieces === 1 && t.edges === 0) add('Holes', num(t.genus), 'stitches');
  if (d.piece === 'seifert') add('Holes', 'one, once a disc closes the edge', 'stitches');
  if (!bands && t.pieces === 1) add('Corners − edges + faces', signed(t.euler + (klein ? 1 : 0)), 'stitches', klein ? 'With the slit sewn shut; as it is, −1.' : `${t.corners.toLocaleString('en')} stitches and chains as corners. Euler’s number: it does not depend on how the piece is worked.`);
  if (n.linkOf === 'edges' && n.links.length === 1) { const k = Math.abs(n.links[0].times); add('The two edges', `go through each other ${k === 1 ? 'once' : k === 2 ? 'twice' : `${k} times`}`, 'shape'); }
  if (n.linkOf === 'edges' && n.links.length > 1) add('The edges', 'none goes through another', 'shape');
  if (n.linkOf === 'bands') add('Links', d.piece === 'chain' ? 'each band goes once through the next' : 'the long band goes once through the short one', 'shape');
  if (n.linkOf === 'rings') {
    if (n.links.length === 1) { const k = Math.abs(n.links[0].times); add('Linking number', signed(k), 'shape', k === 1 ? 'One ring goes once through the other.' : 'Each ring goes twice through the other.'); }
    else { add('Linking numbers', n.links.map((l) => signed(l.times)).join(', '), 'shape', 'One for every pair: no two rings are linked.'); if (n.knot) add('Determinant of all three', String(n.knot.determinant), 'shape', 'Three rings that lie loose have 0. So these hold each other.'); }
  }
  if (n.knot && d.piece !== 'borromean' && n.linkOf !== 'edges' && n.linkOf !== 'bands') {
    const line = n.knot.of === 'edge' ? 'Knot of the edge' : 'Jones polynomial', J = n.knot.jones;
    if (n.knot.of === 'edge') add(line, J === '1' ? 'none: a plain ring' : n.knot.determinant === 3 ? 'the trefoil' : 'a knot', 'shape', J === '1' ? undefined : `Its Jones polynomial is ${J}, that of the right-handed trefoil.`);
    else if (J) add(line, J, 'shape', d.piece === 'unknot' ? '1, as for a plain ring: no knot.' : d.piece === 'trefoil' ? 'The left-handed one has t⁻¹ for t: not the same, so the two are different knots.' : d.piece === 'trefoilleft' ? 'The right-handed one has t for t⁻¹: not the same, so the two are different knots.' : d.piece === 'eight' ? 'It reads the same with t⁻¹ for t, as it must for a knot that is its own mirror image.' : undefined);
  }
  if (n.curvature) {
    const r = Math.sqrt(-1 / Math.min(-1e-9, n.curvature.measured)); add('Radius of curvature', `${n.curvature.radius.toFixed(0)} mm`, 'stitches', `From the rule and the height of a stitch.${d.piece === 'hyperbolic' ? ` Measured on the shape above: ${r.toFixed(0)} mm.` : ''} No triangle on it, however large, holds more than π times that squared, ${((Math.PI * n.curvature.radius ** 2) / 100).toFixed(0)} cm².`);
  }
  return out;
}
