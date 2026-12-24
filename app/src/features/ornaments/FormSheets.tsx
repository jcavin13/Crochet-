/** The form to print at true size (core/form/sheets.ts): the card of a cone, the ring to try a ball in, the outline of an egg. */
import { SHEET, type CardSheet, type FormDesign, type Sheet } from '@/core/form';
import type { Units } from './state';
import { long } from './words';

const INK = '#000';
/** Bars of 5 cm and 2 inches: with a ruler on them one sees whether the printer has kept the size. */
function Bars({ x, y }: { x: number; y: number }) {
  const bar = (at: number, len: number, word: string) => <g><path d={`M0 ${at}H${len}M0 ${at - 2}V${at + 2}M${len} ${at - 2}V${at + 2}`} stroke={INK} strokeWidth="0.35" fill="none" /><text x={len / 2} y={at - 1.6} fontSize="3.6" textAnchor="middle">{word}</text></g>;
  return (
    <g transform={`translate(${x} ${y})`} data-bars>
      <text x="0" y="4" fontSize="3.6" fontWeight="600">Lay a ruler on these lines first.</text>
      <text x="0" y="8.6" fontSize="3.2">If they are not as long as they say, print</text><text x="0" y="12.6" fontSize="3.2">again at 100 %, not “fit to page”.</text>
      {bar(22, 50, '5 cm')}{bar(31, 50.8, '2 inches')}
    </g>
  );
}
const Word = ({ at, size = 4, children, bold }: { at: { x: number; y: number; turn: number }; size?: number; bold?: boolean; children: string }) => <text transform={`translate(${at.x} ${at.y}) rotate(${at.turn})`} fontSize={size} fontWeight={bold ? 600 : undefined} textAnchor="middle">{children}</text>;

export function SheetPicture({ sheet, design, units, className }: { sheet: Sheet; design: FormDesign; units: Units; className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${SHEET.wide} ${SHEET.high}`} width={`${SHEET.wide}mm`} height={`${SHEET.high}mm`} fontFamily="system-ui, sans-serif" fill={INK} role="img" aria-label={sheet.kind === 'card' ? `The card for the cone, piece ${sheet.n} of ${sheet.of}, at true size` : 'A ring to try the form in, at true size'}>
      {sheet.kind === 'card' ? <Card s={sheet} design={design} /> : <>
        <path d={sheet.ring} fill="none" stroke={INK} strokeWidth="0.35" data-ring />
        <Word at={{ ...sheet.middle, turn: 0 }}>{long(sheet.ball, units)}</Word>
        <Word at={{ x: sheet.middle.x, y: sheet.middle.y - sheet.ball / 2 - 3.5, turn: 0 }}>{sheet.egg ? 'Cut out this round: the right egg just goes through' : 'Cut out this round: the right ball just goes through'}</Word>
        {sheet.egg && <><path d={sheet.egg.path} fill="none" stroke={INK} strokeWidth="0.35" data-egg /><Word at={{ x: sheet.egg.top.x, y: sheet.egg.top.y - 5, turn: 0 }}>Or lay the egg here: it should cover the line all round.</Word></>}
        <Bars {...sheet.bars} />
      </>}
    </svg>
  );
}
function Card({ s, design }: { s: CardSheet; design: FormDesign }) {
  const many = s.of > 1;
  return (<>
    <path d={s.cut} fill="none" stroke={INK} strokeWidth="0.4" data-cut />
    <path d={s.fold} fill="none" stroke={INK} strokeWidth="0.25" strokeDasharray="2.4 1.6" />
    <path d={s.foot} fill="none" stroke={INK} strokeWidth="0.3" strokeDasharray="6 1.6 1 1.6" data-foot />
    <path d={s.ticks} fill="none" stroke={INK} strokeWidth="0.25" />
    <Word at={{ ...s.title, y: s.title.y }} size={5} bold>{design.title}</Word>
    <Word at={shift(s.title, 6)} size={3.6}>{many ? `Piece ${s.n} of ${s.of}` : design.shape === 'bell' ? 'The cone round the ball' : 'The cone'}</Word>
    <Word at={s.ends} size={Math.min(3.4, ((s.outer - 10) * s.angle * Math.PI) / 180 / 13)}>The lace ends at this line</Word>
    <Word at={s.glue} size={3.4}>{many ? `Glue under piece ${(s.n % s.of) + 1}` : 'Glue under the other edge'}</Word>
    <Bars {...s.bars} />
  </>);
}
/** A line further down, in the direction the words go. */
const shift = (p: { x: number; y: number; turn: number }, d: number) => { const a = (p.turn * Math.PI) / 180; return { ...p, x: p.x - d * Math.sin(a), y: p.y + d * Math.cos(a) }; };
