// A seeded, varied sample of lace for one audit cycle, plus the control set, which never changes.
//   cd app && npx tsx ../docs/audit/lace-cycles/sample.ts <cycle> [size = 120]
// Writes samples/<cycle>.json (the cycle's pieces) and samples/control.json (the control set). Every piece
// carries its pattern text, so later engine or generator changes cannot change the sample behind our back.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../../../app/src/core/notation/index';
import { paramSetById, paramsFile, type ParamSet } from '../../../app/src/core/params/index';
import { roundLayers } from '../../../app/src/core/sim/index';
import { prng, randomSpec, generateDoily } from '../../../app/src/core/generate/index';
import { randomMandala, generateMandala } from '../../../app/src/core/generate/mandala/index';
import { randomSnowflake, generateSnowflake } from '../../../app/src/core/generate/snowflake/index';
import { generateOval } from '../../../app/src/core/generate/oval';
import { randomMotif, designMotif } from '../../../app/src/core/motif/index';
import { randomEdging, generateEdging } from '../../../app/src/core/edging/index';
import { DEFAULT_SPEC, designBlanket, blanketParams, type BlanketSpec } from '../../../app/src/core/blanket/index';
import { DEFAULT_SPEC as LAYOUT, planLayout, checkProject, sampleMotifs } from '../../../app/src/core/motif/layout/index';
import { generatePixelDesign, writePixelPattern } from '../../../app/src/core/pixel/index';
import { cases } from '../2026-12-22-physics/P2/families';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const OUT = fileURLToPath(new URL('./out/', import.meta.url));
export const SAMPLES = fileURLToPath(new URL('./samples/', import.meta.url));
/**
 * What the piece should do on a blocking board, as far as we know without the solver:
 *   flat  lies flat by its construction (plain disc by the count, corner-to-corner, filet, granny square, solid rows)
 *   made  published or designed to lie flat (vintage pieces, the app's own flat designs): strong hint, not proof
 *   full  deliberately far too many stitches: must not read as flat
 *   tight deliberately far too few
 */
export type Expect = 'flat' | 'made' | 'full' | 'tight' | 'unknown';
export interface Piece { id: string; family: string; src: 'library' | 'corpus' | 'fixture' | 'generated' | 'made up'; expect: Expect; settings?: unknown; nodes: number; hash: string; text: string }

const read = (f: string) => readFileSync(ROOT + f, 'utf8');
export function compile(text: string) {
  const c = compilePattern(text), err = (c.diagnostics ?? []).filter((d) => d.severity === 'error');
  if (!c.pattern || err.length) throw new Error('compile: ' + (err[0]?.message ?? 'no pattern'));
  return c.pattern;
}
function piece(id: string, family: string, src: Piece['src'], expect: Expect, text: string, settings?: unknown): Piece {
  return { id, family, src, expect, settings, nodes: compile(text).graph.nodes.length, hash: createHash('sha1').update(text).digest('hex').slice(0, 10), text };
}

/** Family of a library or corpus piece, from its folder, name and structure. */
function familyOf(file: string, text: string): string {
  const g = compile(text).graph;
  if (g.pieces?.length) return 'project';
  if (/c2c/.test(file)) return 'corner-to-corner';
  if (/data\/pixel/.test(file)) return /filet/.test(file) && /rect/.test(file) ? 'filet and mesh rows' : 'pixel';
  if (/snowflake/.test(file)) return 'snowflake';
  if (/edging|scallop-edging|clover-border|insertion|popcorn-belt/.test(file)) return /filet|insertion/.test(file) ? 'filet and mesh rows' : 'edging';
  if (/presets\/motif/.test(file)) return 'motif';
  if (/presets\/mandala|blanket\/mandala/.test(file)) return 'mandala';
  if (/oval/.test(file)) return 'oval or rectangle in the round';
  if (g.rounds.some((r) => r.kind === 'row')) return 'filet and mesh rows';
  if (roundLayers(g).count > 1) return 'layered petals';
  if (/leaf|leaves|vine|irish|rose|lily|trefoil/.test(file)) return 'leaves and Irish lace';
  return 'doily';
}

