/** The page of the name snowflakes (#/names): one field, the snowflake at once, what each letter did, the pattern, and the family. */
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { DesignerHeader } from '@/app/DesignerHeader';
import { TermsNote } from '@/app/TermsNote';
import type { GeneratorCall } from '@/app/frozen/key';
import { snowflakeTemplateSvg } from '@/core/generate/snowflake';
import { NAME_HOLDS, NAME_VERSION } from '@/core/name';
import { ChartView } from '@/features/chart/ChartView';
import { copyText, useSaveOpen } from '@/features/designer/DoilyDesigner';
import { SnowPreview } from '@/features/designer/snowflake/SnowPreview';
import { TemplateCard } from '@/features/designer/TemplateCard';
import { useDesignYarn } from '@/features/designer/yarn';
import { SimView } from '@/features/sim/SimView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Page, SegmentedControl, Tabs, Toggle, toast } from '@/ui';
import { Alphabet, LetterList } from './Letters';
import { saveFamily, savePicture } from './picture';
import { cardSize, FamilySheet, finishing, GiftCard, lines, PatternSheet, Printed, sizeCm, type Printing } from './Sheets';
import { cleanFamily, cleanName, EXAMPLE, familyNames, GENERATOR, MOST_NAMES, withName, type NamesState, type PaperSize, type Terms } from './state';
import type { Member, Shown } from './useNames';
import { THREAD, type Made } from './work';
import { LOOKS } from './yarn2d';
import { YarnFlake } from './YarnFlake';

type Tab = 'pattern' | 'chart' | '3d' | 'template' | 'thread';
const TABS: { id: Tab; label: string }[] = [{ id: 'pattern', label: 'Pattern' }, { id: 'chart', label: 'Chart' }, { id: '3d', label: '3D' }, { id: 'template', label: 'Pinning template' }, { id: 'thread', label: 'Thread' }];
const LONG = `That is more than a snowflake can hold: ${NAME_HOLDS} letters at most. Try a shorter form of the name.`;
const troubleWords = (t: 'empty' | 'long') => (t === 'long' ? LONG : 'There is no letter in it yet.');
/** The widest snowflake whose template fits a sheet of A4 or Letter with its margins. */
const FITS_MM = 155;
const saved = (p: Promise<void>) => void p.then(() => toast('Picture saved'), () => toast('The picture could not be saved in this browser.', { tone: 'error' }));

export interface NamePageProps { state: NamesState; setState: (s: NamesState) => void; it: Shown; family: { members: Member[]; done: number }; tab?: Tab }

