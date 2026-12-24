/** The written pattern on paper: its name, what it is made of, and every round as it is written. Put on the page alone, printed, taken away. */
import { splitHeader } from '@/app/PatternAbout';
import { headerDetails } from '@/app/patternDetails';
import { Paper } from '@/features/designer/Paper';
import './paper.css';

export function PatternPaper({ title, text, onDone }: { title: string; text: string; onDone: () => void }) {
  return <Paper mark="pp-printing" onDone={onDone}><PatternSheet title={title} text={text} /></Paper>;
}

export function PatternSheet({ title, text }: { title: string; text: string }) {
  const { header, body } = splitHeader(text), rows = header ? headerDetails(header) : [];
  return (
    <div className="pp-sheet">
      <h1>{title}</h1>
      {rows.length > 0 && <dl>{rows.map((r, i) => <div key={i}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>}
      {body.split('\n').map((line, i) => (line.trim() ? <p key={i} className={/^\s*#/.test(line) ? 'pp-note' : undefined}>{line.replace(/^\s*#+\s?/, '')}</p> : null))}
    </div>
  );
}
