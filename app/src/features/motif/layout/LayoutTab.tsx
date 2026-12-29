/**
 * Squares laid out: the current, saved and sample motifs arranged into a blanket, scarf or bunting, in the shared page (app/DesignerShell).
 * The piece is the layout drawn to scale, whole and still; a motif is tapped on it to see what it is, to colour it by hand or to leave it
 * out. Under "Chart" the same drawing can be moved about in, with the order, the seams and how the joins fit, and the stitches below it.
 * The joins are compiled off the main thread (projectCheck.ts); before that is done there is nothing to crochet, print or save.
 *
 * URL (optional): ?demo=<id> loads an example project; &step=<n> opens a group of settings (0 the size, 1 the motifs, 2 the colours, 3 the
 * joining, 4 the border); &sheet=1 shows the project sheet; &overlay=order,arrows,seams turns overlays on; &w=<cm>&h=<cm> sets the
 * finished size (the blanket page links here with its size).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DesignerShell, elsewhere, Fold, Folds, TAB_WORDS } from '@/app/DesignerShell';
import { useDesignText, usePageTerms, usePageWords } from '@/app/pageTerms';
import { blanketParams, PALETTES } from '@/core/blanket';
import { prng } from '@/core/generate/random';
import {
  adoptDesignColors, applyTemplate, COLORWAY_GENS, DEFAULT_SPEC, generateColorways, isSample, keptProjectText, planLayout, PROJECT_TEMPLATES, sampleMotifs, suggestLayouts,
  type LayoutPlan, type LayoutSpec, type PlacementRule,
} from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';
import { paramSetById } from '@/core/params';
import { formatLength } from '@/core/yarn';
import { Paper } from '@/features/designer/Paper';
import { Button, ConfirmDialog, Icon, IconButton, Input, Page, toast, Toggle, useBackToClose } from '@/ui';
import { useMotifs } from '../useMotifs';
import { LAYOUT_DEMO_BY_ID } from './demos';
import { LayoutPreview, type Overlay, type PreviewHandle } from './LayoutPreview';
import { MotifGlyph } from './MotifGlyph';
import { checkInputKey, useProjectCheck, type CheckState } from './projectCheck';
import { CheckBanner, CheckedNumbers, fitMap, HowMany, MakingUp, ProjectViews, readMotifs, troubleOf, useSaveProject, Written, yarnOfCheck } from './ProjectResults';
import { Checklist, ProjectSheet, Sheet, Stats, useExport, YarnCard } from './Results';
import { Designs, LuckyFold, MINE } from './Start';
import { BorderStep, ColoursStep, ColourwaysStep, JoiningStep, MotifsStep, OutStep, PlacesStep, SizeStep, TilingStep, type Brush, type MotifEditRequest, type Tool, type TrayItem } from './steps';
import { TilingIcon } from './TilingIcon';
import { usePlanner, type Planner } from './usePlanner';
import { PLACEMENTS, piecesOf, plainly, sizeOf, usedTitles } from './words';
import './layout.css';

export type { MotifEditRequest } from './steps';

export interface LayoutTabProps {
  /** one square, or squares laid out */ kinds: ReactNode; how: ReactNode;
  /** The motif that is being made under "One square" (offered first in the motif picker). */
  current?: MotifDesign;
  /**
   * Ask the page to open a motif under "One square". `request` (optional) asks it to work the
   * motif's edge out again to a side length / stitch count so it fits its neighbours in the layout.
   */
  onEditMotif?: (design: MotifDesign, request?: MotifEditRequest, project?: string) => void;
  /** "Use in a layout" from the other page: put this design (by id) into the first place it fits */
  useRequest?: { id: string; n: number };
  onUsed?: () => void;
}
export type LayoutTabName = 'change' | 'pattern' | 'chart' | 'make' | 'yarn' | 'saved';

const DEFAULT_PARAMS = 'worsted-4_5.0mm';
/** The groups that ?step= and the stored step stand for. */
const STEPS = ['size', 'motifs', 'colours', 'joining', 'border'] as const;
type Step = (typeof STEPS)[number];

export function LayoutTab(p: LayoutTabProps) {
  const planner = usePlanner();
  return <LayoutPage {...p} planner={planner} />;
}

