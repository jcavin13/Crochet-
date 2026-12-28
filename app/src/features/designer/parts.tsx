// Small parts that the designers of round lace and other pages share: the badge of the whole design, the table of the rounds, a figure, Copy.
// (Imported from DoilyDesigner.tsx by the pages that came later, and exported there still.)
import { Fragment, useState } from 'react';
import { Badge, Button, ShapeBadge, toast } from '@/ui';
import { MOTIFS, type GenerateResult } from '@/core/generate';
import { useCopy } from '@/store';
import { paramSummary, pct } from './LayerBuilder';

const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;

export function copyText(text: string) {
  navigator.clipboard.writeText(text).then(() => toast('Notation copied'), () => toast('Copy failed — select the text and copy it by hand', { tone: 'error' }));
}

/**
 * The whole design's shape, as sure as its least sure round: "flat after blocking" when any round
 * is flat only once blocked, "flat (loose loops)" when any is flat only through chain slack.
 */
export function OverallBadge({ result }: { result: GenerateResult }) {
  const shape = overallShape(result);
  if (shape !== 'flat') return <ShapeBadge shape={shape}>{shape === 'cup' ? 'Cups' : 'Ruffles'}</ShapeBadge>;
  if (result.rounds.some((r) => r.class === 'flat' && r.afterBlocking)) return <ShapeBadge shape="flat" qualifier="after-blocking" />;
  if (result.rounds.some((r) => r.class === 'flat' && r.slackOnly)) return <ShapeBadge shape="flat" qualifier="loose-loops" />;
  return <ShapeBadge shape="flat">Lies flat</ShapeBadge>;
}

export function overallShape(r: GenerateResult): 'flat' | 'cup' | 'ruffle' {
  const bad = r.rounds.filter((x) => x.class === 'cup' || x.class === 'ruffle');
  if (!bad.length) return 'flat';
  return bad[bad.length - 1].class as 'cup' | 'ruffle';
}

export function FlatTable({ result, onPick, colors }: { result: GenerateResult; onPick: (i: number) => void; colors?: (string | undefined)[] }) {
  const copy = useCopy();
  const [showAll, setShowAll] = useState(false);
  const rows = showAll || result.rounds.length <= 12 ? result.rounds : result.rounds.slice(-8);
  return (
    <>
      <table className="dz-table">
        <thead><tr><th scope="col">Rnd</th><th scope="col">Motif</th><th scope="col">Shape</th><th scope="col" className="dz-num-col" title="How far the round's length is from what lies flat: + too long (ruffles), − too short (cups)">Off flat</th><th scope="col" className="dz-num-col">Across</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.number} onClick={() => onPick(r.number - 1)} className="dz-row-pick">
              <td>{colors?.[r.number - 1] && <i className="dz-dot" style={{ background: colors[r.number - 1] }} aria-hidden="true" />}{r.number}</td>
              <td>
                <span className="dz-motif">{copy(MOTIFS[r.motif].label)}{r.auto ? <Badge tone="outline">added</Badge> : null}</span>
                <span className="dz-motif__sum">{copy(paramSummary(r))}</span>
              </td>
              <td>{r.class === 'n/a' ? '—' : r.afterBlocking ? <ShapeBadge shape="flat" qualifier="after-blocking" /> : r.slackOnly ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={r.class} />}{r.aim !== 'flat' && <span className="dz-aim">aimed: {r.aim === 'cup' ? 'cup' : 'ruffle'}</span>}</td>
              <td className="dz-num-col" title={`flat window ${pct(r.eMin)} … ${pct(r.eMax)}`}>{pct(r.e)}</td>
              <td className="dz-num-col">{cm(2 * r.r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.rounds.length > 12 && (
        <Button size="sm" variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show the outer rounds only' : `Show all ${result.rounds.length} rounds`}</Button>
      )}
    </>
  );
}

export function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="dz-stat" title={hint}>
      <span className="dz-stat__k">{k}</span>
      {/* a narrow tile breaks a long value only after a "·" ("≈ 9.2 m ·" / "1.6 g") */}
      <span className="dz-stat__v">{v.split(' · ').map((part, i, all) => <Fragment key={i}>{i > 0 && ' '}<span className="dz-stat__part">{part}{i < all.length - 1 ? ' ·' : ''}</span></Fragment>)}</span>
      {hint && <span className="dz-stat__h">{hint}</span>}
    </div>
  );
}
