// The "On a ball" view's words and controls (core/sim/onBall.ts; physics.md §7.6): which balloon, how the lace lies on it, and why a
// piece is not shown this way.
import { categoryKey, diameterFor } from '@/core/yarn';
import type { ParamSet } from '@/core/params';
import type { Graph } from '@/core/graph';
import type { BallOptions, BallReport, NoBall } from '@/core/sim';
import { Card } from '@/ui';

/** A quiet grey blue, for a balloon whose colour nobody chose. */
export const BALLOON = '#8ba0ad';
export const ballOptions = (params: ParamSet): BallOptions => ({ thread: diameterFor(categoryKey(params.yarn_weight)) });

/** The label in the view. */
export const BALL_LABEL = 'Shown on the balloon. Estimated: how your thread stretches is not measured.';

/** Why a piece is not shown on a ball, in one plain sentence. */
export function noBallText(reason: NoBall, open?: number): string {
  switch (reason) {
    case 'rows': return 'This piece is worked in rows, so it does not close round a ball.';
    case 'start': return 'A ball is worked out from its pole, from a magic ring or a ring of chains, and this piece is not.';
    case 'solid': return 'This piece has no chain loops. A solid ball is filled, not blown up: the Stuffed view shows it.';
    case 'open': return `This piece stays open${open === undefined ? '' : `: its last round still goes ${Math.min(100, Math.round(100 * open))} % of the way round a flat circle`}. A ball in one piece closes again at the other pole; otherwise it is made in two halves, joined in their last rounds.`;
    case 'apart': return 'These two pieces are not joined to each other all the way round in their last rounds, so they do not close round a ball.';
    case 'pieces': return 'Only a ball in one piece, or in two halves joined as the second is worked, can be shown on a balloon.';
  }
}
/** In place of the 3D stage when the piece is no ball. */
export const NotABall = ({ reason, open }: { reason: NoBall; open?: number }) => <div className="sim-large" role="note" data-testid="sim-no-ball"><p>{noBallText(reason, open)}</p></div>;

const cm = (mm: number) => (mm / 10).toFixed(1).replace(/\.0$/, ''), pct = (v: number) => `${Math.round(100 * v)} %`;
/** A round's name in a sentence: "Rnd 3", with two halves "Rnd 3 of First half". */
export const ballRound = (g: Graph) => (r: number) => { const p = g.pieces?.find((q) => q.firstNode >= 0 && r >= q.firstRound && r <= q.lastRound); return `${g.rounds[r]?.label ?? `Rnd ${r + 1}`}${p ? ` of ${p.name}` : ''}`; };
/** "Rnd 3", "Rnd 3 to Rnd 5 and Rnd 9", by the labels of the pattern's rounds */
export function roundNames(rounds: number[], label: (r: number) => string): string {
  const runs: [number, number][] = [];
  for (const r of [...rounds].sort((a, b) => a - b)) { const last = runs[runs.length - 1]; if (last && r === last[1] + 1) last[1] = r; else runs.push([r, r]); }
  const words = runs.map(([a, b]) => (a === b ? label(a) : `${label(a)} to ${label(b)}`));
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? '';
}
/** "Blow the balloon up to about 7.7 cm across (24 cm round)." */
export const balloonSize = (r: BallReport) => `Blow the balloon up to about ${cm(r.diameter)} cm across (${Math.round((Math.PI * r.diameter) / 10)} cm round).`;
/** What else there is to say about the lace on this balloon. `label`: a round's name, with its half where there are two. */
export function ballNotes(r: BallReport, label: (round: number) => string): string[] {
  const out: string[] = [], at = (k: number) => r.pull.rounds[k].stretch, most = Math.max(...r.narrow.map(at));
  if (r.narrow.length) out.push(`${roundNames(r.narrow, label)} ${r.narrow.length === 1 ? 'pulls' : 'pull'} tight (up to ${pct(most)}) while the rest is only just taut: too narrow for ${r.narrow.length === 1 ? 'its' : 'their'} place on a ball.`);
  if (r.full.length) out.push(`${roundNames(r.full, label)} ${r.full.length === 1 ? 'is' : 'are'} squeezed: too full for ${r.full.length === 1 ? 'its' : 'their'} place on a ball${r.narrow.length ? ' as small as the tight rounds allow' : ''}. In life ${r.full.length === 1 ? 'it ripples or lies' : 'they ripple or lie'} double.`);
  if (!r.narrow.length && !r.full.length && r.to !== null) out.push(`It lies on a balloon of ${cm(r.from)} to ${cm(r.to)} cm: on a smaller one it hangs loose, on a bigger one some round is stretched by more than 10 %.`);
  if (r.insideOut) out.push('One half shows its wrong side: its joins run the same way round as the other half was worked. Held with the wrong sides together, the second half meets the first one backwards.');
  return out;
}

export function BalloonToggle({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  return <label className="sim-check small"><input type="checkbox" checked={shown} onChange={(e) => onChange(e.target.checked)} /> Show the balloon</label>;
}

/** The 3D page's card for "On a ball", in place of the Shape card. */
export function BallCard({ report, label, shown, onShown }: { report?: BallReport; label: (round: number) => string; shown: boolean; onShown: (shown: boolean) => void }) {
  return (
    <Card>
      <h2 className="ui-card__title">On a ball</h2>
      <BalloonToggle shown={shown} onChange={onShown} />
      {report && <p className="small" data-testid="sim-ball-size"><strong>{balloonSize(report)}</strong> Estimated: how your thread stretches is not measured.</p>}
      {report && ballNotes(report, label).map((n) => <p key={n} className="small">{n}</p>)}
      <p className="small muted">
        That is the size at which the stitches are stretched by about 2 % on average, so that the loops stand open. The lace is shown on the balloon.
        Whether the ball keeps its shape without it depends on the stiffener, which is not part of this.
      </p>
    </Card>
  );
}
