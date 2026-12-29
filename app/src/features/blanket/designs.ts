// The blankets to start from, as the row under the picture shows them: the examples made for people (one of them tests how an edge fits).
import type { DesignFilter } from '@/app/DesignerShell';
import { presetKey } from '@/app/frozen/key';
import { C2C_ID, type BlanketSpec } from '@/core/blanket';
import { DEMOS, type Demo } from './demos';
import { migrateState } from './state';

export const STARTS: readonly Demo[] = DEMOS.filter((d) => d.id !== 'edge-fit');
/** Short enough to stand under a small picture; a design without one has its whole name there. */
const LABELS: Record<string, string> = {
  'moss-throw': 'Moss stitch', 'granny-stripe-baby': 'Granny stripes', 'giant-granny': 'Giant granny', hexagon: 'Hexagon', 'circle-to-square': 'Circle to square', mandala: 'Mandala circle',
  motifs: 'Granny squares', 'c2c-square': 'Corner to corner', 'c2c-stripes': 'Across the tiles',
};
export const labelOf = (d: Demo) => LABELS[d.id] ?? d.name;
export type Way = 'rows' | 'corner' | 'round' | 'squares';
export const wayOf = (s: BlanketSpec): Way => (s.construction === 'round' ? 'round' : s.construction === 'motif' ? 'squares' : s.body.pattern === C2C_ID ? 'corner' : 'rows');
const of = (w: Way) => (id: string) => STARTS.some((d) => d.id === id && wayOf(d.spec) === w);
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one can be changed in size, stitch and colours.', has: () => true },
  { value: 'rows', label: 'In rows', say: 'To and fro, then a border all round.', has: of('rows') },
  { value: 'corner', label: 'Corner to corner', say: 'In slanting rows of small tiles, from one corner to the opposite one.', has: of('corner') },
  { value: 'round', label: 'In the round', say: 'From the centre out, round after round.', has: of('round') },
  { value: 'squares', label: 'From squares', say: 'Many small pieces, joined.', has: of('squares') },
];

const keyOf = (spec: BlanketSpec) => presetKey({ generator: 'blanket', input: { spec: { ...spec, terms: 'US' } } });
/** (as the page holds them, with what an example leaves out filled in) */
let keys: Map<string, string> | undefined;
/** Which of them a blanket is, stitch for stitch. */
export const designOf = (spec: BlanketSpec): string | undefined => (keys ??= new Map(STARTS.map((d) => [keyOf(migrateState({ v: 1, spec: d.spec }).spec), d.id]))).get(keyOf(spec));

/** A short mark of what a picture shows (pictures/shown.json): another one when the design has changed. The names inside the drawing are left out. */
export function markOf(svg: string): string {
  let h = 2166136261;
  for (const c of svg.replace(/bk-(tex|shadow|granny)-[\w-]+/g, 'bk-$1')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}
