/**
 * The layout planner's project as real notation (spec/project.md 3): one `piece` definition per
 * motif design used (half motifs as row pieces), one `make` line per placed motif — its colourway
 * remap and, for join-as-you-go, the sides it joins to motifs already made — or all `make` lines
 * then `seam` lines grouped into long continuous seams, and one `assembly: place …` line carrying
 * every piece's position and rotation, so charts and simulators place pieces exactly as the
 * planner draws them. The border is appended by `compiled.ts` (it needs the compiled outline).
 * Pure and deterministic.
 *
 * Side numbering (core/project README): with rot = 0, side 1 faces down the page and sides follow
 * counter-clockwise on the page; `place` is mm (x right, y down) of the motif's centre, rot
 * degrees clockwise. The planner's slot polygons run clockwise on the page (positive area with y
 * down), so core side j of a slot is poly side (k0 − (j − 1)) mod m, where k0 is the poly side
 * chosen as side 1, and rot = (outward normal of poly side k0) − 90°. A half / quarter motif (rows
 * from a ring) keeps the whole motif's convention for its full sides — side j faces as side j of
 * the whole n-gon would — but numbers them the way its last row runs (core/project orientation):
 * clockwise when the last row is a right-side row (side j faces 90° + (j − 1)·360°/n + rot, `cw`).
 * A half's cut edge is side n/2 + 1; a quarter square's full side is side 1, its cut edges 2 and 3.
 * Full sides join as you go; cut edges take a seam. Circles: point k faces 90° − (k − 1)·30° at
 * rot = 0 (point 1 down, counter-clockwise).
 *
 * What has no compiled form stays in words (`fallbacks`), each with the reason: flat braid,
 * chain cord and "not joined" (no compiled method), partial-side contacts (brick rows, shifted
 * free rows), part slots without a half / quarter design (or "part" slots), circle contacts between
 * touch points (12 points every 30° cannot reach 45°), and joins of the slots those leave out.
 */
import { compilePattern, migrateColorComments, toNotation2 } from '../../notation';
import { sidesOf } from '../../project';
import { SIDES_OF, type MotifColor, type MotifDesign } from '../types';
import { paletteKeyOf } from './colorways';
import { DEG, type Pt } from './geometry';
import type { JoinMethodId } from './spec';
import type { LayoutContact, Slot } from './model';
import type { LayoutPlan } from './plan';

export type CompiledMethod = 'as you go' | 'sc seam' | 'sl st seam' | 'whip stitch' | 'mattress';

/** The planner's 9 join methods → the 5 compiled ones (or why not). */
export const METHOD_MAP: Record<JoinMethodId, { method?: CompiledMethod; blo?: boolean; why?: string }> = {
  'whip-blo': { method: 'whip stitch', blo: true },
  'whip-both': { method: 'whip stitch' },
  mattress: { method: 'mattress' },
  slst: { method: 'sl st seam' },
  'sc-ridge': { method: 'sc seam' },
  jayg: { method: 'as you go' },
  braid: { why: 'a flat braid works chain loops between the two edges — the notation has no join of that kind (the compiled methods are join as you go, sc seam, sl st seam, whip stitch and mattress)' },
  cord: { why: 'a chain cord joins the pennants to a free chain, not to each other — the notation joins sides of pieces only' },
  none: { why: 'the pieces are used separately' },
};

/* ------------------------------------------------------------------ sides */

export interface SideMap {
  kind: 'polygon' | 'half' | 'circle' | 'none';
  /** core sides (0 for a circle) */
  n: number;
  /** degrees clockwise on the page */
  rot: number;
  /** poly side index → core side (1-based); −1 when it has none */
  core: (polySide: number) => number;
  /** core side → poly side index */
  poly: (coreSide: number) => number;
  /** why the slot has no compiled form (kind 'none') */
  why?: string;
  /** the piece numbers its sides clockwise on the page (core/project orientation −1): side j faces 90° + (j − 1)·360°/n + rot */
  cw?: boolean;
}

const norm180 = (a: number) => { let x = ((a % 360) + 360) % 360; if (x > 180) x -= 360; return Math.abs(x) < 1e-9 ? 0 : x; };
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Outward normal of a slot's poly side, degrees (atan2, y down). */
export function polyNormal(s: Pick<Slot, 'poly' | 'cx' | 'cy'>, k: number): number {
  const p = s.poly[k], q = s.poly[(k + 1) % s.poly.length];
  return Math.atan2((p[1] + q[1]) / 2 - s.cy, (p[0] + q[0]) / 2 - s.cx) / DEG;
}

/**
 * Outward normal (degrees, atan2 with y down) of core side j of a piece placed with `rot`:
 * 90 − (j − 1)·360/n + rot; a piece that numbers its sides clockwise (`cw`): 90 + (j − 1)·360/n + rot.
 */
export function coreNormal(nFull: number, side: number, rot: number, cw = false): number {
  return norm180(90 + (cw ? 1 : -1) * ((side - 1) * 360) / nFull + rot);
}

