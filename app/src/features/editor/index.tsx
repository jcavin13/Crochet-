import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, Icon, Menu, Page, SegmentedControl, SplitPane, buttonClass, toast,
} from '@/ui';
import { compilerAvailable, type Diagnostic } from '@/app/coreApi';
import { patternHref, useCurrentPattern } from '@/app/hooks';
import { NoPatternYet } from '@/app/NoPatternYet';
import { PatternPicker } from '@/app/PatternPicker';
import { exportPattern } from '@/app/patternActions';
import { regenerateAction, regenerateWithLatest } from '@/app/frozen/regenerate';
import { copyShareLink } from '@/app/patternActions';
import { deletePattern, toastWhenSaved } from '@/app/savedToast';
import { useLibrary } from '@/store/library';
import { shownId, storeEdit, type Fork } from './fork';
import { NotationEditor, type NotationEditorHandle } from './NotationEditor';
import { migrateColorComments } from '@/core/notation';
import type { Terms } from '@/core/graph';
import { convertNotationTerms } from './convertTerms';
import { DiagnosticsList, RoundsTable, type Hint } from './Panels';
import { FlatnessCard } from './FlatnessCard';
import { useStitchParams } from '@/app';
import type { ParamSet } from '@/core/params';
import { SymmetryPanel, useSymmetry } from '@/features/symmetry/SymmetryPanel';
import { NewPatternDialog } from './NewPatternDialog';
import { PatternPaper } from './PatternPaper';
import { PiecesPanel, openPiece } from './PiecesPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { NotationVersionNote, showsNotation1Note, updateToNotation2 } from './NotationVersionNote';
import './editor.css';
import { TermsNote } from '@/app/TermsNote';
import { stepsText } from '@/store/text';
import { aboutParts } from '@/app/PatternAbout';
import { foldHeader, headerHasProblems, joinHeader, shiftDiagnostics } from './headerFold';
import { DetailsUnfolded, PatternDetails } from './PatternDetails';

/** Patterns whose notation-1 note was hidden in this session (by record id). */
const hiddenV1Notes = new Set<string>();

export default function EditorPage() {
  const params = useParams();
  const navigate = useNavigate();
  // set by the first key typed into an example, until the route has moved to the copy (fork.ts)
  const [fork, setFork] = useState<Fork | null>(null);
  // another tab changed the pattern too, so what is written here became a copy (store/library.ts):
  // the editor goes on with the copy at once, and the route follows
  const [seenMove, setSeenMove] = useState(() => useLibrary.getState().moved?.n ?? 0);
  const lastMove = useLibrary((s) => s.moved);
  const move = lastMove && lastMove.n > seenMove ? lastMove : null;
  const cur = useCurrentPattern((id) => shownId(shownId(id, fork), move));
  useEffect(() => {
    if (!move) return;
    if (shownId(cur.routeId, fork) === move.from) navigate(patternHref('editor', move.to), { replace: true });
    else setSeenMove(move.n);
  }, [move, cur.routeId, fork, navigate]);
  useEffect(() => {
    if (fork && cur.routeId !== fork.from) setFork(null);
  }, [fork, cur.routeId]);
  const [newOpen, setNewOpen] = useState(false);

  // Show the resolved id in the URL so the page is linkable.
  useEffect(() => {
    if (!params.id && cur.chosen && cur.id && cur.status === 'ready') navigate(patternHref('editor', cur.id), { replace: true });
  }, [params.id, cur.id, cur.chosen, cur.status, navigate]);

  if (!cur.chosen) return <NoPatternYet />;
  if (cur.status === 'loading') return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  if (cur.status === 'missing' || !cur.record) {
    return (
      <Page>
        <EmptyState
          title="Pattern not found"
          actions={<><Link className={buttonClass()} to="/library">Open the library</Link><Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button></>}
        >
          It may have been deleted, or it lives in another browser. Patterns are stored on the device where you made them.
        </EmptyState>
        <NewPatternDialog open={newOpen} onClose={() => setNewOpen(false)} />
      </Page>
    );
  }
  return <EditorView cur={cur} onFork={setFork} onNew={() => setNewOpen(true)} newDialog={<NewPatternDialog open={newOpen} onClose={() => setNewOpen(false)} />} />;
}

