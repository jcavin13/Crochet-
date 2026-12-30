/** What is printed: the pattern as a leaflet, the family sheet, and the card to fold. */
import { splitHeader } from '@/app/PatternAbout';
import { Paper } from '@/features/designer/Paper';
import type { CSSProperties, ReactNode } from 'react';
import { twigWords, ALPHABET, type Letter } from '@/core/name';
import { Glyph } from './Letters';
import type { NamesState, PaperSize } from './state';
import type { Member } from './useNames';
import type { Made } from './work';
import { LOOKS } from './yarn2d';
import { PRINT_DOTS, YarnFlake } from './YarnFlake';

const SIZE: Record<PaperSize, { w: number; h: number; css: string }> = { A4: { w: 210, h: 297, css: 'A4' }, Letter: { w: 215.9, h: 279.4, css: 'letter' } };
export const sizeCm = (made: Made) => `${(made.stats.diameterMm / 10).toFixed(0)} cm (${(made.stats.diameterMm / 25.4).toFixed(1)} in)`;

/** The steps after the last stitch. */
export function finishing(made: Made): string[] {
  return [
    'Weave in the ends. Print the pinning template at 100 % and lay it on foam board, with cling film over it.',
    'Wet the snowflake with laundry starch, or with white glue and water in equal parts, and press the wet out of it.',
    `Pin it to the marks, ${made.shape.pins.length} in all, with pins that do not rust: first the six tips, then the valleys between the arms, then the end of every side branch, from the middle outwards. If that is too many, leave out the small loops.`,
    'Let it dry overnight, take out the pins, and hang it by a tip.',
    'It is a small ornament with thin loops and not for children under 3.',
  ];
}

/** Rounds of the written pattern, and the lines between them. */
export function lines(text: string): { rnd?: string; words: string }[] {
  return splitHeader(text).body.split('\n').filter((l) => l.trim()).map((l) => { const m = /^(Rnds? [\d-]+): (.*)$/.exec(l); return m ? { rnd: m[1], words: m[2] } : { words: l.replace(/^#\s?/, '') }; });
}

export function PatternSheet({ made, terms }: { made: Made; terms: string }) {
  return (
    <div className="nm-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="nm-sheet__top">
        {made.picture && <YarnFlake picture={made.picture} look={LOOKS.paper} label="" dots={PRINT_DOTS} />}
        <div><h1>{made.name}</h1><p>The snowflake that spells this name.</p>
          <p>About {sizeCm(made)} from tip to tip when pinned out, in crochet cotton no. 10 with a 1.5 mm steel hook; about {Math.ceil(made.stats.threadM * 1.1)} m of thread. Estimates: your hand decides.</p><p>Written in {terms} terms.</p></div>
      </div>
      <h2>Pattern</h2>
      {lines(made.text).map((l, i) => <p key={i} className={l.rnd ? undefined : 'nm-sheet__note'}>{l.rnd && <strong>{l.rnd}: </strong>}{l.words}</p>)}
      <h2>Finishing</h2><ol>{finishing(made).map((t) => <li key={t}>{t}</li>)}</ol>
    </div>
  );
}

/** Across a sheet: so many that all of them fit on one page. */
export const columns = (n: number) => (n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4);
export function FamilySheet({ members, heading, paper }: { members: readonly Member[]; heading: string; paper: PaperSize }) {
  const all = members.filter((m) => m.made?.picture), c = columns(all.length), rows = Math.ceil(all.length / c), p = SIZE[paper];
  // (the label takes 9 mm, the heading 18; the margin is 12 on every side)
  const side = Math.min((p.w - 24) / c - 4, (p.h - 26 - (heading ? 18 : 0)) / rows - 11);
  return (
    <div className="nm-family"><style>{`@page { size: ${p.css}; margin: 12mm; }`}</style>
      {heading && <h1>{heading}</h1>}
      <div className="nm-family__grid" style={{ gridTemplateColumns: `repeat(${c}, 1fr)` }}>
        {all.map((m) => <figure key={m.name}><div style={{ width: `${side}mm`, height: `${side}mm` }}><YarnFlake picture={m.made!.picture!} look={LOOKS.paper} label="" dots={Math.min(PRINT_DOTS, Math.round(side * 12))} /></div><figcaption>{m.name}</figcaption></figure>)}
      </div>
    </div>
  );
}

/** Letters explained in the card: each of them once. */
const once = (l: readonly Letter[]) => l.filter((x, i) => l.findIndex((y) => y.ch === x.ch) === i);
/** The size of the folded card, mm. */
export const cardSize = (p: PaperSize) => ({ w: SIZE[p].w / 2, h: SIZE[p].h / 2 });
const CardInside = ({ made }: { made: Made }) => {
  const key = once(made.arms.flat());
  return (
    <section className="nm-card__inside"><div>
      <p className="nm-card__say">This snowflake spells<br /><strong>{made.name}</strong></p>
      <p>Read an arm from the middle outwards: every letter is a pair of side branches.{made.arms.length > 1 ? ' The first half stands on every second arm, the rest on the arms between.' : ''}</p>
    </div><div>
      <ul data-many={key.length > 8 || undefined}>{key.map((l) => <li key={l.ch}><Glyph of={{ ch: l.ch, from: l.ch }} /><span><strong>{l.ch.toUpperCase()}</strong> {twigWords(ALPHABET[l.ch])}</span></li>)}</ul>
    </div></section>
  );
};
const CardFront = ({ made, dots }: { made: Made; dots?: number }) => <section className="nm-card__front">{made.picture && <YarnFlake picture={made.picture} look={LOOKS.paper} label="" dots={dots} />}<h1>{made.name}</h1></section>;

/** One side of a sheet, to be folded twice: the front stands in the lower right quarter, the inside in the upper half, upside down. */
export function GiftCard({ made, paper }: { made: Made; paper: PaperSize }) {
  const p = SIZE[paper];
  return (
    <div className="nm-card" style={{ width: `${p.w}mm`, height: `${p.h - 1}mm` }}><style>{`@page { size: ${p.css}; margin: 0; }`}</style>
      <i className="nm-card__fold" data-first /><i className="nm-card__fold" />
      <CardInside made={made} />
      <section className="nm-card__back"><p>A name snowflake, crocheted for you.<br />Not a toy: not for children under 3.</p></section>
      <CardFront made={made} dots={PRINT_DOTS} />
    </div>
  );
}
/** The same card on the screen, folded: its front, and what one sees on opening it. */
export function CardSeen({ made, paper }: { made: Made; paper: PaperSize }) {
  const { w, h } = cardSize(paper), leaf = (wide: number, what: ReactNode, side: string) => <div className="nm-seen__leaf" data-side={side} style={{ aspectRatio: `${wide} / ${h}`, flexGrow: wide }}><div className="nm-card" style={{ '--wide': wide } as CSSProperties}>{what}</div></div>;
  return <div className="nm-seen" role="img" aria-label={`The card for ${made.name}: the front with the snowflake and the name, and the inside with the letters`}>{leaf(w, <CardFront made={made} />, 'front')}{leaf(2 * w, <CardInside made={made} />, 'inside')}</div>;
}

export type Printing = 'pattern' | 'family' | 'card';
export function Printed({ children, onDone }: { children: ReactNode; onDone: () => void }) { return <Paper mark="nm-printing" onDone={onDone}>{children}</Paper>; }
export type SheetState = Pick<NamesState, 'heading' | 'paper'>;
