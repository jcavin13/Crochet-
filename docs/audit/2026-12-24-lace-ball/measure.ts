/**
 * Every design of the lace ball designer put on a balloon by the app's own "On a ball" view (core/sim/onBall.ts): the size it
 * comes out at against the size asked for, the rounds it finds too narrow or too full, the most stretched link.
 * (The designer takes the size it writes from the same view, so "said" and "balloon" must agree; that is a check of the text, not
 * of the size. Whether real thread comes out so is not known: nobody has made one.)
 *
 * From `app/`:
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts              every design
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts <id> …       those, round by round
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts seeds 1 24   "Surprise me"
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts all          every idea, way, form and a few sizes and repeats
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts latitude     how the rounds lie from the pole to the equator, all designs together
 *   OUT=dir …                                                          also writes the patterns
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { BALL_STYLES, FORMS, IDEAS, planBall, randomPlan, WAYS, type BallDesign, type BallPlan } from '../../../app/src/core/ball';
import { ballOf, setupBall, type BallReport } from '../../../app/src/core/sim/onBall';
import { compiled, netOf, simConfig, yarnThickness } from '../2026-12-24-on-a-ball/lib';

export function onBalloon(p: BallPlan): BallReport | string {
  const { graph, params } = compiled(p.text), net = netOf(graph, params), is = ballOf(net);
  if (!is.ok) return `no ball: ${is.reason}${is.open === undefined ? '' : ` ${is.open.toFixed(2)}`}`;
  const job = setupBall(net, simConfig, { thread: yarnThickness(params) });
  job.run();
  return job.report()!;
}
const pct = (x: number, d = 1) => (100 * x).toFixed(d);
/** Against the size asked for. */
export const off = (p: BallPlan, r: BallReport) => r.diameter / 10 / p.design.diameterCm - 1;
function show(id: string, of: BallDesign | (() => BallPlan), long: boolean): { off: number; faults: number } | null {
  let p: BallPlan; try { p = typeof of === 'function' ? of() : planBall(of); } catch (e) { console.log(`${id.padEnd(17)} not made: ${(e as Error).message.slice(0, 90)}`); return null; }
  const d = p.design;
  if (process.env.OUT) { mkdirSync(process.env.OUT, { recursive: true }); writeFileSync(`${process.env.OUT}/${id}.cro`, p.text); }
  const r = onBalloon(p), name = (k: number) => (d.construction === 'halves' && k >= p.rounds.length ? `${k - p.rounds.length + 1}b` : `${k + 1}`);
  if (typeof r === 'string') { console.log(`${id.padEnd(17)} ${r}`); return { off: NaN, faults: 1 }; }
  const w = r.pull.worst;
  console.log(`${id.padEnd(17)} ${d.construction.padEnd(9)} asked ${d.diameterCm} said ${p.finishedCm.toFixed(1)} balloon ${(r.diameter / 10).toFixed(1)} (${(r.from / 10).toFixed(1)} to ${r.to ? (r.to / 10).toFixed(1) : '-'}) cm, ${pct(off(p, r)).padStart(4)} %  ${String(p.stitches).padStart(4)} sts ${String(Math.ceil(p.threadM)).padStart(2)} m  worst ${pct(w.stretch)} %${r.narrow.length ? `  NARROW ${r.narrow.map(name).join(' ')}` : ''}${r.full.length ? `  FULL ${r.full.map(name).join(' ')}` : ''}${r.insideOut ? '  INSIDE OUT' : ''}`);
  if (long) for (const b of r.pull.rounds.slice(0, p.rounds.length)) { const q = p.rounds[b.round]; console.log(`   ${String(q.n).padStart(2)} ${q.zone.padEnd(12)} lies ${b.from.toFixed(0).padStart(3)} deg from the pole  stretched ${pct(b.stretch).padStart(5)} %${b.along === undefined ? '            ' : ` (${pct(b.along).padStart(5)} along)`}  planned width ${pct(q.tier.width / q.tier.arc, 0).padStart(3)} % of the room there  ${q.tier.spots.slice(0, 26).map((x) => (x.e.kind === 'st' ? x.e.type : `ch${x.e.len}`)).join(' ')}`); }
  return { off: off(p, r), faults: r.narrow.length + r.full.length };
}
if (/measure\.ts$/.test(process.argv[1] ?? '')) {
  const [what, a, z] = process.argv.slice(2), all: ({ off: number; faults: number } | null)[] = [];
  if (what === 'seeds') for (let k = +a; k <= +z; k++) { const p = randomPlan(k), d = p.design; all.push(show(`${k} ${d.idea} ${d.order}${d.form ? `/${d.form}` : ''}`, () => p, false)); }
  else if (what === 'all') { for (const idea of IDEAS) if (!a || a === idea) for (const construction of WAYS[idea]) for (let form = 0; form < (FORMS[idea]?.length ?? 1); form++) for (const diameterCm of [6.5, 8, 9.5]) for (const order of idea === 'ribbon' ? [15, 17] : idea === 'net' ? [16, 19] : [6, 8, 12]) all.push(show(`${idea} ${order}/${form}`, { ...BALL_STYLES[0].design, idea, construction, form, diameterCm, order }, false)); }
  else if (what === 'latitude') {
    // rounds sorted by how far from the nearer pole they lie on the balloon; the last round of a whole ball is drawn together by hand and left out
    const belts = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 90.01]].map(([lo, hi]) => ({ lo, hi, width: [] as number[], stretch: [] as number[], most: [] as { x: number; id: string; n: number }[] }));
    for (const s of BALL_STYLES) {
      const p = planBall(s.design), r = onBalloon(p); if (typeof r === 'string') continue;
      for (const b of r.pull.rounds.slice(0, p.rounds.length)) {
        if (b.shut || (s.design.construction !== 'halves' && b.round >= p.rounds.length - 1)) continue;
        const t = p.rounds[b.round].tier, at = Math.min(b.from, 180 - b.from), belt = belts.find((x) => at >= x.lo && at < x.hi)!;
        belt.width.push(t.width / t.arc); belt.stretch.push(b.stretch); belt.most.push({ x: b.stretch, id: s.id, n: b.round + 1 });
      }
    }
    const mean = (xs: number[]) => xs.reduce((a2, x) => a2 + x, 0) / xs.length;
    for (const b of belts) { const m = b.most.sort((x, y) => y.x - x.x)[0]; console.log(`${b.lo} to ${Math.round(b.hi)} deg from the pole: ${String(b.width.length).padStart(3)} rounds; planned width ${pct(Math.min(...b.width), 0)} to ${pct(Math.max(...b.width), 0)} % of the room, ${pct(mean(b.width), 0)} on average; stretched ${pct(mean(b.stretch))} % on average, ${pct(Math.min(...b.stretch))} to ${pct(Math.max(...b.stretch))} (most: ${m.id} round ${m.n})`); }
  }
  else for (const s of BALL_STYLES) if (!what || process.argv.slice(2).includes(s.id)) all.push(show(s.id, s.design, !!what));
  const ok = all.filter((x) => x !== null), sizes = ok.map((x) => x.off).filter((x) => !Number.isNaN(x));
  if (ok.length > 1) console.log(`${ok.length} balls: size against the size asked ${pct(Math.min(...sizes))} to ${pct(Math.max(...sizes))} %, ${sizes.filter((x) => Math.abs(x) > 0.03).length} off by more than 3 %; ${ok.filter((x) => x.faults).length} with a round named`);
}