export function LayoutPage({ kinds, how, current, onEditMotif: onEditMotifRaw, useRequest, onUsed, planner, tab: begin = 'change', check }: LayoutTabProps & { planner: Planner; /** the tab to begin with */ tab?: LayoutTabName; /** in place of the one made in the background */ check?: CheckState }) {
  const saved = useMotifs();
  const [sp, setSp] = useSearchParams();
  const { spec, commit } = planner, words = usePageWords('motifs'), terms = usePageTerms('motifs');

  const usedIds = useMemo(() => new Set(Object.values(spec.kinds).flatMap((a) => a.designs.map((u) => u.id))), [spec.kinds]);
  // motifs: the one of the other page, the saved ones, then the samples
  const tray = useMemo<TrayItem[]>(() => {
    const out: TrayItem[] = [];
    const seen = new Set<string>();
    if (current) { const d = current.id ? current : { ...current, id: 'current' }; out.push({ design: d, source: 'current' }); seen.add(d.id!); }
    // (taken into the layout before it was saved: it is still the same one)
    if (current && !seen.has('current') && usedIds.has('current')) { out.push({ design: { ...current, id: 'current' }, source: 'current' }); seen.add('current'); }
    for (const d of saved.motifs) if (d.id && !seen.has(d.id)) { out.push({ design: d, source: 'saved' }); seen.add(d.id); }
    for (const d of sampleMotifs(DEFAULT_PARAMS)) if (!seen.has(d.id!)) { out.push({ design: d, source: 'sample' }); seen.add(d.id!); }
    // motifs this project uses that are no longer in My motifs: the project's own copies
    if (saved.ready) for (const [id, d] of Object.entries(planner.kept)) if (!seen.has(id) && usedIds.has(id)) { out.push({ design: { ...d, id }, source: 'kept' }); seen.add(id); }
    return out;
  }, [current, saved.motifs, saved.ready, planner.kept, usedIds]);
  const designs = useMemo(() => tray.map((t) => t.design), [tray]);
  const onEditMotif = useMemo(() => (onEditMotifRaw ? (d: MotifDesign, req?: MotifEditRequest) => { const to = designs.find((x) => x.id === req?.matchTo); onEditMotifRaw(d, req && { ...req, matchTo: to ? `“${plainly(to.title)}”` : req.matchTo }, spec.name); } : undefined), [onEditMotifRaw, spec.name, designs]);
  const mainId = Object.values(spec.kinds)[0]?.designs[0]?.id;
  const paramsId = designs.find((d) => d.id === mainId)?.paramsId ?? DEFAULT_PARAMS;
  const params = useMemo(() => paramSetById(paramsId) ?? blanketParams(DEFAULT_PARAMS), [paramsId]);
  const plan = useMemo(() => planLayout(spec, designs, params), [spec, designs, params]);
  // the project compiled (off the main thread): joins checked, real stitches, yarn, border
  const own0 = useProjectCheck(spec, designs, params, plan, planner.hydrated && !check), checked = check ?? own0;
  // seed contract (decision 65): the project keeps the text it was written with; reopening it shows
  // that text, even when a later planner writes the same inputs differently
  const inputKey = useMemo(() => checkInputKey(spec, designs, params), [spec, designs, params]);
  const liveOk = checked.check?.status === 'ok' && checked.input === inputKey ? checked.check.text : undefined;
  const kept = liveOk !== undefined ? keptProjectText(planner.project, inputKey, liveOk) : undefined;
  useEffect(() => {
    if (liveOk === undefined || !planner.hydrated) return;
    if (planner.project.frozen?.key !== inputKey) planner.freezeText(inputKey, liveOk);
  }, [liveOk, inputKey, planner.hydrated]); // eslint-disable-line react-hooks/exhaustive-deps
  const patternState: CheckState = kept?.differs && checked.check ? { ...checked, check: { ...checked.check, text: kept.text } } : checked;
  const useLatestText = kept?.differs && liveOk !== undefined ? () => planner.freezeText(inputKey, liveOk, true) : undefined;
  const c = checked.check, text = useDesignText(patternState.check?.text ?? '', terms), ready = liveOk !== undefined && !checked.pending;
  const fit = useMemo(() => fitMap(c), [c]), trouble = useMemo(() => troubleOf(fit), [fit]);

  const [tab, setTab] = useState<LayoutTabName>(begin), [paper, setPaper] = useState<'sheet' | 'pattern' | null>(null), noPaper = useCallback(() => setPaper(null), []);
  const [tool, setTool] = useState<Tool>('inspect');
  const [brush, setBrush] = useState<Brush>({});
  const [overlay, setOverlayState] = useState<Overlay>({ order: false, arrows: false, seams: false, clashes: true });
  const setOverlay = (o: Partial<Overlay>) => setOverlayState((x) => ({ ...x, ...o }));
  const [photo, setPhoto] = useState(false), [showFit, setShowFit] = useState(true);
  const [selected, setSelected] = useState<number | undefined>();
  const [flash, setFlash] = useState<{ slot: number; text: string; n: number } | undefined>();
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(undefined), 2400); return () => clearTimeout(t); }, [flash]);
  const [sheet, setSheet] = useState(false);
  // the full-screen project sheet owns a history entry: the phone's back button closes it (M6)
  useBackToClose(sheet, () => setSheet(false));
  // the sheet opens at its top; closing it returns to where the page was scrolled
  const pageScroll = useRef(0), sheetWasOpen = useRef(false);
  useLayoutEffect(() => {
    if (sheet === sheetWasOpen.current) return;
    sheetWasOpen.current = sheet;
    if (sheet) { pageScroll.current = window.scrollY; window.scrollTo(0, 0); }
    else window.scrollTo(0, pageScroll.current);
  }, [sheet]);
  const [confirmDel, setConfirmDel] = useState<string | undefined>();
  /** the drawing under "Chart", which can be moved about in */
  const preview = useRef<PreviewHandle>(null);

  // keep copies of the saved motifs this project uses, so it copes if one is deleted later
  useEffect(() => {
    if (!planner.hydrated || !saved.ready) return;
    const add: Record<string, MotifDesign> = {};
    for (const d of saved.motifs) {
      if (!d.id || !usedIds.has(d.id)) continue;
      const k = planner.kept[d.id];
      if (!k || k.text !== d.text || k.title !== d.title) { const { pattern: _p, ...plain } = d; add[d.id] = JSON.parse(JSON.stringify(plain)) as MotifDesign; }
    }
    if (Object.keys(add).length) planner.keepDesigns(add);
  }, [planner.hydrated, saved.ready, saved.motifs, usedIds]); // eslint-disable-line react-hooks/exhaustive-deps

  /** a group of settings is asked for: it opens, and is brought into sight where the page is already in use */
  const [want, setWant] = useState<{ step: Step; go: boolean; n: number } | undefined>();
  const ask = useCallback((step: Step, go: boolean) => { if (go) setTab('change'); setWant((w) => ({ step, go, n: (w?.n ?? 0) + 1 })); }, []);

  // "Use in a layout": the first place the motif fits; another tiling when there is none
  useEffect(() => {
    if (!useRequest || !planner.hydrated) return;
    const d = designs.find((x) => x.id === useRequest.id);
    if (!d) return; // not in the tray yet (My motifs still loading): try again on the next render
    const isPart = d.part === 'half' || d.part === 'quarter';
    const k = plan.kinds.find((x) => (isPart ? x.role === 'part' && x.part === d.part : x.role !== 'part') && (x.shape === 'any' || x.shape === d.shape));
    const adopt = adoptDesignColors(spec.palette, d);
    if (k) {
      commit((x) => ({ ...x, palette: adopt.palette, kinds: { ...x.kinds, [k.id]: { designs: [{ id: d.id!, weight: 1, colorways: [] }], blocks: 'checkerboard' } }, paint: {} }));
      toast(`“${d.title}” is in “${spec.name}” now`);
    } else {
      const sug = suggestLayouts([d])[0];
      if (sug) {
        commit((x) => ({ ...x, palette: adopt.palette, tiling: sug.tiling, region: sug.region, options: sug.options, kinds: sug.kinds, mask: [], paint: {}, template: undefined }));
        toast(`“${d.title}” needs another layout: ${sug.name.toLowerCase()} now`);
      } else toast(`No layout here takes a ${d.shape} yet`, { tone: 'error' });
    }
    ask('motifs', false);
    onUsed?.();
  }, [useRequest, planner.hydrated, designs]); // eslint-disable-line react-hooks/exhaustive-deps

  // URL: demo / step / sheet / overlay
  useEffect(() => {
    if (!planner.hydrated) return;
    const demo = sp.get('demo');
    const d = demo ? LAYOUT_DEMO_BY_ID[demo] : undefined;
    const step = sp.get('step');
    if (d) planner.projects.load(`lp-demo-${d.id}`, d.spec(), step !== null ? +step : d.step ?? 0);
    if (step !== null || d?.step) { const s = STEPS[step !== null ? +step : d!.step!]; if (s) ask(s, step !== null); }
    const w = Number(sp.get('w')), h = Number(sp.get('h'));
    if (!d && w > 0 && h > 0) planner.commit((x) => ({ ...x, region: { kind: 'size', widthCm: w, heightCm: h } }));
    if (sp.get('sheet') === '1') setSheet(true);
    const ov = sp.get('overlay');
    if (ov) setOverlay({ order: ov.includes('order'), arrows: ov.includes('arrows'), seams: ov.includes('seams') });
    if (demo || step !== null || sp.get('sheet') || ov || w || h) {
      const next = new URLSearchParams(sp);
      for (const k of ['demo', 'step', 'sheet', 'overlay', 'w', 'h']) next.delete(k);
      setSp(next, { replace: true });
    }
    // also when such a link is followed inside the app (not only on load); the params are removed
    // once applied, so the re-run that follows is a no-op
  }, [planner.hydrated, sp.toString()]); // eslint-disable-line react-hooks/exhaustive-deps

  // keyboard undo / redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) planner.redo(); else planner.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); planner.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [planner.undo, planner.redo]); // eslint-disable-line react-hooks/exhaustive-deps

  const useOfDesign = (id?: string) => Object.values(spec.kinds).flatMap((a) => a.designs).find((u) => u.id === id);
  const toPicture = () => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  /** What a tap on the picture does; for colouring by hand and leaving out the picture has to be in sight. */
  const work = (t: Tool) => { setTool(t); setSelected(undefined); if (t !== 'inspect' && tab !== 'chart') toPicture(); };
  /** a checked error or fallback tapped: show its motifs */
  const showSlots = useCallback((slots: number[]) => {
    const s = slots.find((x) => plan.slots[x] && !plan.slots[x].off);
    if (s === undefined) return;
    setTool('inspect'); setSelected(s);
    setFlash({ slot: s, text: slots.length > 1 ? `Motifs ${slots.map((x) => plan.joining.assembly.order[x] || '?').slice(0, 6).join(', ')}` : `Motif ${plan.joining.assembly.order[s] || ''}`, n: Date.now() });
    preview.current?.focus(s); toPicture();
  }, [plan]);
  const onSlot = useCallback((slot: number, long: boolean) => {
    const s = plan.slots[slot];
    if (!s) return;
    if (tool === 'mask' || (long && tool === 'inspect' && s.off)) {
      commit((x) => ({ ...x, mask: x.mask.includes(s.key) ? x.mask.filter((k) => k !== s.key) : [...x.mask, s.key] }));
      setFlash({ slot, text: s.off ? 'Back again' : 'Left out. Tap it again to bring it back', n: Date.now() });
      return;
    }
    if (s.off) return;
    const pl = plan.placements[slot];
    if (tool === 'paint' || long) {
      const no = plan.joining.assembly.order[slot];
      if (brush.design || brush.colorway) {
        commit((x) => ({ ...x, paint: { ...x.paint, [s.key]: { design: brush.design !== pl?.design ? brush.design : undefined, colorway: brush.colorway } } }));
        const name = useOfDesign(brush.design)?.colorways.find((x) => x.id === brush.colorway)?.name ?? 'as designed';
        setFlash({ slot, text: `Motif ${no || ''}: ${name}`, n: Date.now() });
      } else {
        // nothing chosen: the next colourway of the motif
        const cws = useOfDesign(pl?.design)?.colorways ?? [];
        if (cws.length > 1) {
          const i = cws.findIndex((x) => x.id === pl?.colorway), next = cws[(i + 1) % cws.length];
          commit((x) => ({ ...x, paint: { ...x.paint, [s.key]: { colorway: next.id } } }));
          setFlash({ slot, text: `Motif ${no || ''}: ${next.name} (${(i + 1) % cws.length + 1} of ${cws.length}). Tap again for the next`, n: Date.now() });
        } else setFlash({ slot, text: 'This motif has one colourway: make more under “Colourways”', n: Date.now() });
      }
      return;
    }
    setSelected((cur) => (cur === slot ? undefined : slot));
  }, [plan, tool, brush, commit]); // eslint-disable-line react-hooks/exhaustive-deps

  const surprise = () => {
    const seed = spec.placement.seed + 1;
    const r = prng(seed * 977 + 5);
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    const sug = suggestLayouts(designs.filter((d) => d.part !== 'half' && d.part !== 'quarter' && (d.shape !== 'circle' || r() < 0.3))).filter((x) => x.score > 0).slice(0, 8);
    const s0 = sug.length ? pick(sug) : undefined;
    const p = pick(PALETTES);
    const palette = p.colors.map((x, i) => ({ key: 'ABCDEFGH'[i], name: x.name, hex: x.hex }));
    const outer = r() < 0.7 ? palette[r() < 0.5 ? 0 : palette.length - 1].key : undefined;
    const kindsNow: LayoutSpec['kinds'] = {};
    for (const [k, a] of Object.entries(s0?.kinds ?? spec.kinds)) {
      kindsNow[k] = {
        ...a, designs: a.designs.map((u) => {
          const d = designs.find((x) => x.id === u.id);
          return d ? { ...u, colorways: generateColorways(d, palette, { kind: pick(COLORWAY_GENS).kind, count: 3 + Math.floor(r() * 4), seed: Math.floor(r() * 1e6), outer }) } : u;
        }),
      };
    }
    const rule = pick<PlacementRule>(['no-adjacent', 'no-adjacent', 'diagonal', 'rings', 'gradient-centre', 'mirror', 'checkerboard']);
    setSelected(undefined);
    commit((x) => ({
      ...x, tiling: s0?.tiling ?? x.tiling, region: s0 ? (x.region.kind === 'size' ? x.region : s0.region) : x.region, options: s0?.options ?? x.options,
      kinds: kindsNow, palette, placement: { rule, seed, dither: true }, paint: {}, mask: [], join: { ...x.join, color: outer ?? palette[0].key },
      border: { ...x.border, rounds: x.border.rounds.map((b, i) => ({ ...b, color: i % 2 ? palette[2]?.key ?? 'A' : outer ?? palette[0].key })) },
    }));
  };

  const own = current && !isSample(current) ? current : undefined;
  const pickDesign = useRef<(id: string) => void>(() => {});
  pickDesign.current = (id) => {
    setSelected(undefined); setTool('inspect');
    if (id === MINE) {
      const sug = own && suggestLayouts([own])[0]; if (!own || !sug) { toast('No layout here takes it yet', { tone: 'error' }); return; }
      const adopt = adoptDesignColors(spec.palette, own);
      commit((x) => ({ ...x, name: `${own.title} project`, palette: adopt.palette, tiling: sug.tiling, region: sug.region, options: sug.options, kinds: sug.kinds, mask: [], paint: {}, template: undefined }));
      return;
    }
    const t = PROJECT_TEMPLATES.find((x) => x.id === id); if (t) commit((x) => applyTemplate(t, x, designs));
  };
  const onPick = useCallback((id: string) => pickDesign.current(id), []);

  const mainDesign = plan.designs[mainId ?? ''], act = useSaveProject(c, text, () => words(mainDesign?.text ?? ''));
  const est = useMemo(() => (c?.totals ? yarnOfCheck(c, plan, params) : undefined), [c, plan, params]), yarn = `≈ ${formatLength((est ?? plan.yarn).net.meters)}`;

  if (!planner.hydrated) return <Page wide className="mo-page"><div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div></Page>;
  if (sheet) return <Page wide className="mo-page"><ProjectSheet plan={plan} check={patternState.check} onClose={() => setSheet(false)} /></Page>;

  // (once every join is checked, that counts, and no longer what the measures alone let one expect)
  const mismatch = c?.status === 'mismatch', wrong = mismatch || plan.compat.shapes.length > 0 || (c?.status !== 'ok' && plan.compat.pairs.some((x) => x.verdict === 'mismatch')), titles = usedTitles(plan), colours = Object.keys(plan.yarn.byColor ?? {}), ways = new Set(plan.totals.rows.map((r) => r.colorway)).size;
  const legend = Object.entries(plan.yarn.byColor ?? {}).sort((a, b) => b[1].meters - a[1].meters).map(([k]) => plan.colors[k]).filter(Boolean);
  const aspect = plan.view.w / Math.max(1, plan.view.h), form = aspect > 3 ? 'ml-band' : aspect > 1.5 ? 'ml-wide' : '';
  const step = STEPS[planner.step] ?? 'size', steps = { want, first: step, onOpen: (s: Step) => { const i = STEPS.indexOf(s); if (planner.step !== i) planner.setStep(i); } };
  const panel = <Working tool={tool} plan={plan} brush={brush} setBrush={setBrush} flash={flash?.text} onDone={() => work('inspect')} onLarge={tab === 'chart' ? undefined : () => setTab('chart')} />;
  const sel = selected !== undefined && tool === 'inspect' && plan.slots[selected] && plan.placements[selected] ? plan.slots[selected] : undefined;
  const inspector = sel && <SlotInspector key={sel.id} plan={plan} slot={sel.id} onClose={() => setSelected(undefined)}
    onEdit={onEditMotif ? (d) => onEditMotif(d) : undefined}
    setPaint={(p) => commit((x) => ({ ...x, paint: p ? { ...x.paint, [sel.key]: p } : Object.fromEntries(Object.entries(x.paint).filter(([k]) => k !== sel.key)) }))}
    switchOff={() => { commit((x) => ({ ...x, mask: [...x.mask, sel.key] })); setSelected(undefined); }} />;
  // neighbours alike are a fault only where the rule was that there be none
  const alike = spec.placement.rule === 'no-adjacent', marks: Overlay = { ...overlay, clashes: !plan.compat.ok || alike }, few: Overlay = { ...overlay, clashes: wrong || alike };
  const showOff = tool === 'mask' || spec.mask.length > 0, toFix = () => ask('motifs', true);
  const first = c?.status === 'ok' && act.tooBig;

  return (
    <DesignerShell<LayoutTabName> page="motifs" className={['mo-page', 'ml-page', form, tool !== 'inspect' ? 'ml-working' : ''].filter(Boolean).join(' ')} kinds={kinds} how={how} ready={ready}
      onCrochet={() => act.open('counter')} first={{ key: `motif-layout ${first ? mainDesign?.title : ''}`, body: <>
        <p><strong>There are {piecesOf(plan)} to make.</strong> Make one first and measure it: the size here comes from usual stitch sizes, and yours may differ.</p>
        {first ? <p>The whole is too large to count stitch by stitch, so the counter opens with one “{plainly(mainDesign?.title ?? 'motif')}”, in its own colours. Which colours the others have is under “Pattern”, and under “Make” you tick off what is done.</p>
          : <p>The counter goes through it stitch by stitch, motif after motif, with the joins and the border.</p>}
      </> }}
      print={[{ label: 'The project sheet', onSelect: () => setPaper('sheet') }, { label: 'The pattern', onSelect: () => setPaper('pattern') }]} onSave={act.save} more={elsewhere(act.open, text)}
      piece={{ label: 'The layout', name: spec.name,
        line: <>{sizeOf(plan)}<span className="mo-rounds-word">, {piecesOf(plan)}, {plan.joining.method.kind === 'none' ? 'not joined' : words(plan.joining.method.name).replace(/ \(.*\)$/, '').toLowerCase()}</span></>,
        picture: <div className="mo-stage ml-stage"><LayoutPreview still plan={plan} overlay={few} photo={photo} selected={selected} flash={flash?.slot} showOff={showOff} onSlot={onSlot} fit={photo ? undefined : trouble} /></div>,
        busy: checked.pending ? { words: 'Checking the joins…' } : undefined,
        bad: checked.error || c?.status === 'error' ? 'cannot be written' : wrong ? 'sides do not fit' : plan.warnings.length ? 'see the note' : undefined }}
      surprise={{ onClick: surprise }} history={{ undo: planner.canUndo ? planner.undo : undefined, redo: planner.canRedo ? planner.redo : undefined }}
      notes={<>
        {tool !== 'inspect' && tab !== 'chart' && panel}
        {tab !== 'chart' && inspector}
        {mismatch ? <div className="ml-wrong" role="status"><p><Icon name="alert" size={16} /> <span><strong>{c.mismatches.length} join{c.mismatches.length === 1 ? ' does' : 's do'} not fit.</strong> The sides that meet there have different numbers of stitches, so there is no pattern for the whole yet.</span></p>
          <div className="ml-btns"><Button size="sm" variant="primary" onClick={toFix}>Show what to do</Button><Button size="sm" onClick={() => showSlots([c.mismatches[0].a, c.mismatches[0].b].filter((x): x is number => x !== undefined))}>Show one</Button></div></div>
          : (c?.status === 'error' || checked.error) && <div className="ml-wrong"><CheckBanner state={checked} plan={plan} onSlots={showSlots} /></div>}
        {plan.warnings.length > 0 && <ul className="dz-warn">{plan.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{plainly(words(w))}</span></li>)}</ul>}
      </>}
      designs={<Designs now={spec.template} own={own} onPick={onPick} />}
      tab={tab} onTab={(t) => { setTab(t); }} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Folds>
          <Group {...steps} id="size" title="Size" now={`${sizeOf(plan)}, ${piecesOf(plan)}`}><SizeStep spec={spec} commit={commit} plan={plan} /></Group>
          <Group {...steps} id="colours" title="Colours" now={<span className="mo-dots">{legend.slice(0, 8).map((x) => <i key={x.key} style={{ background: x.hex }} />)}<span>{colours.length} colour{colours.length === 1 ? '' : 's'}</span></span>} open><ColoursStep spec={spec} commit={commit} plan={plan} /></Group>
          <Fold title="Colourways" now={ways > 1 ? `${ways}, each motif in several` : 'all alike'}><ColourwaysStep spec={spec} commit={commit} plan={plan} brush={brush} setBrush={setBrush} /></Fold>
          <Fold title="Where they go" now={`${PLACEMENTS.find((x) => x.value === spec.placement.rule)?.label ?? ''}${Object.keys(spec.paint).length ? `, ${Object.keys(spec.paint).length} by hand` : ''}`}><PlacesStep spec={spec} commit={commit} plan={plan} brush={brush} tool={tool} setTool={work} /></Fold>
          <Group {...steps} id="motifs" title="Which motifs" now={<>{titles.join(' and ') || 'none yet'}{wrong ? <b className="ml-badly"> · sides do not fit</b> : !plan.compat.ok && ' · look at the edges'}</>}><MotifsStep spec={spec} commit={commit} plan={plan} tray={tray} onEditMotif={onEditMotif} check={checked} onSlots={showSlots} /></Group>
          <Fold title="How they lie" now={plan.tiling.name}><TilingStep spec={spec} commit={commit} plan={plan} designs={designs} /></Fold>
          <Group {...steps} id="joining" title="Joining" now={`${words(plan.joining.method.name)}${plan.joining.seams ? `, ${plan.joining.seams} seams` : ''}`}><JoiningStep spec={spec} commit={commit} plan={plan} overlay={overlay} setOverlay={setOverlay} onRead={() => setTab('pattern')} /></Group>
          <Group {...steps} id="border" title="Border" now={plan.border.enabled ? `${plan.border.rounds.length} round${plan.border.rounds.length === 1 ? '' : 's'}, ${(plan.border.widthMm / 10).toFixed(1)} cm` : 'none'}><BorderStep spec={spec} commit={commit} plan={plan} /></Group>
          <Fold title="Leave some out" now={spec.mask.length ? `${spec.mask.length} left out` : 'all are there'}><OutStep spec={spec} commit={commit} tool={tool} setTool={work} /></Fold>
          <Fold title="Name" now={spec.name}><label className="ui-field"><span className="ui-field__label"><span>Name of the layout</span></span><Input value={spec.name} onChange={(e) => planner.projects.rename(e.target.value)} /></label></Fold>
          <LuckyFold seed={spec.placement.seed} onNext={surprise} />
        </Folds> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && <Written state={patternState} plan={plan} text={text} ready={ready} yarn={yarn} onLatest={useLatestText} onFix={toFix} onNumbers={overlay.order ? undefined : () => { setOverlay({ order: true }); setTab('chart'); }} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && <>
          {tool !== 'inspect' ? panel : <p className="ds-small">Tap a motif to see what it is and to change it. Pinch, or use + to come nearer.</p>}
          <LayoutPreview ref={preview} plan={plan} overlay={marks} photo={photo} selected={selected} flash={flash?.slot} showOff={showOff} onSlot={onSlot} autoZoom={tool === 'inspect'} className="ml-large" label="The layout, to move about in" fit={showFit && !photo ? fit : undefined} />
          {inspector}
          <PlanBar plan={plan} preview={preview} overlay={overlay} setOverlay={setOverlay} photo={photo} setPhoto={setPhoto} fit={showFit} setFit={setShowFit} />
          <ProjectViews state={checked} params={params} plan={plan} />
        </> },
        { id: 'make', label: 'Make', panel: tab === 'make' && <>
          <Checklist plan={plan} ticks={planner.ticks} setTick={planner.setTick} resetTicks={planner.resetTicks} />
          <Stats plan={plan} setPace={(pace) => commit((x) => ({ ...x, pace }))} checked={c?.status === 'ok' && c.totals ? { nodes: c.totals.nodes, scaled: c.scaled } : undefined} />
          {plan.notes.length > 0 && <ul className="ml-notes ds-small">{plan.notes.map((n, i) => <li key={i}>{plainly(words(n))}</li>)}</ul>}
          <Button icon="pattern" className="mo-left" onClick={() => setSheet(true)}>Look at the project sheet</Button>
          <p className="ds-small">All of it on paper: the layout with its order, what to make, the yarn to buy, the pattern of each motif, joining and border.</p>
        </> },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && (c?.status === 'ok' ? <CheckedNumbers state={checked} plan={plan} params={params} /> : <YarnCard plan={plan} params={params} />) },
        { id: 'saved', label: 'Saved', panel: tab === 'saved' && <Projects planner={planner} onDelete={setConfirmDel} onOpened={() => { setSelected(undefined); setTab('change'); window.scrollTo({ top: 0 }); }} /> },
      ]}>
      <ConfirmDialog open={!!confirmDel} title="Delete this layout?" body={`“${planner.projects.list.find((p) => p.id === confirmDel)?.name ?? ''}” and what you have ticked off in it will be removed from this device.`} confirmLabel="Delete" danger
        onConfirm={() => planner.projects.remove(confirmDel!)} onClose={() => setConfirmDel(undefined)} />
      {paper && <Paper mark="ml-paper" onDone={noPaper}>{paper === 'sheet' ? <Sheet plan={plan} check={patternState.check} /> : <PatternPaper plan={plan} state={patternState} text={text} yarn={yarn} />}</Paper>}
    </DesignerShell>
  );
}
export default LayoutTab;