/**
 * How a slot's poly sides map onto core/project side numbers, and the rotation that places it.
 * `orientation`: which way round the piece numbers its sides (core/project `sidesOf(…).orientation`:
 * +1 counter-clockwise, as motifs worked in rounds do; −1 clockwise, a half / quarter motif whose
 * last row is a right-side row). The slot polygon runs clockwise on the page, so a +1 piece's
 * side j is poly side k0 − (j − 1), a −1 piece's k0 + (j − 1).
 */
export function sideMap(s: Slot, orientation: 1 | -1 = 1): SideMap {
  const none = (why: string): SideMap => ({ kind: 'none', n: 0, rot: 0, core: () => -1, poly: () => -1, why });
  if (s.shape === 'circle') return { kind: 'circle', n: 0, rot: 0, core: () => 1, poly: () => -1 };
  const m = s.poly.length;
  const nFull = SIDES_OF[s.shape];
  if (s.part === 'full') {
    // side 1: the poly side facing most nearly down (smallest rotation)
    let k0 = 0, best = Infinity;
    for (let k = 0; k < m; k++) { const d = Math.abs(norm180(polyNormal(s, k) - 90)); if (d < best - 1e-6) { best = d; k0 = k; } }
    const rot = norm180(polyNormal(s, k0) - 90);
    return { kind: 'polygon', n: m, rot: r1(rot), core: (k) => (((k0 - k) % m) + m) % m + 1, poly: (j) => (((k0 - (j - 1)) % m) + m) % m };
  }
  if (s.part !== 'half' && s.part !== 'quarter') return none('a part motif that is neither a half nor a quarter has no motif design');
  if (s.part === 'quarter' && (nFull !== 4 || m !== 3)) return none(`a quarter ${s.shape} with ${m} sides is not a quarter motif the generator makes`);
  if (s.part === 'half' && (nFull % 2 || m !== nFull / 2 + 1)) return none(`a half ${s.shape} with ${m} sides is not a half motif the generator makes`);
  // the cut edges pass through (half) or end at (quarter) the whole motif's centre
  const ap = s.size / (2 * Math.tan(Math.PI / nFull));
  const cuts: number[] = [];
  for (let k = 0; k < m; k++) {
    const p = s.poly[k], q = s.poly[(k + 1) % m];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const dist = Math.abs((q[0] - p[0]) * (s.cy - p[1]) - (q[1] - p[1]) * (s.cx - p[0])) / Math.max(L, 1e-9);
    if (dist < 0.3 * ap) cuts.push(k);
  }
  const ccw = orientation === 1;
  let k0: number;
  if (s.part === 'half') {
    if (cuts.length !== 1) return none('its cut edge could not be found');
    // the cut edge is the last core side (n/2 + 1)
    k0 = ccw ? (cuts[0] - 1 + m) % m : (cuts[0] + 1) % m;
  } else {
    // a quarter: core side 1 is its one full side, sides 2 and 3 the cut edges
    const full = [0, 1, 2].filter((k) => !cuts.includes(k));
    if (cuts.length !== 2 || full.length !== 1) return none('its cut edges could not be found');
    k0 = full[0];
  }
  const rot = norm180(polyNormal(s, k0) - 90);
  return ccw
    ? { kind: 'half', n: m, rot: r1(rot), core: (k) => (((k0 - k) % m) + m) % m + 1, poly: (j) => (((k0 - (j - 1)) % m) + m) % m }
    : { kind: 'half', n: m, rot: r1(rot), core: (k) => (((k - k0) % m) + m) % m + 1, poly: (j) => (((k0 + (j - 1)) % m) + m) % m, cw: true };
}

/**
 * Joins at picots or loops only (spec/project.md 4: `joining side a to side b of P at picots` /
 * `at loops`): a motif made with generator 3 or later (MotifSpec.gen) whose last round is a picot
 * edge, picot scallops or a fringe of picot loops joins as you go at its picots; one whose last round
 * is a loop fringe, lace arches or a fan border with chain bars, at its loops — when every neighbour
 * it joins is such a motif with the same kind of edge. Earlier designs join stitch to stitch as before.
 */
export function joinUnitOf(d: Pick<MotifDesign, 'rounds' | 'spec'> | undefined): 'picots' | 'loops' | undefined {
  const gen = d?.spec && typeof d.spec === 'object' ? Number((d.spec as { gen?: number }).gen ?? 1) : 1;
  if (gen < 3) return undefined;
  const last = d?.rounds?.[d.rounds.length - 1];
  if (!last) return undefined;
  if (last.kind === 'edge-picot' || last.kind === 'edge-scallop') return 'picots';
  if (last.kind === 'edge-fringe') return last.params.loop === 'picot' ? 'picots' : 'loops';
  if (last.kind === 'lace' || last.kind === 'edge-fans') return 'loops';
  return undefined;
}