function EditorView({ cur, onFork, onNew, newDialog }: { cur: ReturnType<typeof useCurrentPattern>; onFork: (f: Fork) => void; onNew: () => void; newDialog: React.ReactNode }) {
  const navigate = useNavigate();
  const editor = useRef<NotationEditorHandle>(null);
  const [pane, setPane] = useState('notation');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [paper, setPaper] = useState(false), onPrinted = useCallback(() => setPaper(false), []);
  const saving = useLibrary((s) => (cur.id ? !!s.saving[cur.id] : false));
  const failed = useLibrary((s) => (cur.id ? !!s.failed[cur.id] : false));
  const rec = cur.record!;
  /** A new pattern from today's designer; the saved one stays exactly as it is. */
  const regenAction = regenerateAction(rec.design);
  const regenerating = useRef(false);
  const regenerate = async (r: typeof rec) => {
    // the designer runs on this thread for a few seconds: say so first, and take one press at a time
    if (regenerating.current) return;
    regenerating.current = true;
    try {
      toast('Designing with the latest designer…', { ms: 3000 });
      await new Promise((ok) => setTimeout(ok, 60));
      const out = await regenerateWithLatest(r);
      if (out.kind === 'same') toast('The latest designer makes exactly this pattern — nothing to update.');
      else if (out.kind === 'failed') toast(out.message, { tone: 'error', ms: 6000 });
      else {
        toast(regenAction?.how === 'layers'
          ? 'Made a new pattern from its layers with the latest designer. This one is unchanged.'
          : 'Made a new pattern with the latest designer. This one is unchanged.', { ms: 6000 });
        navigate(patternHref('editor', out.id));
      }
    } finally {
      regenerating.current = false;
    }
  };
  const { selected } = useStitchParams(cur.pattern);
  const params = selected as unknown as ParamSet;
  // a project: each piece's symmetry and the arrangement's (core/symmetry assembly.ts)
  const sym = useSymmetry(cur.pattern);
  // undo stack for applied fixes (texts before each fix); survives the fork of a built-in
  const [undo, setUndo] = useState<{ text: string; label: string }[]>([]);

  const counts = { error: 0, warning: 0, info: 0 };
  for (const d of cur.diagnostics) if (d.code !== 'I_NO_COMPILER') counts[d.severity]++;
  const problems = counts.error + counts.warning + counts.info;

  const onChange = useCallback((text: string) => {
    // Typing into a built-in: fork it into My patterns and keep going there, from this key on.
    const fork = storeEdit(rec, text);
    if (!fork) return;
    onFork(fork);
    navigate(patternHref('editor', fork.to), { replace: true });
    void toastWhenSaved(fork.to, 'Copied to My patterns — your edits are saved there.');
  }, [rec, onFork, navigate]);

  const applyFix = useCallback((text: string, label: string) => {
    setUndo((u) => [...u.slice(-19), { text: cur.text, label }]);
    onChange(text);
    if (!cur.readOnly) toast(label ? `Applied — ${label}` : 'Applied');
  }, [cur.text, cur.readOnly, onChange]);
  const undoFix = useCallback(() => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo(undo.slice(0, -1));
    onChange(last.text);
    toast('Fix undone');
  }, [undo, onChange]);

  // notation 1 (no `notation: 2` header): a small note offering the update — never automatic (notation.md 3.3)
  const [v1Hidden, setV1Hidden] = useState(() => hiddenV1Notes.has(rec.id));
  useEffect(() => setV1Hidden(hiddenV1Notes.has(rec.id)), [rec.id]);
  const showV1 = useMemo(() => !v1Hidden && showsNotation1Note(cur.text), [v1Hidden, cur.text]);
  const updateV2 = () => {
    const r = updateToNotation2(cur.text);
    if (!r.ok) { toast(r.reason, { tone: 'error' }); return; }
    applyFix(r.text, r.label);
  };
  const hideV1 = () => { hiddenV1Notes.add(rec.id); setV1Hidden(true); };

  // legacy colour comments ("# Rnd 3: colour B (Sage)", notation.md 3.10): offer to make them real changes
  const legacyColors = useMemo(() => {
    if (cur.readOnly || !/^\s*#.*colou?r\s+[A-Z]/im.test(cur.text) || !/^\s*colou?rs\s*:/im.test(cur.text)) return null;
    const m = migrateColorComments(cur.text);
    return m.migrated > 0 ? m : null;
  }, [cur.text, cur.readOnly]);

  // symmetry defects as hints in the Problems list, positioned by the nodes' source spans
  const hints = useMemo<Hint[]>(() => {
    if (!sym || !cur.pattern) return [];
    const nodes = cur.pattern.graph.nodes;
    return sym.defects.flatMap((d) => {
      const src = d.nodes.map((id) => nodes[id]?.src).filter((x): x is NonNullable<typeof x> => !!x);
      if (!src.length) return [];
      const a = src.reduce((m, x) => (x.line < m.line || (x.line === m.line && x.col < m.col) ? x : m));
      const b = src.reduce((m, x) => {
        const el = x.endLine ?? x.line, ec = x.endCol ?? x.col + 1;
        const ml = m.endLine ?? m.line, mc = m.endCol ?? m.col + 1;
        return el > ml || (el === ml && ec > mc) ? x : m;
      });
      return [{ message: d.message, line: a.line, col: a.col, endLine: b.endLine ?? b.line, endCol: b.endCol ?? b.col + 1, kind: 'Symmetry' }];
    });
  }, [sym, cur.pattern]);

  // The header lines ("params:", "source:", "license:", …) folded into a "Pattern details" block
  // above the text (app pass E5). Display only: edits are joined back onto the header unchanged.
  const [unfolded, setUnfolded] = useState(false);
  const fold = useMemo(() => foldHeader(cur.text), [cur.text]);
  const folded = !unfolded && fold.offset > 0 && !headerHasProblems(cur.diagnostics, fold.offset);
  const shown = folded ? fold.body : cur.text;
  const shownDiags = useMemo(() => (folded ? shiftDiagnostics(cur.diagnostics, fold.offset) : cur.diagnostics), [folded, cur.diagnostics, fold.offset]);
  const onEdit = useCallback((v: string) => {
    if (!folded) return onChange(v);
    // a body that now starts with header lines of its own (a whole pattern pasted): show everything
    if (foldHeader(v).offset > 0) setUnfolded(true);
    onChange(joinHeader(fold.header, v));
  }, [folded, fold.header, onChange]);

  // a pattern pasted here in ordinary words: the strict checker cannot read it, the paste page can
  const [loose, setLoose] = useState<string | null>(null);
  const onPaste = (e: React.ClipboardEvent) => {
    const t = e.clipboardData.getData('text/plain');
    if (t.trim().split('\n').length < 2 || t.length > 60_000) return;
    // the reader is only loaded when somebody pastes something
    void import('@/core/paste/offer').then((m) => { if (m.wantsReading(t)) setLoose(t); }, () => {});
  };

  const jump = useCallback((d: Pick<Diagnostic, 'line' | 'col'> & Partial<Diagnostic>) => {
    setPane('notation');
    if (folded && d.line <= fold.offset) {
      setUnfolded(true);
      requestAnimationFrame(() => requestAnimationFrame(() => editor.current?.jumpTo(d.line, d.col, d.endLine, d.endCol)));
      return;
    }
    const off = folded ? fold.offset : 0;
    requestAnimationFrame(() => editor.current?.jumpTo(d.line - off, d.col, d.endLine ? d.endLine - off : d.endLine, d.endCol));
  }, [folded, fold.offset]);

  // US/UK: rewrite the notation in the other dialect (convertTerms.ts), keeping the compiled graph and every comment.
  const textTerms = useMemo<Terms>(() => (/^\s*terms\s*:\s*UK\b/im.test(headerBlock(cur.text)) ? 'UK' : 'US'), [cur.text]);
  // The terms rule (A3): this switch says which terms the text is written in and rewrites it (a
  // lossless parse → print, refused when the stitches would change). It does not change the
  // reader's setting (Settings → Stitch terms), which the app's own words follow.
  const convertTerms = (v: Terms) => {
    if (v === textTerms) return;
    const res = convertNotationTerms(cur.text, v);
    if (!res.ok) { toast(res.reason, { tone: 'error' }); return; }
    onChange(res.text);
    if (!cur.readOnly) toast(`Converted to ${v} terms.`);
  };

  const save = () => {
    if (cur.readOnly) toast('Examples are read-only — type to make your own copy.');
    else void toastWhenSaved(cur.id!, 'Saved on this device');
  };

  const status = cur.readOnly
    ? <Badge tone="outline">Example · read-only</Badge>
    : failed ? <Badge tone="error"><Icon name="alert" size={12} />Not saved</Badge>
    : saving ? <Badge tone="neutral">Saving…</Badge> : <Badge tone="ok"><Icon name="check" size={12} />Saved</Badge>;

  const check = !compilerAvailable ? <Badge tone="info">checker pending</Badge>
    : cur.pending ? <Badge>checking…</Badge>
    : counts.error ? <Badge tone="error" dot>{counts.error} error{counts.error > 1 ? 's' : ''}</Badge>
    : counts.warning ? <Badge tone="warning" dot>{counts.warning} warning{counts.warning > 1 ? 's' : ''}</Badge>
    : <Badge tone="ok" dot>checks out</Badge>;

  const rounds = cur.pattern?.graph.rounds;

  return (
    <Page wide className="ed-page">
      <header className="ed-head">
        <div className="ed-head__title">
          <h1>{rec.title}</h1>
          <div className="row ed-head__status">{status}{check}{rounds && (cur.pattern?.graph.pieces
            ? <span className="muted small">{cur.pattern.graph.pieces.length} pieces · {cur.pattern.graph.nodes.length} stitches and chains</span>
            : <span className="muted small">{stepsText(rounds.filter((r) => r.kind === 'row').length, rounds.filter((r) => r.kind === 'round').length)} · {rounds[rounds.length - 1]?.stitchCount ?? 0} sts in the last</span>)}</div>
          <TermsNote terms={textTerms} editor />
        </div>
        <div className="ed-head__actions">
          <SegmentedControl
            label="Written in"
            value={textTerms}
            onChange={(v) => convertTerms(v)}
            options={[{ value: 'US', label: 'US', title: 'Written in US terms (sc, dc…) — choose to rewrite the pattern in US terms; the stitches stay the same' }, { value: 'UK', label: 'UK', title: 'Written in UK terms (dc, tr…) — choose to rewrite the pattern in UK terms; the stitches stay the same' }]}
          />
          {/* Chart and 3D are the workspace's other tabs (top bar); the counter is its own tab */}
          <div className="ed-open" role="group" aria-label="Open this pattern in">
            <Link className={buttonClass('default', 'sm')} to={patternHref('counter', cur.id!)}><Icon name="counter" size={18} />Counter</Link>
          </div>
          <Menu
            label="Pattern actions"
            items={[
              { label: 'Print the pattern', icon: 'pattern', onSelect: () => setPaper(true) },
              { label: 'New pattern…', icon: 'plus', onSelect: onNew },
              ...(rec.pasted ? [{ label: 'Show the words it was read from', icon: 'paste' as const, onSelect: () => navigate(`/paste?pattern=${encodeURIComponent(rec.id)}`) }] : []),
              { label: cur.readOnly ? 'Duplicate to My patterns' : 'Duplicate', icon: 'copy', onSelect: () => { const to = cur.duplicate(); if (to) void toastWhenSaved(to, 'Duplicated'); } },
              'separator',
              { label: 'Download notation (.cro)', icon: 'download', onSelect: () => exportPattern(rec, 'cro') },
              { label: 'Download graph (.crochet.json)', icon: 'download', onSelect: () => exportPattern(rec, 'json'), disabled: !cur.pattern },
              { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(cur.text) },
              // only a design saved with its generator input can be made again; the result is a new pattern
              ...(regenAction ? [{ label: regenAction.label, icon: 'sparkle' as const, onSelect: () => void regenerate(rec) }] : []),
              ...(!cur.readOnly ? ['separator' as const, { label: 'Delete…', icon: 'trash' as const, danger: true, onSelect: () => setConfirmDelete(true) }] : []),
            ]}
          />
        </div>
      </header>

      {cur.readOnly && (
        <div className="ed-banner">
          <Icon name="info" />
          <span>This is an example pattern. Start typing to make your own copy, or <button type="button" className="ed-linkbtn tap-text" onClick={() => { const to = cur.duplicate(); if (to) void toastWhenSaved(to, 'Copied to My patterns'); }}>duplicate it</button>.
            {aboutParts(cur.text).length > 0 && <><br /><span className="muted small" data-about>{aboutParts(cur.text).join(' · ')}</span></>}</span>
        </div>
      )}

      <SplitPane
        label="Editor view"
        active={pane}
        onActiveChange={setPane}
        columns="minmax(0, 1.35fr) minmax(320px, 1fr)"
        panes={[
          {
            id: 'notation',
            label: 'Notation',
            content: (
              <Card flush className="ed-card">
                <div className="ed-toolbar">
                  <PatternPicker value={cur.id} label="Pattern" />
                </div>
                {loose !== null && (
                  <div className="ed-banner ed-paste" role="note">
                    <Icon name="paste" />
                    <span>This looks like a pattern in ordinary words. The editor needs its own way of writing, but the app can read it for you.</span>
                    <span className="row">
                      <Button size="sm" variant="primary" onClick={() => navigate('/paste', { state: { pasted: loose } })}>Read it in</Button>
                      <Button size="sm" variant="ghost" onClick={() => setLoose(null)}>Not now</Button>
                    </span>
                  </div>
                )}
                {showV1 && <NotationVersionNote onUpdate={updateV2} onDismiss={hideV1} />}
                <div className="ed-scroll" onPaste={onPaste}>
                  {folded && <PatternDetails header={fold.header} onEdit={() => setUnfolded(true)} />}
                  {!folded && unfolded && fold.offset > 0 && !headerHasProblems(cur.diagnostics, fold.offset) && <DetailsUnfolded onFold={() => setUnfolded(false)} />}
                  <NotationEditor ref={editor} value={shown} onChange={onEdit} diagnostics={shownDiags} stale={cur.pending} onSave={save} lineOffset={folded ? fold.offset : 0} />
                </div>
              </Card>
            ),
          },
          {
            id: 'check',
            label: <>Check {compilerAvailable && problems > 0 && <Badge tone={counts.error ? 'error' : counts.warning ? 'warning' : 'info'}>{problems}</Badge>}</>,
            content: (
              <div className="ed-side">
                <Card>
                  <h2 className="ed-side__title">Problems</h2>
                  <DiagnosticsList diagnostics={cur.diagnostics.filter((d) => d.code !== 'I_NO_COMPILER')} onJump={jump} compilerReady={compilerAvailable} hints={hints} />
                  {legacyColors && (
                    <div className="ed-flat__hint" role="note">
                      <span>{legacyColors.migrated} colour {legacyColors.migrated === 1 ? 'change is' : 'changes are'} written as comments, so the chart, counter and yarn estimate do not see {legacyColors.migrated === 1 ? 'it' : 'them'}.</span>
                      <Button size="sm" icon="check" onClick={() => applyFix(legacyColors.text, 'colour comments made colour changes')}>Make them colour changes</Button>
                    </div>
                  )}
                </Card>
                {cur.pattern?.graph.pieces && (
                  <Card>
                    <h2 className="ed-side__title">Pieces</h2>
                    <PiecesPanel pattern={cur.pattern} params={params} recordId={cur.id ?? undefined} onJump={(line) => jump({ line, col: 1 })} />
                  </Card>
                )}
                <Card>
                  <h2 className="ed-side__title">Stitch counts</h2>
                  {cur.pattern ? (
                    <>
                      <RoundsTable pattern={cur.pattern} onJump={(line) => jump({ line, col: 1 })} />
                      <div className="ed-sym">
                        <SymmetryPanel
                          pattern={cur.pattern}
                          report={sym}
                          compact
                          showLabel="Show in text"
                          onSelectRound={(r) => { const l = cur.pattern?.graph.rounds[r]?.src?.line; if (l) jump({ line: l, col: 1 }); }}
                          onSelectNodes={(ids) => { const h = hints.find((x) => sym?.defects.some((d) => d.nodes === ids && d.message === x.message)); if (h) jump(h); }}
                        />
                      </div>
                    </>
                  ) : (
                    <p className="muted small" style={{ margin: 0 }}>
                      {compilerAvailable ? 'Fix the errors above to see per-round counts.' : 'Per-round counts appear here once the checker is available.'}
                    </p>
                  )}
                </Card>
                {cur.pattern && (
                  <Card>
                    <h2 className="ed-side__title">Flatness</h2>
                    <FlatnessCard
                      pattern={cur.pattern}
                      text={cur.text}
                      params={params}
                      symmetry={sym}
                      busy={cur.pending}
                      onApply={applyFix}
                      onUndo={undo.length ? undoFix : undefined}
                      undoLabel={undo[undo.length - 1]?.label}
                      onJump={(line) => jump({ line, col: 1 })}
                    />
                  </Card>
                )}
                {cur.pattern && (
                  <Card className="ed-yarn">
                    <YarnPanel pattern={cur.pattern} params={params} compact />
                  </Card>
                )}
              </div>
            ),
          },
        ]}
      />
      <p className="ed-hint muted small">
        <Link to="/help/notation">How to write a pattern</Link> · Saved automatically on this device<span className="ed-hint__keys"> · <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>S</kbd> saves now</span>.
      </p>

      {newDialog}
      {paper && <PatternPaper title={rec.title} text={cur.text} onDone={onPrinted} />}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this pattern?"
        body={<>“{rec.title}” will be removed from this device. Download it first if you want to keep a copy.</>}
        confirmLabel="Delete"
        danger
        onConfirm={() => { void deletePattern(rec.id); navigate('/library'); }}
      />
    </Page>
  );
}

/** Lines before the first round line (headers and comments). */
function headerBlock(text: string): string {
  const m = /^\s*(Rnds?|Rounds?|R|Rows?|Foundation|Start|Setup)\b[^:\n]*:/im.exec(text);
  return m ? text.slice(0, m.index) : text;
}
