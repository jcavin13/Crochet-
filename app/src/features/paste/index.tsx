// Paste in a pattern (#/paste): any crochet pattern, the way people write them. The reader
// (core/paste) runs here on the device; the words are kept with the pattern made from them and go
// nowhere else.
import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, Page, PageHeader, SegmentedControl, toast } from '@/ui';
import { patternHref, useCompiled } from '@/app/hooks';
import { LabelWithNew } from '@/app/NewBadge';
import { PASTE_IS_NEW } from '@/app/newFeatures';
import { toastWhenSaved } from '@/app/savedToast';
import { usePersistentState } from '@/store';
import { useLibrary } from '@/store/library';
import { readPattern, type PasteResult, type Remark } from '@/core/paste';
import { PASTE_EXAMPLES } from './examples';
import { Ledger } from './Ledger';
import { QuestionCard } from './QuestionCard';
import { checked, cleanState, EMPTY, keepAnswers, MAX_CHARS, placeWords, plural, settled, STATE_KEY, summary, type PasteState } from './state';
import './paste.css';

const Preview = lazy(() => import('./Preview').then((m) => ({ default: m.Preview })));

export default function PastePage() {
  const [raw, setRaw, hydrated] = usePersistentState<PasteState>(STATE_KEY, EMPTY);
  const state = useMemo(() => cleanState(raw), [raw]);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const libraryReady = useLibrary((s) => s.hydrated);
  // the words handed over by the editor, or those a pattern was made from (?pattern=…)
  const given = (location.state as { pasted?: string } | null)?.pasted;
  const id = params.get('pattern');
  useEffect(() => {
    if (!hydrated) return;
    if (given) { setRaw({ text: given.slice(0, MAX_CHARS), answers: {} }); navigate('/paste', { replace: true, state: null }); return; }
    if (!id || !libraryReady) return;
    const p = useLibrary.getState().records[id]?.pasted;
    if (p) setRaw({ text: p.text, answers: p.answers, from: id }); else toast('The words this pattern came from are not kept with it.', { tone: 'error' });
    navigate('/paste', { replace: true });
  }, [hydrated, libraryReady, given, id, navigate, setRaw]);
  if (!hydrated || given || id) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <PasteView state={state} setState={setRaw} />;
}

export function PasteView({ state, setState }: { state: PasteState; setState: (s: PasteState) => void }) {
  const has = state.text.trim().length > 0;
  const [writing, setWriting] = useState(!has);
  useEffect(() => { if (!has) setWriting(true); }, [has]);
  const take = useCallback((text: string) => { setState({ text: text.slice(0, MAX_CHARS), answers: {} }); setWriting(false); window.scrollTo?.(0, 0); }, [setState]);
  return (
    <Page wide className="pa-page">
      <PageHeader
        title={<LabelWithNew label="Paste in a pattern" isNew={PASTE_IS_NEW} />}
        description={writing ? 'Copy a crochet pattern from a web page, a PDF or your notes, the way it was written, and put it here. It is counted, charted and shown in 3D.' : undefined}
      />
      {writing ? <Start state={state} setState={setState} onRead={() => setWriting(false)} onTake={take} /> : <Reading state={state} setState={setState} onEdit={() => setWriting(true)} />}
    </Page>
  );
}

