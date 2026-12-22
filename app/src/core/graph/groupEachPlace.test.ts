/**
 * A group worked in several places at once (`(…) in each of next 3 sps`) makes the same stitches as
 * the group written once per place (`(…) in next sp x3`): a counting chain or `same st` inside it
 * belongs to the place being worked, not to the last of them (decision 99).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';

const nodesOf = (text: string) => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return { nodes: r.pattern!.graph.nodes, spaces: r.pattern!.graph.spaces };
};
const loops = 'Rnd 1: mr, 6 sc in ring, join.\nRnd 2: ch 1, *sc in next st, ch 3* x6, join.\n';
const dcs = 'Rnd 1: mr, 6 sc in ring, join.\nRnd 2: ch 1, 2 sc in each st around, join.\n';

describe('a group in each of several places', () => {
  it.each([
    ['a chain counting as a stitch', loops, '(sl st, ch 3 (counts as dc), 2 dc) in', 'ch-3 sp', 6],
    ['a chain counting as a stitch and a space', loops, '(sl st, ch 3 (counts as dc, sp), 3 dc) in', 'ch-3 sp', 6],
    ['a chain counting as a leg', loops, '(sl st, ch 3 (counts as leg), dc2tog, ch 3) in', 'ch-3 sp', 6],
    ['same st', dcs, '(sc, ch 2, dc in same st) in', 'st', 12],
  ])('%s', (_name, base, group, unit, n) => {
    const each = nodesOf(`${base}Rnd 3: ${group} each of next ${n} ${unit}s.`);
    const once = nodesOf(`${base}Rnd 3: ${group} next ${unit} x${n}.`);
    expect(each).toEqual(once);
  });

  it('every stitch of a corner-to-corner tile stands in the tile\'s own space', () => {
    const { nodes } = nodesOf(readFileSync(new URL('../../../../data/pixel/rect-c2c-nested-square.cro', import.meta.url), 'utf8'));
    let checked = 0;
    for (const n of nodes) {
      const base = n.into[0];
      if (n.countsAs !== 'dc' || !base || !('space' in base)) continue;
      const next = nodes[n.id + 1];
      expect(next.into[0], `the dc after chain ${n.id}`).toEqual(base);
      checked++;
    }
    expect(checked).toBeGreaterThan(60);
  });
});
