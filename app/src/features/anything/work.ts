/**
 * The page's heavy work, in a Web Worker (anything.worker.ts): the drawing or model cut into parts, the pattern written and checked, then put
 * together in 3D from its text and compared with what was wished for. Always the latest wish: an earlier one is dropped.
 */
import { compareOutline, compareSurface, layAsPlanned, modelOf, planDrawing, planModel, readBack, readModel, shadow, ShapeError, tallerBy, shaping, skin, stoodUp, type AnyPlan, type Build, type DrawnPlan, type Likeness, type Making, type ModelPlan, type P2, type Skin, type Soup, type Stood } from '@/core/anything';
import type { Pattern } from '@/core/graph';
import type { ClosedSurface, Network, StuffReport } from '@/core/sim';

export type Wish = { from: 'drawing'; line: P2[]; build: Build } | { from: 'model'; /** a model to try, or the number of a file that was handed over */ model: string; stood: Stood };
export interface Ask { id: number; wish: Wish; making: Making }
export type Order = { file: string; name: string; data: ArrayBuffer } | Ask;

export interface Mesh { X: Float32Array; T: Uint32Array }
/** (what is sent to the page: nothing that cannot be copied) */
export type SentPlan = Omit<AnyPlan, 'parts' | 'turned'> & { parts: { name: string; def: string; kind: number; bent: boolean }[] };
export interface Made {
  key: string;
  plan: SentPlan; pattern: Pattern; problems: string[];
  drawing?: { build: 'parts' | 'turned'; both: boolean; seen: DrawnPlan['seen'] };
  /** from the frame the piece is held in to the picture: x right, y up, z towards the viewer */
  rotation: number[];
  shape: { network: Network; surfaces: ClosedSurface[]; positions: Float32Array; report: StuffReport } | null;
  /** how near it comes, and the wish laid over the piece: lines (six numbers each), or a surface */
  likeness?: Likeness; lines?: Float32Array; over?: Mesh;
}
export type Reply = { id: number } & ({ say: string } | { seen: Mesh; up?: 'y' | 'z' } | { made: Made; done: boolean } | { error: string });

/** Beyond this many stitches there is a pattern, but no picture. */
export const TOO_MANY = 16000;
/** What decides the stitches: not the name nor the colours, only how many. */
export const keyOf = (a: Omit<Ask, 'id'>): string => JSON.stringify([a.wish, a.making.sizeCm, a.making.yarnId, a.making.gauge ?? null, a.making.hookMm ?? null, a.making.colours.length, !!a.making.icing]);

const files = new Map<string, Soup>(), tried = new Map<string, Float64Array>();
export function takeFile(f: { file: string; name: string; data: ArrayBuffer }): Soup { const s = readModel(f.name, f.data); files.clear(); files.set(f.file, s); return s; }
const meshOf = (s: Skin): Mesh => ({ X: Float32Array.from(s.X), T: Uint32Array.from(s.T) });

