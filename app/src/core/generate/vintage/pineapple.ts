/**
 * Pineapple panel with multiplying shell columns (docs/round_catalogue.md #1, #2; The Priscilla
 * Crochet Book: Centrepieces and Doilies, 1915, the doily of "Figure 71", Rnds 5–15). The version
 * the notation writes today: the tips are worked as the last rounds of the layer, not finished
 * separately in short rows.
 *
 *   round 1  in two loops of each repeat: a shell `(2 dc, ch 1, 2 dc)` and a fan of m + 1 dc with
 *            ch 1 between (the pineapple's base: m meshes), ch b between them
 *   round k  the shell column: a shell in every shell (over), or also a shell in the space between
 *            two shells (between), or one shell split into two (split) — 1 → 2 → 3 shells …;
 *            ch b (a bridge), sc in each mesh of the panel with ch 3 between (one mesh fewer
 *            each round), ch b
 *
 * The panel tightens (a mesh fewer a round) while the column widens and the bridges lengthen (P13:
 * the bars grow by a chain a round); the planner chooses the column move and the bridge per round
 * for flatness.
 */
import type { Entry, Item, Op, ParamValue, RoundParams } from '../types';
import { P, num, range, st, type Candidate, type Motif, type MotifCtx } from '../motifkit';

const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const fmtCh = (v: ParamValue) => `ch ${v}`;
const SHELL: Item[] = [st(P('dc'), 2), { k: 'ch', n: 1 }, st(P('dc'), 2)];

/** One repeat read as: a column of shells (with the gaps between), a bridge, the panel, a bridge. */
function readRepeat(e: Entry[]): { shells: number; gaps: number[]; b1: number; panel: number[]; b2: number } | null {
  let i = 0;
  const isShell = (k: number) => e[k]?.kind === 'st' && e[k + 1]?.kind === 'st' && e[k + 2]?.kind === 'sp' && (e[k + 2] as { len: number }).len === 1 && e[k + 3]?.kind === 'st' && e[k + 4]?.kind === 'st';
  let shells = 0;
  const gaps: number[] = [];
  while (isShell(i)) {
    shells++;
    i += 5;
    if (e[i]?.kind === 'sp' && isShell(i + 1)) { gaps.push((e[i] as { len: number }).len); i++; }
  }
  if (!shells || e[i]?.kind !== 'sp') return null;
  const b1 = (e[i] as { len: number }).len;
  i++;
  // the panel: st (sp st)*
  const panel: number[] = [];
  if (e[i]?.kind !== 'st') return null;
  i++;
  while (e[i]?.kind === 'sp' && e[i + 1]?.kind === 'st') { panel.push((e[i] as { len: number }).len); i += 2; }
  if (e[i]?.kind !== 'sp' || i + 1 !== e.length) return null;
  return { shells, gaps, b1, panel, b2: (e[i] as { len: number }).len };
}

const pineapple: Motif = {
  id: 'pineapple', label: 'Pineapple panel', texture: 'lacy', accepts: ['lace'],
  blurb: 'A fan of dc becomes a pineapple: each round works an sc in every mesh of it with ch 3 between, one mesh fewer, while a column of shells beside it grows — shell over shell, or a new shell between two — and the chains bridging them lengthen. Needs two loops a repeat below.',
  params: [
    { key: 'm', label: 'Meshes at the base', values: range(3, 8) },
    { key: 'rounds', label: 'Rounds', values: range(2, 8) },
    { key: 'mesh', label: 'Mesh', values: [2, 3, 4], format: fmtCh },
    { key: 'b', label: 'Bridge', values: range(2, 9), format: fmtCh },
    { key: 'move', label: 'Shell column', values: ['over', 'between', 'split'], format: (v) => (v === 'between' ? 'a new shell between two' : v === 'split' ? 'one shell split in two' : 'shell over shell') },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Doily ("Figure 71")', slug: '', rounds: 'Rnds 5–15; not transcribed into the corpus yet' },
  span: (f) => num(f.rounds, 5),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 5;
    const prev = ctx.prev.entries;
    if (step === 0) {
      const sps = prev.filter((x) => x.kind === 'sp');
      if (sps.length !== 2 || prev.some((x) => x.kind !== 'sp' && x.kind !== 'st')) return out;
      for (const m of vals(fixed, 'm', range(3, 8)).map(Number)) {
        // the panel must last the layer: a mesh fewer each round, at least one sc at the tip
        if (m - (span - 1) < 0) continue;
        for (const b of vals(fixed, 'b', range(2, 6)).map(Number)) {
          const fan: Item[] = [];
          for (let k = 0; k <= m; k++) { if (k) fan.push({ k: 'ch', n: 1 }); fan.push(st(P('dc'))); }
          const ops: Op[] = [];
          let n = 0;
          for (const x of prev) {
            if (x.kind === 'st') continue;
            ops.push({ k: 'into', place: { to: 'sp', len: (x as { len: number }).len }, items: n === 0 ? SHELL : fan }, { k: 'ch', n: b });
            n++;
          }
          out.push({ params: { m, b }, ops, cost: 0.02 * Math.abs(m - 6) + 0.02 * Math.abs(b - 3) });
        }
      }
      return out;
    }
    const r = readRepeat(prev);
    if (!r) return out;
    const M = r.panel.length;
    if (M < 1) return out;
    const moves = vals(fixed, 'move', ['over', 'between', 'split']).filter((mv) => (mv === 'split' ? r.shells === 1 : mv === 'between' ? r.shells >= 2 : true));
    for (const move of moves) {
      for (const b of vals(fixed, 'b', range(Math.max(2, r.b1 - 1), Math.min(9, r.b1 + 3))).map(Number)) {
        for (const mesh of vals(fixed, 'mesh', [2, 3, 4]).map(Number)) {
          const ops: Op[] = [];
          // the column
          // (the stitches passed on the way to the next space go unsaid: `in next ch-1 sp`)
          for (let s = 0; s < r.shells; s++) {
            ops.push({ k: 'into', place: { to: 'sp', len: 1 }, items: SHELL });
            if (move === 'split') ops.push({ k: 'ch', n: 1 }, { k: 'into', place: { to: 'same' }, items: SHELL });
            if (s < r.shells - 1) {
              const g = r.gaps[s];
              if (move === 'between') ops.push({ k: 'ch', n: 1 }, { k: 'into', place: { to: 'sp', len: g }, items: SHELL }, { k: 'ch', n: 1 });
              else ops.push({ k: 'ch', n: Math.max(1, g) }, { k: 'skipSp', len: g });
            }
          }
          // bridge, the panel (a mesh fewer), bridge
          ops.push({ k: 'ch', n: b }, { k: 'skipSp', len: r.b1 });
          r.panel.forEach((len, k) => {
            if (k) ops.push({ k: 'ch', n: mesh });
            ops.push({ k: 'into', place: { to: 'sp', len }, items: [st(P('sc'))] });
          });
          ops.push({ k: 'ch', n: b }, { k: 'skipSp', len: r.b2 });
          // P13: the bridges lengthen by about a chain a round; the source alternates over and between
          const cost = 0.03 * Math.abs(b - r.b1 - 1) + 0.02 * Math.abs(mesh - 3) + (move === 'over' ? 0 : 0.02);
          out.push({ params: { move, b, mesh }, ops, cost });
        }
      }
    }
    return out;
  },
};

export const PINEAPPLE_MOTIFS = { pineapple };