/** A group of settings that can be asked for from elsewhere, and that is remembered as the one that was open last. */
function Group({ id, title, now, open, want, first, onOpen, children }: { id: Step; title: string; now: ReactNode; /** at first, whatever was open last */ open?: boolean; want?: { step: Step; go: boolean; n: number }; /** the one that was open last */ first: Step; onOpen: (s: Step) => void; children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null), begin = useRef(open || first === id), told = useRef(onOpen); told.current = onOpen;
  useEffect(() => {
    const fold = at.current?.closest('details'); if (!fold) return undefined;
    const look = () => { if (fold.open) told.current(id); };
    // (the event of a group that is open from the start comes too: it is not news)
    const t = setTimeout(() => fold.addEventListener('toggle', look), 300);
    return () => { clearTimeout(t); fold.removeEventListener('toggle', look); };
  }, [id]);
  useEffect(() => {
    const fold = at.current?.closest('details'); if (!fold || want?.step !== id) return;
    fold.open = true; if (want.go) requestAnimationFrame(() => fold.scrollIntoView({ block: 'start' }));
  }, [want, id]);
  return <Fold title={title} now={now} open={begin.current}><div ref={at}>{children}</div></Fold>;
}

/** While motifs are coloured by hand or left out: what a tap does, the colourways to choose from, and Done. */
function Working({ tool, plan, brush, setBrush, flash, onDone, onLarge }: { tool: Tool; plan: LayoutPlan; brush: Brush; setBrush: (b: Brush) => void; /** what the last tap did */ flash?: string; onDone: () => void; /** to the drawing one can come nearer in */ onLarge?: () => void }) {
  const ways = tool !== 'paint' ? [] : Object.values(plan.spec.kinds).flatMap((a) => a.designs).filter((u, i, all) => u.colorways.length > 1 && plan.designs[u.id] && all.findIndex((x) => x.id === u.id) === i);
  return (
    <div className="ml-work">
      <p role="status" aria-live="polite" data-flash={flash ? true : undefined}><Icon name={flash ? 'check' : 'info'} size={16} /> <span>{flash ?? (tool === 'mask' ? 'Tap a motif to leave it out, and again to bring it back.' : brush.colorway ? 'Tap motifs to give them the colourway you chose.' : ways.length ? 'Choose a colourway, or tap a motif: each tap gives it the next one.' : 'There is one colourway only. Make more under “Colourways”.')}</span></p>
      {ways.length > 0 && <div className="ml-insp__cws" role="group" aria-label="Colourway to give">
        {ways.flatMap((u) => u.colorways.map((x) => <button key={`${u.id}${x.id}`} type="button" className="ml-cw" aria-label={`${plainly(plan.designs[u.id].title)}, ${x.name}`} aria-pressed={brush.design === u.id && brush.colorway === x.id} onClick={() => setBrush(brush.design === u.id && brush.colorway === x.id ? {} : { design: u.id, colorway: x.id })}><MotifGlyph design={plan.designs[u.id]} colors={Object.fromEntries(Object.entries(x.map).map(([k, v]) => [k, plan.colors[v]]))} size={38} /></button>))}
      </div>}
      <div className="ml-btns"><Button size="sm" variant="primary" onClick={onDone}>Done</Button>{onLarge && <Button size="sm" icon="zoom-in" onClick={onLarge}>Come nearer</Button>}</div>
    </div>
  );
}

