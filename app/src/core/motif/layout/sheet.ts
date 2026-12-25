/**
 * The project sheet as plain text ("copy as text"): size, what to make, yarn per colour, the
 * motif patterns, joining and border. Built from a LayoutPlan; pure.
 */
import { ballsNeeded, formatLength, formatMass, type YarnUnits } from '../../yarn';
import type { LayoutPlan } from './plan';
import { acrossDown } from './tilings';
import { compressSteps } from './compressSteps';

const len = (mm: number, units: 'cm' | 'in') => (units === 'cm' ? `${(mm / 10).toFixed(1)} cm` : `${(mm / 25.4).toFixed(1)} in`);

export function hoursText(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1) : Math.round(h)} h`;
}

export function projectText(plan: LayoutPlan, opts: { yarnUnits?: YarnUnits } = {}): string {
  const u = plan.spec.units;
  const yu = opts.yarnUnits ?? 'metric';
  const L: string[] = [];
  const name = (k: string) => plan.colors[k]?.name ?? k;
  L.push(plan.spec.name.toUpperCase(), '');
  L.push(`Finished size: ${len(plan.size.widthMm, u)} × ${len(plan.size.heightMm, u)}${plan.size.borderMm ? ` (with a ${len(plan.size.borderMm, u)} border)` : ''}.`);
  L.push(`Layout: ${plan.tiling.name}${plan.region.kind === 'rect' ? `, ${acrossDown(plan.tiling.id, plan.region).join(' × ')}` : `, ${plan.region.kind} of ${plan.region.n}`}. ${plan.totals.pieces} pieces${plan.spec.copies > 1 ? ` (${plan.spec.copies} panels)` : ''}.`);
  L.push(`About ${plan.totals.stitches.toLocaleString('en')} stitches; roughly ${hoursText(plan.totals.minutes.total)} at ${plan.spec.pace} stitches a minute.`, '');
  L.push('MAKE');
  for (const r of plan.totals.rows) L.push(`  [ ] ${r.count} × ${r.designTitle}${r.partLabel ? ` — ${r.partLabel.toLowerCase()}` : ''}, ${r.colorwayName}${r.colorway ? ` (${Object.entries(r.colors).map(([k, c]) => `${k}: ${c.name}`).join(', ')})` : ''}`);
  L.push('');
  const y = plan.yarn;
  const ry = y.yarn!;
  L.push(`YARN (${ry.label}; ${y.status}, ±${Math.round((ry.band.high - 1) * 100)} %; buy with ${Math.round(ry.allowance * 100)} % allowance)`);
  for (const [k, a] of Object.entries(y.byColor ?? {}).sort((p, q) => q[1].meters - p[1].meters)) {
    const b = ballsNeeded((a.grams ?? 0) * (1 + ry.allowance), ry.ballGrams);
    L.push(`  ${name(k)}: ${formatLength(a.meters, yu)}, ${formatMass(a.grams ?? 0, yu)} → ${b.balls} ball${b.balls === 1 ? '' : 's'} of ${formatMass(ry.ballGrams, yu)}`);
  }
  L.push(`  In all: ${formatLength(y.net.meters, yu)} (motifs ${formatLength(plan.totals.meters.motifs, yu)}, joins ${formatLength(plan.totals.meters.joins, yu)}, border ${formatLength(plan.totals.meters.border, yu)}).`, '');
  L.push('MOTIFS');
  const used = [...new Set(plan.totals.rows.map((r) => r.design))];
  for (const id of used) {
    const d = plan.designs[id];
    if (!d) continue;
    L.push(`-- ${d.title} (${len(2 * d.edge.apothemMm, u)} across; ${d.edge.stitchesPerSide} ${d.edge.stitch} per side) --`);
    L.push(...d.text.split('\n').filter((l) => l.trim() && !/^(title|colors):/i.test(l)));
    L.push('');
  }
  const j = plan.joining;
  L.push(`JOINING: ${j.method.name}`);
  L.push(`  ${j.seams} seams (${len(j.seamMm, u)} in all)${j.pointJoins ? `, ${j.pointJoins} touch points` : ''}, colour ${name(plan.spec.join.color)}.`);
  for (const s of j.perSeam) L.push(`  ${s.label} (×${s.count}): ${s.text}`);
  L.push('  Order:');
  for (const [i, s] of compressSteps(j.assembly.summary ?? j.assembly.steps).entries()) L.push(`   ${i + 1}. ${s}`);
  for (const r of j.jaygRounds) L.push(`  ${r.title}, ${r.sides} joined side${r.sides > 1 ? 's' : ''}: ${r.text}`);
  for (const n of j.notes) L.push(`  Note: ${n}`);
  L.push('');
  if (plan.border.enabled) {
    L.push('BORDER (estimate)');
    for (const t of plan.border.text) L.push(`  ${t}`);
    for (const n of plan.border.notes) L.push(`  Note: ${n}`);
    L.push('');
  }
  if (plan.warnings.length || plan.notes.length) {
    L.push('NOTES');
    for (const w of [...plan.warnings, ...plan.notes]) L.push(`  - ${w}`);
  }
  return L.join('\n');
}
