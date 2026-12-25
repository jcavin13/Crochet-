/**
 * The layout planner tab of the motif designer: arrange the current, saved and sample motifs
 * into a project — tiling, region, designs per slot kind, colourways and their placement,
 * joining and border — with a to-scale preview, counts, yarn per colour, time, and a printable
 * project sheet. The page shell embeds it only through these props.
 *
 * URL (optional): ?demo=<id> loads an example project; &step=<n> opens a step; &sheet=1 shows
 * the project sheet; &overlay=order,arrows,seams turns overlays on; &w=<cm>&h=<cm> sets the
 * finished size (the blanket studio links here with its size).
 */
import { usePageWords } from '@/app/pageTerms';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MotifDesign } from '@/core/motif/types';
import { blanketParams } from '@/core/blanket';
import { paramSetById } from '@/core/params';
import { prng } from '@/core/generate/random';
import { PALETTES } from '@/core/blanket';
import {
  COLORWAY_GENS, DEFAULT_SPEC, PROJECT_TEMPLATES, adoptDesignColors, applyTemplate, generateColorways, isSample, planLayout, keptProjectText, sampleMotifs, suggestLayouts,
  type LayoutSpec, type PlacementRule,
} from '@/core/motif/layout';
import type { MotifHeadButtons } from '..';
import { useMotifs } from '../useMotifs';
import { Badge, Button, Card, ConfirmDialog, Icon, IconButton, Input, Menu, SegmentedControl, Toggle, toast, useBackToClose } from '@/ui';
import { usePersistentState } from '@/store';
import { TilingIcon } from './TilingIcon';
import { usePlanner } from './usePlanner';
import { LayoutPreview, type Overlay, type PreviewHandle } from './LayoutPreview';
import { BorderStep, ColoursStep, JoiningStep, MotifsStep, ProjectStep, type Brush, type MotifEditRequest, type Tool, type TrayItem } from './steps';
import { Checklist, ProjectSheet, Stats, YarnCard, useExport } from './Results';
import { CheckBanner, CheckedNumbers, PatternCard, ProjectViews, fitMap } from './ProjectResults';
import { checkInputKey, useProjectCheck, type CheckState } from './projectCheck';
import { MotifGlyph } from './MotifGlyph';
import { LAYOUT_DEMO_BY_ID } from './demos';
import './layout.css';

export type { MotifEditRequest } from './steps';

export interface LayoutTabProps {
  /** the page's header, with this tab's buttons on it */
  head: (b: MotifHeadButtons) => ReactNode;
  /** The motif currently open in the Design tab, if any (offered first in the motif picker). */
  current?: MotifDesign;
  /**
   * Ask the shell to open a motif in the Design tab. `request` (optional) asks it to re-solve the
   * motif's edge to a side length / stitch count so it fits its neighbours in the layout.
   */
  onEditMotif?: (design: MotifDesign, request?: MotifEditRequest, project?: string) => void;
  /** "Use in a layout →" from the Design tab: put this design (by id) into the first slot kind it fits */
  useRequest?: { id: string; n: number };
  onUsed?: () => void;
}

const DEFAULT_PARAMS = 'worsted-4_5.0mm';

