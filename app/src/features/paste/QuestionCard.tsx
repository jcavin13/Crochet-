import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Card, Icon } from '@/ui';
import type { Question } from '@/core/paste';

/** One question at a time: the words it is about, the readings in plain words, the one taken for now and why. */
export function QuestionCard({ q, index, of, onAnswer, onMove, onShow }: {
  q: Question; index: number; of: number; onAnswer: (id: string) => void; onMove: (d: 1 | -1) => void; onShow?: () => void;
}) {
  const [n, setN] = useState(q.taken);
  const head = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => { setN(q.taken); if (first.current) { first.current = false; return; } head.current?.focus({ preventScroll: true }); }, [q.id, q.taken]);
  const bad = q.number && (!/^\d+$/.test(n) || +n < q.number.min || +n > q.number.max);
  return (
    <Card className="pa-q" role="group" aria-labelledby="pa-q-title">
      <div className="pa-q__top">
        <Badge tone={q.answered ? 'ok' : 'warning'}>{q.answered ? 'Answered' : `Question ${index + 1} of ${of}`}</Badge>
        {q.quote && <button type="button" className="pa-q__quote tap-text" onClick={onShow} title="Show it in the text">line {q.at.line}: “{q.quote.length > 90 ? `${q.quote.slice(0, 88)}…` : q.quote}”</button>}
        {of > 1 && (
          <span className="pa-q__nav">
            <button type="button" className="ui-iconbtn" aria-label="Question before" disabled={index === 0} onClick={() => onMove(-1)}><Icon name="chevron-left" size={18} /></button>
            <button type="button" className="ui-iconbtn" aria-label="Next question" disabled={index === of - 1} onClick={() => onMove(1)}><Icon name="chevron-right" size={18} /></button>
          </span>
        )}
      </div>
      <h2 className="pa-q__ask" id="pa-q-title" tabIndex={-1} ref={head}>{q.ask}</h2>
      {q.number ? (
        <form className="pa-q__number" onSubmit={(e) => { e.preventDefault(); if (!bad) onAnswer(String(+n)); }}>
          <label className="pa-q__num"><input className="ui-input" type="number" inputMode="numeric" min={q.number.min} max={q.number.max} value={n} onChange={(e) => setN(e.target.value)} aria-label={q.ask} /> {q.number.unit}</label>
          <Button type="submit" variant="primary" disabled={!!bad}>{n === q.taken && !q.answered ? `Yes, ${n}` : `Take ${n || '…'}`}</Button>
        </form>
      ) : (
        <div className="pa-q__options">
          {q.options.map((o) => (
            <button key={o.id} type="button" className={`pa-opt${o.id === q.taken ? ' is-taken' : ''}`} onClick={() => onAnswer(o.id)}>
              <span className="pa-opt__label">{o.label}</span>
              {o.detail && <span className="pa-opt__detail">{o.detail}</span>}
              {o.id === q.taken && <span className="pa-opt__now">{q.answered ? 'your answer' : 'taken for now'}</span>}
            </button>
          ))}
        </div>
      )}
      {!q.answered && <p className="pa-q__why muted small">{q.number ? '' : 'Taken for now: '}{q.why}{/[.!]$/.test(q.why) ? '' : '.'}</p>}
    </Card>
  );
}
