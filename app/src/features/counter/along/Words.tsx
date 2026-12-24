// The words of the crochet-along screen: the step now, large; what comes next, small; at the end of
// a round how many stitches there must be and what to do before the next one.
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/ui';
import { CtrIcon } from '../icons';
import type { AlongText, RoundEnd, TodoKind } from '@/core/along';

/** Letters as large as the sentence allows: read from the table at a glance. */
export const wordSize = (t: string) => (t.length <= 26 ? 'is-1' : t.length <= 48 ? 'is-2' : t.length <= 84 ? 'is-3' : t.length <= 150 ? 'is-4' : 'is-5');

/** Keeps "chain 2", "3 double", "chain-2 space" on one line: a number at the end of a line is misread. */
export const together = (t: string) => t.replace(/(\w)-(\d)/g, '$1\u2011$2').replace(/(\d) (?=\S)/g, '$1\u00a0').replace(/\b([Cc]hain|[Rr]ound|[Rr]ow) (?=\d)/g, '$1\u00a0');

const lower = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export function NowWords({ text, banner, change, shortFirst }: {
  text: AlongText; banner?: string; change?: ReactNode;
  /** the round as the pattern writes it is itself the thing to read (one tap per round) */
  shortFirst?: boolean;
}) {
  const { now, left, part, next, join } = text;
  return (
    <>
      {join && <p className="al-join" role="status"><Icon name="hook" size={16} /><span>Join to <b>{join.join(' and ')}</b></span></p>}
      {banner && <p className="ctr-banner" role="status"><Icon name="hook" size={16} /><span>{banner}</span></p>}
      {change}
      <div className="al-words" aria-live="polite">
        <p className={`al-words__now ${wordSize(now.words)}`}>{together(now.words)}</p>
        <p className={shortFirst ? 'al-words__short is-long' : 'al-words__short'}><span>{now.short}</span>{part && <em> · {part}</em>}{left !== undefined && <em className="al-left"> <b>{left}</b> to go</em>}</p>
      </div>
      <p className="al-next" data-testid="along-next">
        <span className="al-next__k">next</span>{' '}
        {next ? <>{next.round && <b>{next.round}: </b>}{next.color && <>{next.color}, </>}{next.round || next.color ? together(lower(next.words)) : together(next.words)}</> : 'the end of the piece'}
      </p>
    </>
  );
}

const TODO_ICON: Record<Exclude<TodoKind, 'fasten'>, IconName> = { turn: 'undo', spiral: 'chevron-right', colour: 'ball', piece: 'plus', sew: 'hook', back: 'chevron-left', done: 'check' };

export function EndWords({ end, name, note, banner, onDifferent }: { end: RoundEnd; name: string; note?: string; banner?: string; onDifferent?: () => void }) {
  // "30 dc" says no more than "30 stitches, all dc"
  const parts = end.parts.length === 1 && end.parts[0].startsWith(`${end.total} `) ? end.parts[0].replace(/^\d+ /, 'all ') : end.parts.join(', ');
  return (
    <div className="al-end" aria-live="polite">
      <p className="ctr-check__kicker"><Icon name="check" size={18} /> {name} done</p>
      <div className="al-end__row">
        <p className="al-end__count">
          {end.total > 0 && <b>{end.total}</b>}
          <span>{end.total > 0 && (end.total === 1 ? 'stitch' : 'stitches')}{parts && <small>{together(parts)}</small>}</span>
        </p>
        {end.total > 0 && onDifferent && <button type="button" className="al-differ" onClick={onDifferent}>My count is different</button>}
      </div>
      {end.tch && <p className="al-end__tch">{end.tch}</p>}
      {(end.todo.length > 0 || banner || note) && (
        <ul className="al-todo">
          {end.todo.map((t, i) => (
            <li key={i} data-kind={t.kind}>
              {t.hex ? <i className="al-swatch" style={{ background: t.hex }} aria-hidden="true" /> : t.kind === 'fasten' ? <CtrIcon name="cut" size={18} /> : <Icon name={TODO_ICON[t.kind]} size={18} />}
              <span>{t.text}</span>
            </li>
          ))}
          {banner && <li data-kind="back"><Icon name="info" size={18} /><span>{banner}</span></li>}
          {note && <li data-kind="note"><Icon name="edit" size={18} /><span>Your note: {note}</span></li>}
        </ul>
      )}
    </div>
  );
}
