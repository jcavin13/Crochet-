/**
 * A hat of the designer in the 3D views: filled out and the right way up, as on the Hats page, wherever its pattern is opened. It is known again
 * from the pattern alone, however long ago it was saved: by its `source:` line, and by its stitches. Nothing is written into the text for this.
 */
import type { Graph, Pattern, Round } from '@/core/graph';
import { simConfig, type ParamSet } from '@/core/params';
import { buildNetwork, closedParts, type StuffReport } from '@/core/sim';
import { Card } from '@/ui';
import type { StuffChoice } from './stuffed';

/** What the designer writes under `source:`. */
export const HAT_SOURCE = 'generated (hat designer)';

export interface ReadHat {
  /** The round a set-on brim begins with, counted from 0: what `brimRound` says of the design. None: the edge goes straight on down. */
  brim?: number;
  /** Earflaps hang on the edge. */
  flaps: boolean;
  /** What the pattern says is still to be done to the edge. */
  edge?: 'folded' | 'rolled';
}

/** Every stitch of a round worked into the front loop only: so begins a brim that is set on, and no other round of these hats. */
function inFront(g: Graph, r: Round): boolean {
  let n = 0;
  for (let i = r.first; i <= r.last; i++) { const s = g.nodes[i]; if (s.type === 'slst' || s.type === 'ch') continue; if (s.loop !== 'flo') return false; n++; }
  return n > 0;
}
/**
 * The brim by its counts, for a hat whose first brim round somebody has changed: after at least three rounds of sides with the same count it grows
 * again, and goes on growing to the edge, by a tenth or more.
 */
function byCounts(rs: readonly Round[]): number | undefined {
  const c = rs.map((r) => r.stitchCount), n = c.length;
  for (let b = 4; b < n; b++) {
    if (!(c[b] > c[b - 1] && c[b - 1] === c[b - 2] && c[b - 2] === c[b - 3]) || c[n - 1] < 1.1 * c[b - 1]) continue;
    if (c.slice(b).every((x, k) => x >= c[b + k - 1])) return b;
  }
  return undefined;
}

/** Null for everything the hat designer has not made, and for a hat that is no longer worked in rounds from the top. */
export function readHat(p: Pick<Pattern, 'meta' | 'graph' | 'notation'>): ReadHat | null {
  if (p.meta.source?.trim() !== HAT_SOURCE) return null;
  const g = p.graph, pieces = g.pieces ?? [], hat = pieces.length ? pieces.find((q) => q.name === 'Hat') : undefined; if (pieces.length && !hat) return null;
  const rs = g.rounds.slice(hat?.firstRound ?? 0, (hat?.lastRound ?? g.rounds.length - 1) + 1); if (rs.length < 4 || rs.some((r) => r.kind !== 'round')) return null;
  // (a hat with flaps has no brim that is set on: the designer does not offer the two together)
  const k = pieces.length ? -1 : rs.findIndex((r, i) => i > 0 && inFront(g, r)), brim = pieces.length ? undefined : k > 0 ? k : byCounts(rs), said = p.notation ?? '';
  return { ...(brim === undefined ? {} : { brim }), flaps: pieces.some((q) => /\bflap$/i.test(q.name)), ...(/^# Fold the rib up/m.test(said) ? { edge: 'folded' as const } : /^# Roll the last rounds up/m.test(said) ? { edge: 'rolled' as const } : {}) };
}

/** How the Hats page fills a hat: a little, its edge as if it were sewn on (core/sim/stuff.ts). */
export const HAT_FILLED: StuffChoice = { firm: 'light', sewn: true };
/** Degrees round the hat from which it is first seen, so that both flaps show (0 is its right side, 95 its front). */
export const FLAPS_TURN = 60;

export interface HatView extends ReadHat { /** degrees round it from which it is first seen */ turn?: number }
const known = new WeakMap<Graph, HatView | null>();
/**
 * What there is to know to show a pattern as a hat; null: it is shown like any other piece. If the brim that was found cannot be hung on the band
 * (somebody has changed the pattern), the hat is filled out without it, and if that cannot be done either, it is no hat here.
 */
export function hatView(pattern: Pattern, params: ParamSet): HatView | null {
  const had = known.get(pattern.graph); if (had !== undefined) return had;
  const read = readHat(pattern); let out: HatView | null = null;
  if (read) {
    const net = buildNetwork(pattern.graph, params, simConfig), { brim, ...rest } = read, turn = read.flaps ? { turn: FLAPS_TURN } : {};
    if (brim !== undefined && closedParts(net, true, simConfig, brim).ok) out = { ...read, ...turn }; else if (closedParts(net, true, simConfig).ok) out = { ...rest, ...turn };
  }
  known.set(pattern.graph, out); return out;
}

/* ------------------------------------------------------------------ words */

/** Beside Free, Blocked and On a table. */
export const HAT_FREE = 'Empty, a hat sinks together like a bag, and which way up it comes to lie says nothing about it. Choose Filled out to see it in shape.';
export const HAT_LABEL = 'Estimated shape, filled out evenly. How much your fabric stretches has not been measured.';
/** Every round of a brim is kept round there: whether it ripples or droops is a matter of weight and stiffness (docs/audit/2026-12-23-hat-brims/). */
export const BRIM_3D = 'The brim is drawn even all round, as wide as its stitches make it. How far yours droops or ripples depends on the weight and firmness of your yarn, which are not measured.';
export const EDGE_3D = { folded: 'The rib is shown at its full depth, not folded up.', rolled: 'The edge is shown before it is rolled up.' } as const;
/** Straight down is assumed (docs/audit/2026-12-23-hat-flaps/). */
export const FLAPS_3D = 'The earflaps are shown hanging straight down. In life their sides may curl in or out.';

const cm = (mm: number) => (mm / 10).toFixed(0);
/** The 3D page's card for a hat, in place of the Shape card. */
export function HatCard({ hat, report }: { hat: HatView; report?: StuffReport }) {
  return (
    <Card>
      <h2 className="ui-card__title">The hat, filled out</h2>
      {report && <p className="small" data-testid="sim-hat-size">About {cm(report.width)} cm across{hat.brim === undefined ? '' : ' with its brim'} and {cm(report.height)} cm tall{hat.flaps ? ' with its flaps' : ''}, seen from the side.</p>}
      <p className="small">Filled evenly from inside until the stitches are a little longer than they lie by themselves. A head is longer than it is wide, and the hat follows it.</p>
      {hat.brim !== undefined && <p className="small">{BRIM_3D}</p>}
      {hat.edge && <p className="small">{EDGE_3D[hat.edge]}</p>}
      {hat.flaps && <p className="small">{FLAPS_3D}</p>}
      <p className="small muted">The pattern says how far the band goes round before it stretches. How much your fabric stretches is not measured.</p>
    </Card>
  );
}
