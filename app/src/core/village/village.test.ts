import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { simConfig } from '../params';
import { buildNetwork } from '../sim';
import { added, designOf, codeOf, fence, footprint, ground, house, HOUSE_RANGE, HOUSES, laidOut, lamp, moved, openings, planPiece, pond, raise, randomHouse, randomVillage, READY, removed, snowman, tidy, TILES, tree, TREES, VILLAGE_YARNS, yarned, yarnOf, type HouseDesign, type PieceDesign } from '.';

const clean = (d: PieceDesign) => {
  const plan = planPiece(d), r = compilePattern(plan.text), bad = r.diagnostics.filter((x) => x.severity !== 'info').map((x) => `${x.line} ${x.message}`);
  expect(bad, `${codeOf(d)}\n${plan.text}`).toEqual([]);
  return { plan, graph: r.pattern!.graph, pattern: r.pattern! };
};
/** Stitches that count are all in a place; joins and picots too, but for the join of a foundation. */
const placed = (d: PieceDesign) => {
  const { plan, graph } = clean(d), net = buildNetwork(graph, plan.params, simConfig), X = raise(net, plan.poses!), lost = graph.nodes.filter((n) => !Number.isFinite(X[3 * n.id]));
  expect(lost.every((n) => n.type === 'slst' || n.type === 'ch'), codeOf(d)).toBe(true); expect(lost.length, codeOf(d)).toBeLessThan(6);
  return { plan, graph, net, X, at: (i: number) => [X[3 * i], X[3 * i + 1], X[3 * i + 2]] };
};
/** Every choice the page offers, each at least once with every other kind of roof. */
const HOUSE_LIST: HouseDesign[] = HOUSES.flatMap((kind) => HOUSE_RANGE[kind].roofs.flatMap((roof) => TILES.flatMap((tiles, k) => { const r = HOUSE_RANGE[kind]; return [tidy(house(kind, 'cream', { roof, tiles, window: r.windows[k % r.windows.length], front: r.front[k % r.front.length], side: r.side[(k + 1) % r.side.length], storeys: r.storeys[k % r.storeys.length], snow: (['none', 'ridge', 'eaves', 'both'] as const)[k], door: k % 2 ? 'left' : 'right', awning: k !== 1 }))]; })));

describe('the pieces of the village', () => {
  it('houses of every kind, roof, tile and window come out without a remark, and every stitch has a place', () => { for (const d of HOUSE_LIST) placed(d); });
  it('so do houses drawn from a number', () => { for (let s = 1; s <= 30; s++) { const d = randomHouse(s); placed(d); expect(d.seed).toBe(s); expect(randomHouse(s)).toEqual(d); } });
  it('trees, lamps, fences, ponds and snow in every size', () => {
    const list: PieceDesign[] = [...TREES.flatMap((k) => [6, 9.5, 13, 20].map((h) => tree(k, h))), lamp(7), lamp(9.5), lamp(15), fence(3), fence(24), pond(5), pond(20), ground(12, 12), ground(26, 26), ground(30, 34), ground(40, 90), { ...ground(20, 30), bobbles: false }];
    for (const d of list) placed(d);
  });
  it('snowmen of every size', () => { for (const n of [24, 30, 36, 42]) { const { graph } = clean(snowman(n)); expect(graph.sewing?.parts.length).toBe(5); expect(graph.sewing?.details.length).toBeGreaterThan(1); } });
  it('every yarn', () => { for (const y of VILLAGE_YARNS) for (const d of [house('cottage', 'sky', {}, y), house('church', 'pine', {}, y), tree('snowy', 11, 'snow', y), lamp(9, y), ground(30, 40, y)]) placed(d); });

  it('a cottage by hand: 4 corners, 2 x 17 and 2 x 15 stitches, windows of 4 skipped stitches, a gable down to one', () => {
    const { graph } = clean(house('cottage', 'cream')), walls = graph.pieces!.find((p) => p.name === 'Walls')!, counts = graph.rounds.slice(walls.firstRound, walls.lastRound + 1).map((r) => r.stitchCount);
    // 17 + 15 + 17 + 15 + 4 = 68; four windows of 2 x 2 skipped stitches less in the two rounds that leave them open
    expect(counts).toEqual([0, 68, 68, 52, 52, 68]);
    const post = graph.nodes.filter((n) => n.round === walls.firstRound + 2 && n.loop === 'fp').map((n) => graph.nodes.filter((m) => m.round === n.round && (m.type === 'dc')).findIndex((m) => m.id === n.id));
    expect(post).toEqual([2, 20, 36, 54]);
    const gable = graph.pieces!.find((p) => p.name === 'Front gable')!, rows = graph.rounds.slice(gable.firstRound, gable.lastRound + 1).map((r) => r.stitchCount);
    // (two fewer in three rows of four; and three fewer still while the attic window is open: 13 - 3)
    expect(rows).toEqual([17, 15, 10, 10, 11, 9, 7, 7, 5, 3, 1]);
    // the gable stands on the 17 stitches between the right front corner and the left one
    const into = graph.nodes.filter((n) => n.round === gable.firstRound).map((n) => ('node' in n.into[0] ? n.into[0].node : -1)), top = graph.nodes.filter((n) => n.round === walls.lastRound && n.type === 'dc').map((n) => n.id);
    expect(into).toEqual(top.slice(37, 54));
  });
});

