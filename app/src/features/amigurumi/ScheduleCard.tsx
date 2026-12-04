// The schedule in plain words: consecutive rounds grouped by how the outline behaves.
import { Card } from '@/ui';
import type { RevolveResult, SectionKind } from '@/core/amigurumi';

export const SECTION_COLOR: Record<SectionKind, string> = {
  start: 'var(--ink-2)', flat: 'var(--ink)', cone: 'var(--accent)', dome: 'var(--indigo)', flare: 'var(--accent)',
  tube: 'var(--ink-3)', narrowing: 'var(--accent)', closing: 'var(--indigo)', easing: 'var(--indigo)', corner: 'var(--ink)', step: 'var(--ink-3)',
};

export function ScheduleCard({ result, onHover }: { result: RevolveResult; onHover?: (n: number | null) => void }) {
  return (
    <Card className="ami-schedule">
      <h2 className="ui-card__title">What the rounds do</h2>
      <ol className="ami-schedule__list">
        {result.sections.map((s) => (
          <li key={s.from} onPointerEnter={() => onHover?.(s.from)} onPointerLeave={() => onHover?.(null)}>
            <span className="ami-schedule__rnds">{s.from === s.to ? `Rnd ${s.from}` : `Rnds ${s.from}–${s.to}`}</span>
            <span className="ami-schedule__what">
              <b style={{ color: SECTION_COLOR[s.kind] }}>{s.title}</b>
              {s.kind !== 'start' && <span className="muted"> — {s.rule}</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="small muted">
        A cone adds the same number every round (its angle is set by that number); a dome's increases taper off
        towards its widest round; a tube adds none. These lines are also in the pattern as # notes.
      </p>
    </Card>
  );
}
