/** What the shape comes to, round by round: the counts as a strip, what the rounds do in words, and every round with its numbers. */
import { usePageWords } from '@/app/pageTerms';
import { classifyRounds, type RevolveResult } from '@/core/amigurumi';
import { KIND_COLOR } from './ProfileEditor';
import { ScheduleCard } from './ScheduleCard';

export const cm = (mm: number, d = 1) => `${(mm / 10).toFixed(d)} cm`;

export function Rounds({ result, sphere, onHover, onPick }: { result: RevolveResult; /** the premade ball, as it is: it is compared with the one in the books */ sphere: boolean; onHover: (n: number | null) => void; onPick: (from: number, to: number) => void }) {
  return (<>
    <p className="ds-small">The picture has the colours of the rounds here: <i className="ami-dot" style={{ background: KIND_COLOR.inc }} /> adds stitches, <i className="ami-dot" style={{ background: KIND_COLOR.dec }} /> takes them away, <i className="ami-dot" style={{ background: KIND_COLOR.even }} /> keeps the count.<span className="ami-point"> Point at a round to see where it is.</span></p>
    <CountStrip result={result} onHover={onHover} />
    <ScheduleCard result={result} onHover={onHover} onPick={onPick} />
    <RoundTable result={result} onHover={onHover} />
    {sphere && <SphereNote result={result} />}
  </>);
}

export function CountStrip({ result, onHover }: { result: RevolveResult; onHover: (n: number | null) => void }) {
  const max = Math.max(...result.rounds.map((r) => r.count));
  return (
    <div className="ami-strip" role="img" aria-label={`Stitches per round: ${result.rounds.map((r) => r.count).join(', ')}`}>
      {result.rounds.map((r) => (
        <div key={r.n} className="ami-strip__col" onPointerEnter={() => onHover(r.n)} onPointerLeave={() => onHover(null)} title={`Rnd ${r.n}: ${r.count} sts${r.n > 1 ? ` (${r.change > 0 ? '+' : ''}${r.change})` : ''}`}>
          <div className="ami-strip__bar" style={{ height: `${(100 * r.count) / max}%`, background: KIND_COLOR[r.kind] }} data-blo={r.blo || undefined} />
        </div>
      ))}
      <div className="ami-strip__axis small muted"><span>Rnd 1</span><span>most: {max} stitches</span><span>Rnd {result.rounds.length}</span></div>
    </div>
  );
}

function RoundTable({ result, onHover }: { result: RevolveResult; onHover: (n: number | null) => void }) {
  const words = usePageWords('amigurumi');
  return (
    <details className="ptr-fold ami-table">
      <summary><b>Every round in numbers</b> <span>drawn, and as it comes out</span></summary>
      <div className="ami-table__scroll" tabIndex={0} role="region" aria-label="Every round in numbers">
        <table>
          <thead><tr><th>Rnd</th><th>Sts</th><th>±</th><th title="What the drawing asks for, before it is made a whole number">Drawn</th><th title="How far the shape comes out from the drawing">Off by</th><th>How</th></tr></thead>
          <tbody>
            {result.rounds.map((r) => (
              <tr key={r.n} onPointerEnter={() => onHover(r.n)} onPointerLeave={() => onHover(null)}>
                <td>{r.n}</td>
                <td><b>{r.count}</b></td>
                <td style={{ color: KIND_COLOR[r.kind] }}>{r.n === 1 ? '–' : r.change > 0 ? `+${r.change}` : r.change}</td>
                <td>{r.exact.toFixed(1)}{r.clamped ? ' ⚠' : ''}</td>
                <td>{(r.distance).toFixed(1)} mm</td>
                <td>{words(r.text)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const TEXTBOOK = [6, 12, 18, 24, 30, 30, 30, 30, 30, 30, 24, 18, 12, 6];

export function SphereNote({ result }: { result: RevolveResult }) {
  const copy = usePageWords('amigurumi');
  const counts = result.rounds.map((r) => r.count);
  const max = Math.max(...counts);
  const words = (secs: ReturnType<typeof classifyRounds>) => secs.slice(1).map((s) => `${s.title} (Rnds ${s.from}–${s.to})`).join(' → ');
  const tb = classifyRounds(TEXTBOOK.map((c, i) => ({ n: i + 1, count: c, change: i ? c - TEXTBOOK[i - 1] : c })), 6);
  // the comparison is "same size" only when this sphere's equator really is the textbook's 30 sts
  const same = max === 30 && result.stitch === 'sc';
  return (
    <details className="ptr-fold ami-note">
      <summary><b>Beside the ball in the books</b> <span>6, 12, 18, 24, 30 …</span></summary>
      <div className="ptr-fold__body">
      <p className="small">
        Textbook ball (the {copy('Sc')} sphere example): <span className="ami-counts">6, 12, 18, 24, 30 ×6, 24, 18, 12, 6</span> — 14 rounds of {copy('sc')}, 300 sts, 30 at the equator.<br />
        This sphere: <span className="ami-counts">{counts.join(', ')}</span> — {counts.length} rounds of {copy(result.stitch)}, {result.totalStitches} sts, {max} at the equator.
      </p>
      <p className="small">
        In shape words — textbook: {words(tb)}. This sphere: {words(result.sections)}.
      </p>
      <p className="small muted">
        The textbook ball grows at the rate of a flat circle (+6 a round) to its equator, works even, and closes the same way:
        a flat disc, a short tube and a flat disc that stuffing pushes round. A true sphere widens like a sine —
        fast at the poles, slowing towards the equator — so its counts creep up to the equator instead.{' '}
        {same
          ? 'This one reaches the same 30: same size, about the same stitches; the true one needs less stuffing pressure to look round.'
          : `This one reaches ${max} ${copy(result.stitch)}, not 30 ${copy('sc')}, so it is a different size${result.stitch === 'sc' ? '' : ' and stitch'} from the textbook ball; compare the shape words, not the numbers.`}
        {' '}For counts in {result.stitch === 'sc' ? 'sixes' : 'multiples of the first round'} and rounds as in the books, go to “Increases and decreases”: turn on the same part all round, and turn off spreading them out.
      </p>
      </div>
    </details>
  );
}