describe('on the card', () => {
  it('walls stand on the outline of the card, corners at its corners, no stitch far from its size', () => {
    for (const d of [house('cottage', 'cream'), house('town', 'falu'), house('shop', 'pine')]) {
      const { plan, graph, net, at } = placed(d), pose = plan.poses!.Walls, w = net.width[graph.nodes.findIndex((n) => n.type === 'dc')]; if (pose.on !== 'box') throw new Error();
      const piece = graph.pieces!.find((p) => p.name === 'Walls')!; let worst = 0;
      for (const n of graph.nodes) if (n.round > piece.firstRound + 1 && n.round <= piece.lastRound && n.type === 'dc') {
        const [x, y] = at(n.id), out = Math.max(Math.abs(x) - pose.wide / 2, Math.abs(y) - pose.deep / 2); expect(Math.abs(out)).toBeLessThan(1.3);
        if (n.loop === 'fp') { expect(Math.abs(Math.abs(x) - pose.wide / 2)).toBeLessThan(1.3); expect(Math.abs(Math.abs(y) - pose.deep / 2)).toBeLessThan(1.3); }
        const b = graph.nodes[n.id + 1]; if (b?.round === n.round && b.type === 'dc' && n.loop !== 'fp' && b.loop !== 'fp') { const [u, v] = at(b.id); worst = Math.max(worst, Math.abs(Math.hypot(u - x, v - y) / w - 1)); }
      }
      expect(worst).toBeLessThan(0.08);
    }
  });
  it('gables stay under the roof', () => {
    for (const d of HOUSE_LIST.filter((x) => x.roof !== 'hip')) {
      const { plan, graph, at } = placed(d), pose = plan.poses!.Roof; if (pose.on !== 'slopes') throw new Error();
      const alongX = Math.abs(pose.along[0]) > 0.5, fall = -pose.a[2] / Math.abs(alongX ? pose.a[1] : pose.a[0]);
      if (d.roof === 'stepped') continue;   // its steps are meant to stand above it
      for (const p of graph.pieces!.filter((q) => / gable$/.test(q.name))) for (let i = p.firstNode; i <= p.lastNode; i++) { const [x, y, z] = at(i); if (Number.isFinite(z) && graph.nodes[i].type !== 'ch') expect(pose.at[2] - fall * Math.abs(alongX ? y : x) - z, `${codeOf(d)} ${p.name}`).toBeGreaterThan(-0.5); }
    }
  });
  it('light shines through every pane, and through nothing else', () => {
    const d = house('cottage', 'cream', { wreath: false }), { plan, net, X } = placed(d);
    // four windows of two by two panes, and the attic's two rows
    expect(openings(net, plan.poses!, X).length).toBe(4 * 4 + 2);
  });
  it('the card form has a wall for every side, a hole for every window, and fits on a sheet', () => {
    for (const d of HOUSE_LIST) { const { cut } = clean(d).plan; expect(cut!.length).toBeGreaterThan(2); for (const c of cut!) { expect(Math.min(c.wide, c.high), `${codeOf(d)} ${c.name}`).toBeLessThanOrEqual(186); expect(Math.max(c.wide, c.high), `${codeOf(d)} ${c.name}`).toBeLessThanOrEqual(254); } }
    expect(planPiece(house('cottage', 'cream')).cut!.reduce((s, c) => s + c.holes.length, 0)).toBe(4);
  });
});

