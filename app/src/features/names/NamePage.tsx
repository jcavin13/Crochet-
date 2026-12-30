/** The page of the name snowflakes (#/names): one field, the snowflake at once, and under it what each letter did, the pattern, the card and the family. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import type { GeneratorCall } from '@/app/frozen/key';
import { NAME_HOLDS, NAME_VERSION } from '@/core/name';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { SnowPreview } from '@/features/designer/snowflake/SnowPreview';
import { printSvg } from '@/features/designer/TemplateCard';
import { useDesignYarn } from '@/features/designer/yarn';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Icon } from '@/ui';
import { CardPanel, FamilyPanel, savedPicture, sheetReady } from './Give';
import { LetterPanel } from './Letters';
import { Chart, FILE_TITLE, In3D, Template, templateOf, tooWide, Written } from './Results';
import { FamilySheet, GiftCard, PatternSheet, Printed, sizeCm, type Printing } from './Sheets';
import { cleanName, EXAMPLE, GENERATOR, type NamesState } from './state';
import type { Member, Shown } from './useNames';
import { THREAD } from './work';
import { troubleWords } from './words';
import { LOOKS } from './yarn2d';
import { YarnFlake } from './YarnFlake';

/** `change` is "Letters": the shared page keeps the piece in sight on that one, so that a letter that is tapped is seen to light up. */
type Tab = 'change' | 'pattern' | 'chart' | 'card' | 'family' | '3d' | 'template' | 'thread';
const LATER: readonly Tab[] = ['pattern', 'chart', 'card', 'family', '3d', 'template', 'thread'];
const smooth = (): ScrollBehavior => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export interface NamePageProps { state: NamesState; setState: (s: NamesState) => void; it: Shown; family: { members: Member[]; done: number } }