/** What is shown on the large drawing, and the picture to take away. */
function PlanBar({ plan, preview, overlay, setOverlay, photo, setPhoto, fit, setFit }: { plan: LayoutPlan; preview: React.RefObject<PreviewHandle | null>; overlay: Overlay; setOverlay: (o: Partial<Overlay>) => void; photo: boolean; setPhoto: (v: boolean) => void; fit: boolean; setFit: (v: boolean) => void }) {
  const ex = useExport(plan, preview);
  return (<>
    <div className="ml-hero__bar" role="group" aria-label="Show on the drawing">
      <Toggle label="Order" checked={overlay.order} onChange={(order) => setOverlay({ order })} />
      {plan.joining.assembly.kind === 'jayg' && <Toggle label="Arrows" checked={overlay.arrows} onChange={(arrows) => setOverlay({ arrows })} />}
      <Toggle label="Seams" checked={overlay.seams} onChange={(seams) => setOverlay({ seams })} />
      <Toggle label="How the joins fit" checked={fit} onChange={setFit} />
      <Toggle label="As a photo" checked={photo} onChange={setPhoto} />
    </div>
    <div className="ml-btns" role="group" aria-label="Take it away">
      <Button size="sm" icon="download" onClick={() => void ex.png()}>Picture (PNG)</Button>
      <Button size="sm" icon="download" onClick={ex.svg}>Drawing (SVG)</Button>
      <Button size="sm" icon="copy" onClick={() => void ex.copy()}>Copy as text</Button>
    </div>
  </>);
}

