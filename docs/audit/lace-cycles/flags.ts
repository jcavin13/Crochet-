// The audit's own alarm limits. They are NOT the app's thresholds and say nothing about what should block.
// How each was set: see README.md, "Limits".
import type { Rec } from './measure';

export interface Flag { key: string; label: string; unit: string; limit: number; mark?: string; value: (r: Rec) => number | null }
const m = <X>(f: (m: NonNullable<Rec['m']>) => X) => (r: Rec) => (r.m ? f(r.m) : null);
export const FLAGS: Flag[] = [
  { key: 'offset', label: 'middle off centre, share of the radius', unit: 'x radius', limit: 0.1, mark: 'offset', value: m((x) => x.offset?.share ?? null) },
  { key: 'uneven', label: 'repeats unlike each other (90 % stitch, in stitch widths)', unit: 'st', limit: 0.9, value: m((x) => x.uneven?.p90 ?? null) },
  { key: 'crossings', label: 'new yarn crossings per 100 stitches and chains', unit: '/100', limit: 2, mark: 'crossings', value: m((x) => x.crossings.per100) },
  { key: 'overlaps', label: 'stitches on top of each other per 100 stitches and chains', unit: '/100', limit: 2.5, mark: 'overlaps', value: m((x) => x.overlaps.per100) },
  { key: 'long', label: 'longest stitch against its height', unit: 'x', limit: 2.6, mark: 'long', value: m((x) => x.long.worst) },
  { key: 'squashed', label: 'most squashed stitch (1 / drawn share of its height)', unit: 'x', limit: 2.5, mark: 'squashed', value: m((x) => Math.min(99, 1 / Math.max(1e-3, x.squashed.worst))) },
  { key: 'chains', label: 'tightest chain run, drawn against its length', unit: 'x', limit: 1.35, value: m((x) => x.chains.worst) },
  { key: 'inside', label: 'pins inside the fabric', unit: 'pins', limit: 1, mark: 'inside', value: m((x) => x.pins.inside) },
  { key: 'gap', label: 'widest pin gap against the usual one', unit: 'x', limit: 2.5, value: m((x) => x.pins.gapRatio) },
  { key: 'bare', label: 'corners or points without a pin', unit: 'points', limit: 1, mark: 'bare', value: m((x) => x.pins.bare) },
  { key: 'wave', label: 'edge waviness beyond the layout', unit: 'x', limit: 0.15, value: m((x) => x.wave.edge) },
];
/** the words against what the piece is */
export function verdictFlag(r: Rec): string | null {
  if (r.error || !r.shown) return null;
  if (r.expect === 'flat' && r.shown === 'NO') return 'FLAT PIECE READS NO';
  if (r.expect === 'made' && r.shown === 'NO') return 'made flat, reads NO';
  if (r.expect === 'full' && (r.shown === 'FLAT' || r.shown === 'FIRM')) return `FULL PIECE READS ${r.shown}`;
  if (r.expect === 'tight' && r.shown === 'FLAT') return 'TIGHT PIECE READS FLAT';
  return null;
}
export function flagsOf(r: Rec): string[] {
  if (r.error) return ['error']; const out: string[] = [], v = verdictFlag(r); if (v) out.push(v);
  if (r.shown === 'no layout') out.push('no layout'); if (r.converged === false) out.push('unsettled');
  for (const f of FLAGS) { const x = f.value(r); if (x !== null && x >= f.limit) out.push(f.key); }
  if (r.joins) { if (r.joins.bad.length) out.push(`joins (${r.joins.bad.length} of ${r.joins.n})`); if (r.joins.gapBlocked > 0.25) out.push('join gap'); }
  return out;
}
export function headline(r: Rec, key: string): string { const f = FLAGS.find((x) => x.key === key || x.mark === key); const v = f?.value(r); if (!f || v === null || v === undefined) return ''; const a = (r.m as any); const at = { offset: a.offset?.at, crossings: a.crossings.at, overlaps: a.overlaps.at, long: a.long.at, squashed: a.squashed.at, chains: a.chains.at, inside: a.pins.insideAt.split(';')[0], bare: a.pins.bareAt.split(';')[0], wave: a.wave.at }[f.key as 'offset']; return `${f.key} ${+v.toFixed(2)} ${f.unit}${at ? ' · ' + at : ''}`; }