export function NamePage({ state, setState, it, family }: NamePageProps) {
  const patch = (p: Partial<NamesState>) => setState({ ...state, ...p });
  // the address says which tab is open, and never a name
  const [search, setSearch] = useSearchParams(), view = search.get('view'), tab: Tab = LATER.find((t) => t === view) ?? 'change';
  const setTab = (t: Tab) => { const n = new URLSearchParams(search); if (t === 'change') n.delete('view'); else n.set('view', t); setSearch(n, { replace: true }); };
  /** To a tab from somewhere else on the page: on a phone it lies further down. */
  const goTo = (t: Tab) => { setTab(t); setTimeout(() => { const work = document.querySelector('.nm-page .ds-work'); if (work && work.getBoundingClientRect().top > window.innerHeight / 3) work.scrollIntoView({ block: 'start', behavior: smooth() }); }, 60); };

  // (eight tabs: on a phone the last ones are beyond the edge of their row)
  useEffect(() => { const row = document.querySelector('.nm-page .ds-tabs'), el = row?.querySelector('[aria-selected="true"]'); if (!row || !el) return; const a = row.getBoundingClientRect(), b = el.getBoundingClientRect(); if (b.right > a.right || b.left < a.left) row.scrollLeft += b.left - a.left - (a.width - b.width) / 2; }, [tab]);

  const [lit, setLit] = useState<{ key: string; part: number }>(), [paper, setPaper] = useState<Printing | null>(null), printed = useCallback(() => setPaper(null), []);
  const { made } = it, typed = state.name.trim(), part = lit && lit.key === made?.key ? lit.part : undefined, ready = it.now && !!made;
  const trouble = it.trouble && typed ? troubleWords(it.trouble) : it.error, waiting = !it.now && !trouble;
  // a sheet that waits for its picture is for the name it was asked for, not for the next one
  useEffect(() => setPaper((p) => (p === 'family' ? p : null)), [typed]);
  const call = useMemo<GeneratorCall>(() => ({ generator: GENERATOR, input: { name: made?.name ?? '', terms: state.terms, nameless: state.nameless, version: NAME_VERSION } }), [made?.name, state.terms, state.nameless]);
  const { save, open } = useSaveOpen(made?.text ?? '', { call }), thread = useDesignYarn(made?.pattern, THREAD).value;
  const none = <p className="ds-small">{waiting ? 'Making the snowflake…' : 'Here as soon as there is a name that can be read.'}</p>;

  return (
    <DesignerShell<Tab> page="names" className="nm-page" ready={ready} onCrochet={() => open('counter')} onSave={save}
      more={[...elsewhere(open, made?.text ?? ''), 'separator', { label: 'Save the picture', icon: 'download', disabled: !made?.picture, onSelect: () => savedPicture(made!) }]}
      print={[
        { label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The card, to fold', onSelect: () => setPaper('card') },
        { label: 'The sheet for the family', onSelect: () => (sheetReady(family) ? setPaper('family') : goTo('family')) },
        { label: 'The pinning template, true size', onSelect: () => (tooWide(made!) ? goTo('template') : printSvg(templateOf(made!), FILE_TITLE)) },
      ]}
      kinds={<section className="nm-ask" aria-label="The name">
        <label className="nm-field"><span>A name</span>
          <input className="ui-input nm-input" value={state.name} maxLength={80} placeholder="Type a name" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-invalid={!!trouble || undefined} aria-describedby={trouble ? 'nm-trouble nm-private' : 'nm-private'}
            onChange={(e) => patch({ name: cleanName(e.target.value) })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
        {trouble && <p id="nm-trouble" className="nm-trouble" role="alert"><Icon name="alert" size={17} /> <span>{trouble}</span></p>}
        <p id="nm-private" className="nm-private">Names stay on this device. None is sent anywhere, and a share link carries one only after you have seen it and said yes.</p>
      </section>}
      piece={{ label: 'The snowflake',
        name: made ? (typed || !it.now ? made.name : `The word “${EXAMPLE}”`) : 'No snowflake yet',
        line: !made ? '' : trouble ? 'The one before. Type a name to see yours.' : typed ? `About ${sizeCm(made)} across, ${made.stats.rounds} rounds, ${thread}` : 'An example. Type a name to see yours.',
        busy: waiting && !made ? { words: 'Making the snowflake…', alone: true } : undefined,
        bad: made && !made.check.ok ? 'needs a look' : undefined,
        picture: <div className="nm-stage" aria-busy={waiting} data-old={!!made && !it.now || undefined}>
          {made?.picture ? <YarnFlake picture={made.picture} look={LOOKS.night} lit={part} label={`The snowflake of ${made.name}, in white yarn`} />
            : made ? <SnowPreview shape={made.shape} size="100%" label={`The snowflake of ${made.name}, as a drawing`} /> : <p>{waiting ? 'Making the snowflake…' : 'Your snowflake will be here.'}</p>}
        </div> }}
      safety={{ short: 'Not for children under 3.', whole: <p>It is a small ornament with thin loops, not a toy, and not for children under 3. Hang it where they cannot reach it.</p> }}
      notes={made && !made.check.ok && <p className="nm-trouble"><Icon name="alert" size={17} /> <span>{made.check.summary}</span></p>}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: 'Letters', panel: made ? <LetterPanel made={made} lit={part} onLit={(p) => setLit(p === undefined ? undefined : { key: made.key, part: p })} /> : none },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && (made ? <Written made={made} ready={ready} terms={state.terms} thread={thread} nameless={state.nameless} onNameless={(nameless) => patch({ nameless })} onTemplate={() => goTo('template')} /> : none) },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && (made ? <Chart made={made} /> : none) },
        { id: 'card', label: 'Card', panel: tab === 'card' && (made ? <CardPanel made={made} ready={ready} paper={state.paper} onPaper={(p) => patch({ paper: p })} onPrint={() => setPaper('card')} /> : none) },
        { id: 'family', label: 'Family', panel: tab === 'family' && <FamilyPanel state={state} patch={patch} family={family} typed={it.trouble ? '' : typed} onOpen={(name) => { patch({ name }); window.scrollTo({ top: 0, behavior: smooth() }); }} onPrint={() => setPaper('family')} /> },
        { id: '3d', label: '3D', panel: tab === '3d' && (made ? <In3D made={made} /> : none) },
        { id: 'template', label: 'Template', panel: tab === 'template' && (made ? <Template made={made} ready={ready} /> : none) },
        { id: 'thread', label: 'Thread', panel: tab === 'thread' && (made ? <YarnPanel pattern={made.pattern} params={THREAD} defaultOpen title={null} /> : none) },
      ]}
      how={<>
        <p>Every letter is a pair of side branches on the arms. Read an arm from the middle outwards and it spells the name. The first letter also chooses the heart, and the last one the tip. Names that begin alike have the same heart, so a family looks like one.</p>
        <p>Up to six letters stand on all six arms. A longer name, or one of two parts, is divided: the first half on every second arm, the rest on the arms between. {NAME_HOLDS} letters fit at most.</p>
        <p><strong>Is it only mine?</strong> Names that are spelled differently always get different snowflakes: the stitches can be read back, letter by letter. With one to six letters alone there are 321 million of them. But everyone with your name has your snowflake too, and two names that are nearly the same look nearly the same: an accent, for one, is a single stitch.</p>
        <p>These count as the same: capitals or not, stray spaces, a hyphen or a space, apostrophes and full stops, and one accent or another. Greek, Cyrillic, Hebrew, Arabic, Japanese kana and Korean are read by the sound of the letters, so a name and its usual spelling in our letters may share a snowflake. Other signs, Chinese characters for one, are written with their number.</p>
      </>}>
      {paper === 'pattern' && made?.picture && <Printed onDone={printed}><PatternSheet made={made} terms={state.terms} /></Printed>}
      {paper === 'card' && made?.picture && <Printed onDone={printed}><GiftCard made={made} paper={state.paper} /></Printed>}
      {paper === 'family' && <Printed onDone={printed}><FamilySheet members={family.members} heading={state.heading.trim()} paper={state.paper} /></Printed>}
    </DesignerShell>
  );
}