/** The words go in here. */
function Start({ state, setState, onRead, onTake }: { state: PasteState; setState: (s: PasteState) => void; onRead: () => void; onTake: (text: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const ready = state.text.trim().length > 0;
  const open = async (f: File | undefined) => {
    if (!f) return;
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { toast('A PDF cannot be opened here. Open it, select its text, copy it and paste it in.', { tone: 'error', ms: 8000 }); return; }
    if (f.size > 2_000_000) { toast('This file is too big to be one pattern.', { tone: 'error' }); return; }
    onTake(await f.text());
  };
  return (
    <div className="pa-start">
      <Card className="pa-in">
        <label className="pa-in__label" htmlFor="pa-text">The pattern, as it was written</label>
        <textarea
          id="pa-text" className="ui-input pa-in__text" value={state.text} spellCheck={false} maxLength={MAX_CHARS}
          placeholder={'Round 1: magic ring, 6 sc (6)\nRound 2: inc in each st around (12)\n…'}
          onChange={(e) => setState({ text: e.target.value, answers: keepAnswers(state.answers) })}
          onPaste={(e) => { if (ready) return; const t = e.clipboardData.getData('text/plain'); if (t.trim().split('\n').length < 2) return; e.preventDefault(); onTake(t); }}
        />
        <div className="row pa-in__do">
          <Button variant="primary" disabled={!ready} onClick={onRead}>Read it</Button>
          <Button icon="upload" onClick={() => file.current?.click()}>Open a text file</Button>
          {ready && <Button variant="ghost" icon="trash" onClick={() => setState(EMPTY)}>Clear</Button>}
          <input ref={file} type="file" accept=".txt,text/plain" hidden aria-label="Open a text file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <p className="muted small pa-in__small">It is read here on your device and sent nowhere. The words stay on this device, with the pattern you make from them. A pattern you bought is for your own use.</p>
      </Card>
      <div className="pa-try">
        <h2 className="pa-try__title">Nothing at hand? Try one of these</h2>
        <div className="pa-try__list">
          {PASTE_EXAMPLES.map((x) => (
            <button key={x.id} type="button" className="pa-try__item" onClick={() => onTake(x.text)}>
              <strong>{x.label}</strong><span className="muted small">{x.what}</span>
            </button>
          ))}
        </div>
        <h2 className="pa-try__title">What it can read</h2>
        <ul className="pa-can small">
          <li>US and UK terms, abbreviations or whole words, rounds and rows</li>
          <li>Repeats in stars and brackets, “rep Row 2”, sizes, several parts, colours</li>
          <li>Broken lines, page numbers and stories in between: they are left out, and you see which</li>
          <li>What it is not sure of, it asks. What it does not understand, it shows</li>
        </ul>
      </div>
    </div>
  );
}

function Reading({ state, setState, onEdit }: { state: PasteState; setState: (s: PasteState) => void; onEdit: () => void }) {
  const navigate = useNavigate();
  const deferred = useDeferredValue(state);
  const result = useMemo(() => readPattern(deferred.text, { answers: deferred.answers }), [deferred.text, deferred.answers]);
  const compiled = useCompiled(result.ok ? result.text : '', 0);
  const { read, open } = summary(result);
  const qs = result.questions;
  const [at, setAt] = useState<string | undefined>(undefined);
  const firstOpen = qs.findIndex((q) => !q.answered);
  const shownAt = Math.max(0, at !== undefined && qs.some((q) => q.id === at) ? qs.findIndex((q) => q.id === at) : firstOpen < 0 ? 0 : firstOpen);
  const [seeAnswers, setSeeAnswers] = useState(false);
  const q = qs[shownAt];
  const showCard = !!q && (open > 0 || seeAnswers);
  const answer = (id: string) => {
    setState({ ...state, answers: { ...state.answers, [q.id]: id } });
    // on to the next one that is still open
    const next = [...qs.slice(shownAt + 1), ...qs.slice(0, shownAt)].find((x) => !x.answered);
    setAt(next?.id);
  };
  const scrollTo = (line: number) => { for (let n = line; n > 0; n--) { const el = document.getElementById(`pa-line-${n}`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; } } };
  const rewrite = (from: number, to: number, text: string) => {
    const lines = state.text.replace(/\r\n?/g, '\n').split('\n');
    lines.splice(from - 1, to - from + 1, ...text.split('\n'));
    setState({ ...state, text: lines.join('\n'), answers: keepAnswers(state.answers) });
  };
  const good = result.ok && !!compiled.pattern;
  const openPattern = () => {
    const lib = useLibrary.getState();
    const same = Object.values(lib.records).find((r) => r.text === result.text);
    const rec = same ?? lib.create({ text: result.text, origin: 'user', pasted: { text: state.text, answers: state.answers } });
    if (!same) void toastWhenSaved(rec.id, 'Saved to My patterns');
    // from now on the words are kept with the pattern alone; the way back finds them there
    if (rec.pasted) { setState(EMPTY); navigate(`/paste?pattern=${encodeURIComponent(rec.id)}`, { replace: true }); }
    navigate(patternHref('editor', rec.id));
  };
  const all = result.read === result.total;
  const sure = checked(result);
  const how = sure && <p className={`pa-check is-${sure.kind}`}><Icon name={result.checks.no ? 'alert' : sure.kind === 'all' ? 'check' : 'info'} size={17} /><span>{sure.lead && <strong>{sure.lead}</strong>} {sure.text}</span></p>;
  return (
    <div className="pa-work">
      {/* nothing confirms the reading: that comes before how much was read */}
      {sure?.kind === 'none' && how}
      <div className={`pa-bar${good && all && open === 0 && !result.checks.no && sure?.kind !== 'none' ? ' is-done' : ''}`} role="status" aria-live="polite">
        <span className="pa-bar__what">
          <strong>{read}</strong>
          {open > 0 ? <Badge tone="warning">{plural(open, 'question')}</Badge> : result.total > 0 && all && !result.checks.no ? <Badge tone={sure?.kind === 'none' ? 'neutral' : 'ok'}>{sure?.kind !== 'none' && <Icon name="check" size={12} />}nothing left to ask</Badge> : null}
          {result.checks.no > 0 && <Badge tone="warning"><Icon name="alert" size={12} />{result.checks.no === 1 ? '1 does not add up' : `${result.checks.no} do not add up`}</Badge>}
          {result.total - result.read > 0 && <Badge tone="error">{result.total - result.read === 1 ? '1 not read' : `${result.total - result.read} not read`}</Badge>}
        </span>
        <span className="pa-bar__do">
          <Button size="sm" icon="edit" onClick={onEdit}>Change the text</Button>
          <Button variant="primary" disabled={!good} onClick={openPattern}>{all ? 'Open the pattern' : 'Open what was read'}</Button>
        </span>
      </div>

      {sure?.kind !== 'none' && how}

      <div className="pa-cols">
        <div className="pa-main">
          {showCard && <QuestionCard key={q.id} q={q} index={shownAt} of={qs.length} onAnswer={answer} onMove={(d) => setAt(qs[shownAt + d]?.id)} onShow={() => scrollTo(q.at.line)} />}
          {!showCard && qs.length > 0 && <button type="button" className="pa-answers tap-text" onClick={() => { setSeeAnswers(true); setAt(qs[0].id); }}><Icon name="check" size={16} />{plural(qs.length, 'question')} answered. Look at {qs.length === 1 ? 'it' : 'them'} again</button>}
          {result.total === 0 && (
            <Card className="pa-nothing"><p style={{ margin: 0 }}>No rounds or rows were found in this text. A line that starts with “Round 1:”, “Rnd 1”, “R1” or “Row 1” helps, and so does a line with the instructions alone.</p></Card>
          )}
          <Card flush className="pa-ledgercard">
            <Ledger result={result} active={showCard ? [q.at.line] : []} onQuestion={(id) => { setAt(id); setSeeAnswers(true); window.scrollTo?.({ top: 0, behavior: 'smooth' }); }} onRewrite={rewrite} />
          </Card>
        </div>
        <aside className="pa-side">
          <Card className="pa-chartcard">
            {compiled.pattern && result.ok
              ? <Suspense fallback={<div className="pa-chart"><p className="muted small pa-chart__none">Drawing…</p></div>}><Preview pattern={compiled.pattern} title={result.title} partial={!all} parts={result.parts.length} /></Suspense>
              : <div className="pa-chart"><p className="muted small pa-chart__none">The chart appears here as soon as the first round is read.</p></div>}
          </Card>
          <Card>
            <h2 className="pa-side__title">Stitch names</h2>
            <div className="row pa-terms">
              <SegmentedControl label="The pattern is written in" value={result.terms} onChange={(v) => setState({ ...state, answers: { ...state.answers, terms: v } })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
            </div>
            <p className="muted small" style={{ margin: 0 }}>{termsWhy(result.remarks, result.terms, !!state.answers.terms)}</p>
          </Card>
          <Settled result={result} />
          <p className="muted small pa-own">Read on your device, sent nowhere. If you bought this pattern, it is for your own use.</p>
        </aside>
      </div>
    </div>
  );
}

function termsWhy(remarks: Remark[], terms: string, chosen: boolean): string {
  if (chosen) return `Read in ${terms} terms, as you said.`;
  const r = remarks.find((x) => /^Read as (?:US|UK) terms: /.test(x.text));
  if (!r) return 'The text does not say; this is taken for now.';
  const why = r.text.replace(/^Read as (?:US|UK) terms: /, '');
  return why.charAt(0).toUpperCase() + why.slice(1);
}

/** What had two readings and was not asked: by which number, or for which reason. */
function Settled({ result }: { result: PasteResult }) {
  const all = settled(result), number = all.filter((x) => x.by === 'number'), reason = all.filter((x) => x.by === 'reason');
  if (!all.length) return null;
  const list = (v: typeof all) => (
    <ul className="pa-settled small">
      {v.map((x) => <li key={x.ask + x.taken + (x.why ?? '')}><span className="muted">{x.ask}</span> <strong>{x.taken}</strong>{x.why && <> {x.why}</>} <span className="muted">({placeWords(result, x.lines)})</span></li>)}
    </ul>
  );
  return (
    <Card>
      {number.length > 0 && <><h2 className="pa-side__title">Settled by the numbers</h2><p className="muted small" style={{ marginTop: 0 }}>These could be read in two ways. Only one of them fits the numbers in the pattern.</p>{list(number)}</>}
      {reason.length > 0 && <><h2 className={`pa-side__title${number.length ? ' pa-side__title--next' : ''}`}>Taken without asking</h2><p className="muted small" style={{ marginTop: 0 }}>These could be read in two ways as well. No number decides, but one is plainly the usual one here.</p>{list(reason)}</>}
    </Card>
  );
}