/** Touch point (1…12) of a circle towards direction `deg` (atan2, y down), or undefined between points. */
export function touchPoint(deg: number, rot = 0): number | undefined {
  const k = (90 + rot - deg) / 30;
  const r = Math.round(k);
  if (Math.abs(k - r) > 0.05) return undefined;
  return (((r % 12) + 12) % 12) + 1;
}

/* ------------------------------------------------------------------ emitter */

export interface EmitOptions {
  /** add `, easing` to every join (≤ 10 % difference eased in) */
  easing?: boolean;
  /** emit only these slots (a representative patch); joins to slots outside are dropped */
  only?: Set<number>;
  /** write every make line without its colourway (patch measurement) */
  noColorways?: boolean;
  title?: string;
}

export interface EmittedJoin {
  /** contact index in plan.contacts */
  contact: number;
  /** the later-made slot (joins as you go) or the seam's first side, and the other */
  a: number; b: number;
  sideA: number; sideB: number;
  kind: 'jayg' | 'seam' | 'point' | 'words';
  method?: CompiledMethod;
  /** in words: why */
  why?: string;
}

export interface EmittedDef {
  name: string;
  design: string;
  part: 'whole' | 'half' | 'quarter';
  /** the definition's own colour keys (design keys) */
  keys: string[];
  /** expected core sides (polygon n, half n/2 + 1, quarter 3, circle 0) */
  sides: number;
  /** which way round it numbers its sides (core/project orientation) */
  orientation?: 1 | -1;
  /** nodes of one copy compiled alone */
  nodes: number;
  /** a circle: the direction (degrees, atan2 with y down, at rot 0) each picot of its last round faces, picot 1 first */
  picots?: number[];
}

export interface EmitResult {
  text: string;
  /** piece name per slot (undefined: not in the text) */
  names: (string | undefined)[];
  /** slots in make order */
  order: number[];
  defs: EmittedDef[];
  /** definition name per slot */
  defOf: (string | undefined)[];
  maps: (SideMap | undefined)[];
  joins: EmittedJoin[];
  /** what stays in words, and why */
  fallbacks: { what: string; why: string; slots: number[] }[];
  /** compiled method (undefined: none) */
  method?: CompiledMethod;
  blo?: boolean;
  /** palette as written in the colors: header (hex colours not in the planner palette get keys) */
  palette: MotifColor[];
  /** colour remap per slot (design key → palette key; only the keys that change) */
  remap: (Record<string, string> | undefined)[];
  /** own join-as-you-go sides per slot (situation key for patch scaling) */
  ownSides: number[][];
  /** can a border be compiled round this text? (otherwise: why not) */
  borderWhy?: string;
  /** the joining colour's palette key */
  joinKey: string;
}

/** A definition name from a title: letters, digits and spaces only (no "of", commas or colons). */
function defName(title: string, used: Set<string>): string {
  let base = title.replace(/\(sample\)/gi, '')
    // "Small square to fit the octagon" → "Small square for octagon" (not "Small square fit the", M6)
    .replace(/\bto fit(?:\s+(?:the|a|an))?\b/gi, ' for ')
    .replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\b(of|to|and|side|point|at|with|joining|colours?|colors?|easing|it)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!base) base = 'Motif';
  const words = base.split(' ').slice(0, 4);
  // never end a name on a filler word ("… the", "… for")
  while (words.length > 1 && /^(the|a|an|for|fit|in|on|by|from|into|as)$/i.test(words[words.length - 1])) words.pop();
  base = words.join(' ');
  base = base[0].toUpperCase() + base.slice(1);
  if (/^(make|piece|seam|assembly|border|motif)$/i.test(base) || /^motif \d/i.test(base)) base = `${base} design`;
  let n = base, i = 2;
  while (used.has(n.toLowerCase())) n = `${base} ${i++}`;
  used.add(n.toLowerCase());
  return n;
}

const PIECE_HEADERS = /^(shape|shape-from|notation)\s*:/i;

const V2 = new Map<string, string>();
/**
 * A design's text in notation 2 (the project is written in it, notation.md 3.3): a design saved
 * before notation 2 is converted (same stitches; cached by text). One the converter cannot
 * reword stays as it is — checkDefinition then reports what does not compile.
 */
function asNotation2(text: string): string {
  let t = V2.get(text);
  if (t === undefined) {
    const r = toNotation2(text);
    t = r.ok ? r.text : text;
    V2.set(text, t);
  }
  return t;
}
const ROUND_LINE = /^(Rnds?|Rows?|Rounds?|Foundation)\b/i;