export function NamePage({ state, setState, it, family, tab: firstTab = 'pattern' }: NamePageProps) {
  const patch = (p: Partial<NamesState>) => setState({ ...state, ...p });
  const [lit, setLit] = useState<{ key: string; part: number }>(), [paper, setPaper] = useState<Printing | null>(null), { made } = it, typed = state.name.trim();
  const part = lit && lit.key === made?.key ? lit.part : undefined, ready = it.now && !!made;
  const call = useMemo<GeneratorCall>(() => ({ generator: GENERATOR, input: { name: made?.name ?? '', terms: state.terms, nameless: state.nameless, version: NAME_VERSION } }), [made?.name, state.terms, state.nameless]);
  const { actions, open } = useSaveOpen(made?.text ?? '', { call });
  const names = familyNames(state.family), trouble = it.trouble && typed ? troubleWords(it.trouble) : it.error;
  const inSheet = names.some((n) => n.toLowerCase() === typed.toLowerCase()), withPicture = family.members.filter((m) => m.made?.picture), allDone = family.done === names.length;

  return (
    <Page wide className="nm-page">
      <DesignerHeader page="names" actions={<fieldset className="lb-actions" disabled={!ready} aria-label="Save and open">{actions}</fieldset>}
        how={<>
          <p>Every letter is a pair of side branches on the arms. Read an arm from the middle outwards and it spells the name. The first letter also chooses the heart, and the last one the tip. Names that begin alike have the same heart, so a family looks like one.</p>
          <p>Up to six letters stand on all six arms. A longer name, or one of two parts, is divided: the first half on every second arm, the rest on the arms between. {NAME_HOLDS} letters fit at most.</p>
          <p><strong>Is it only mine?</strong> Names that are spelled differently always get different snowflakes: the stitches can be read back, letter by letter. With one to six letters alone there are 321 million of them. But everyone with your name has your snowflake too, and two names that are nearly the same look nearly the same: an accent, for one, is a single stitch.</p>
          <p>These count as the same: capitals or not, stray spaces, a hyphen or a space, apostrophes and full stops, and one accent or another. Greek, Cyrillic, Hebrew, Arabic, Japanese kana and Korean are read by the sound of the letters, so a name and its usual spelling in our letters may share a snowflake. Other signs, Chinese characters for one, are written with their number.</p>
        </>} />

      <section className="nm-ask ui-card">
        <label className="ui-field"><span className="ui-field__label">A name</span>
          <input className="ui-input nm-input" value={state.name} maxLength={80} placeholder="Type a name" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-describedby="nm-private"
            onChange={(e) => patch({ name: cleanName(e.target.value) })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
        <p id="nm-private" className="nm-private">Names stay on this device. None is sent anywhere, and a share link carries one only after you have seen it and said yes.</p>
        {trouble && <p className="nm-trouble" role="alert">{trouble}</p>}
      </section>

      <div className="nm-main">
        <section className="nm-stage" aria-label="The snowflake" aria-busy={!ready}>
          <div className="nm-stage__pic" data-old={!!made && !it.now || undefined}>
            {made?.picture ? <YarnFlake picture={made.picture} look={LOOKS.night} lit={part} label={`The snowflake of ${made.name}, in white yarn`} />
              : made ? <SnowPreview shape={made.shape} size="100%" label={`The snowflake of ${made.name}, as a drawing`} /> : <p role="status">Making the snowflake…</p>}
          </div>
          <p className="nm-stage__name">{made?.name ?? '\u00a0'}</p>
          {!typed && <p className="nm-stage__say">This is the word “{EXAMPLE}”. Type a name to see yours.</p>}
        </section>

        <div className="nm-side">
          {made && <Facts made={made} />}
          {made && (
            <section className="ui-card nm-card-box">
              <h2 className="ht-h2">What each letter did</h2>
              <p className="ht-note">Tap one to see it on the snowflake.</p>
              {made.picture && <div className="nm-mini"><YarnFlake picture={made.picture} look={LOOKS.night} lit={part} label="The snowflake, small" /></div>}
              {made.reading.by.sound && <p className="ht-note">Read by the sound of its letters as <strong>{made.key.replace(/'/g, '')}</strong>.</p>}
              {made.reading.by.number && <p className="ht-note">A sign that is no letter is written with its number, as five letters.</p>}
              <LetterList made={made} lit={part} onLit={(p) => setLit(p === undefined ? undefined : { key: made.key, part: p })} />
              <details className="nm-more"><summary>The whole alphabet</summary><Alphabet /><p className="ht-note">Vowels are loops, consonants are twigs. Two letters share each pair of branches; the one that is seldom used stands two stitches further out.</p></details>
            </section>
          )}
        </div>
      </div>

      {made && <Results made={made} now={ready} state={state} patch={patch} firstTab={firstTab} open={open} onPrint={setPaper} />}

      <section className="ui-card nm-family-box" aria-labelledby="nm-family">
        <h2 className="ht-h2" id="nm-family">A sheet for the family</h2>
        <p className="ht-note">One snowflake for each name, all on one page to look at, save or print.</p>
        <div className="nm-family-ask">
          <label className="ui-field"><span className="ui-field__label">Names, one on each line</span>
            <textarea className="ui-input" rows={Math.max(4, Math.min(12, state.family.split('\n').length + 1))} value={state.family} spellCheck={false} autoCorrect="off" onChange={(e) => patch({ family: cleanFamily(e.target.value) })} /></label>
          <div className="nm-family-more">
            {typed && !it.trouble && !inSheet && <Button icon="plus" onClick={() => patch({ family: withName(state.family, state.name) })}>Add {typed}</Button>}
            <label className="ui-field"><span className="ui-field__label">Heading, if you like</span><input className="ui-input" value={state.heading} maxLength={80} placeholder="Our winter" onChange={(e) => patch({ heading: cleanName(e.target.value) })} /></label>
          </div>
        </div>
        {names.length > MOST_NAMES && <p className="nm-trouble" role="alert">A sheet holds {MOST_NAMES} names. The first {MOST_NAMES} are shown.</p>}
        {family.members.length > 0 && <>
          <div className="nm-night">
            {state.heading.trim() && <p className="nm-night__head">{state.heading}</p>}
            <ul>{family.members.map((m) => (
              <li key={m.name}><button type="button" onClick={() => { patch({ name: m.name }); window.scrollTo({ top: 0 }); }} title={`Open ${m.name}`}>
                {m.made?.picture ? <YarnFlake picture={m.made.picture} look={LOOKS.night} label={`The snowflake of ${m.name}`} /> : <span className="nm-night__wait">{m.trouble ? troubleWords(m.trouble) : m.error ?? '…'}</span>}
                <span>{m.name}</span>{m.made && <small>about {(m.made.stats.diameterMm / 10).toFixed(0)} cm</small>}
              </button></li>))}</ul>
          </div>
          <div className="ht-btns">
            <Button variant="primary" icon="pattern" disabled={!allDone && family.done < family.members.length || !withPicture.length} onClick={() => setPaper('family')}>Print the sheet</Button>
            <Button icon="download" disabled={family.done < family.members.length || !withPicture.length} onClick={() => saved(saveFamily(family.members, state.heading.trim()))}>Save as a picture</Button>
            <PaperChoice value={state.paper} onChange={(p) => patch({ paper: p })} />
            {family.done < family.members.length && <span className="ht-note" role="status">{family.done} of {family.members.length} drawn…</span>}
          </div>
        </>}
      </section>

      {paper === 'pattern' && made && <Printed onDone={() => setPaper(null)}><PatternSheet made={made} terms={state.terms} /></Printed>}
      {paper === 'card' && made && <Printed onDone={() => setPaper(null)}><GiftCard made={made} paper={state.paper} /></Printed>}
      {paper === 'family' && <Printed onDone={() => setPaper(null)}><FamilySheet members={family.members} heading={state.heading.trim()} paper={state.paper} /></Printed>}
    </Page>
  );
}

const PaperChoice = ({ value, onChange }: { value: PaperSize; onChange: (p: PaperSize) => void }) => <SegmentedControl<PaperSize> label="Paper" value={value} onChange={onChange} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />;

function Facts({ made }: { made: Made }) {
  const yarn = useDesignYarn(made.pattern, THREAD), n = made.arms.flat().length;
  return (
    <dl className="nm-facts ui-card">
      <div><dt>Tip to tip</dt><dd>about {sizeCm(made)}</dd></div>
      <div><dt>Thread</dt><dd>{yarn.value}</dd></div>
      <div><dt>Work</dt><dd>{made.stats.rounds} rounds, {n} letter{n === 1 ? '' : 's'}</dd></div>
      <p className="ht-note">Estimated, in crochet cotton no. 10 with a 1.5 mm steel hook. {made.check.ok ? 'The heart lies flat by its counts, and the arms are pinned out.' : made.check.summary}</p>
    </dl>
  );
}

function Results({ made, now, state, patch, firstTab, open, onPrint }: { made: Made; now: boolean; state: NamesState; patch: (p: Partial<NamesState>) => void; firstTab: Tab; open: (feature: string) => void; onPrint: (p: Printing) => void }) {
  const [tab, setTab] = useState<Tab>(firstTab), [pinned, setPinned] = useState(true), card = cardSize(state.paper);
  const panel = (id: Tab, content: () => ReactNode) => (tab === id ? <div role="tabpanel" aria-label={TABS.find((t) => t.id === id)!.label} className="ht-panel">{content()}</div> : null);
  return (
    <section className="ui-card ht-results nm-results" aria-label="Pattern, chart, 3D, template and thread">
      <Tabs<Tab> label="Pattern, chart, 3D, template and thread" value={tab} onChange={setTab} tabs={TABS} />
      {panel('pattern', () => <>
        <div className="ht-btns">
          {now ? <Badge tone="ok" dot>Checked: every round counts out</Badge> : <Badge tone="outline">Counting…</Badge>}
          <span className="spacer" />
          <SegmentedControl<Terms> label="Pattern written in" value={state.terms} onChange={(terms) => patch({ terms })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        <TermsNote text={made.text} />
        <Written made={made} />
        <Toggle label="Leave the name out of the pattern" checked={state.nameless} onChange={(nameless) => patch({ nameless })} />
        <p className="ht-note">For sharing it without saying whose it is. The stitches still spell the name, for anyone who knows the letters.</p>
        <section className="lb-making"><h3 className="ht-h2">Finishing</h3><ol>{finishing(made).map((t) => <li key={t}>{t}</li>)}</ol></section>
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!now} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!now || !made.picture} onClick={() => onPrint('pattern')}>Print</Button>
          <Button icon="copy" disabled={!now} onClick={() => copyText(made.text)}>Copy</Button>
          <Button icon="download" disabled={!now || !made.picture} onClick={() => saved(savePicture(made.picture!, made.name))}>Save the picture</Button>
        </div>
        <section className="nm-gift"><h3 className="ht-h2">A card to go with it</h3>
          <p className="ht-note">One printed side of a sheet, folded twice: a card of {card.w.toFixed(0)} by {card.h.toFixed(0)} mm with the snowflake and the name on the front. Inside it says which branch is which letter.</p>
          <div className="ht-btns"><Button icon="pattern" disabled={!now || !made.picture} onClick={() => onPrint('card')}>Print the card</Button><PaperChoice value={state.paper} onChange={(p) => patch({ paper: p })} /></div>
        </section>
      </>)}
      {panel('chart', () => <><div className="ht-chart"><ChartView pattern={made.pattern} params={THREAD} showFlatness={false} /></div>
        <p className="ht-note">Rounds are read from the middle outwards. {made.arms.length > 1 ? 'Two kinds of arm take turns: switch to Whole to see both.' : 'All six arms are the same.'}</p></>)}
      {panel('3d', () => <>
        <SegmentedControl<'pinned' | 'free'> label="How it lies" value={pinned ? 'pinned' : 'free'} onChange={(v) => setPinned(v === 'pinned')} options={[{ value: 'pinned', label: 'Pinned out' }, { value: 'free', label: 'Before blocking' }]} />
        <div className="nm-3d"><SimView pattern={made.pattern} params={THREAD} blocked={pinned} table pins={made.pins} showPins={false} style={{ height: '100%' }} /></div>
        <p className="ht-note">{pinned ? `Held at the ${made.pins.length} marks of the pinning template, the rest of the thread settled between them.` : 'Fresh off the hook, resting on a table: the arms lie roughly where they want to.'} An approximate model, not a photograph.</p>
      </>)}
      {panel('template', () => <TemplateCard svg={snowflakeTemplateSvg({ shape: made.shape, spec: made.spec, title: `${made.name}: pinning template` })} title={`${made.name} snowflake`}
        note={made.shape.acrossMm > FITS_MM ? `This template is ${(made.shape.acrossMm / 10).toFixed(0)} cm across, wider than a sheet of paper at actual size. Print it on A3, or take the SVG to a copy shop. The scale bar must measure 5 cm.` : undefined} />)}
      {panel('thread', () => <YarnPanel pattern={made.pattern} params={THREAD} defaultOpen title={null} />)}
    </section>
  );
}

/** The rounds, and before the last one the arm in small steps, a letter each. */
function Written({ made }: { made: Made }) {
  const all = lines(made.text);
  return (
    <div className="nm-rows" role="group" aria-label="The written pattern" tabIndex={0}>
      {all.map((l, i) => {
        if (l.rnd) return <p key={i}><strong>{l.rnd}</strong> {l.words}</p>;
        const step = /^ {2}([^:]+): (.*)$/.exec(l.words);
        return <Fragment key={i}>{step ? <p className="nm-rows__step"><strong>{step[1]}</strong> {step[2]}</p> : <p className="nm-rows__note">{l.words}</p>}</Fragment>;
      })}
    </div>
  );
}
