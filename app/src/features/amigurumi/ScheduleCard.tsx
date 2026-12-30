// The schedule in plain words: consecutive rounds grouped by how the outline behaves.
import { usePageWords } from '@/app/pageTerms';
import type { RevolveResult, SectionKind } from '@/core/amigurumi';

export const SECTION_COLOR: Record<SectionKind, string> = {
  start: 'var(--ink-2)', flat: 'var(--ink)', cone: 'var(--accent)', dome: 'var(--indigo)', flare: 'var(--accent)',
  tube: 'var(--ink-3)', narrowing: 'var(--accent)', closing: 'var(--indigo)', easing: 'var(--indigo)', corner: 'var(--ink)', step: 'var(--ink-3)',
};

export function ScheduleCard({ result, onHover, onPick }: { result: RevolveResult; onHover?: (n: number | null) => void; onPick?: (from: number, to: number) => void }) {
  const say = usePageWords('amigurumi');
  return (
    <section className="ami-schedule" aria-label="What the rounds do">
      <h3 className="ds-h2">What the rounds do</h3>
      <ol className="ami-schedule__list">
        {result.sections.map((s) => (
          <li key={s.from} onPointerEnter={() => onHover?.(s.from)} onPointerLeave={() => onHover?.(null)}>
            {onPick && s.kind !== 'start'
              ? <button type="button" className="ami-schedule__rnds ami-schedule__pick" onClick={() => onPick(s.from, s.to)}
                  title="Work these rounds in front or back loops only">{s.from === s.to ? `Rnd ${s.from}` : `Rnds ${s.from}–${s.to}`}</button>
              : <span className="ami-schedule__rnds">{s.from === s.to ? `Rnd ${s.from}` : `Rnds ${s.from}–${s.to}`}</span>}
            <span className="ami-schedule__what">
              <b style={{ color: SECTION_COLOR[s.kind] }}>{say(s.title)}</b>
              {s.kind !== 'start' && <span className="muted"> — {say(s.rule)}</span>}
              {s.loops?.map((l) => <span key={l} className="ami-schedule__loop">{say(l)}</span>)}
            </span>
          </li>
        ))}
      </ol>
      {result.parts.map((p) => (
        <p key={p.ridge} className="small ami-schedule__partline">
          <b>{p.name}</b> (its own piece, worked later into the {p.loops} free {p.loop === 'flo' ? 'back' : 'front'} loops of Rnd {p.of}):
          {' '}{p.rounds.length} rounds, {p.rounds[0].count} → {p.rounds[p.rounds.length - 1].count} sts{p.spec.edge === 'rsc' ? say(', last round reverse sc') : ''}.
        </p>
      ))}
      <p className="small muted">
        A cone adds the same number every round (its angle is set by that number); a dome's increases taper off
        towards its widest round; a tube adds none. A round worked in back or front loops only is named here:
        a fold (corner) stands by itself, ridges and texture rounds stand with the rounds they are in.
        {onPick && ' Tap a number to work those rounds in front or back loops only.'} The pattern has these lines too, as notes.
      </p>
    </section>
  );
}
