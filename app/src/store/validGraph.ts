// Is an imported stitch graph sound enough to draw, count and step through? The pages trust that
// every reference in a graph leads somewhere, so one that does not would crash all of them. This
// checks the structure of spec/pattern.schema.json and, beyond the schema, that ids and ranges
// agree with each other. Unknown extra properties are allowed (a newer version may add some).
import { STITCH_TYPES } from '@/core/graph/types';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const isInt = (x: unknown): x is number => Number.isInteger(x);
const TYPES = new Set<unknown>(STITCH_TYPES);
const META_TEXT = ['terms', 'yarn', 'hook', 'params', 'source', 'license', 'author', 'year', 'notes', 'colors', 'shape', 'shapeFrom'];

/** Why this is not a usable pattern graph (for the log and tests), or null when it is sound. */
export function graphProblem(data: unknown): string | null {
  if (!isObj(data)) return 'not an object';
  if (data.format !== 'crochet-pattern') return 'format';
  const meta = data.meta;
  if (!isObj(meta) || typeof meta.title !== 'string') return 'meta.title';
  for (const k of META_TEXT) if (meta[k] !== undefined && typeof meta[k] !== 'string') return `meta.${k}`;
  if (meta.palette !== undefined && !(Array.isArray(meta.palette) && meta.palette.every((c) => isObj(c) && typeof c.key === 'string' && typeof c.name === 'string' && (c.hex === undefined || typeof c.hex === 'string')))) return 'meta.palette';
  if (meta.extra !== undefined && !(isObj(meta.extra) && Object.values(meta.extra).every((v) => typeof v === 'string'))) return 'meta.extra';

  const g = data.graph;
  if (!isObj(g) || !Array.isArray(g.nodes) || !Array.isArray(g.spaces) || !Array.isArray(g.rounds)) return 'graph';
  const nodes = g.nodes as unknown[], spaces = g.spaces as unknown[], rounds = g.rounds as unknown[];
  const node = (x: unknown) => isInt(x) && x >= 0 && x < nodes.length;
  const space = (x: unknown) => isInt(x) && x >= 0 && x < spaces.length;
  const round = (x: unknown) => isInt(x) && x >= 0 && x < rounds.length;
  const span = (x: unknown) => x === undefined || (isObj(x) && isInt(x.line));

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!isObj(n) || n.id !== i) return `node ${i}: id`;
    if (!TYPES.has(n.type)) return `node ${i}: type`;
    if (!round(n.round)) return `node ${i}: round`;
    if (!Array.isArray(n.into)) return `node ${i}: into`;
    for (const a of n.into as unknown[]) {
      if (!isObj(a)) return `node ${i}: anchor`;
      if ('space' in a ? !space(a.space) || 'node' in a : !node(a.node) || a.node === i) return `node ${i}: anchor`;
      if (a.between !== undefined && !node(a.between)) return `node ${i}: between`;
    }
    if (n.countsAs !== undefined && !TYPES.has(n.countsAs)) return `node ${i}: countsAs`;
    if (n.group !== undefined && !(isObj(n.group) && typeof n.group.kind === 'string' && isInt(n.group.id))) return `node ${i}: group`;
    if (n.color !== undefined && typeof n.color !== 'string') return `node ${i}: color`;
    for (const k of ['legs', 'loops', 'chains', 'length', 'wraps']) if (n[k] !== undefined && !(typeof n[k] === 'number' && (n[k] as number) > 0 && (n[k] as number) < 1000)) return `node ${i}: ${k}`;
    if (!span(n.src)) return `node ${i}: src`;
  }
  for (let i = 0; i < spaces.length; i++) {
    const s = spaces[i];
    if (!isObj(s) || s.id !== i) return `space ${i}: id`;
    if (s.kind !== 'chsp' && s.kind !== 'ring') return `space ${i}: kind`;
    if (!round(s.round)) return `space ${i}: round`;
    if (!Array.isArray(s.chains) || !s.chains.every(node)) return `space ${i}: chains`;
  }
  let next = 0;
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i];
    if (!isObj(r) || r.index !== i) return `round ${i}: index`;
    if (typeof r.label !== 'string') return `round ${i}: label`;
    if (r.kind !== 'round' && r.kind !== 'row' && r.kind !== 'foundation') return `round ${i}: kind`;
    if (!isInt(r.stitchCount) || r.stitchCount < 0) return `round ${i}: stitchCount`;
    if (!span(r.src)) return `round ${i}: src`;
    if (r.first === -1 && r.last === -1) continue;
    // the rounds' stitches follow each other in working order, none missing and none shared
    if (r.first !== next || !node(r.last) || (r.last as number) < next) return `round ${i}: first/last`;
    for (; next <= (r.last as number); next++) if ((nodes[next] as Obj).round !== i) return `node ${next}: round`;
  }
  if (next !== nodes.length) return 'stitches outside every round';

  if (g.shape !== undefined && !(isObj(g.shape) && isInt(g.shape.n))) return 'graph.shape';
  if (g.pieces !== undefined) {
    if (!Array.isArray(g.pieces)) return 'pieces';
    const pieces = g.pieces as unknown[];
    const piece = (x: unknown) => isInt(x) && x >= 0 && x < pieces.length;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (!isObj(p) || p.id !== i || typeof p.name !== 'string' || typeof p.role !== 'string') return `piece ${i}`;
      if (!round(p.firstRound) || !round(p.lastRound)) return `piece ${i}: rounds`;
      for (const k of ['firstNode', 'lastNode']) if (p[k] !== -1 && !node(p[k])) return `piece ${i}: ${k}`;
      if (p.place !== undefined && !(isObj(p.place) && [p.place.x, p.place.y, p.place.rot].every(Number.isFinite))) return `piece ${i}: place`;
      if (p.worksInto !== undefined && !(Array.isArray(p.worksInto) && p.worksInto.every((w) => isObj(w) && piece(w.piece) && round(w.round)))) return `piece ${i}: worksInto`;
      if (p.joins !== undefined && !(Array.isArray(p.joins) && p.joins.every((j) => isObj(j) && piece(j.piece) && piece(j.to)))) return `piece ${i}: joins`;
    }
    for (let i = 0; i < rounds.length; i++) if (!piece((rounds[i] as Obj).piece)) return `round ${i}: piece`;
    if (g.sewing !== undefined) {
      const w = g.sewing, spot = (x: unknown) => isObj(x) && round(x.round) && Number.isFinite(x.st), opt = (x: unknown) => x === undefined || spot(x);
      const turn = (x: unknown) => x === undefined || (isObj(x) && spot(x.spot) && typeof x.side === 'string');
      if (!isObj(w) || !Array.isArray(w.parts) || !Array.isArray(w.details)) return 'sewing';
      if (w.hold !== undefined && !(isObj(w.hold) && piece(w.hold.piece) && typeof w.hold.first === 'string' && turn(w.hold.turn))) return 'sewing: hold';
      for (const p of w.parts as unknown[]) {
        if (!isObj(p) || !piece(p.piece) || !piece(p.to) || p.piece === p.to || !opt(p.at) || !opt(p.from) || !opt(p.until) || !turn(p.turn)) return 'sewing: parts';
        const need = p.how === 'open' ? spot(p.at) && Array.isArray(p.rounds) : p.how === 'flat' || p.how === 'shut' ? spot(p.from) && spot(p.until) : p.how === 'laid' ? spot(p.at) : p.how === 'round' && Array.isArray(p.rounds);
        if (!need || (p.rounds !== undefined && !(p.rounds as unknown[]).every(round)) || (p.ways !== undefined && !(Array.isArray(p.ways) && p.ways.every((v) => typeof v === 'string')))) return 'sewing: parts';
      }
      for (const d of w.details as unknown[]) if (!isObj(d) || !piece(d.piece) || typeof d.kind !== 'string' || !Array.isArray(d.lines) || !d.lines.every((l) => Array.isArray(l) && l.length > 0 && l.every((x) => x === 'ring' || spot(x)))) return 'sewing: details';
    }
  } else if (g.sewing !== undefined) return 'sewing without pieces';
  return null;
}
