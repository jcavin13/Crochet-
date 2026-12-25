import { useState } from 'react';
import { Button, Icon, type IconName } from '@/ui';
import type { LineStatus, PasteResult, RowCount } from '@/core/paste';
import { countWords, ledger, readLines, type ReadLine, type Row } from './state';

const MARK: Record<LineStatus, { icon: IconName; word: string }> = {
  read: { icon: 'check', word: 'Read' },
  blank: { icon: 'check', word: '' },
  'left out': { icon: 'close', word: 'Left out' },
  note: { icon: 'info', word: 'Note' },
  'not understood': { icon: 'alert', word: 'Not understood' },
  waiting: { icon: 'alert', word: 'Waiting' },
};

/** The pasted words and, beside each of them, what was read. */
export function Ledger({ result, active, onQuestion, onRewrite }: {
  result: PasteResult; /** lines the open question is about */ active: number[]; onQuestion: (id: string) => void; onRewrite: (from: number, to: number, text: string) => void;
}) {
  const rows = ledger(result);
  const out = readLines(result.text);
  const check = new Map(result.counts.map((c) => [c.line, c.check]));
  const nth = new Map(result.questions.map((q, i) => [q.id, i + 1]));
  return (
    <div className="pa-ledger" role="table" aria-label="The pasted text and the reading">
      <div className="pa-row pa-row--head" role="row">
        <span role="columnheader">As it was written</span><span role="columnheader">As the app reads it</span>
      </div>
      {rows.map((r) => <LedgerRow key={r.lines[0].line} r={r} out={out} check={check} result={result} nth={nth} on={r.lines.some((l) => active.includes(l.line))} onQuestion={onQuestion} onRewrite={onRewrite} />)}
    </div>
  );
}

function LedgerRow({ r, out, check, result, nth, on, onQuestion, onRewrite }: {
  r: Row; out: Map<number, ReadLine>; check: Map<number, RowCount['check']>; result: PasteResult; nth: Map<string, number>; on: boolean; onQuestion: (id: string) => void; onRewrite: (from: number, to: number, text: string) => void;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  const open = r.questions.map((id) => result.questions.find((q) => q.id === id)!).filter((q) => q && !q.answered);
  const lines = r.to.map((n) => out.get(n)).filter((x): x is ReadLine => !!x);
  const shown = lines.filter((x) => (x.kind !== 'head' || x.label === 'title') && !(x.kind === 'make' && !x.text));
  const first = r.lines[0].line, last = r.lines[r.lines.length - 1].line;
  const inside = (n: number) => n >= first && n <= last;
  const warn = result.remarks.filter((m) => inside(m.line) && m.kind === 'count');
  const more = result.remarks.filter((m) => inside(m.line) && (m.kind === 'filled in' || m.kind === 'reworded'));
  const words = r.lines.map((l) => l.text.trim()).join('\n');
  // read, but the numbers disagree: no tick
  const off = !open.length && r.to.some((n) => check.get(n) === 'no');
  const status = open.length ? 'question' : off ? 'off' : r.status;
  const mark = open.length ? { icon: 'help' as IconName, word: 'Question' } : off ? { icon: 'alert' as IconName, word: 'Does not add up' } : MARK[r.status];
  return (
    <div className={`pa-row is-${status.replace(/ /g, '-')}${on ? ' is-active' : ''}`} role="row" id={`pa-line-${first}`}>
      <div className="pa-was" role="cell">
        <span className="pa-mark" title={mark.word}><Icon name={mark.icon} size={15} /><span className="pa-mark__word">{mark.word}</span></span>
        <span className="pa-was__text">{words}</span>
      </div>
      <div className="pa-is" role="cell">
        {r.status === 'not understood' || r.status === 'waiting' ? (
          <>
            <p className="pa-is__miss">{r.status === 'waiting' ? `It ${r.why ?? 'waits for a round before it'}.` : `${r.why ?? 'Not understood'}.`}</p>
            {r.status === 'not understood' && edit === null && <Button size="sm" icon="edit" onClick={() => setEdit(words)}>Say it in other words</Button>}
            {edit !== null && (
              <form className="pa-edit" onSubmit={(e) => { e.preventDefault(); onRewrite(first, last, edit); setEdit(null); }}>
                <textarea className="ui-input" value={edit} rows={Math.min(6, 2 + Math.ceil(edit.length / 60))} onChange={(e) => setEdit(e.target.value)} aria-label="These instructions in other words" autoFocus />
                <span className="row"><Button size="sm" type="submit" variant="primary">Read it again</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></span>
              </form>
            )}
          </>
        ) : shown.length === 0 ? (
          <p className="pa-is__none">{r.status === 'left out' ? `Left out: ${r.why ?? 'nothing to work in it'}` : r.why ? r.why.charAt(0).toUpperCase() + r.why.slice(1) : 'Read together with the lines around it'}</p>
        ) : r.status === 'note' && shown.length === 1 && same(shown[0].text, words) ? <p className="pa-is__none">Kept as a note</p> : shown.map((x) => <ReadBit key={x.n} x={x} check={check.get(x.n)} />)}
        {warn.map((m, i) => <p key={`w${i}`} className="pa-warn"><Icon name="alert" size={14} /><span>{m.text}</span></p>)}
        {more.map((m, i) => <p key={`m${i}`} className="pa-more">{m.text}</p>)}
        {open.map((q) => <button key={q.id} type="button" className="pa-ask tap-text" onClick={() => onQuestion(q.id)}><Icon name="help" size={14} />Question {nth.get(q.id)}: {q.ask}</button>)}
      </div>
    </div>
  );
}

/** the same words, but for signs and spaces */
const same = (a: string, b: string) => a.replace(/[^\p{L}\p{N}]+/gu, '') === b.replace(/[^\p{L}\p{N}]+/gu, '');

/** The number of a round: with a tick when the pattern itself gives the same one. */
function Count({ words, check }: { words: string; check: RowCount['check'] | undefined }) {
  if (check === 'yes') return <span className="pa-count is-same" title="The pattern gives the same number"><Icon name="check" size={11} />{words}<span className="visually-hidden">, the same as in the pattern</span></span>;
  return <span className="pa-count" title={check === 'no' ? 'The pattern gives another number' : 'The pattern gives no number here; this is what the reading makes'}>{words}</span>;
}

function ReadBit({ x, check }: { x: ReadLine; check: RowCount['check'] | undefined }) {
  if (x.kind === 'head') return <p className="pa-is__title">{x.text}</p>;
  if (x.kind === 'part') return <p className="pa-is__part">{x.text}</p>;
  if (x.kind === 'make') return <p className="pa-is__make">{x.text}</p>;
  if (x.kind === 'note' || x.kind === 'end') return <p className="pa-is__note">{x.text}</p>;
  return (
    <p className="pa-is__round">
      <strong>{x.label}</strong> <span>{x.text}</span>{x.count && <Count words={countWords(x.count)} check={check} />}
    </p>
  );
}