export function LayoutTab({ head, current, onEditMotif: onEditMotifRaw, useRequest, onUsed }: LayoutTabProps) {
  const planner = usePlanner();
  const saved = useMotifs();
  const [sp, setSp] = useSearchParams();
  const { spec, commit } = planner, words = usePageWords('motifs');
  const onEditMotif = useMemo(() => (onEditMotifRaw ? (d: MotifDesign, req?: MotifEditRequest) => onEditMotifRaw(d, req, spec.name) : undefined), [onEditMotifRaw, spec.name]);

  const usedIds = useMemo(() => new Set(Object.values(spec.kinds).flatMap((a) => a.designs.map((u) => u.id))), [spec.kinds]);
  // motifs: the open one, the saved ones, then the samples
  const tray = useMemo<TrayItem[]>(() => {
    const out: TrayItem[] = [];
    const seen = new Set<string>();
    if (current) { const d = current.id ? current : { ...current, id: 'current' }; out.push({ design: d, source: 'current' }); seen.add(d.id!); }
    for (const d of saved.motifs) if (d.id && !seen.has(d.id)) { out.push({ design: d, source: 'saved' }); seen.add(d.id); }
    for (const d of sampleMotifs(DEFAULT_PARAMS)) if (!seen.has(d.id!)) { out.push({ design: d, source: 'sample' }); seen.add(d.id!); }
    // motifs this project uses that are no longer in My motifs: the project's own copies
    if (saved.ready) for (const [id, d] of Object.entries(planner.kept)) if (!seen.has(id) && usedIds.has(id)) { out.push({ design: { ...d, id }, source: 'kept' }); seen.add(id); }
    return out;
  }, [current, saved.motifs, saved.ready, planner.kept, usedIds]);
  const designs = useMemo(() => tray.map((t) => t.design), [tray]);
  const mainId = Object.values(spec.kinds)[0]?.designs[0]?.id;
  const paramsId = designs.find((d) => d.id === mainId)?.paramsId ?? DEFAULT_PARAMS;
  const params = useMemo(() => paramSetById(paramsId) ?? blanketParams(DEFAULT_PARAMS), [paramsId]);
  const plan = useMemo(() => planLayout(spec, designs, params), [spec, designs, params]);
  // the project compiled (off the main thread): joins checked, real stitches, yarn, border
  const checked = useProjectCheck(spec, designs, params, plan, planner.hydrated);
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
  const fit = useMemo(() => fitMap(checked.check), [checked.check]);
  const [showFit, setShowFit] = useState(true);

  const [tool, setTool] = useState<Tool>('inspect');
  const [brush, setBrush] = useState<Brush>({});
  const [overlay, setOverlayState] = useState<Overlay>({ order: false, arrows: false, seams: false, clashes: true });
  const setOverlay = (o: Partial<Overlay>) => setOverlayState((x) => ({ ...x, ...o }));
  const [photo, setPhoto] = useState(false);
  const [selected, setSelected] = useState<number | undefined>();
  const [flash, setFlash] = useState<{ slot: number; text: string; n: number } | undefined>();
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(undefined), 2400); return () => clearTimeout(t); }, [flash]);
  const [sheet, setSheet] = useState(false);
  // the full-screen project sheet owns a history entry: the phone's back button closes it (M6)
  useBackToClose(sheet, () => setSheet(false));
  // the sheet opens at its top; closing it returns to where the planner was scrolled
  const plannerScroll = useRef(0);
  const sheetWasOpen = useRef(false);
  useLayoutEffect(() => {
    if (sheet === sheetWasOpen.current) return;
    sheetWasOpen.current = sheet;
    if (sheet) { plannerScroll.current = window.scrollY; window.scrollTo(0, 0); }
    else window.scrollTo(0, plannerScroll.current);
  }, [sheet]);
  const [confirmDel, setConfirmDel] = useState(false);
  const preview = useRef<PreviewHandle>(null);
  const heroRef = useRef<HTMLElement>(null);
  const [heroInView, setHeroInView] = useState(true);
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    // "in view" while a useful part of the drawing is on screen
    const io = new IntersectionObserver(([e]) => setHeroInView(e.isIntersecting), { rootMargin: '-35% 0px -35% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [planner.hydrated, sheet]);
  const [welcomeDone, setWelcomeDone] = usePersistentState('motif:layout-welcome', false);
  const ex = useExport(plan, preview);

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

  // "Use in a layout →": the first slot kind the motif fits; another tiling when none does
  useEffect(() => {
    if (!useRequest || !planner.hydrated) return;
    const d = designs.find((x) => x.id === useRequest.id);
    if (!d) return; // not in the tray yet (My motifs still loading): try again on the next render
    const isPart = d.part === 'half' || d.part === 'quarter';
    const k = plan.kinds.find((x) => (isPart ? x.role === 'part' && x.part === d.part : x.role !== 'part') && (x.shape === 'any' || x.shape === d.shape));
    const adopt = adoptDesignColors(spec.palette, d);
    if (k) {
      commit((x) => ({ ...x, palette: adopt.palette, kinds: { ...x.kinds, [k.id]: { designs: [{ id: d.id!, weight: 1, colorways: [] }], blocks: 'checkerboard' } }, paint: {} }));
      toast(`“${d.title}” is now the ${k.label.toLowerCase()} of “${spec.name}”`);
    } else {
      const sug = suggestLayouts([d])[0];
      if (sug) {
        commit((x) => ({ ...x, palette: adopt.palette, tiling: sug.tiling, region: sug.region, options: sug.options, kinds: sug.kinds, mask: [], paint: {}, template: undefined }));
        toast(`“${d.title}” needs a different layout: switched to ${sug.name.toLowerCase()}`);
      } else toast(`No layout here takes a ${d.shape} yet`, { tone: 'error' });
    }
    planner.setStep(1);
    onUsed?.();
  }, [useRequest, planner.hydrated, designs]); // eslint-disable-line react-hooks/exhaustive-deps

  // URL: demo / step / sheet / overlay
  useEffect(() => {
    if (!planner.hydrated) return;
    const demo = sp.get('demo');
    const d = demo ? LAYOUT_DEMO_BY_ID[demo] : undefined;
    const step = sp.get('step');
    if (d) planner.projects.load(`lp-demo-${d.id}`, d.spec(), step !== null ? +step : d.step ?? 0);
    else if (step !== null) planner.setStep(+step);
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
  /** a checked error or fallback tapped: show its motifs */
  const showSlots = useCallback((slots: number[]) => {
    const s = slots.find((x) => plan.slots[x] && !plan.slots[x].off);
    if (s === undefined) return;
    setTool('inspect');
    setSelected(s);
    setFlash({ slot: s, text: slots.length > 1 ? `Motifs ${slots.map((x) => plan.joining.assembly.order[x] || '?').slice(0, 6).join(', ')}` : `Motif ${plan.joining.assembly.order[s] || ''}`, n: Date.now() });
    preview.current?.focus(s);
    document.querySelector('.ml-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [plan]);
  const onSlot = useCallback((slot: number, long: boolean) => {
    const s = plan.slots[slot];
    if (!s) return;
    if (tool === 'mask' || (long && tool === 'inspect' && s.off)) {
      commit((x) => ({ ...x, mask: x.mask.includes(s.key) ? x.mask.filter((k) => k !== s.key) : [...x.mask, s.key] }));
      setFlash({ slot, text: s.off ? 'Switched back on' : 'Switched off — tap again to bring it back', n: Date.now() });
      return;
    }
    if (s.off) return;
    const pl = plan.placements[slot];
    if (tool === 'paint' || long) {
      const no = plan.joining.assembly.order[slot];
      if (brush.design || brush.colorway) {
        commit((x) => ({ ...x, paint: { ...x.paint, [s.key]: { design: brush.design !== pl?.design ? brush.design : undefined, colorway: brush.colorway } } }));
        const name = useOfDesign(brush.design)?.colorways.find((c) => c.id === brush.colorway)?.name ?? 'as designed';
        setFlash({ slot, text: `Motif ${no || ''} painted: ${name}`, n: Date.now() });
      } else {
        // no brush: cycle the slot's colourway
        const cws = useOfDesign(pl?.design)?.colorways ?? [];
        if (cws.length > 1) {
          const i = cws.findIndex((c) => c.id === pl?.colorway);
          const next = cws[(i + 1) % cws.length];
          commit((x) => ({ ...x, paint: { ...x.paint, [s.key]: { colorway: next.id } } }));
          setFlash({ slot, text: `Motif ${no || ''}: ${next.name} (${(i + 1) % cws.length + 1} of ${cws.length}) — tap again for the next`, n: Date.now() });
        } else setFlash({ slot, text: 'This motif has one colourway: make more in Colours, or pick a brush there', n: Date.now() });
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
    const palette = p.colors.map((c, i) => ({ key: 'ABCDEFGH'[i], name: c.name, hex: c.hex }));
    const outer = r() < 0.7 ? palette[r() < 0.5 ? 0 : palette.length - 1].key : undefined;
    const kinds: LayoutSpec['kinds'] = {};
    for (const [k, a] of Object.entries(s0?.kinds ?? spec.kinds)) {
      kinds[k] = {
        ...a, designs: a.designs.map((u) => {
          const d = designs.find((x) => x.id === u.id);
          return d ? { ...u, colorways: generateColorways(d, palette, { kind: pick(COLORWAY_GENS).kind, count: 3 + Math.floor(r() * 4), seed: Math.floor(r() * 1e6), outer }) } : u;
        }),
      };
    }
    const rule = pick<PlacementRule>(['no-adjacent', 'no-adjacent', 'diagonal', 'rings', 'gradient-centre', 'mirror', 'checkerboard']);
    commit((x) => ({
      ...x, tiling: s0?.tiling ?? x.tiling, region: s0 ? (x.region.kind === 'size' ? x.region : s0.region) : x.region, options: s0?.options ?? x.options,
      kinds, palette, placement: { rule, seed, dither: true }, paint: {}, mask: [], join: { ...x.join, color: outer ?? palette[0].key },
      border: { ...x.border, rounds: x.border.rounds.map((b, i) => ({ ...b, color: i % 2 ? palette[2]?.key ?? 'A' : outer ?? palette[0].key })) },
    }));
  };

  // the sheet replaces the planner: open it at its top, and come back to where you were on close
  const sheetScroll = useRef(0);
  useEffect(() => {
    if (sheet) { sheetScroll.current = window.scrollY; window.scrollTo(0, 0); }
    else if (sheetScroll.current) { const y = sheetScroll.current; sheetScroll.current = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }
  }, [sheet]);

  if (!planner.hydrated) return <>{head({})}<div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div></>;

  if (sheet) return <>{head({})}<div className="ml ml--sheet"><ProjectSheet plan={plan} check={patternState.check} onClose={() => setSheet(false)} /></div></>;

  const units = spec.units;
  const fmt = (mm: number, d = 0) => (units === 'cm' ? `${(mm / 10).toFixed(d)} cm` : `${(mm / 25.4).toFixed(d)} in`);
  const steps = [
    { title: 'Project', sub: `${plan.tiling.name} · ${fmt(plan.size.widthMm)} × ${fmt(plan.size.heightMm)}`, body: <ProjectStep spec={spec} commit={commit} plan={plan} designs={designs} tool={tool} setTool={setTool} /> },
    { title: 'Motifs', sub: `${[...new Set(plan.totals.rows.map((r) => r.designTitle.replace(/ \(sample\)$/, '')))].join(' + ') || 'none yet'}${checked.check?.status === 'mismatch' ? ' · sides do not match' : plan.compat.ok ? '' : ' · check the edges'}`, warn: !plan.compat.ok || checked.check?.status === 'mismatch', body: <MotifsStep spec={spec} commit={commit} plan={plan} tray={tray} onEditMotif={onEditMotif} check={checked} onSlots={showSlots} /> },
    { title: 'Colours', sub: `${Object.keys(plan.yarn.byColor ?? {}).length} colours · ${new Set(plan.totals.rows.map((r) => r.colorway)).size} colourways`, body: <ColoursStep spec={spec} commit={commit} plan={plan} brush={brush} setBrush={setBrush} tool={tool} setTool={setTool} /> },
    { title: 'Joining', sub: `${plan.joining.method.name}${plan.joining.seams ? ` · ${plan.joining.seams} seams` : ''}`, body: <JoiningStep spec={spec} commit={commit} plan={plan} overlay={overlay} setOverlay={setOverlay} /> },
    { title: 'Border', sub: plan.border.enabled ? `${plan.border.rounds.length} rounds · ${fmt(plan.border.widthMm, 1)}` : 'none', body: <BorderStep spec={spec} commit={commit} plan={plan} /> },
  ];
  const sel = selected !== undefined ? plan.slots[selected] : undefined;
  const selPl = sel ? plan.placements[sel.id] : undefined;
  const legend = Object.entries(plan.yarn.byColor ?? {}).sort((a, b) => b[1].meters - a[1].meters).map(([k, a]) => ({ c: plan.colors[k], m: a.meters })).filter((x) => x.c);
  const brushLabel = brush.design ? `${plan.designs[brush.design]?.title.replace(/ \(sample\)$/, '') ?? 'the motif'}, ${useOfDesign(brush.design)?.colorways.find((c) => c.id === brush.colorway)?.name ?? 'as designed'}` : 'the brush';
  const own = current && current.id && !isSample(current) ? current : undefined;
  const startFromMotif = (d: MotifDesign) => {
    const sug = suggestLayouts([d])[0];
    const adopt = adoptDesignColors(spec.palette, d);
    if (sug) commit((x) => ({ ...x, name: `${d.title} project`, palette: adopt.palette, tiling: sug.tiling, region: sug.region, options: sug.options, kinds: sug.kinds, mask: [], paint: {}, template: undefined }));
    setWelcomeDone(true);
  };

  return (
    <>
    {head({ surprise: { onClick: surprise }, history: { undo: planner.canUndo ? planner.undo : undefined, redo: planner.canRedo ? planner.redo : undefined } })}
    <div className="ml">
      <div className="ml-bar">
        <select className="ui-select ml-bar__proj" aria-label="Project" value={planner.project.id} onChange={(e) => planner.projects.select(e.target.value)}>
          {planner.projects.list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <Menu label="Project" items={[
          { label: 'New project', icon: 'plus', onSelect: () => planner.projects.create({ ...DEFAULT_SPEC, palette: spec.palette }) },
          { label: 'Duplicate', icon: 'copy', onSelect: planner.projects.duplicate },
          { label: 'Project sheet', icon: 'library', onSelect: () => setSheet(true) },
          'separator',
          { label: 'Delete project', icon: 'trash', danger: true, onSelect: () => setConfirmDel(true) },
        ]} />
      </div>

      {planner.isFresh && !welcomeDone && (
        <Card className="ml-welcome">
          <div className="ml-welcome__head">
            <span className="ml-label">Start here</span>
            <b className="ml-welcome__title">Pick a project or start from your motif</b>
            <span className="small muted">Below is an example granny throw; change anything, or start from one of these.</span>
          </div>
          <div className="ml-welcome__row">
            {own && (
              <button type="button" className="ml-welcome__mine" onClick={() => startFromMotif(own)}>
                <MotifGlyph design={own} size={44} />
                <span><b>Start from “{own.title}”</b><span className="small muted">the motif open in the Design tab</span></span>
              </button>
            )}
            {PROJECT_TEMPLATES.slice(0, own ? 5 : 6).map((p) => (
              <button key={p.id} type="button" className="ml-tpl" onClick={() => { commit((x) => applyTemplate(p, x, designs)); setWelcomeDone(true); }} title={p.blurb}>
                <TilingIcon id={p.tiling} size={28} /><span className="ml-tpl__name">{p.name}</span>
              </button>
            ))}
          </div>
          <div className="row"><Button size="sm" variant="ghost" onClick={() => setWelcomeDone(true)}>Keep the example</Button></div>
        </Card>
      )}

      <section className="ml-hero" aria-label="Layout preview" ref={heroRef}>
        <Card className="ml-hero__card">
          {/* the tools sit above the drawing and stay in view while it is on screen (phones: sticky) */}
          <div className="ml-hero__tools" role="toolbar" aria-label="Layout tools">
            <SegmentedControl<Tool> label="Tap does" className="ml-tool" value={tool} onChange={(t) => { setTool(t); setSelected(undefined); }}
              options={[{ value: 'inspect', label: 'Select' }, { value: 'paint', label: 'Paint' }, { value: 'mask', label: 'Shape' }]} />
            <span className="spacer" />
            <Menu label="Export" trigger={<Button size="sm" icon="download" className="ml-export">Export</Button>} items={[
              { label: 'PNG image', icon: 'download', onSelect: ex.png },
              { label: 'SVG drawing', icon: 'download', onSelect: ex.svg },
              { label: 'Copy as text', icon: 'copy', onSelect: ex.copy },
              { label: 'Project sheet (print)', icon: 'library', onSelect: () => setSheet(true) },
            ]} />
          </div>
          {tool !== 'inspect' && (
            <p className="small ml-hint" role="status" aria-live="polite" data-flash={flash ? true : undefined}>
              <Icon name={flash ? 'check' : 'info'} size={14} />
              <span className="ml-hint__text">{flash ? flash.text : tool === 'mask' ? 'Shape mode: tap motifs to switch them off (and on again) — shaped throws, holes, steps.' : brush.colorway || brush.design ? `Paint mode: tap motifs to paint them with ${brushLabel}.` : 'Paint mode: each tap cycles the motif’s colourway (or pick a colourway in Colours as the brush).'}</span>
              <Button size="sm" variant="primary" onClick={() => setTool('inspect')}>Done</Button>
            </p>
          )}
          <LayoutPreview ref={preview} plan={plan} overlay={overlay} photo={photo} selected={selected} flash={flash?.slot} showOff={tool === 'mask' || spec.mask.length > 0} onSlot={onSlot} autoZoom={tool === 'inspect'} className="ml-hero__preview" fit={showFit && !photo ? fit : undefined} />
          {sel && selPl && tool === 'inspect' && (
            <SlotInspector key={sel.id} plan={plan} slot={sel.id} onClose={() => setSelected(undefined)}
              onEdit={onEditMotif ? (d) => onEditMotif(d) : undefined}
              setPaint={(p) => commit((x) => ({ ...x, paint: p ? { ...x.paint, [sel.key]: p } : Object.fromEntries(Object.entries(x.paint).filter(([k]) => k !== sel.key)) }))}
              switchOff={() => { commit((x) => ({ ...x, mask: [...x.mask, sel.key] })); setSelected(undefined); }} />
          )}
          <div className="ml-hero__bar" role="group" aria-label="Show on the drawing">
            <Toggle label="Order" checked={overlay.order} onChange={(order) => setOverlay({ order })} />
            <Toggle label="Photo" checked={photo} onChange={setPhoto} />
            <Toggle label="Join fit" checked={showFit} onChange={setShowFit} />
          </div>
          {tool === 'inspect' && !sel && <p className="small muted ml-hint">Tap a motif to see what it is, change its colourway or edit it; pinch or use + to zoom.</p>}
          <div className="ml-hero__cap">
            <span><b>{fmt(plan.size.widthMm, 1)} × {fmt(plan.size.heightMm, 1)}</b> finished, to scale · {plan.totals.pieces} pieces</span>
            <ul className="ml-legend" aria-label="Colours">
              {legend.slice(0, 10).map(({ c, m }) => <li key={c.key}><i style={{ background: c.hex }} /><span>{c.name}</span><span className="muted">{Math.round(m)} m</span></li>)}
            </ul>
          </div>
        </Card>
      </section>
      {/* painting or shaping while the drawing is scrolled away (phones): a floating way back */}
      {tool !== 'inspect' && !heroInView && (
        <div className="ml-float" role="status">
          <span className="ml-float__text">{tool === 'mask' ? 'Shaping' : 'Painting'} is on</span>
          <Button size="sm" variant="primary" icon="grid" onClick={() => { const el = heroRef.current; if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64, behavior: 'smooth' }); }}>Show the layout</Button>
          <Button size="sm" onClick={() => setTool('inspect')}>Done</Button>
        </div>
      )}

      <section className="ml-steps-col" aria-label="Plan">
        <div className="ml-steps-inner">
          {steps.map((s, i) => (
            <details key={s.title} className="ml-step ui-card" open={planner.step === i || undefined} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && planner.step !== i) planner.setStep(i); }}>
              <summary className="ml-step__head">
                <span className="ml-step__num">{i + 1}</span>
                <span className="ml-step__text"><span className="ml-step__title">{s.title}</span><span className="ml-step__sub">{words(s.sub)}</span></span>
                {s.warn && <Badge tone="warning">check</Badge>}
                <Icon name="chevron-right" className="ml-step__chev" />
              </summary>
              <div className="ml-step__body">{s.body}</div>
            </details>
          ))}
        </div>
      </section>

      <section className="ml-results" aria-label="Results">
        {(plan.warnings.length > 0 || plan.notes.length > 0) && (
          <Card className="ml-card">
            {plan.warnings.length > 0 && <ul className="ml-warn">{plan.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
            {plan.notes.length > 0 && <ul className="ml-notes small">{plan.notes.map((n, i) => <li key={i}>{words(n)}</li>)}</ul>}
          </Card>
        )}
        <Card className="ml-card ml-verified"><CheckBanner state={checked} plan={plan} onSlots={showSlots} /></Card>
        <Card className="ml-card"><Stats plan={plan} setPace={(pace) => commit((x) => ({ ...x, pace }))} checked={checked.check?.status === 'ok' && checked.check.totals ? { nodes: checked.check.totals.nodes, scaled: checked.check.scaled } : undefined} /></Card>
        <Checklist plan={plan} ticks={planner.ticks} setTick={planner.setTick} resetTicks={planner.resetTicks} />
        {checked.check?.status === 'ok' ? <CheckedNumbers state={checked} plan={plan} params={params} /> : <YarnCard plan={plan} params={params} />}
        <PatternCard state={patternState} plan={plan} onLatest={useLatestText} />
        <ProjectViews state={checked} params={params} plan={plan} />
        <Card className="ml-card ml-sheetcta">
          <div>
            <span className="ml-label">Project sheet</span>
            <p className="small muted ml-p">One printable page: the layout with its assembly order, what to make, yarn to buy, the motif patterns, joining and border.</p>
          </div>
          <div className="row">
            <Button variant="primary" icon="library" onClick={() => setSheet(true)}>Open the sheet</Button>
            <Button icon="copy" onClick={ex.copy}>Copy as text</Button>
          </div>
        </Card>
        <label className="ui-field ml-rename">
          <span className="ui-field__label"><span>Project name</span></span>
          <Input value={spec.name} onChange={(e) => planner.projects.rename(e.target.value)} />
        </label>
      </section>
      <ConfirmDialog open={confirmDel} title="Delete this project?" body={`"${spec.name}" and its checklist will be removed from this device.`} confirmLabel="Delete" danger
        onConfirm={() => planner.projects.remove(planner.project.id)} onClose={() => setConfirmDel(false)} />
    </div>
    </>
  );
}
export default LayoutTab;

function SlotInspector({ plan, slot, onClose, setPaint, switchOff, onEdit }: { plan: LayoutPlan; slot: number; onClose: () => void; setPaint: (p?: { design?: string; colorway?: string }) => void; switchOff: () => void; onEdit?: (d: MotifDesign) => void }) {
  const s = plan.slots[slot];
  const pl = plan.placements[slot]!;
  const kindDesigns = Object.entries(plan.spec.kinds).filter(([k]) => k === s.base || k === s.kind).flatMap(([, a]) => a.designs).filter((u) => plan.designs[u.id]);
  const d = pl.design ? plan.designs[pl.design] : undefined;
  const use = kindDesigns.find((u) => u.id === pl.design) ?? Object.values(plan.spec.kinds).flatMap((a) => a.designs).find((u) => u.id === pl.design);
  const cw = use?.colorways.find((c) => c.id === pl.colorway);
  const colors = d ? Object.fromEntries(Object.entries(cw?.map ?? {}).map(([k, v]) => [k, plan.colors[v]])) : {};
  const order = plan.joining.assembly.order[slot];
  const partWord = s.part === 'full' ? '' : s.part === 'half' ? (d?.part === 'half' ? 'half motif' : 'half (cut from the motif — make a half motif in the Design tab)') : s.part === 'quarter' ? (d?.part === 'quarter' ? 'quarter motif' : 'quarter (cut from the motif)') : 'part motif';
  const kindLabel = plan.kinds.find((k) => k.id === s.kind)?.label ?? s.kind;
  // phones: bring the sheet into view under the preview
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (el && window.innerWidth < 980) { const r = el.getBoundingClientRect(); if (r.bottom > window.innerHeight - 70) window.scrollBy({ top: r.bottom - window.innerHeight + 80, behavior: 'smooth' }); } }, []);
  return (
    <div className="ml-insp" role="dialog" aria-label={`Motif ${order || ''}`} ref={ref}>
      <div className="ml-insp__head">
        {d && <MotifGlyph design={d} colors={colors} size={64} className="ml-insp__art" />}
        <div className="ml-insp__what">
          <b>{order ? `Motif ${order}` : 'Motif'}{plan.kinds.length > 1 || s.part !== 'full' ? <span className="muted"> · {kindLabel.toLowerCase()}</span> : null}</b>
          <span className="small">{d?.title.replace(/ \(sample\)$/, '') ?? 'empty'}{partWord ? <> — <i>{partWord}</i></> : null}</span>
          <span className="small muted">{cw ? cw.name : 'colours as designed'}{pl.painted ? ' · painted by hand' : ''}{d ? ` · ${d.edge.stitchesPerSide} ${d.edge.stitch} per side` : ''}</span>
        </div>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      {kindDesigns.length > 1 && (
        <div className="ml-chips" role="group" aria-label="Design in this slot">
          {kindDesigns.map((u) => <button key={u.id} type="button" className="ml-chip" aria-pressed={u.id === pl.design} onClick={() => setPaint({ design: u.id })}><MotifGlyph design={plan.designs[u.id]} size={24} />{plan.designs[u.id].title.replace(/ \(sample\)$/, '')}</button>)}
        </div>
      )}
      {d && use && use.colorways.length > 1 && (
        <div className="ml-insp__cws" role="group" aria-label="Colourway">
          {use.colorways.map((c) => (
            <button key={c.id} type="button" className="ml-cw" aria-pressed={c.id === pl.colorway} onClick={() => setPaint({ design: pl.painted ? plan.spec.paint[s.key]?.design : undefined, colorway: c.id })}>
              <MotifGlyph design={d} colors={Object.fromEntries(Object.entries(c.map).map(([k, v]) => [k, plan.colors[v]]))} size={40} />
              <span className="ml-cw__name">{c.name.replace('Colourway ', '#')}</span>
            </button>
          ))}
        </div>
      )}
      <div className="row">
        {d && onEdit && !isSample(d) && <Button size="sm" variant="primary" icon="edit" onClick={() => onEdit(d)}>Edit this motif</Button>}
        {d && onEdit && isSample(d) && <Button size="sm" icon="edit" onClick={() => onEdit(d)}>Design one like it</Button>}
        {pl.painted && <Button size="sm" variant="ghost" onClick={() => setPaint(undefined)}>Back to the rule</Button>}
        <Button size="sm" variant="ghost" onClick={switchOff}>Switch this slot off</Button>
      </div>
    </div>
  );
}

type LayoutPlan = ReturnType<typeof planLayout>;