// ---- the control set --------------------------------------------------------------------------
const W = 'params: worsted-4_5.0mm\nnotation: 2\n', T = 'params: thread-10_1.5mm\nnotation: 2\n';
const disc = (st: 'sc' | 'dc', first: number, add: number, R: number, head = W, spiral = false) => {
  // first stitches in the ring, add more every round, spread evenly; add = the flat count: sc 6, dc 12
  const tch = st === 'sc' ? 'ch 1, ' : 'ch 3 (does not count as st), ', end = spiral ? '' : ', join';
  let t = `title: plain ${st} disc\n${head}Rnd 1: mr, ${spiral ? '' : tch}${first} ${st} in ring${end}. (${first})\n`;
  for (let r = 2; r <= R; r++) { const k = r - 2, n = first + add * (r - 1); t += `Rnd ${r}: ${spiral ? '' : tch}*${k ? `${st} in next ${k === 1 ? 'st' : k + ' sts'}, ` : ''}2 ${st} in next st* x${add}${end}. (${n})\n`; }
  return t;
};
const rows = (st: 'sc' | 'dc', w: number, n: number) => st === 'sc'
  ? `title: plain sc rectangle\n${W}Row 1: ch ${w + 1}, sc in 2nd ch from hook, sc in each ch across.\nRows 2-${n}: ch 1, sc in each st across.\n`
  : `title: plain dc rectangle\n${W}Foundation: ch ${w + 2}.\nRow 1: dc in 4th ch from hook, dc in each ch across.\nRows 2-${n}: ch 3 (counts as dc), dc in each st across.\n`;
/** open filet mesh: m squares of dc, ch 2, over n rows */
const mesh = (m: number, n: number) => `title: open mesh\n${T}Foundation: ch ${3 * m + 5}.\nRow 1: dc in 8th ch from hook, *ch 2, sk next 2 ch, dc in next ch* x${m - 1}.\nRows 2-${n}: ch 5 (counts as dc, ch 2), *dc in next dc, ch 2* x${m - 1}, dc in last st.\n`;
const full = (fam: string, v: string) => cases.find((c) => c.fam === fam && c.v === v)!.text;

