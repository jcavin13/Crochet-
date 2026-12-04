/**
 * The blanket studio's motif blanket as a real multi-piece project (spec/project.md): the studio's
 * grid of squares or hexagons, its colourways cell by cell and its join become a layout plan
 * (core/motif/layout), emitted as notation and compiled — real join stitches or seams, counts and
 * yarn from the compiled project (or exact patches for big blankets). The studio keeps its simple
 * controls; the motif designer's planner is the place for other tilings, borders and designs.
 *
 * Kept out of design.ts on purpose: core/motif/layout imports core/blanket (sample motifs), so
 * designBlanket must not import it back. The worker (features/blanket) calls both.
 */
import type { Pattern } from '../graph/types';
import { DEFAULT_SPEC, checkBadge, checkProject, planLayout, sampleFromRounds, type JoinMethodId, type LayoutSpec, type ProjectTotals } from '../motif/layout';
import type { MotifDesign } from '../motif/types';
import type { BlanketDesign, BlanketSpec } from './design';

export interface MotifProject {
  status: 'ok' | 'mismatch' | 'error' | 'empty';
  /** "Joins checked: 142 joins, 852 join stitches — all sides match" */
  badge: string;
  tone: 'ok' | 'warning' | 'error';
  /** the project notation (definitions, make lines, seams, places) */
  text: string;
  totals?: ProjectTotals;
  scaled: boolean;
  /** compiled project to view (whole, or a corner patch) */
  view?: Pattern;
  viewPatch: boolean;
  errors: string[];
  /** joins kept in words (none for the studio's grids) */
  words: string[];
  guide: { label: string; names: string; text: string }[];
  ms: number;
}

const JOIN: Record<BlanketSpec['motif']['join'], JoinMethodId> = { whip: 'whip-blo', sc: 'sc-ridge', jaygo: 'jayg' };

/** The studio's motif as a MotifDesign whose colour keys are one per colour group of rounds. */
function motifDesign(spec: BlanketSpec, design: BlanketDesign): { d: MotifDesign; maps: Record<string, string>[] } | undefined {
  const plan = design.motif;
  if (!plan) return undefined;
  const style = spec.motif.style;
  const base = sampleFromRounds(style, plan.lines.length, design.params, 'blanket-motif', `${style === 'hexagon' ? 'Hexagon' : style.replace('-', ' ').replace(/^./, (c) => c.toUpperCase())}`);
  // rounds that share their colour in every colourway share a design key
  const sig = plan.lines.map((_, i) => plan.colorways.map((cw) => cw.rounds[i] ?? cw.rounds[0]).join(','));
  const keyOfSig = new Map<string, string>();
  const used = new Set<string>();
  const pal = spec.palette;
  const spare = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((k) => !pal.some((p) => p.key === k));
  const roundKey = sig.map((s, i) => {
    let k = keyOfSig.get(s);
    if (!k) {
      const first = plan.colorways[0].rounds[i] ?? plan.colorways[0].rounds[0];
      k = !used.has(first) ? first : spare.shift() ?? `Z${i}`;
      used.add(k);
      keyOfSig.set(s, k);
    }
    return k;
  });
  const text = [
    `title: ${base.title}`,
    '',
    ...plan.lines.map((l, i) => `${l.label} ${l.label === 'Foundation' ? '' : `${l.n} `}(${roundKey[i]}): ${l.text}. ${l.count}`.replace(/ {2}/g, ' ')),
  ].join('\n');
  const colors = [...new Set(roundKey)].map((k) => {
    const i = roundKey.indexOf(k);
    const pk = plan.colorways[0].rounds[i] ?? plan.colorways[0].rounds[0];
    const p = pal.find((x) => x.key === pk);
    return { key: k, name: p?.name ?? k, hex: p?.hex ?? '#888888' };
  });
  const maps = plan.colorways.map((cw) => Object.fromEntries(roundKey.map((k, i) => [k, cw.rounds[i] ?? cw.rounds[0]])));
  const bands = base.bands.map((b, i) => ({ ...b, colorKey: roundKey[i] ?? b.colorKey }));
  const yarnByColor: Record<string, number> = {};
  const total = Object.values(base.yarnByColor).reduce((a, b) => a + b, 0);
  for (const k of roundKey) yarnByColor[k] = (yarnByColor[k] ?? 0) + total / roundKey.length;
  return { d: { ...base, id: 'blanket-motif', text, colors, bands, yarnByColor }, maps };
}

/** Plan, emit and compile the studio's motif blanket. */
export function motifProject(spec: BlanketSpec, design: BlanketDesign): MotifProject | undefined {
  if (spec.construction !== 'motif' || !design.motif) return undefined;
  const t0 = Date.now();
  const md = motifDesign(spec, design);
  if (!md) return undefined;
  const plan0 = design.motif;
  const hex = plan0.shape === 'hexagon';
  const kinds: LayoutSpec['kinds'] = { A: { designs: [{ id: 'blanket-motif', weight: 1, colorways: md.maps.map((map, i) => ({ id: `cw${i + 1}`, name: `Colourway ${i + 1}`, map })) }], blocks: 'checkerboard' } };
  // the studio's colourway per cell, painted slot by slot (slot keys A:col:row, row 0 at the top)
  const paint: LayoutSpec['paint'] = {};
  plan0.grid.forEach((row, r) => row.forEach((cw, c) => { paint[`A:${c}:${r}`] = { colorway: `cw${cw + 1}` }; }));
  const ls: LayoutSpec = {
    ...DEFAULT_SPEC, name: design.text.match(/^title: (.*)$/m)?.[1] ?? 'Motif blanket', tiling: hex ? 'hex-pointy' : 'square-grid',
    region: { kind: 'rect', cols: spec.motif.cols, rows: spec.motif.rows }, options: {}, mask: [],
    palette: spec.palette.map((p) => ({ key: p.key, name: p.name, hex: p.hex })), kinds, placement: { rule: 'random', seed: spec.motif.seed }, paint,
    join: { method: JOIN[spec.motif.join], color: plan0.joinColor }, border: { enabled: false, rounds: [] }, copies: 1,
  };
  const plan = planLayout(ls, [md.d], design.params);
  const c = checkProject(plan, { params: design.params, noFlatness: true });
  const b = checkBadge(c);
  return {
    status: c.status, badge: b.text, tone: b.tone, text: c.text, totals: c.totals, scaled: c.scaled, view: c.view, viewPatch: c.viewPatch,
    errors: c.errors.slice(0, 5).map((d) => `${d.piece ? `${d.piece}: ` : ''}${d.message}`),
    words: c.emit.fallbacks.map((f) => `${f.what}: ${f.why}`),
    guide: c.guide.map((g) => ({ label: g.label, names: g.names, text: g.text })),
    ms: Date.now() - t0,
  };
}
