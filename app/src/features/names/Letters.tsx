/** What each letter did, beside its little drawing; and the whole alphabet. */
import { Fragment } from 'react';
import { ALPHABET, heartOf, letterWords, tipOf, twigWords, twigOf, HEART, TIP, type Letter } from '@/core/name';
import { Fold, Folds } from '@/app/DesignerShell';
import type { Made } from './work';

/** A pair of branches on its bit of the arm, drawn to scale (the loops of a chain as rings). `gap`: with a tick for every bare stitch before it. */
export function Glyph({ of }: { of: Letter }) {
  const t = twigOf(of), u = 2.7, y0 = 41, y = y0 - t.gap * 2.4, a = (50 * Math.PI) / 180, d = Math.sin(a), h = Math.cos(a), len = t.size * u, r = t.form === 'loop' ? 0.78 * t.size : 2;
  const line = (s: 1 | -1) => (t.form === 'loop'
    ? <circle cx={24 + s * (r + 0.6)} cy={y - 0.35 * r} r={r} />
    : <><path d={`M24 ${y}l${s * d * len} ${-h * len}`} />{t.form === 'leaf' && <circle cx={24 + s * d * (len + r)} cy={y - h * (len + r)} r={r} />}</>);
  return (
    <svg className="nm-glyph" viewBox="0 0 48 46" aria-hidden="true">
      <path className="nm-glyph__arm" d={`M24 ${y0 + 3}V5`} />
      {Array.from({ length: t.gap }, (_, i) => <path key={i} className="nm-glyph__arm" d={`M22 ${y0 - i * 2.4}h4`} />)}
      {line(-1)}{line(1)}
    </svg>
  );
}
const shown = (l: Letter) => l.ch.toUpperCase() + (l.accent ? '´' : '');

/** The heart, each letter from the middle outwards, and the tip; a tap shows it on the snowflake. */
export function LetterList({ made, lit, onLit }: { made: Made; lit?: number; onLit: (part: number | undefined) => void }) {
  const all = made.arms.flat(), first = all[0], last = all[all.length - 1], two = made.arms.length > 1;
  const row = (part: number, head: React.ReactNode, name: string, words: string) => (
    <li key={part}><button type="button" className="nm-letter" aria-pressed={lit === part} onClick={() => onLit(lit === part ? undefined : part)}>{head}<span><strong>{name}</strong> {words}</span></button></li>
  );
  let n = -1;
  return (<>
    <ul className="nm-letters">
      {row(HEART, <span className="nm-letter__big">{first.ch.toUpperCase()}</span>, 'The heart is the first letter.', `${cap(heartOf(first.ch).say)}.`)}
      {made.arms.map((arm, k) => (
        <Fragment key={k}>
          {two && <li className="nm-letters__head">{k ? 'On the three arms between' : 'On every second arm, from the middle outwards'}</li>}
          {arm.map((l) => { n++; return row(n, <Glyph of={l} />, shown(l), `${l.from !== l.ch ? `(from ${l.from}) ` : ''}${letterWords(l)}`); })}
        </Fragment>
      ))}
      {row(TIP, <span className="nm-letter__big nm-letter__big--tip">{last.ch.toUpperCase()}</span>, 'The tip goes by the last letter.', `${cap(tipOf(last.ch).say)}.`)}
    </ul>
  </>);
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The first tab: tap a letter, see it light up on the snowflake. */
export function LetterPanel({ made, lit, onLit }: { made: Made; lit?: number; onLit: (part: number | undefined) => void }) {
  return (<>
    <div className="nm-say"><h2 className="ds-h2">What each letter did</h2><p className="ds-small">Tap one to see it on the snowflake.</p></div>
    {made.reading.by.sound && <p className="ds-small">Read by the sound of its letters as <strong>{made.key.replace(/'/g, '')}</strong>.</p>}
    {made.reading.by.number && <p className="ds-small">A sign that is no letter is written with its number, as five letters.</p>}
    <LetterList made={made} lit={lit} onLit={onLit} />
    <Folds><Fold title="The whole alphabet" now="A to Z"><Alphabet /><p className="ds-small">Vowels are loops, consonants are twigs. Two letters share each pair of branches; the one that is seldom used stands two stitches further out.</p></Fold></Folds>
  </>);
}

/** All 26, to look up or to read a finished snowflake with. */
export function Alphabet() {
  return (
    <ul className="nm-abc" aria-label="The alphabet of the name snowflakes">
      {Object.keys(ALPHABET).sort().map((ch) => { const l = { ch, from: ch }; return <li key={ch} title={`${ch.toUpperCase()}: ${twigWords(ALPHABET[ch])}`}><Glyph of={l} /><strong>{ch.toUpperCase()}</strong></li>; })}
    </ul>
  );
}
