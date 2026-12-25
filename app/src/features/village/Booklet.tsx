/** The village as a booklet: its picture, what is to make, the yarn, every pattern, and the card forms at true size. Only on paper. */
import { SHEET, BARS } from '@/core/form';
import type { CutPart } from '@/core/village';
import type { Item, YarnSum } from './needs';
import { Reading } from './Reading';
import { inTerms } from './terms';
import { LED, PLACED, sizeWords } from './words';

export const amount = (y: YarnSum) => `about ${Math.max(1, Math.ceil(y.meters))} m, ${Math.max(1, Math.ceil(y.grams))} g`;

/** One part of a card form on a sheet of its own, turned where it is longer than the paper is wide. */
export function CutSheet({ part, title }: { part: CutPart; title: string }) {
  const turn = part.wide > SHEET.wide || (part.high <= SHEET.wide && part.high + BARS.high + 14 > SHEET.high && part.wide <= SHEET.high), W = turn ? part.high : part.wide, x = (SHEET.wide - W) / 2, y = BARS.high + 6, fits = W <= SHEET.wide + 0.1 && (turn ? part.wide : part.high) + y <= SHEET.high + 0.1;
  const bar = (at: number, len: number, word: string) => <g><path d={`M0 ${at}H${len}M0 ${at - 2}V${at + 2}M${len} ${at - 2}V${at + 2}`} stroke="#000" strokeWidth="0.35" fill="none" /><text x={len / 2} y={at - 1.6} fontSize="3.4" textAnchor="middle">{word}</text></g>;
  return (
    <svg className="vi-cut" viewBox={`0 0 ${SHEET.wide} ${SHEET.high}`} width={`${SHEET.wide}mm`} height={`${SHEET.high}mm`} fontFamily="system-ui, sans-serif" role="img" aria-label={`${title}, card form: ${part.name}`} data-fits={fits}>
      <text x={SHEET.wide} y="5" fontSize="5" fontWeight="600" textAnchor="end">{title}</text><text x={SHEET.wide} y="11" fontSize="3.8" textAnchor="end">{part.name}{part.count > 1 ? `, cut ${part.count}` : ''}</text>
      <text x={SHEET.wide} y="16" fontSize="3" textAnchor="end">Cut along the full lines, fold along the dashed ones.</text>
      <text x="0" y="4" fontSize="3.4" fontWeight="600">Lay a ruler on these lines first.</text><text x="0" y="8.4" fontSize="3">If they are not as long as they say, print again at 100 %.</text>{bar(18, 50, '5 cm')}{bar(27, 50.8, '2 inches')}
      <g transform={turn ? `translate(${x + part.high} ${y}) rotate(90)` : `translate(${x} ${y})`}>
        <path d={part.cut} fill="none" stroke="#000" strokeWidth="0.4" /><path d={part.holes.join('')} fill="none" stroke="#000" strokeWidth="0.4" /><path d={part.folds.join('')} fill="none" stroke="#000" strokeWidth="0.25" strokeDasharray="2.4 1.6" />
        {part.words.map((w, k) => <text key={k} x={w.x} y={w.y} fontSize="3.2" textAnchor="middle" transform={w.text === 'glue' ? `rotate(90 ${w.x} ${w.y})` : undefined}>{w.text}</text>)}
      </g>
    </svg>
  );
}

export function Booklet({ title, items, yarn, picture, terms }: { title: string; items: readonly Item[]; yarn: readonly YarnSum[]; picture: string; terms: 'US' | 'UK' }) {
  return (
    <div className="an-sheet vi-book">
      <section className="vi-book__cover">
        <h1>{title}</h1>{picture && <img src={picture} alt="" />}
        <h2>To make</h2><ul>{items.map((i) => <li key={i.piece}><b>{i.count} x {i.design.title}</b>{i.built && `, ${sizeWords(i.design, i.built.plan.size)}`}</li>)}</ul>
        <h2>Yarn</h2><ul>{yarn.map((y) => <li key={`${y.weight}${y.hex}`}><span className="an-ink"><i style={{ background: y.hex }} /></span> {y.name}, {y.label}, {y.hook} mm hook: {amount(y)}</li>)}</ul>
        <p>{PLACED} Patterns in {terms} terms.</p><p><b>{LED}</b> Small parts are not for children under 3.</p>
      </section>
      {items.map((i) => <section key={i.piece} className="vi-book__piece"><h2>{i.design.title}{i.count > 1 ? `, make ${i.count}` : ''}</h2><Reading text={inTerms(i.design, i.text, terms)} /></section>)}
      {items.flatMap((i) => (i.built?.plan.cut ?? []).map((c) => <div key={`${i.piece}${c.name}`} className="vi-book__cut"><CutSheet part={c} title={i.design.title} /></div>))}
    </div>
  );
}