/** All the layouts on this device: they keep themselves. */
function Projects({ planner, onDelete, onOpened }: { planner: Planner; onDelete: (id: string) => void; onOpened: () => void }) {
  const { list, select, create, duplicate } = planner.projects;
  return (<>
    <h3 className="ds-h2">My layouts</h3>
    <p className="ds-small">Every layout is kept here by itself, with every change and what you have ticked off. “Save” puts its pattern into My patterns as well.</p>
    <ul className="mo-mine">
      {list.map((p) => { const on = p.id === planner.project.id; return (
        <li key={p.id} className="mo-mine__item" data-current={on}>
          <button type="button" className="mo-mine__open" aria-current={on || undefined} onClick={() => { select(p.id); onOpened(); }}><TilingIcon id={p.spec.tiling} size={44} /><span><strong>{p.name}</strong>{on && <span className="small muted">on this page</span>}</span></button>
          <IconButton icon="trash" label={`Delete ${p.name}`} onClick={() => onDelete(p.id)} />
        </li>
      ); })}
    </ul>
    <div className="ml-btns">
      <Button icon="plus" onClick={() => { create({ ...DEFAULT_SPEC, palette: planner.spec.palette }); onOpened(); }}>New layout</Button>
      <Button icon="copy" onClick={() => { duplicate(); onOpened(); }}>Duplicate this one</Button>
    </div>
  </>);
}