/** One wish from beginning to end; `pause` lets other things happen between and says whether to go on. */
export async function make(ask: Ask, tell: (r: Reply) => void, pause: () => Promise<boolean>, step = 40): Promise<void> {
  const { id, wish, making } = ask, key = keyOf(ask);
  try {
    let drawn: DrawnPlan | null = null, model: ModelPlan | null = null, plan: AnyPlan;
    if (wish.from === 'drawing') { drawn = planDrawing(wish.line, making, wish.build); plan = drawn.plan; }
    else {
      let soup = files.get(wish.model);
      const t = modelOf(wish.model); if (!soup && t) { let T = tried.get(t.id); if (!T) tried.set(t.id, T = t.make()); soup = { T, up: 'z' }; }
      if (!soup) throw new ShapeError('Open the file once more: models are not kept.');
      model = planModel(stoodUp(soup, wish.stood, making.sizeCm), making, (say) => tell({ id, say }), (s) => tell({ id, seen: meshOf(s) })); plan = model.plan;
    }
    if (!(await pause())) return;
    if (drawn?.build === 'turned' && plan.stitches <= TOO_MANY) {
      // stuffing pulls a stepped outline together: tried once, and worked taller where it comes out too low
      const job = shaping(readBack(plan.text).pattern, plan.params); while (job.run(performance.now() + step) === 'running') if (!(await pause())) return;
      const got = skin(job.result()), taller = tallerBy(drawn.outline.line.map(drawn.toView), shadow(got, 0, 2));
      if (taller !== 1 && wish.from === 'drawing') { drawn = planDrawing(wish.line, making, wish.build, { taller }); plan = drawn.plan; }
      if (!(await pause())) return;
    }
    const { pattern, problems } = readBack(plan.text), { parts, turned: _t, ...rest } = plan;
    void _t;
    const made: Made = {
      key, pattern, problems, plan: { ...rest, parts: parts.map((p) => ({ name: p.name, def: p.def.name, kind: p.kind, bent: !!p.at })) }, shape: null, rotation: model ? [...model.back[0], ...model.back[2], ...model.back[1].map((v) => -v)] : rolled(drawn!),
      ...(drawn ? { drawing: { build: drawn.build, both: drawn.both, seen: drawn.seen } } : {}),
    };
    tell({ id, made, done: plan.stitches > TOO_MANY });
    if (plan.stitches > TOO_MANY) return;
    const job = shaping(pattern, plan.params);
    while (job.run(performance.now() + step) === 'running') if (!(await pause())) return;
    if (!(await pause())) return;
    const got = layAsPlanned(job.result(), parts.length === 1 ? parts[0].at : undefined), T = skin(got), positions = Float32Array.from(got.positions);
    // (the parts' own networks have done their work; with them it could not be sent to the page)
    const { course: _c, ...plain } = got.network, network = (got.network.project ? { ...plain, project: { ...got.network.project, nets: [] } } : plain) as Network, shape = { network, surfaces: got.surfaces, positions, report: got.report };
    void _c;
    if (drawn) {
      const u = drawn.view === 'front' ? 0 : 1, { likeness, moved } = compareOutline(drawn.outline.line.map(drawn.toView), shadow(T, u, 2)), lines = new Float32Array(6 * moved.length);
      // in the middle of the piece, seen from the front
      const deep = middle(T, 1 - u);
      moved.forEach((p, k) => { const q = moved[(k + 1) % moved.length]; lines.set(u ? [deep, p[0], p[1], deep, q[0], q[1]] : [p[0], deep, p[1], q[0], deep, q[1]], 6 * k); });
      tell({ id, made: { ...made, shape, likeness, lines }, done: true });
    } else { const { likeness, moved } = compareSurface(model!.wish, T); tell({ id, made: { ...made, shape, likeness, over: meshOf(moved) }, done: true }); }
  } catch (e) { if (!(e instanceof ShapeError)) console.error(e); tell({ id, error: e instanceof ShapeError ? e.message : 'This one did not work out. Try another size, or a simpler shape.' }); }
}
const middle = (T: Float64Array, d: number) => { let a = Infinity, b = -Infinity; for (let k = d; k < T.length; k += 3) { a = Math.min(a, T[k]); b = Math.max(b, T[k]); } return (a + b) / 2; };
/** The held piece in the picture, turned to lie as it was drawn. */
function rolled(d: DrawnPlan): number[] {
  const c = Math.cos(d.roll), s = Math.sin(d.roll), right = d.view === 'front' ? [1, 0, 0] : [0, 1, 0], up = [0, 0, 1], out = d.view === 'front' ? [0, -1, 0] : [1, 0, 0];
  return [...right.map((v, k) => c * v - s * up[k]), ...right.map((v, k) => s * v + c * up[k]), ...out];
}

/** Takes orders one after the other; only the latest wish is worked on. */
export function bench(tell: (r: Reply) => void, rest: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))) {
  let next: Ask | null = null, busy = false;
  const go = async () => { if (busy) return; busy = true; while (next) { const one = next; await rest(); if (next !== one) continue; await make(one, tell, async () => { await rest(); return next === one; }); if (next === one) next = null; } busy = false; };
  return (o: Order) => {
    if ('file' in o) { try { const s = takeFile(o); tell({ id: -1, say: s.up }); } catch (e) { tell({ id: -1, error: e instanceof ShapeError ? e.message : 'This file could not be read. It seems to be damaged.' }); } return; }
    next = o; void go();
  };
}
