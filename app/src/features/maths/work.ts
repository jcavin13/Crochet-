/** The page's heavy work, in a Web Worker (maths.worker.ts): the pattern planned and checked, which is told at once, then the shape. The latest asked for goes first. */
import type { Pattern } from '@/core/graph';
import { planMaths, shapeOf, type MathDesign, type MathPlan, type Shaped } from '@/core/maths';
import { compilePattern } from '@/core/notation';

export interface Made { key: string; plan: MathPlan; pattern: Pattern; problems: string[]; shape: Shaped | null }
export type Answer = { ok: true; made: Made } | { ok: false; message: string };
export interface Ask { id: number; design: MathDesign }
export interface Reply { id: number; answer?: Answer; /** the pattern is there, the shape will follow */ early?: Made; /** how much of the shape is done */ share?: number }

/** What decides the stitches: not the name, nor the colours. */
export const keyOf = ({ title: _t, colours: _c, ...d }: MathDesign): string => {
  const plane = d.piece === 'hyperbolic' || d.piece === 'trumpet', coral = d.piece === 'coral' || d.piece === 'reef';
  return JSON.stringify([d.piece, d.size, d.yarnId, plane ? d.every : 0, coral ? d.curl : 0, d.piece === 'coral' ? d.form : 0, plane || coral ? d.seed : 0]);
};
export async function make(design: MathDesign, pause: () => Promise<boolean>, tell: (r: Omit<Reply, 'id'>) => void = () => {}): Promise<Answer | null> {
  try {
    const plan = planMaths(design), c = compilePattern(plan.text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message);
    if (!c.pattern) return { ok: false, message: problems[0] ?? 'The pattern does not come out.' };
    const made: Made = { key: keyOf(design), plan, pattern: c.pattern, problems, shape: null };
    tell({ early: made }); if (!(await pause())) return null;
    let last = 0; const shape = await shapeOf(plan, { pattern: c.pattern, pause, told: (share) => { if (share - last > 0.05) { last = share; tell({ share }); } } });
    return shape && { ok: true, made: { ...made, shape } };
  } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
}
export function bench(reply: (r: Reply) => void, rest: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))) {
  let front: Ask | null = null, busy = false;
  const work = async () => { if (busy) return; busy = true; while (front) { const one: Ask = front, a = await make(one.design, async () => { await rest(); return front === one; }, (r) => { if (front === one) reply({ id: one.id, ...r }); }); if (front !== one) continue; front = null; if (a) reply({ id: one.id, answer: a }); } busy = false; };
  return { ask(a: Ask) { front = a; void work(); } };
}