describe('known again from its text', () => {
  it('its form, wherever it is opened', () => { for (const d of [...HOUSE_LIST.slice(0, 12), tree('slim', 12), lamp(), fence(), pond(), ground(20, 34)]) { const { pattern } = clean(d), laid = laidOut(pattern); expect(laid, codeOf(d)).not.toBeNull(); expect(codeOf(designOf(pattern.meta.source, pattern.meta.params)!)).toBe(codeOf(d)); } });
  it('but not when somebody has changed a round, nor another pattern', () => {
    const t = planPiece(pond()).text;
    expect(laidOut(compilePattern(t.replace('*sc in next st, bobble in next st*', '*bobble in next st, sc in next st*')).pattern!)).toBeNull();
    expect(laidOut(compilePattern(t.replace(/source: .*/, 'source: mine')).pattern!)).toBeNull();
  });
});

describe('villages', () => {
  it('the ready ones and forty from numbers: whole millimetres, and nothing stands in anything else', () => {
    const all = [...READY.map((r) => r.make()), ...Array.from({ length: 40 }, (_, k) => randomVillage(k + 1))];
    for (const v of all) {
      expect(v.stands.length).toBeGreaterThan(4); expect(v.pieces.some((d) => d.what === 'house')).toBe(true);
      expect(new Set(v.stands.map((s) => s.id)).size).toBe(v.stands.length);
      const at = v.stands.filter((s) => v.pieces[s.piece].what !== 'ground');
      for (const s of at) { expect(Number.isInteger(s.x) && Number.isInteger(s.z) && Number.isInteger(s.turn)).toBe(true); const d = v.pieces[s.piece]; if (d.what !== 'house') for (const o of at) { const e = v.pieces[o.piece]; if (o === s || e.what === 'fence' || d.what === 'fence') continue; expect(Math.hypot(o.x - s.x, o.z - s.z), `${v.title}: ${d.title} and ${e.title}`).toBeGreaterThan(0.72 * (footprint(d) + footprint(e))); } }
    }
  });
  it('the same number gives the same village, another number another one', () => { expect(randomVillage(7)).toEqual(randomVillage(7)); expect(new Set(Array.from({ length: 20 }, (_, k) => JSON.stringify(randomVillage(k + 1)))).size).toBe(20); });
  it('add, move, take away, and another yarn', () => {
    const v = READY[0].make(), { village: a, id } = added(v, tree('slim', 9)); expect(a.stands.length).toBe(v.stands.length + 1);
    expect(moved(a, id, { x: 12.4, turn: 30 }).stands.find((s) => s.id === id)).toMatchObject({ x: 12, turn: 30 });
    expect(removed(a, id).pieces.length).toBe(v.pieces.length);
    const again = added(a, tree('slim', 9)).village; expect(again.pieces.length).toBe(a.pieces.length);
    const y = yarned(v, 'fingering-1_2.75mm'); expect(yarnOf(y)).toBe('fingering-1_2.75mm'); expect(Math.abs(y.stands[1].x)).toBeLessThan(Math.abs(v.stands[1].x)); for (const d of y.pieces) if (d.what === 'house' || d.what === 'tree') placed(d);
  });
});
