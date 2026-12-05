/**
 * notation.md 3.14: reverse single crochet (crab stitch) and corner-to-corner tiles (a counting
 * turning chain that is also a chain space). The examples live in spec/fixtures/extra/blanket2/
 * (original designs, CC0); their graph files are pinned here (UPDATE_BLANKET2=1 rewrites them).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import { compile, describeNode, roundSummary, stableJson, stripSrc, validateGraph } from '../graph/index';
import type { Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const dir = resolve(__dirname, '../../../../spec/fixtures/extra/blanket2');
const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();
const schema = JSON.parse(readFileSync(resolve(__dirname, '../../../../spec/pattern.schema.json'), 'utf8'));
const validateSchema = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  expect(validateGraph(r.pattern!.graph), text).toEqual([]);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const nodesOf = (p: Pattern, label: string) => {
  const R = p.graph.rounds.find((r) => r.label === label)!;
  return p.graph.nodes.slice(R.first, R.last + 1);
};
const roundOf = (p: Pattern, label: string) => p.graph.rounds.find((r) => r.label === label)!;
const graphOf = (text: string) => stripSrc(ok(text)).graph;

describe('notation 3.14 examples (spec/fixtures/extra/blanket2)', () => {
  it('has the examples', () => expect(files).toEqual(['c2c_square_5.cro', 'crab_edged_square.cro']));

  it.each(files)('%s compiles cleanly, validates and round-trips through the printer', (f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const p = ok(text);
    expect(validateSchema(JSON.parse(stableJson(p))), JSON.stringify(validateSchema.errors)).toBe(true);
    const g = stripSrc(p).graph;
    const ast = parse(text).ast;
    for (const terms of ['US', 'UK'] as const) {
      const out = print(ast, { terms });
      const again = parse(out);
      expect(again.diagnostics, out).toEqual([]);
      const c = compile(again.ast);
      expect(c.diagnostics.filter((d) => d.severity !== 'info'), out).toEqual([]);
      expect(stripSrc(c.pattern!).graph).toEqual(g);
      expect(print(again.ast, { terms })).toBe(out);
    }
    const out = join(dir, f.replace(/\.cro$/, '.graph.json'));
    if (process.env.UPDATE_BLANKET2) writeFileSync(out, stableJson(p));
    expect(readFileSync(out, 'utf8')).toBe(stableJson(p));
  });

  it('crab_edged_square: the crab round walks Rnd 1 backwards from its last stitch, joined to its first rsc', () => {
    const p = ok(readFileSync(join(dir, 'crab_edged_square.cro'), 'utf8'));
    const R = roundOf(p, 'Rnd 2');
    expect(R.reversed).toBe(true);
    expect(R.turned).toBe(false);
    expect(R.joined).toBe(true);
    const r1 = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'sc');
    const r2 = nodesOf(p, 'Rnd 2');
    const rsc = r2.filter((n) => n.type === 'rsc');
    expect(rsc.length).toBe(56);
    expect(rsc[0].into).toEqual([{ node: r1[r1.length - 1].id }]);
    expect(r2[r2.length - 1]).toMatchObject({ type: 'slst', into: [{ node: rsc[0].id }] });
    // every sc of Rnd 1 is worked, in reverse order (3 rsc in each corner sc)
    const order = rsc.map((n) => (n.into[0] as { node: number }).node).filter((id, k, a) => a.indexOf(id) === k);
    expect(order).toEqual(r1.map((n) => n.id).reverse());
    expect(roundSummary(p.graph, R.index).reversed).toBe(true);
    expect(describeNode(p.graph, rsc[0].id)).toBe('rsc in sc');
  });

  it('c2c_square_5: 25 tiles on a 5-tile diagonal; every tile has a ch-3 sp worked by the next row', () => {
    const p = ok(readFileSync(join(dir, 'c2c_square_5.cro'), 'utf8'));
    const tiles = p.graph.rounds.map((R) => p.graph.spaces.filter((s) => s.round === R.index && s.chains.length === 3).length);
    expect(tiles).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(p.graph.rounds.map((R) => R.stitchCount)).toEqual([4, 8, 12, 16, 20, 16, 12, 8, 4]);
    // every tile space is a counting turning chain
    for (const s of p.graph.spaces) {
      const ch = s.chains.map((id) => p.graph.nodes[id]);
      expect(ch.every((n) => n.type === 'ch' && n.role === 'tch')).toBe(true);
      expect(ch[2].countsAs).toBe('dc');
    }
    // each space of Rows 1-8 is worked into by exactly one tile of the next row except the last
    // tile of a decrease row's input (left unworked)
    const worked = new Set(p.graph.nodes.flatMap((n) => n.into.filter((a) => 'space' in a).map((a) => (a as { space: number }).space)));
    const unworked = p.graph.spaces.filter((s) => !worked.has(s.id)).map((s) => p.graph.rounds[s.round].label);
    expect(unworked).toEqual(['Row 5', 'Row 6', 'Row 7', 'Row 8', 'Row 9']);
    const sp = p.graph.spaces[2];
    expect(describeNode(p.graph, sp.chains[2])).toBe('ch 3 (counts as dc, ch-3 sp)');
    expect(describeNode(p.graph, sp.chains[0])).toBe('ch (turning ch, 1 of 3, ch-3 sp)');
    expect(describeNode(p.graph, p.graph.spaces[0].chains[2])).toBe('ch 3 (counts as dc, ch-3 sp)');
  });
});

describe('reverse sc (crab stitch)', () => {
  const base = 'Rnd 1: mr, 8 sc in ring, join. (8)\n';
  const g0 = graphOf(`${base}Rnd 2: ch 1, rsc in each st around, join. (8)`);

  it('all spellings make the same graph (US and UK)', () => {
    for (const w of ['reverse sc', 'crab st', 'crab stitch']) expect(graphOf(`${base}Rnd 2: ch 1, ${w} in each st around, join. (8)`)).toEqual(g0);
    const uk = 'terms: UK\nRnd 1: mr, 8 dc in ring, join. (8)\n';
    for (const w of ['rdc', 'reverse dc', 'crab st', 'crab stitch']) expect(graphOf(`${uk}Rnd 2: ch 1, ${w} in each st around, join. (8 ${w === 'rdc' ? 'rdc' : 'sts'})`)).toEqual(g0);
    // `do not turn` / `don't turn` / `without turning` change nothing in a round
    for (const nt of ['do not turn', "don't turn", 'without turning']) expect(graphOf(`${base}Rnd 2: ch 1, ${nt}, rsc in each st around, join. (8 rsc)`)).toEqual(g0);
  });

  it('the round is reversed, not turned: first target the last stitch, join into the first rsc', () => {
    const p = ok(`${base}Rnd 2: ch 1, rsc in each st around, join. (8)`);
    const R = roundOf(p, 'Rnd 2');
    expect(R).toMatchObject({ turned: false, reversed: true, joined: true, stitchCount: 8 });
    const sc = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'sc').map((n) => n.id);
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2[0]).toMatchObject({ type: 'ch', role: 'tch' });
    expect(r2.slice(1, 9).map((n) => n.into)).toEqual(sc.slice().reverse().map((id) => [{ node: id }]));
    expect(r2[9]).toMatchObject({ type: 'slst', into: [{ node: r2[1].id }] });
    // the key is written only when true
    expect('reversed' in roundOf(p, 'Rnd 1')).toBe(false);
  });

  it('a row of rsc after rows is not turned (row parity unchanged), and walks the row below backwards', () => {
    const p = ok('Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRow 2: ch 1, sc in each st across. (5)\nRow 3: ch 1, rsc in each st across. (5)');
    const R3 = roundOf(p, 'Row 3');
    expect(R3).toMatchObject({ turned: false, reversed: true });
    const r2 = nodesOf(p, 'Row 2').filter((n) => n.type === 'sc').map((n) => n.id);
    expect(nodesOf(p, 'Row 3').filter((n) => n.type === 'rsc').map((n) => n.into)).toEqual(r2.slice().reverse().map((id) => [{ node: id }]));
    // a trailing "do not turn" before it is fine
    ok('Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRow 2: ch 1, sc in each st across, do not turn. (5)\nRow 3: ch 1, rsc in each st across. (5)');
  });

  it('a border round of rsc after rows: corners, walked like a turned perimeter round but not turned', () => {
    const rows = 'Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRows 2-5: ch 1, sc in each st across. (5)\n';
    const p = ok(`${rows}Rnd 1: ch 1, 2 rsc in corner, rsc in each st across to corner, 2 rsc in corner, rsc in each row end across to corner, 2 rsc in corner, rsc in each ch across to corner, 2 rsc in corner, rsc in each row end across, join. (24)`);
    expect(roundOf(p, 'Rnd 1')).toMatchObject({ turned: false, reversed: true });
    const q = ok(`${rows}Rnd 1: ch 1, 2 sc in corner, sc in each st across to corner, 2 sc in corner, sc in each row end across to corner, 2 sc in corner, sc in each ch across to corner, 2 sc in corner, sc in each row end across, join. (24)`);
    // the same targets as the (turned) sc border round
    expect(nodesOf(p, 'Rnd 1').map((n) => n.into)).toEqual(nodesOf(q, 'Rnd 1').map((n) => n.into));
    expect(roundOf(q, 'Rnd 1').turned).toBe(true);
  });

  it('a later border round of rsc: corners as usual (2 rsc in corner)', () => {
    const p = ok('Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRows 2-5: ch 1, sc in each st across. (5)\n' +
      'Rnd 1: ch 1, 3 sc in corner, sc in each st across to corner, 3 sc in corner, sc in each row end across to corner, 3 sc in corner, sc in each ch across to corner, 3 sc in corner, sc in each row end across, join. (28)\n' +
      'Rnd 2: ch 1, *rsc in each st across to corner, 2 rsc in corner* x4, rsc in each st across, join. (32)');
    expect(roundOf(p, 'Rnd 2')).toMatchObject({ turned: false, reversed: true, stitchCount: 32 });
  });

  it('prints US and UK, with the spelling kept for crab st / reverse sc', () => {
    const ast = parse(`${base}Rnd 2: ch 1, do not turn, crab st in next st, reverse sc in next st, rsc in each st around, join. (8)`).ast;
    expect(print(ast)).toContain('Rnd 2: ch 1, do not turn, crab st in next st, reverse sc in next st, rsc in each st around, join. (8)');
    expect(print(ast, { terms: 'UK' })).toContain('Rnd 2: ch 1, do not turn, crab st in next st, reverse dc in next st, rdc in each st around, join. (8)');
  });

  it('errors: mixing with forward stitches, turning, working onto it, do not turn on a turned round', () => {
    const mix = errs(`${base}Rnd 2: ch 1, sc in next st, rsc in each st around, join.`);
    expect(mix.map((d) => d.code)).toEqual(['E_SYNTAX']);
    expect(mix[0].message).toMatch(/"sc" in a round of reverse sc .* cannot be mixed/);
    expect(errs(`${base}Rnd 2: turn, ch 1, rsc in each st around, join.`)[0].message).toMatch(/"turn" in a round of reverse sc/);
    expect(errs(`${base}Rnd 2: sc in each st around, join, turn.\nRnd 3: ch 1, rsc in each st around, join.`)[0].message).toMatch(/Rnd 2 ends with "turn"/);
    expect(errs(`${base}Rnd 2: ch 1, rsc in each st around, join.\nRnd 3: ch 1, sc in each st around, join.`)[0].message).toMatch(/crab stitch is a finishing edge/);
    const rows = 'Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\n';
    // rows may be worked without turning (NOTATION_FEEDBACK M7, notation.md 3.14): not an error,
    // the row is unturned (earlier.test.ts "M7" checks where it starts)
    expect(ok(`${rows}Row 2: ch 1, do not turn, sc in each st across.`).graph.rounds[2].turned).toBe(false);
    expect(ok(`${rows}Row 2: ch 1, sc in each st across, do not turn.\nRow 3: ch 1, sc in each st across.`).graph.rounds[3].turned).toBe(false);
    // a trailing "do not turn" before a round that is turned is still an error
    expect(errs(`${base}Rnd 2: sc in each st around, join, do not turn.\nRnd 3: turn, ch 1, sc in each st around, join.`)[0].message).toMatch(/Rnd 2 ends with "do not turn", but Rnd 3 is turned/);
    expect(errs(`${rows}Rnd 1: do not turn, ch 1, sc in each st around, join.`)[0].message).toMatch(/this round is turned/);
    // "reverse dc" is not a US stitch, "rsc" not a UK one
    expect(errs(`${base}Rnd 2: ch 1, reverse dc in each st around, join.`)[0].code).toBe('E_UNKNOWN_STITCH');
    expect(errs(`terms: UK\nRnd 1: mr, 8 dc in ring, join.\nRnd 2: ch 1, rsc in each st around, join.`)[0].code).toBe('E_UNKNOWN_STITCH');
  });
});

describe('corner-to-corner: a counting turning chain that is also a chain space', () => {
  it('ch 3 (counts as dc, sp): tch chains, the top counts as dc, and the chains are a ch-3 sp', () => {
    const p = ok('Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch. (1 ch-3 sp)\nRow 2: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch, sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp. (2 ch-3 sps, 8 sts)');
    const sp = p.graph.spaces.filter((s) => s.round === 1);
    expect(sp.length).toBe(2);
    const tile = sp[1].chains.map((id) => p.graph.nodes[id]);
    expect(tile.map((n) => [n.role, n.countsAs])).toEqual([['tch', undefined], ['tch', undefined], ['tch', 'dc']]);
    expect(tile[2].into).toEqual([{ space: 0 }]);
    // the increase tile: the skipped chains stand on the chain the first dc is worked into
    const inc = sp[0].chains.map((id) => p.graph.nodes[id]);
    expect(inc[2].into).toEqual(p.graph.nodes[inc[2].id + 1].into);
  });

  it('variants of the note: "and sp", "+ ch-3 sp", "ch-3 space"', () => {
    const g = graphOf('Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch.\nRow 2: sl st in next 3 sts, sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp.');
    for (const v of ['and sp', '+ ch-3 sp', ', ch-3 space', ', ch 3 sp']) {
      const sep = v.startsWith(',') ? v : ` ${v}`;
      expect(graphOf(`Row 1: ch 6, dc in 4th ch from hook (skipped chs count as dc${sep}), dc in next 2 ch.\nRow 2: sl st in next 3 sts, sl st in next ch-3 sp, ch 3 (counts as dc${sep}), 3 dc in same sp.`)).toEqual(g);
    }
  });

  it('without sp: the skipped chains only count as a stitch (no space)', () => {
    const p = ok('Row 1: ch 8, dc in 4th ch from hook (skipped ch count as dc), dc in each ch across. (6)');
    expect(p.graph.spaces).toEqual([]);
    expect(p.graph.nodes.filter((n) => n.countsAs).length).toBe(1);
  });

  it('errors: a ch-N note that does not match, sp with extra chains', () => {
    expect(errs('Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, ch-2 sp), dc in next 2 ch.')[0].message).toMatch(/skips 3 chains, but the note names a ch-2 sp/);
    expect(errs('Rnd 1: mr, 8 sc in ring, join.\nRnd 2: ch 3 (counts as dc, ch-4 sp), dc in each st around, join.')[0].message).toMatch(/names a ch-4 sp but the instruction makes 3 chains/);
    expect(errs('Rnd 1: mr, 8 sc in ring, join.\nRnd 2: ch 4 (counts as dc, ch 1, sp), dc in each st around, join.')[0].code).toBe('E_SYNTAX');
    expect(errs('Foundation: ch 8.\nRow 1: dc in 4th ch from hook (skipped ch count as dc), dc in each ch across.')[0].message).toMatch(/works on a chain made in this row/);
  });

  it('prints back the notes (US / UK)', () => {
    const ast = parse('Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch.\nRow 2: sl st in next 3 sts, sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same sp.').ast;
    expect(print(ast)).toContain('dc in 4th ch from hook (skipped ch count as dc, sp)');
    expect(print(ast, { terms: 'UK' })).toContain('ch 3 (counts as tr, sp), 3 tr in same sp');
  });
});