/** The pattern on paper, set as it is on the page. */
function PatternPaper({ plan, state, text, yarn }: { plan: LayoutPlan; state: CheckState; text: string; yarn: string }) {
  const r = readMotifs(text);
  return (
    <div className="mo-paper"><style>{'@page { margin: 14mm; }'}</style>
      <div className="mo-paper__top"><div className="mo-paper__pic"><LayoutPreview plan={plan} overlay={{ order: true, arrows: false, seams: false, clashes: false }} interactive={false} /></div>
        <div><h1>{plan.spec.name}</h1><p><strong>{sizeOf(plan)}, {piecesOf(plan)}.</strong> {yarn}, without spare yarn. Size and yarn are estimates from usual stitch sizes: make one motif and measure it.</p><p>The numbers are the order to join them in.</p></div></div>
      {r.before.map((t) => <p key={t} className="mo-paper__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}>{p.lead.map((t) => <p key={t} className="mo-paper__note">{t}</p>)}{p.name && <h2>{p.name}{p.make > 1 && ` (make ${p.make})`}</h2>}
        {p.steps.map((s, k) => <p key={k} className={s.kind === 'round' ? 'mo-paper__rnd' : 'mo-paper__note'}>{s.label && <strong>{s.label}: </strong>}{s.text}{s.count && ` ${s.count}`}</p>)}</section>)}
      <HowMany plan={plan} /><MakingUp plan={plan} check={state.check} />
    </div>
  );
}

