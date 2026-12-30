/** What goes with a snowflake to whoever gets it: the card to fold, the picture, and the sheet for the family. */
import { Button, SegmentedControl, toast } from '@/ui';
import { saveFamily, savePicture } from './picture';
import { cardSize, CardSeen } from './Sheets';
import { cleanFamily, cleanName, familyNames, MOST_NAMES, withName, type NamesState, type PaperSize } from './state';
import type { Member } from './useNames';
import type { Made } from './work';
import { troubleWords } from './words';
import { LOOKS } from './yarn2d';
import { YarnFlake } from './YarnFlake';

const saved = (p: Promise<void>) => void p.then(() => toast('Picture saved'), () => toast('The picture could not be saved in this browser.', { tone: 'error' }));
export const savedPicture = (made: Made) => saved(savePicture(made.picture!, made.name));
const PaperChoice = ({ value, onChange }: { value: PaperSize; onChange: (p: PaperSize) => void }) => <SegmentedControl<PaperSize> label="Paper" value={value} onChange={onChange} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />;

export function CardPanel({ made, ready, paper, onPaper, onPrint }: { made: Made; ready: boolean; paper: PaperSize; onPaper: (p: PaperSize) => void; onPrint: () => void }) {
  const { w, h } = cardSize(paper), can = ready && !!made.picture;
  return (<>
    <h2 className="ds-h2">A card to go with it</h2>
    <CardSeen made={made} paper={paper} />
    <p className="ds-small">One printed side of a sheet, folded twice: a card of {w.toFixed(0)} by {h.toFixed(0)} mm with the snowflake and the name on the front. Inside it says which branch is which letter.</p>
    <div className="nm-line"><Button variant="primary" icon="pattern" disabled={!can} onClick={onPrint}>Print the card</Button><PaperChoice value={paper} onChange={onPaper} /></div>
    <section className="nm-apart"><h2 className="ds-h2">A picture of it</h2>
      <p className="ds-small">The snowflake on its dark blue, with the name under it, to keep or to give. The name is in the picture, not in the name of the file.</p>
      <div className="nm-line"><Button icon="download" disabled={!can} onClick={() => savedPicture(made)}>Save the picture</Button></div>
    </section>
  </>);
}

type Family = { members: Member[]; done: number };
const drawn = (f: Family) => f.done >= f.members.length;
/** Every name has been tried, and there is a snowflake to show. */
export const sheetReady = (f: Family) => drawn(f) && f.members.some((m) => m.made?.picture);

export function FamilyPanel({ state, patch, family, typed, onOpen, onPrint }: { state: NamesState; patch: (p: Partial<NamesState>) => void; family: Family; /** the name on the page, if it can be read */ typed: string; onOpen: (name: string) => void; onPrint: () => void }) {
  const names = familyNames(state.family), can = sheetReady(family), inSheet = names.some((n) => n.toLowerCase() === typed.toLowerCase());
  return (<>
    <h2 className="ds-h2">A sheet for the family</h2>
    <p className="ds-small">One snowflake for each name, all on one page to look at, save or print.</p>
    <label className="ui-field"><span className="ui-field__label">Names, one on each line</span>
      <textarea className="ui-input nm-names" rows={Math.max(4, Math.min(12, state.family.split('\n').length + 1))} value={state.family} autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => patch({ family: cleanFamily(e.target.value) })} /></label>
    {typed && !inSheet && <Button className="nm-add" icon="plus" onClick={() => patch({ family: withName(state.family, state.name) })}><span>Add {typed}</span></Button>}
    <label className="ui-field"><span className="ui-field__label">Heading, if you like</span><input className="ui-input" value={state.heading} maxLength={80} placeholder="Our winter" autoComplete="off" spellCheck={false} onChange={(e) => patch({ heading: cleanName(e.target.value) })} /></label>
    {names.length > MOST_NAMES && <p className="nm-trouble" role="alert">A sheet holds {MOST_NAMES} names. The first {MOST_NAMES} are shown.</p>}
    {family.members.length > 0 && <>
      <div className="nm-line">
        <Button variant="primary" icon="pattern" disabled={!can} onClick={onPrint}>Print the sheet</Button>
        <Button icon="download" disabled={!can} onClick={() => saved(saveFamily(family.members, state.heading.trim()))}>Save as a picture</Button>
        <PaperChoice value={state.paper} onChange={(p) => patch({ paper: p })} />
        {!drawn(family) && <span className="ds-small" role="status">{family.done} of {family.members.length} drawn…</span>}
      </div>
      <div className="nm-night">
        {state.heading.trim() && <p className="nm-night__head">{state.heading}</p>}
        <ul>{family.members.map((m) => (
          <li key={m.name}><button type="button" onClick={() => onOpen(m.name)} title={`Open ${m.name}`}>
            {m.made?.picture ? <YarnFlake picture={m.made.picture} look={LOOKS.night} label={`The snowflake of ${m.name}`} /> : <span className="nm-night__wait">{m.trouble ? troubleWords(m.trouble) : m.error ?? '…'}</span>}
            <span>{m.name}</span>{m.made && <small>about {(m.made.stats.diameterMm / 10).toFixed(0)} cm</small>}
          </button></li>))}</ul>
      </div>
    </>}
  </>);
}