function control(): Piece[] {
  const L = (f: string, expect: Expect, src: Piece['src'] = 'library') => { const t = read(f); return piece(f.replace(/^data\/|^presets\/|^spec\/fixtures\/|\.cro$/g, '').replace(/^presets\//, ''), familyOf(f, t), src, expect, t); };
  const M = (id: string, family: string, expect: Expect, text: string) => piece('made/' + id, family, 'made up', expect, text);
  return [
    M('disc-sc', 'plain disc', 'flat', disc('sc', 6, 6, 10)), M('disc-dc', 'plain disc', 'flat', disc('dc', 12, 12, 6)), M('disc-sc-spiral', 'plain disc', 'flat', disc('sc', 6, 6, 10, T, true)),
    M('rows-sc', 'filet and mesh rows', 'flat', rows('sc', 24, 24)), M('rows-dc', 'filet and mesh rows', 'flat', rows('dc', 24, 12)), M('mesh', 'filet and mesh rows', 'flat', mesh(14, 14)),
    L('data/presets/motif/classic-granny.cro', 'flat'), L('data/presets/motif/solid-granny.cro', 'flat'), L('data/presets/motif/solid-hexagon.cro', 'flat'), L('data/presets/motif/granny-hexagon.cro', 'flat'), L('data/presets/motif/granny-octagon.cro', 'flat'),
    L('data/presets/doily/oval-mat-sc.cro', 'flat'), L('data/pixel/rect-filet-diamond-insertion.cro', 'flat'), L('spec/fixtures/extra/blanket2/c2c_square_5.cro', 'flat', 'fixture'),
    L('data/presets/blanket/c2c-square.cro', 'flat'), L('data/presets/blanket/c2c-stripes.cro', 'flat'),
    L('data/corpus/vintage-mee-doily-column-wheel-10.cro', 'made', 'corpus'), L('data/corpus/vintage-beeton-doyley-mesh-wheel-8.cro', 'made', 'corpus'), L('data/corpus/vintage-beeton-antimacassar-circle-8.cro', 'made', 'corpus'),
    L('data/corpus/vintage-rundall-fan-medallion-4.cro', 'made', 'corpus'), L('data/corpus/vintage-corticelli-1919-oval-cover.cro', 'made', 'corpus'), L('data/corpus/petal-doily-12.cro', 'made', 'corpus'),
    L('data/presets/doily/chain-lace.cro', 'made'), L('data/presets/doily/pineapple-ring.cro', 'made'), L('data/presets/doily/spiderweb.cro', 'made'), L('data/presets/doily/irish-rose.cro', 'made'), L('data/presets/mandala/petal-wheel.cro', 'made'), L('data/presets/mandala/fives.cro', 'made'),
    L('data/presets/snowflake/simple-star.cro', 'made'), L('data/presets/edging/scallop.cro', 'made'), L('data/presets/edging/frame-scallop-2.cro', 'made'),
    L('spec/fixtures/extra/projects/project_granny_2x2_border.cro', 'flat', 'fixture'), L('data/corpus/projects/vintage-priscilla-square-medallion-strip.cro', 'made', 'corpus'),
    M('disc-sc-doubled', 'plain disc', 'full', disc('sc', 6, 6, 6) + 'Rnd 7: ch 1, 2 sc in each st around, join.\nRnd 8: ch 1, 2 sc in each st around, join.\n'), M('rows-doubled', 'filet and mesh rows', 'full', full('rows', 'x2 from Row 7')),
  ];
}

// ---- the cycle's own pieces --------------------------------------------------------------------
type R = () => number;
const pick = <X,>(r: R, xs: readonly X[]): X => xs[Math.floor(r() * xs.length)];
const int = (r: R, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
/** mostly thread for lace, sometimes a thicker yarn */
const yarn = (r: R): ParamSet => paramSetById(pick(r, ['thread-10_1.5mm', 'thread-10_1.5mm', 'fingering-1_2.75mm', 'dk-3_4.0mm', 'worsted-4_5.0mm']))!;
type Gen = { family: string; share: number; expect: Expect; make: (r: R, k: number) => { id: string; text: string; settings: unknown; expect?: Expect } };

/** a doily of chosen layers: the theme round among layers a user could add round it */
const themed = (id: string, themes: string[], centre?: Record<string, unknown>) => (r: R) => {
  const P = yarn(r), sym = int(r, 5, 12), th = pick(r, themes), mid = ['solid', 'mesh', 'spokes', 'vstitch', 'clusters', 'arches', 'shells'];
  const rounds = [{ motif: 'centre', ...(centre ? { params: centre } : {}) }, ...Array.from({ length: int(r, 1, 3) }, () => ({ motif: pick(r, mid) })), { motif: th }, ...Array.from({ length: int(r, 0, 2) }, () => ({ motif: pick(r, mid) })), { motif: pick(r, ['picot', 'fans', 'shells', 'solid']) }];
  const spec: any = { symmetry: sym, rounds, engine: 9, style: { lacy: +r().toFixed(2) }, title: `Audit ${th}` };
  return { id: `${id}-${th}-${sym}`, text: generateDoily(spec, P).text, settings: { params: P.id, ...spec } };
};
const blanket = (r: R, pattern: string, over: Partial<BlanketSpec>, cm: [number, number]) => {
  const paramsId = pick(r, ['worsted-4_5.0mm', 'dk-3_4.0mm']), spec: BlanketSpec = { ...DEFAULT_SPEC, paramsId, body: { pattern }, size: { widthCm: int(r, ...cm), heightCm: int(r, ...cm) }, ...over };
  return { text: designBlanket(spec, blanketParams(paramsId)).text, settings: { paramsId, body: spec.body, size: spec.size, border: spec.border.enabled ? spec.border.layers.map((l) => l.kind) : 'none' } };
};
const border = (r: R): BlanketSpec['border'] => ({ enabled: true, rowEnds: 'auto', edgeCorner: pick(r, ['sc3', 'ch2'] as const), edgeColor: 'E', layers: pick(r, [[{ kind: 'sc' }], [{ kind: 'sc' }, { kind: 'hdc' }], [{ kind: 'sc' }, { kind: 'shell' }], [{ kind: 'picot' }]] as any[][]).map((l: any) => ({ ...l, color: 'E' })) });
const NONE: BlanketSpec['border'] = { ...DEFAULT_SPEC.border, enabled: false, layers: [] };
const pixel = (technique: any, size: (r: R) => object) => (r: R) => {
  const P = yarn(r), seed = int(r, 1, 1e6), o = size(r), grid = generatePixelDesign({ seed, technique, params: P, ...o } as any);
  return { id: `${technique}-${seed}`, text: writePixelPattern(grid, { params: P }).text, settings: { params: P.id, seed, ...o } };
};
const edging = (want: (s: any) => boolean, length: (r: R) => any, more: (r: R) => object = () => ({})) => (r: R) => {
  const P = yarn(r); let seed = int(r, 1, 1e6), s: any = randomEdging(seed);
  for (let k = 0; k < 60 && !want(s); k++) s = randomEdging(++seed);
  const spec = { ...s, length: length(r), ...more(r) };
  const x = generateEdging(spec, P);
  return { id: `edging-${seed}-${spec.length.mode}${spec.crosswise ? '-' + (spec.crosswise.shape ?? 'fan') : ''}`, text: x.text, settings: { params: P.id, spec } };
};
const reps = (a: number, b: number) => (r: R) => ({ mode: 'repeats', repeats: int(r, a, b) });
const frame = (r: R) => ({ mode: 'frame', widthCm: int(r, 8, 16), heightCm: int(r, 8, 16) });
const cross = (r: R) => ({ body: [], edge: undefined, kind: 'edging', crosswise: { band: pick(r, ['solid', 'mesh', 'vstitch']), size: int(r, 2, 6), fan: pick(r, [5, 7, 9]), loop: pick(r, [3, 4, 5]), shape: pick(r, ['fan', 'graduated', 'picot-point', 'shell', 'fan2']) } });
const rand = (r: R) => {
  const P = yarn(r), seed = int(r, 1, 1e6), c = { rounds: [int(r, 6, 9), int(r, 10, 14)] as [number, number], lacy: +r().toFixed(2), symmetry: [4, 16] as [number, number] };
  return { id: `doily-${seed}`, text: generateDoily(randomSpec(seed, { ...c, params: P }), P).text, settings: { params: P.id, seed, ...c } };
};
const mandala = (orders: number[]) => (r: R) => {
  const P = yarn(r), seed = int(r, 1, 1e6), sizeCm = P.id.startsWith('thread') ? int(r, 10, 16) : P.id.startsWith('worsted') ? int(r, 24, 36) : int(r, 16, 24), symmetry = pick(r, orders);
  return { id: `mandala-${symmetry}-${seed}`, text: generateMandala(randomMandala(seed, { symmetry, sizeCm, params: P }), P).text, settings: { params: P.id, seed, symmetry, sizeCm } };
};
/** a doily asked to ruffle: a deliberate frill, far past flat */
const frill = (r: R) => {
  const P = yarn(r), seed = int(r, 1, 1e6), target = { shape: 'ruffle' as const, rounds: int(r, 1, 3), amount: +(0.6 + r() * 0.6).toFixed(2) };
  const g = generateDoily({ symmetry: int(r, 6, 10), engine: 9, target, rounds: [{ motif: 'centre' }, ...Array.from({ length: int(r, 2, 4) }, () => ({ motif: pick(r, ['solid', 'spokes', 'solid'] as const) })), { motif: 'solid' }] }, P);
  const worst = Math.max(...g.rounds.map((x) => x.e));
  if (worst < 0.35) throw new Error('not full enough');
  return { id: `frill-${seed}`, text: g.text, settings: { params: P.id, target, worst: +worst.toFixed(2) } };
};
const project = (tilings: string[]) => (r: R) => {
  const P = paramSetById(pick(r, ['worsted-4_5.0mm', 'dk-3_4.0mm']))!, tiling = pick(r, tilings), all = sampleMotifs(P.id), hex = /hex/.test(tiling);
  const shape = hex ? 'hexagon' : 'square', d = pick(r, all.filter((m: any) => m.shape === shape && !/small|quarter|half/.test(m.id))), cols = int(r, 2, 3), nr = int(r, 1, 3), method = pick(r, ['jayg', 'sc-ridge', 'whip-blo', 'slst'] as const), bord = r() < 0.5;
  const spec: any = { ...LAYOUT, tiling, region: { kind: 'rect', cols, rows: nr }, kinds: { A: { designs: [{ id: d.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } }, options: { straighten: false }, join: { method, color: 'E' }, border: { enabled: bord, rounds: bord ? [{ kind: 'sc', color: 'E' }] : [] } };
  const c = checkProject(planLayout(spec, all, P), { params: P, noFlatness: true });
  return { id: `project-${tiling}-${cols}x${nr}-${method}${bord ? '-border' : ''}-${d.id.replace(/^sample:/, '')}`, text: c.text, settings: { params: P.id, tiling, cols, rows: nr, method, motif: d.id, border: bord } };
};
const motif = (shape: any) => (r: R) => {
  const P = yarn(r), seed = int(r, 1, 1e6), c = { shape, version: 6 as const, lacy: +r().toFixed(2), rounds: [4, int(r, 5, 8)] as [number, number] };
  const d = designMotif(randomMotif(seed, { ...c, params: P }), P);
  return { id: `motif-${shape}-${seed}`, text: d.text, settings: { params: P.id, seed, ...c, plannerSaysFlat: d.flat } };
};

const GENS: Gen[] = [
  { family: 'doily', share: 9, expect: 'made', make: rand },
  { family: 'doily', share: 2, expect: 'made', make: themed('pineapple', ['pineapple']) },
  { family: 'doily', share: 3, expect: 'made', make: themed('relief', ['relief', 'popcorns', 'raised', 'puffs', 'ridges', 'bumps']) },
  { family: 'doily', share: 3, expect: 'made', make: themed('chain-centre', ['net', 'chainmesh', 'pointmesh', 'trellis', 'arches', 'webarches'], { style: 'spoked' }) },
  { family: 'spiral', share: 2, expect: 'flat', make: (r) => { const st = pick(r, ['sc', 'sc', 'dc'] as const), R0 = st === 'sc' ? int(r, 7, 16) : int(r, 5, 9), th = r() < 0.6, edge = pick(r, ['', '*ch 3, sk next st, sc in next st* around', '*ch 5, sk next 2 sts, sc in next st* around']); const n = st === 'sc' ? 6 : 12; return { id: `spiral-${st}-${R0}${edge ? '-loops' : ''}`, text: disc(st, n, n, R0, th ? T : W, true) + (edge ? `Rnd ${R0 + 1}: ${edge}.\n` : ''), settings: { st, rounds: R0, thread: th, edge } }; } },
  { family: 'mandala', share: 2, expect: 'made', make: mandala([7]) }, { family: 'mandala', share: 2, expect: 'made', make: mandala([9]) }, { family: 'mandala', share: 2, expect: 'made', make: mandala([11]) }, { family: 'mandala', share: 3, expect: 'made', make: mandala([5, 6, 8, 10, 12, 15]) },
  { family: 'snowflake', share: 7, expect: 'made', make: (r) => { const P = yarn(r), seed = int(r, 1, 1e6), c = { version: 2 as const, points: pick(r, [6, 6, 6, 5, 8, 12]), ornate: +r().toFixed(2), bold: +r().toFixed(2), spiky: +r().toFixed(2), sizeCm: (P.id.startsWith('thread') ? [6, 11] : [12, 24]) as [number, number] }; return { id: `snowflake-${c.points}-${seed}`, text: generateSnowflake(randomSnowflake(seed, { ...c, params: P }), P).text, settings: { params: P.id, seed, ...c } }; } },
  { family: 'motif', share: 3, expect: 'made', make: motif('square') }, { family: 'motif', share: 3, expect: 'made', make: motif('hexagon') }, { family: 'motif', share: 2, expect: 'made', make: motif('octagon') }, { family: 'motif', share: 2, expect: 'made', make: motif('triangle') },
  { family: 'filet and mesh rows', share: 4, expect: 'flat', make: pixel('rect-filet', (r) => ({ width: int(r, 8, 20), height: int(r, 8, 20) })) },
  { family: 'filet and mesh rows', share: 3, expect: 'flat', make: (r) => { const p = pick(r, ['mesh', 'v', 'moss', 'shell', 'ripple', 'granny']), b = r() < 0.5; return { id: `rows-${p}${b ? '-border' : ''}`, ...blanket(r, p, { border: b ? border(r) : NONE }, [16, 34]), ...(p === 'ripple' ? { expect: 'made' as const } : {}) }; } },
  { family: 'corner-to-corner', share: 2, expect: 'flat', make: pixel('rect-c2c', (r) => ({ width: int(r, 6, 16), height: int(r, 6, 16) })) },
  { family: 'corner-to-corner', share: 2, expect: 'flat', make: (r) => ({ id: 'c2c-border', ...blanket(r, 'c2c', { border: border(r) }, [16, 32]) }) },
  { family: 'edging', share: 4, expect: 'made', make: edging((s) => s.kind === 'edging', reps(5, 12)) },
  { family: 'edging', share: 3, expect: 'made', make: edging(() => true, reps(6, 14), cross) },
  { family: 'edging', share: 3, expect: 'made', make: edging((s) => s.kind === 'edging', frame) },
  { family: 'edging', share: 2, expect: 'made', make: edging((s) => s.edge?.kind === 'rings' || s.body.some((l: any) => l.kind === 'ring-band'), reps(4, 8)) },
  { family: 'oval or rectangle in the round', share: 4, expect: 'flat', make: (r) => { const P = yarn(r), st = pick(r, ['sc', 'hdc', 'dc'] as const), oval = { length: int(r, 8, 30), st, rounds: Array.from({ length: int(r, 2, 7) }, (_, i) => (i > 0 && r() < 0.25 ? { kind: 'beading' as const } : { kind: 'solid' as const, st: pick(r, ['sc', 'hdc', 'dc'] as const) })).concat(r() < 0.4 ? [{ kind: 'picot', every: int(r, 3, 5) } as any] : []) }; return { id: `oval-${oval.length}-${st}`, text: generateOval({ oval }, P).text, settings: { params: P.id, oval } }; } },
  { family: 'oval or rectangle in the round', share: 3, expect: 'flat', make: (r) => { const p = pick(r, ['sc', 'dc', 'hdc', 'granny']); return { id: `rect-${p}-border`, ...blanket(r, p, { border: border(r) }, [14, 30]) }; } },
  { family: 'leaves and Irish lace', share: 4, expect: 'made', make: themed('irish', ['leaves', 'rose', 'picotjoin', 'trefoil', 'gathered', 'lily', 'picotloops']) },
  { family: 'layered petals', share: 3, expect: 'made', make: themed('petals', ['startier', 'petals', 'petalring', 'rose', 'flames']) },
  { family: 'project', share: 4, expect: 'made', make: project(['square-grid', 'square-grid', 'square-brick']) }, { family: 'project', share: 2, expect: 'made', make: project(['hex-pointy', 'hex-flat']) },
  { family: 'pixel', share: 2, expect: 'flat', make: pixel('rect-relief', (r) => ({ width: int(r, 12, 24), height: int(r, 10, 20) })) }, { family: 'pixel', share: 1, expect: 'flat', make: pixel('rect-tapestry', (r) => ({ width: int(r, 14, 30), height: int(r, 14, 30) })) },
  { family: 'pixel', share: 2, expect: 'made', make: pixel('round-filet', (r) => ({ rings: int(r, 6, 11) })) }, { family: 'pixel', share: 1, expect: 'made', make: pixel('round-tapestry', (r) => ({ rings: int(r, 8, 16) })) }, { family: 'pixel', share: 1, expect: 'made', make: pixel('round-relief', (r) => ({ rings: int(r, 6, 10) })) },
  { family: 'large', share: 1, expect: 'flat', make: (r) => ({ id: 'large-rows', ...blanket(r, pick(r, ['dc', 'granny', 'c2c']), { border: border(r) }, [46, 58]) }) },
  { family: 'large', share: 1, expect: 'made', make: (r) => { const P = paramSetById('worsted-4_5.0mm')!, seed = int(r, 1, 1e6), sizeCm = int(r, 60, 75); return { id: `large-mandala-${seed}`, text: generateMandala(randomMandala(seed, { sizeCm, params: P }), P).text, settings: { params: P.id, seed, sizeCm } }; } },
  { family: 'too full', share: 3, expect: 'full', make: frill },
  { family: 'too full', share: 3, expect: 'full', make: (r) => { const c = pick(r, cases.filter((c) => c.want === 'full')); return { id: `full-${c.fam}-${c.v}`.replace(/[^\w.+-]+/g, '-'), text: c.text, settings: { from: 'P2/families.ts' } }; } },
];
/** how many library and corpus pieces of each family */
const LIB: Record<string, number> = { doily: 9, mandala: 4, snowflake: 2, motif: 6, 'filet and mesh rows': 2, edging: 5, 'oval or rectangle in the round': 1, 'leaves and Irish lace': 3, 'layered petals': 3, project: 2, pixel: 1 };
const MAX = 3000, LARGE = 3, LARGEST = 7000;

function cyclePieces(cycle: number, size: number): Piece[] {
  const taken = new Set(control().map((p) => p.hash)), out: Piece[] = []; let large = 0;
  const per = (Object.values(LIB).reduce((a, b) => a + b, 0) + GENS.reduce((a, g) => a + g.share, 0)) / size;
  const keep = (p: Piece) => {
    if (taken.has(p.hash) || p.nodes > LARGEST || (p.nodes > MAX && large >= LARGE)) return false;
    if (p.nodes > MAX) large++;
    while (out.some((q) => q.id === p.id)) p.id += "'";
    taken.add(p.hash); out.push(p); return true;
  };
  // library and corpus: a different stretch of one fixed shuffle each cycle, so cycles do not repeat pieces while the family lasts
  const files: string[] = [];
  for (const d of ['data/presets/doily', 'data/presets/mandala', 'data/presets/snowflake', 'data/presets/motif', 'data/presets/edging', 'data/corpus', 'data/corpus/projects', 'data/pixel', 'spec/fixtures/extra/projects']) for (const f of readdirSync(ROOT + d).sort()) if (f.endsWith('.cro')) files.push(`${d}/${f}`);
  const r0 = prng(20261222); for (let i = files.length - 1; i > 0; i--) { const j = Math.floor(r0() * (i + 1)); [files[i], files[j]] = [files[j], files[i]]; }
  const byFam = new Map<string, string[]>();
  for (const f of files) { const fam = familyOf(f, read(f)); (byFam.get(fam) ?? byFam.set(fam, []).get(fam)!).push(f); }
  for (const [fam, share] of Object.entries(LIB)) {
    const fs = byFam.get(fam) ?? [], want = Math.max(1, Math.round(share / per)); let got = 0;
    for (let k = 0; k < fs.length && got < want; k++) {
      const f = fs[((cycle - 1) * want + k) % fs.length], t = read(f);
      if (keep(piece(f.replace(/^data\/(presets\/)?|^spec\/fixtures\/extra\/|\.cro$/g, ''), fam, f.includes('/corpus') ? 'corpus' : f.startsWith('spec') ? 'fixture' : 'library', /bowl|ruffle|tatting|ball|cup-basket|cosy/.test(f) ? 'unknown' : 'made', t))) got++;
    }
  }
  // fresh designs
  GENS.forEach((g, gi) => {
    const want = Math.max(1, Math.round(g.share / per));
    for (let k = 0, tries = 0; k < want && tries < 12 * want; tries++) {
      const r = prng(cycle * 1000003 + gi * 10007 + tries * 101 + 17);
      try { const x = g.make(r, k); if (keep(piece('new/' + x.id, g.family, 'generated', x.expect ?? g.expect, x.text, x.settings))) k++; } catch (e: any) { if (process.env.LACE_DEBUG) console.error(g.family, e.message.slice(0, 160)); }
    }
  });
  return out;
}

if (process.argv[1]?.endsWith('sample.ts')) {
  const cycle = Number(process.argv[2]), size = Number(process.argv[3] ?? 120), t0 = Date.now();
  if (!(cycle >= 1)) { console.error('usage: sample.ts <cycle 1, 2, 3 …> [size]'); process.exit(1); }
  mkdirSync(SAMPLES, { recursive: true });
  // a sample is drawn once and committed: drawn again after a generator changed it would be another sample
  if (existsSync(`${SAMPLES}${cycle}.json`) && !process.argv.includes('--again')) { console.error(`samples/${cycle}.json is there already; --again draws it anew`); process.exit(1); }
  const c = control(); if (!existsSync(SAMPLES + 'control.json') || process.argv.includes('--again')) writeFileSync(SAMPLES + 'control.json', JSON.stringify(c, null, 1));
  const s = cyclePieces(cycle, size); writeFileSync(`${SAMPLES}${cycle}.json`, JSON.stringify(s, null, 1));
  const n: Record<string, number> = {}; for (const p of s) n[`${p.family} (${p.src === 'generated' ? 'new' : 'library'})`] = (n[`${p.family} (${p.src === 'generated' ? 'new' : 'library'})`] ?? 0) + 1;
  console.log(`control ${c.length} pieces; cycle ${cycle}: ${s.length} pieces, ${s.filter((p) => p.nodes > MAX).length} over ${MAX} stitches, median ${s.map((p) => p.nodes).sort((a, b) => a - b)[s.length >> 1]}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(n); void paramsFile;
}