function SlotInspector({ plan, slot, onClose, setPaint, switchOff, onEdit }: { plan: LayoutPlan; slot: number; onClose: () => void; setPaint: (p?: { design?: string; colorway?: string }) => void; switchOff: () => void; onEdit?: (d: MotifDesign) => void }) {
  const s = plan.slots[slot];
  const pl = plan.placements[slot]!;
  const kindDesigns = Object.entries(plan.spec.kinds).filter(([k]) => k === s.base || k === s.kind).flatMap(([, a]) => a.designs).filter((u) => plan.designs[u.id]);
  const d = pl.design ? plan.designs[pl.design] : undefined, words = usePageWords('motifs');
  const use = kindDesigns.find((u) => u.id === pl.design) ?? Object.values(plan.spec.kinds).flatMap((a) => a.designs).find((u) => u.id === pl.design);
  const cw = use?.colorways.find((x) => x.id === pl.colorway);
  const colors = d ? Object.fromEntries(Object.entries(cw?.map ?? {}).map(([k, v]) => [k, plan.colors[v]])) : {};
  const order = plan.joining.assembly.order[slot];
  const partWord = s.part === 'full' ? '' : s.part === 'half' ? (d?.part === 'half' ? 'a half' : 'a half: how to work it is under “One square”, “Join”') : s.part === 'quarter' ? (d?.part === 'quarter' ? 'a quarter' : 'a quarter, cut from the motif') : 'a part';
  const kindLabel = plan.kinds.find((k) => k.id === s.kind)?.label ?? s.kind;
  return (
    <div className="ml-insp" role="group" aria-label={`Motif ${order || ''}`}>
      <div className="ml-insp__head">
        {d && <MotifGlyph design={d} colors={colors} size={64} className="ml-insp__art" />}
        <div className="ml-insp__what">
          <b>{order ? `Motif ${order}` : 'Motif'}{plan.kinds.length > 1 || s.part !== 'full' ? <span className="muted">, {kindLabel.toLowerCase()}</span> : null}</b>
          <span className="small">{d ? plainly(d.title) : 'empty'}{partWord ? <>, <i>{partWord}</i></> : null}</span>
          <span className="small muted">{cw ? cw.name : 'colours as designed'}{pl.painted ? ', chosen by hand' : ''}{d ? `, ${d.edge.stitchesPerSide} ${words(d.edge.stitch)} a side` : ''}</span>
        </div>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      {kindDesigns.length > 1 && (
        <div className="ml-chips" role="group" aria-label="Which motif stands here">
          {kindDesigns.map((u) => <button key={u.id} type="button" className="ml-chip" aria-pressed={u.id === pl.design} onClick={() => setPaint({ design: u.id })}><MotifGlyph design={plan.designs[u.id]} size={24} />{plainly(plan.designs[u.id].title)}</button>)}
        </div>
      )}
      {d && use && use.colorways.length > 1 && (
        <div className="ml-insp__cws" role="group" aria-label="Colourway">
          {use.colorways.map((x) => (
            <button key={x.id} type="button" className="ml-cw" aria-pressed={x.id === pl.colorway} onClick={() => setPaint({ design: pl.painted ? plan.spec.paint[s.key]?.design : undefined, colorway: x.id })}>
              <MotifGlyph design={d} colors={Object.fromEntries(Object.entries(x.map).map(([k, v]) => [k, plan.colors[v]]))} size={40} />
              <span className="ml-cw__name">{x.name.replace('Colourway ', '#')}</span>
            </button>
          ))}
        </div>
      )}
      <div className="ml-btns">
        {d && onEdit && !isSample(d) && <Button size="sm" variant="primary" icon="edit" onClick={() => onEdit(d)}>Change this one</Button>}
        {d && onEdit && isSample(d) && <Button size="sm" icon="edit" onClick={() => onEdit(d)}>Make one like it</Button>}
        {pl.painted && <Button size="sm" variant="ghost" onClick={() => setPaint(undefined)}>As it was</Button>}
        <Button size="sm" variant="ghost" onClick={switchOff}>Leave this one out</Button>
      </div>
    </div>
  );
}