/** A design's rounds as a `piece` block body (colour comments upgraded, headers dropped, shape declared). */
export function pieceBody(d: MotifDesign, part: 'whole' | 'half' | 'quarter', slotShape?: string): string[] {
  const text = migrateColorComments(asNotation2(d.text)).text;
  const out: string[] = [];
  const shape = part === 'half' ? `half ${slotShape ?? shapeOfHalf(d)}` : part === 'quarter' ? `quarter ${slotShape ?? 'square'}` : d.shape;
  out.push(`shape: ${shape}`);
  let inRound = false;
  for (const l of text.split('\n')) {
    if (/^\s*#/.test(l) || !l.trim()) { inRound = false; continue; }
    if (part === 'whole' && /^shape-from\s*:/i.test(l)) { out.push(l.trim()); continue; }
    if (PIECE_HEADERS.test(l)) continue;
    if (ROUND_LINE.test(l)) { out.push(l.trimEnd()); inRound = true; continue; }
    if (/^\s/.test(l) && inRound) { out.push(l.trimEnd()); continue; }
    inRound = false;
  }
  return out;
}

/** The whole shape a half design is cut from (from its parts: n/2 full sides). */
function shapeOfHalf(d: MotifDesign): string {
  const full = d.edge.parts?.filter((p) => p.kind === 'full').length ?? 0;
  return full === 2 ? 'square' : full === 3 ? 'hexagon' : full === 4 ? 'octagon' : 'hexagon';
}

const PIECE_OK = new Map<string, { sides: number; nodes: number; why?: string; orientation?: 1 | -1; picots?: number[] }>();
/** Compile a definition alone once (cached by text): does core/project read the sides it should? Which way round are they numbered? */
export function checkDefinition(body: string[], expected: number): { sides: number; nodes: number; why?: string; orientation?: 1 | -1; picots?: number[] } {
  const key = `${expected}\n${body.join('\n')}`;
  const hit = PIECE_OK.get(key);
  if (hit) return hit;
  const keys = new Set<string>();
  for (const l of body) for (const m of l.matchAll(/\(([A-Z][A-Z0-9]{0,3})\)|\b(?:change to|with)\s+([A-Z][A-Z0-9]{0,3})\b/g)) keys.add(m[1] ?? m[2]);
  const colors = [...keys].map((k) => `${k} ${k} #888888`).join('; ');
  const text = `title: check\nnotation: 2\n${colors ? `colors: ${colors}\n` : ''}\npiece Def:\n${body.join('\n')}\n\nmake Def 1: Def.\n`;
  let out: { sides: number; nodes: number; why?: string; orientation?: 1 | -1; picots?: number[] };
  try {
    const r = compilePattern(text);
    const errs = r.diagnostics.filter((x) => x.severity === 'error');
    if (!r.pattern || errs.length) out = { sides: 0, nodes: 0, why: `the motif's own pattern does not compile as a piece (${errs[0]?.message ?? 'no pattern'})` };
    else {
      const S = sidesOf(r.pattern.graph, 0);
      const n = S.shape === 'circle' ? 0 : S.sides.length;
      const nodes = r.pattern.graph.nodes.length;
      out = n === expected ? { sides: n, nodes, orientation: S.orientation } : { sides: n, nodes, why: `core/project reads ${n} side${n === 1 ? '' : 's'} on its last ${S.shape === 'rows' ? 'row' : 'round'} (${S.name}), not ${expected}` };
      // a circle's picots (M14): picot k (numbered as `joining picot k …` counts them: by node, spec/project.md
      // 4) lies between the target it follows and the next, (after + ½)/m of the way round from point 1,
      // which faces down (90°) at rot 0; the points run counter-clockwise on the page (core/project)
      if (S.shape === 'circle' && n === expected && S.sides[0]?.picots?.length) {
        const m = S.sides[0].entries.length;
        const node = (e: { kind: string }) => (e as { node?: number }).node ?? -1;
        out.picots = [...S.sides[0].picots].sort((a, b) => node(a.entry) - node(b.entry)).map((q) => norm180(90 - (360 * (q.after + 0.5)) / m));
      }
    }
  } catch (e) { out = { sides: 0, nodes: 0, why: `the motif could not be compiled (${(e as Error).message})` }; }
  PIECE_OK.set(key, out);
  return out;
}

const fmt = (x: number) => String(r1(x)).replace(/^-0$/, '0');

/** Is this contact a whole side of both slots (not half a side, as in brick rows)? */
function wholeSide(c: LayoutContact, slots: Slot[]): boolean {
  if (c.type !== 'side') return true;
  const len = (s: Slot, k: number) => { const p = s.poly[k], q = s.poly[(k + 1) % s.poly.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); };
  const a = len(slots[c.a], c.sideA), b = len(slots[c.b], c.sideB);
  return c.length >= 0.97 * a && c.length >= 0.97 * b;
}

/** The project text for a plan (without the border: compiled.ts appends it). */
export function emitProject(plan: LayoutPlan, opts: EmitOptions = {}): EmitResult {
  const { slots, contacts, spec } = plan;
  const mm = METHOD_MAP[spec.join.method] ?? METHOD_MAP['sc-ridge'];
  const bunting = plan.tiling.id === 'bunting';
  const method = bunting ? undefined : mm.method;
  const fallbacks: EmitResult['fallbacks'] = [];
  const designOf = (i: number) => plan.designs[plan.placements[i]?.design ?? ''];
  const active = slots.filter((s) => !s.off && plan.placements[s.id]?.design && (!opts.only || opts.only.has(s.id)));
  const maps: (SideMap | undefined)[] = slots.map(() => undefined);
  // ---- definitions
  const usedNames = new Set<string>(['motif']);
  const defs: EmittedDef[] = [];
  const defByKey = new Map<string, EmittedDef>();
  const defOf: (string | undefined)[] = slots.map(() => undefined);
  const bodies = new Map<string, string[]>();
  const dropped = new Map<string, number[]>();
  const drop = (why: string, slot: number) => { const l = dropped.get(why); if (l) l.push(slot); else dropped.set(why, [slot]); };
  for (const s of active) {
    const d = designOf(s.id);
    const sm0 = sideMap(s);
    if (sm0.kind === 'none') { drop(`${s.part} slots: ${sm0.why}`, s.id); continue; }
    const want = s.part === 'half' || s.part === 'quarter' ? s.part : undefined;
    if (want && d.part !== want) { drop(`${want} slots without a ${want} motif: they are estimated as ${want === 'half' ? 'half' : 'a quarter'} of ${d.title.replace(/ \(sample\)$/, '')} — make a ${want} motif in the Design tab to compile them`, s.id); continue; }
    if (s.part === 'full' && d.part && d.part !== 'whole') { drop(`${d.title}: a ${d.part} motif in a whole slot`, s.id); continue; }
    const part = want ?? ('whole' as const);
    const key = `${d.id}|${part}`;
    let def = defByKey.get(key);
    if (!def) {
      const body = pieceBody(d, part, s.shape);
      const expected = s.shape === 'circle' ? 0 : part === 'half' ? SIDES_OF[s.shape] / 2 + 1 : part === 'quarter' ? 3 : SIDES_OF[s.shape];
      const chk = checkDefinition(body, expected);
      if (chk.why) { drop(`${d.title.replace(/ \(sample\)$/, '')}: ${chk.why}`, s.id); defByKey.set(key, { name: '', design: d.id!, part, keys: [], sides: -1, nodes: 0 }); continue; }
      const keys = new Set<string>();
      for (const l of body) for (const m of l.matchAll(/\(([A-Z][A-Z0-9]{0,3})\)|\b(?:change to|with)\s+([A-Z][A-Z0-9]{0,3})\b/g)) keys.add(m[1] ?? m[2]);
      def = { name: defName(d.title + (part !== 'whole' && !new RegExp(part, 'i').test(d.title) ? ` ${part}` : ''), usedNames), design: d.id!, part, keys: [...keys], sides: expected, nodes: chk.nodes, orientation: chk.orientation, ...(chk.picots ? { picots: chk.picots } : {}) };
      defByKey.set(key, def);
      defs.push(def);
      bodies.set(def.name, body);
    }
    if (def.sides < 0) { drop(`${d.title.replace(/ \(sample\)$/, '')}: its pattern has no compiled form`, s.id); continue; }
    // a half / quarter motif numbers its sides the way its last row runs (core/project orientation)
    const sm = def.orientation === -1 ? sideMap(s, -1) : sm0;
    if (sm.kind === 'none') { drop(`${s.part} slots: ${sm.why}`, s.id); continue; }
    defOf[s.id] = def.name;
    maps[s.id] = sm;
  }
  for (const [why, ss] of dropped) fallbacks.push({ what: `${ss.length} motif${ss.length === 1 ? '' : 's'} left out of the compiled project`, why, slots: ss });
  const inText = (i: number) => !!defOf[i];

  // ---- palette and colourways
  const palette: MotifColor[] = spec.palette.map((c) => ({ ...c }));
  const has = (k: string) => palette.some((p) => p.key === k);
  const hexKey = new Map<string, string>();
  const nextKey = () => { for (const k of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!has(k)) return k; let i = 1; while (has(`Z${i}`)) i++; return `Z${i}`; };
  const keyFor = (pk: string, own?: MotifColor): string => {
    if (has(pk)) return pk;
    const hex = (pk.startsWith('#') ? pk : own?.hex ?? '#888888').toLowerCase();
    let k = hexKey.get(hex);
    if (!k) { k = nextKey(); palette.push({ key: k, name: own?.name ?? k, hex }); hexKey.set(hex, k); }
    return k;
  };
  // every definition key must be a palette key (its own meaning does not matter: every make maps it)
  for (const def of defs) for (const k of def.keys) if (!has(k)) { const d = plan.designs[def.design]; const own = d?.colors.find((c) => c.key === k); palette.push({ key: k, name: own?.name ?? k, hex: own?.hex ?? '#888888' }); }
  const useOf = (designId: string) => { for (const a of Object.values(spec.kinds)) { const u = a.designs.find((x) => x.id === designId); if (u) return u; } return undefined; };
  const remap: (Record<string, string> | undefined)[] = slots.map(() => undefined);
  for (const s of active) {
    if (!inText(s.id) || opts.noColorways) continue;
    const d = designOf(s.id);
    const def = defs.find((x) => x.name === defOf[s.id])!;
    const cw = useOf(d.id!)?.colorways.find((c) => c.id === plan.placements[s.id]?.colorway);
    const m: Record<string, string> = {};
    for (const k of def.keys) {
      const pk = keyFor(paletteKeyOf(d, cw, spec.palette, k), d.colors.find((c) => c.key === k));
      if (pk !== k) m[k] = pk;
    }
    if (Object.keys(m).length) remap[s.id] = m;
  }
  const joinKey = keyFor(spec.join.color);

  // ---- order and names
  const asm = plan.joining.assembly;
  const num = (i: number) => asm.order[i] || 0;
  let order = active.filter((s) => inText(s.id)).map((s) => s.id);
  if (asm.jayg) {
    const pos = new Map(asm.jayg.map((e, i) => [e.slot, i]));
    order.sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9) || a - b);
  } else order.sort((a, b) => (num(a) || 1e9) - (num(b) || 1e9) || a - b);
  const names: (string | undefined)[] = slots.map(() => undefined);
  const taken = new Set<number>();
  for (const i of order) { const n = num(i); if (n && !taken.has(n)) { names[i] = `Motif ${n}`; taken.add(n); } }
  let extra = Math.max(0, ...taken);
  for (const i of order) if (!names[i]) names[i] = `Motif ${++extra}`;

  // ---- which contacts compile
  const joins: EmittedJoin[] = [];
  const words = new Map<string, number[]>();
  const say = (why: string, ci: number) => { const l = words.get(why); if (l) l.push(ci); else words.set(why, [ci]); };
  const joinable = bunting || !method ? [] : contacts.map((c, i) => ({ c, i })).filter(({ c }) => !slots[c.a].off && !slots[c.b].off && (!opts.only || (opts.only.has(c.a) && opts.only.has(c.b))));
  if (!bunting && !method && spec.join.method !== 'none') for (const { i } of contacts.map((c, i) => ({ c, i })).filter(({ c }) => !slots[c.a].off && !slots[c.b].off)) say(`${plan.joining.method.name}: ${mm.why}.`, i);
  const jayg = method === 'as you go';
  type J = { ci: number; a: number; b: number; sa: number; sb: number; point?: boolean; picot?: boolean };
  const ok: J[] = [];
  // (M14) circles joined at the picots that face each other (`fillerJoins: 'picots'`): each circle whose
  // design ends in a picot edge is turned so a picot faces every circle it touches (`rot`), then each
  // contact is `joining picot a to picot b of P`; a contact no picot faces stays a touch-point join
  const picotOn = jayg && spec.options.fillerJoins === 'picots' && plan.tiling.family === 'circle';
  const picotsOf = (i: number) => (picotOn && joinUnitOf(designOf(i)) === 'picots' ? defs.find((x) => x.name === defOf[i])?.picots : undefined);
  const PICOT_TOL = 6;
  const nearest = (ps: number[], rot: number, deg: number) => {
    let best = -1, err = Infinity;
    ps.forEach((a, k) => { const e = Math.abs(norm180(a + rot - deg)); if (e < err - 1e-9) { err = e; best = k; } });
    return { k: best, err };
  };
  if (picotOn) {
    for (const s of active) {
      const ps = picotsOf(s.id);
      if (!ps || !maps[s.id] || maps[s.id]!.kind !== 'circle') continue;
      const dirs = contacts.filter((c) => c.type === 'point' && (c.a === s.id || c.b === s.id) && inText(c.a) && inText(c.b))
        .map((c) => { const o = slots[c.a === s.id ? c.b : c.a]; return Math.atan2(o.cy - s.cy, o.cx - s.cx) / DEG; });
      if (!dirs.length) continue;
      // of the turns that face picots to the contacts equally well (within 0.5°), the one whose
      // joined picots lie nearest the circle's touch points: compile places joined circles by touch
      // point (core/project `touchPoints`, 12 per circle), and a picot half-way between two points
      // is rounded down for one join and up for the next, turning the circle 30° between its joins
      // (24 picots in hex packing: the odd picots lie half-way, the even ones on a point)
      const offGrid = (a: number) => { const t = (90 - a) / 30; return Math.abs(t - Math.round(t)); };
      let best: { rot: number; err: number; grid: number } | undefined;
      for (const a of ps) {
        const rot = norm180(dirs[0] - a);
        const near = dirs.map((d) => nearest(ps, rot, d));
        const err = Math.max(...near.map((x) => x.err));
        const grid = Math.max(...near.map((x) => offGrid(ps[x.k])));
        if (!best || err < best.err - 0.5 || (err <= best.err + 0.5 && grid < best.grid - 1e-6)) best = { rot, err, grid };
      }
      if (best && best.err <= PICOT_TOL) maps[s.id] = { ...maps[s.id]!, rot: r1(best.rot) };
    }
  }
  const picotToward = (i: number, deg: number): number | undefined => {
    const ps = picotsOf(i);
    if (!ps) return undefined;
    const { k, err } = nearest(ps, maps[i]!.rot, deg);
    return err <= PICOT_TOL ? k + 1 : undefined;
  };
  for (const { c, i } of joinable) {
    if (!inText(c.a) || !inText(c.b)) { say('one of the two motifs is not in the compiled project (see above).', i); continue; }
    if (c.type === 'point') {
      if (!jayg) { say(`touch points are joined in words: seams (${method}) join whole sides, and a circle has one side — only join as you go can join at a point.`, i); continue; }
      const A = slots[c.a], B = slots[c.b];
      const th = Math.atan2(B.cy - A.cy, B.cx - A.cx) / DEG;
      if (picotOn) {
        const qa = picotToward(c.a, th), qb = picotToward(c.b, th + 180);
        if (qa !== undefined && qb !== undefined) { ok.push({ ci: i, a: c.a, b: c.b, sa: qa, sb: qb, point: true, picot: true }); continue; }
      }
      const pa = touchPoint(th), pb = touchPoint(th + 180);
      if (pa === undefined || pb === undefined) { say(`this touch point lies between two of the 12 points (every 30°) a circle can join at — joined in words.`, i); continue; }
      ok.push({ ci: i, a: c.a, b: c.b, sa: pa, sb: pb, point: true });
      continue;
    }
    if (!wholeSide(c, slots)) { say('a side meets two neighbours, half a side each (brick or shifted rows): core/project joins whole sides only (partial-side joins are out of scope in v0.1), so these seams stay in words.', i); continue; }
    const sa = maps[c.a]!.core(c.sideA), sb = maps[c.b]!.core(c.sideB);
    if (sa < 1 || sb < 1) { say('the side could not be numbered.', i); continue; }
    ok.push({ ci: i, a: c.a, b: c.b, sa, sb });
  }
  const pos = new Map(order.map((s, k) => [s, k]));
  const ownSides: number[][] = slots.map(() => []);
  const makeJoins = new Map<number, J[]>(); // later slot → its joins (as you go)
  const seams: J[] = [];
  // a half / quarter motif is worked in rows: its full sides lie along its last row and join as
  // you go like any motif's; its cut edge (the row ends) takes a seam (spec/project.md 3)
  const cutSide = (i: number, side: number) => {
    const m = maps[i];
    if (m?.kind !== 'half') return false;
    const sl = plan.slots[i];
    return sl.part === 'quarter' ? side !== 1 : side === m.n;
  };
  if (jayg) {
    for (const j of ok) {
      const [late, early, sl, se] = pos.get(j.a)! > pos.get(j.b)! ? [j.a, j.b, j.sa, j.sb] : [j.b, j.a, j.sb, j.sa];
      if (!j.point && (cutSide(late, sl) || cutSide(early, se))) {
        seams.push({ ...j, a: late, b: early, sa: sl, sb: se });
        continue;
      }
      (makeJoins.get(late) ?? makeJoins.set(late, []).get(late)!).push({ ...j, a: late, b: early, sa: sl, sb: se });
    }
  } else if (method) seams.push(...ok);

  // ---- text
  const L: string[] = [];
  const title = (opts.title ?? spec.name ?? 'Motif project').replace(/\n/g, ' ');
  L.push(`title: ${title}`);
  L.push('terms: US');
  L.push('notation: 2');
  const main = plan.designs[Object.values(spec.kinds)[0]?.designs[0]?.id ?? ''] ?? Object.values(plan.designs)[0];
  if (main?.paramsId) L.push(`params: ${main.paramsId}`);
  L.push(`colors: ${palette.map((c) => `${c.key} ${c.name.replace(/[;#,=:]/g, ' ').replace(/\s+/g, ' ').trim() || c.key} ${/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#888888'}`).join('; ')}`);
  if (method && !jayg) L.push(`join: ${method}`);
  else if (jayg) L.push('join: as you go');
  L.push('source: layout planner (core/motif/layout emit.ts)');
  L.push('');
  for (const def of defs) {
    L.push(`piece ${def.name}:`);
    L.push(...bodies.get(def.name)!);
    L.push('');
  }
  const easing = opts.easing ? ', easing' : '';
  const sideWord = (j: J) => (j.picot ? `picot ${j.sa} to picot ${j.sb}` : j.point ? `point ${j.sa} to point ${j.sb}` : `side ${j.sa} to side ${j.sb}`);
  for (const s of order) {
    const parts = [`make ${names[s]}: ${defOf[s]}`];
    const m = remap[s];
    if (m) parts.push(`colours ${Object.entries(m).map(([k, v]) => `${k}=${v}`).join(' ')}`);
    const js = (makeJoins.get(s) ?? []).sort((x, y) => x.sa - y.sa);
    if (js.length) {
      // joins at picots / loops only (spec/project.md 4), for generator-3 designs with such an edge
      const at = joinUnitOf(designOf(s));
      const atWords = at && js.every((j) => !j.point && joinUnitOf(designOf(j.b)) === at) ? ` at ${at}` : '';
      parts.push(`joining ${js.map((j) => `${sideWord(j)} of ${names[j.b]}${atWords}`).join(' and ')}`);
      for (const j of js) {
        if (!j.point) ownSides[s].push(j.sa);
        joins.push({ contact: j.ci, a: j.a, b: j.b, sideA: j.sa, sideB: j.sb, kind: j.point ? 'point' : 'jayg', method: 'as you go' });
      }
    }
    L.push(`${parts.join(', ')}${js.length ? easing : ''}.`);
  }
  if (seams.length) {
    L.push('');
    const seamMethod: CompiledMethod = method && !jayg ? method : 'sc seam';
    const lines = seamLines(seams.map((j) => plan.contacts[j.ci]), seams);
    lines.forEach((grp, li) => {
      L.push(`# Seam line ${li + 1} of ${lines.length}: ${grp.length} side${grp.length === 1 ? '' : 's'}${jayg ? ' (the cut edges of half / quarter motifs cannot be joined as you go)' : ''}`);
      for (const j of grp) {
        const flags = [jayg ? `with ${seamMethod}` : '', mm.blo && !jayg ? 'blo' : ''].filter(Boolean);
        L.push(`seam (${joinKey}): side ${j.sa} of ${names[j.a]} to side ${j.sb} of ${names[j.b]}${flags.length ? `, ${flags.join(', ')}` : ''}${easing}.`);
        joins.push({ contact: j.ci, a: j.a, b: j.b, sideA: j.sa, sideB: j.sb, kind: 'seam', method: seamMethod });
      }
    });
  }
  for (const [why, cis] of words) {
    fallbacks.push({ what: `${cis.length} join${cis.length === 1 ? '' : 's'} in words`, why, slots: [...new Set(cis.flatMap((i) => [contacts[i].a, contacts[i].b]))] });
    for (const i of cis) joins.push({ contact: i, a: contacts[i].a, b: contacts[i].b, sideA: -1, sideB: -1, kind: 'words', why });
  }
  // places: the motif's centre as drawn (join allowance included), rotation clockwise
  if (order.length) {
    L.push('');
    const entries = order.map((s) => { const x = slots[s]; const rot = maps[s]?.rot ?? 0; return `${names[s]} at ${fmt(x.x)},${fmt(x.y)}${rot ? `,${fmt(rot)}` : ''}`; });
    const chunks: string[] = [];
    for (let i = 0; i < entries.length; i += 4) chunks.push(entries.slice(i, i + 4).join('; '));
    L.push(`assembly: place ${chunks.join(';\n  ')}.`);
  }
  // can a border go round it?
  let borderWhy: string | undefined;
  if (!spec.border.enabled) borderWhy = 'no border in this plan';
  else if (active.every((s) => s.shape === 'circle')) borderWhy = 'circles have no straight sides: core/project borders need straight-sided pieces (v0.1)';
  else if (!method || bunting) borderWhy = 'the motifs are not joined into one piece';
  else if (fallbacks.length) borderWhy = 'part of the assembly is joined in words only, so the compiled pieces do not make one closed outline';
  else if (plan.border.loops > 1) borderWhy = `the outline has ${plan.border.loops} separate edges (holes or separate pieces): a compiled border goes round one`;
  else if (plan.tiling.wrap) borderWhy = 'a ring has two edges (top and bottom), not one outline';
  return {
    text: L.join('\n') + '\n', names, order, defs, defOf, maps, joins, fallbacks, method, blo: mm.blo, palette, remap, ownSides, borderWhy, joinKey,
  };
}

/** Seams grouped into long continuous lines (by the line they lie on), each line in order along it. */
function seamLines<T extends { ci: number }>(cs: LayoutContact[], js: T[]): T[][] {
  const by = new Map<string, { phi: number; off: number; list: { t: number; j: T }[] }>();
  cs.forEach((c, k) => {
    const dx = c.q[0] - c.p[0], dy = c.q[1] - c.p[1];
    let phi = Math.atan2(dy, dx); if (phi < 0) phi += Math.PI; if (phi >= Math.PI - 1e-6) phi -= Math.PI;
    if (Math.hypot(dx, dy) < 1e-6) phi = 0;
    const off = -Math.sin(phi) * c.p[0] + Math.cos(phi) * c.p[1];
    const key = `${Math.round(phi * 100)}|${Math.round(off / 5)}`;
    const t = Math.cos(phi) * (c.p[0] + c.q[0]) / 2 + Math.sin(phi) * (c.p[1] + c.q[1]) / 2;
    const g = by.get(key) ?? by.set(key, { phi, off, list: [] }).get(key)!;
    g.list.push({ t, j: js[k] });
  });
  return [...by.values()].sort((a, b) => a.phi - b.phi || a.off - b.off).map((g) => g.list.sort((a, b) => a.t - b.t).map((x) => x.j));
}

export type { Pt };
