// What a layout comes to: the numbers (size, pieces, stitches, time), what there is to make (ticked while making, persisted), yarn per
// colour before the joins are checked, exports, and the project sheet, to look at and to print.
import { yarnStatusWords } from '@/features/yarn/words';
import { useMemo, useRef } from 'react';
import { paramSetById, type ParamSet } from '@/core/params';
import { ballsNeeded, formatLength, formatMass } from '@/core/yarn';
import { acrossDown, checkBadge, hoursText, projectText, type LayoutPlan } from '@/core/motif/layout';
import type { WireCheck } from './projectCheck';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { usePageTerms, usePageWords } from '@/app/pageTerms';
import { designInTerms } from '@/core/notation';
import { useSettings } from '@/store';
import { Badge, Button, Icon, IconButton, Slider, toast } from '@/ui';
import { LayoutPreview, exportPng, exportSvg, type PreviewHandle } from './LayoutPreview';
import { MotifGlyph } from './MotifGlyph';
import { compressSteps } from '@/core/motif/layout/compressSteps';
import { fmt, plainly } from './words';


export function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="ml-stat" title={hint}>
      <span className="ml-stat__k">{k}</span>
      <span className="ml-stat__v">{v}</span>
      {hint && <span className="ml-stat__h">{hint}</span>}
    </div>
  );
}

export function Stats({ plan, setPace, checked }: { plan: LayoutPlan; setPace: (n: number) => void; checked?: { nodes: number; scaled: boolean } }) {
  const u = plan.spec.units;
  const copies = Math.max(1, plan.spec.copies || 1);
  const eq = plan.totals.motifEquivalents;
  return (
    <>
      <div className="ml-stats">
        <Stat k="Finished" v={`${fmt(plan.size.widthMm, u)} × ${fmt(plan.size.heightMm, u)}`} hint={plan.size.targetMm ? `you asked for ${fmt(plan.size.targetMm.w, u)} × ${fmt(plan.size.targetMm.h, u)}` : plan.size.borderMm ? `with ${fmt(plan.size.borderMm, u, 1)} of border` : 'joined and blocked'} />
        <Stat k="Pieces" v={String(plan.totals.pieces)} hint={Math.abs(eq - plan.totals.pieces) > 0.01 ? `${eq.toFixed(1)} motifs' worth` : `${plan.totals.rows.length} kind${plan.totals.rows.length === 1 ? '' : 's'}`} />
        <Stat k="Stitches and chains" v={(checked ? checked.nodes * copies : plan.totals.stitches).toLocaleString('en')} hint={checked ? 'counted: motifs, joins, border' : 'estimate: motifs, joins and border'} />
        <Stat k="Time" v={`≈ ${hoursText(plan.totals.minutes.total)}`} hint={`at ${plan.spec.pace} sts/min · joins ${hoursText(plan.totals.minutes.joins)}`} />
      </div>
      <Slider label="My speed" min={5} max={60} value={plan.spec.pace} onChange={setPace} format={(v) => `${v} stitches a minute`} hint="Used for the time estimate only." />
    </>
  );
}

export function Checklist({ plan, ticks, setTick, resetTicks }: { plan: LayoutPlan; ticks: Record<string, number>; setTick: (id: string, n: number) => void; resetTicks: () => void }) {
  const total = plan.totals.pieces;
  const done = plan.totals.rows.reduce((a, r) => a + Math.min(r.count, ticks[r.id] ?? 0), 0);
  return (
    <section className="ml-stack" aria-label="What to make">
      <div className="ml-card__head">
        <h3 className="ds-h2">What to make</h3>
        <span className="small muted">{done} of {total} made</span>
        <span className="spacer" />
        {done > 0 && <Button size="sm" variant="ghost" onClick={resetTicks}>Start again at 0</Button>}
      </div>
      <div className="ml-progress" aria-hidden="true"><span style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
      <ul className="ml-make">
        {plan.totals.rows.map((r) => {
          const d = plan.designs[r.design];
          const n = Math.min(r.count, ticks[r.id] ?? 0);
          return (
            <li key={r.id} className="ml-make__row" data-done={n >= r.count || undefined}>
              {d && <MotifGlyph design={d} colors={r.colors} size={40} />}
              <span className="ml-make__what">
                <span><b>{r.count} ×</b> {plainly(r.designTitle)}{r.partLabel ? <>, <i>{r.partLabel.toLowerCase()}</i></> : ''}</span>
                <span className="small muted">{r.colorwayName} · {formatLength(r.metersEach)} each</span>
              </span>
              <span className="ml-make__count">
                <IconButton icon="chevron-left" label={`One fewer made: ${r.designTitle}, ${r.colorwayName}`} disabled={n <= 0} onClick={() => setTick(r.id, n - 1)} />
                <span className="ml-make__n" aria-label={`${n} of ${r.count} made`}>{n}/{r.count}</span>
                <IconButton icon={n >= r.count ? 'check' : 'plus'} label={`One more made: ${r.designTitle}, ${r.colorwayName}`} disabled={n >= r.count} onClick={() => setTick(r.id, n + 1)} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function YarnCard({ plan, params }: { plan: LayoutPlan; params: ParamSet }) {
  const labels = useMemo(() => Object.fromEntries(Object.values(plan.colors).map((c) => [c.key, { label: c.name, css: c.hex }])), [plan.colors]);
  return (
    <>
      <YarnPanel estimate={plan.yarn} params={params} title="For each colour" colorLabels={labels} />
      <p className="ds-small">Motifs {formatLength(plan.totals.meters.motifs)} · joins {formatLength(plan.totals.meters.joins)} · border {formatLength(plan.totals.meters.border)}. Each motif's own yarn times how many you make, colourway by colourway. Counted stitch by stitch as soon as the joins are checked.</p>
    </>
  );
}

function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function useExport(plan: LayoutPlan, preview: React.RefObject<PreviewHandle | null>) {
  const terms = usePageTerms('motifs'), words = usePageWords('motifs');
  const slug = plan.spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'layout';
  return {
    svg: () => { const s = preview.current?.svg(); if (s) download(`${slug}.svg`, new Blob([exportSvg(s, plan)], { type: 'image/svg+xml' })); },
    png: async () => { const s = preview.current?.svg(); if (!s) return; const b = await exportPng(s, plan); if (b) download(`${slug}.png`, b); else toast('The picture could not be made', { tone: 'error' }); },
    copy: () => navigator.clipboard.writeText(words(projectText(plan, { yarnUnits: useSettings.getState().yarnUnits as 'metric' | 'imperial' })).replace(/^terms: US$/gm, `terms: ${terms}`)).then(() => toast('Copied as text'), () => toast('Copy failed', { tone: 'error' })),
  };
}

export function print() {
  document.body.classList.add('ml-printing');
  window.print();
  setTimeout(() => document.body.classList.remove('ml-printing'), 500);
}

/** The sheet to look at, with its buttons. */
export function ProjectSheet({ plan, onClose, check }: { plan: LayoutPlan; onClose: () => void; check?: WireCheck }) {
  const ref = useRef<PreviewHandle>(null), ex = useExport(plan, ref);
  return (
    <div className="ml-sheet-wrap">
      <div className="ml-sheet__bar">
        <Button icon="chevron-left" onClick={onClose}>Back to the layout</Button>
        <span className="spacer" />
        <Button icon="copy" onClick={ex.copy}>Copy as text</Button>
        <Button icon="download" onClick={ex.png}>PNG</Button>
        <Button icon="download" onClick={ex.svg}>SVG</Button>
        <Button variant="primary" icon="pattern" onClick={print}>Print</Button>
      </div>
      <Sheet plan={plan} check={check} picture={ref} />
    </div>
  );
}

/** Everything on one sheet: the picture, counts, yarn, the motif patterns, joining and border. */
export function Sheet({ plan, check, picture: ref }: { plan: LayoutPlan; check?: WireCheck; picture?: React.Ref<PreviewHandle> }) {
  const ok = check?.status === 'ok';
  const u = plan.spec.units;
  const y = plan.yarn;
  const ry = y.yarn!;
  const yu = (useSettings((s) => s.yarnUnits) ?? 'metric') as 'metric' | 'imperial';
  const terms = usePageTerms('motifs'), words = usePageWords('motifs');
  const used = [...new Set(plan.totals.rows.map((r) => r.design))].map((id) => plan.designs[id]).filter(Boolean);
  const j = plan.joining;
  return (
      <article className="ml-sheet" aria-label="Project sheet"><style>{'@page { margin: 14mm; }'}</style>
        <header className="ml-sheet__head">
          <div>
            <span className="ml-label">Project sheet</span>
            <h2 className="ml-sheet__title">{plan.spec.name}</h2>
            <p className="small">{plan.tiling.name}{plan.region.kind === 'rect' ? `, ${acrossDown(plan.tiling.id, plan.region).join(' × ')}` : `, ${plan.region.kind} of ${plan.region.n}`} · <b>{fmt(plan.size.widthMm, u, 1)} × {fmt(plan.size.heightMm, u, 1)}</b> finished · {plan.totals.pieces} pieces · ≈ {hoursText(plan.totals.minutes.total)}</p>
          </div>
          <Badge tone={y.status === 'calibrated' ? 'ok' : 'outline'}>yarn: {yarnStatusWords(y.status === 'calibrated' ? 'calibrated' : 'nominal')}</Badge>
        </header>
        <div className="ml-sheet__grid">
          <div className="ml-sheet__pic">
            <LayoutPreview ref={ref} plan={plan} overlay={{ order: true, arrows: false, seams: false, clashes: false }} interactive={false} />
            <p className="small muted">Numbers: {j.assembly.kind === 'jayg' ? 'the order to make and join them (join as you go)' : 'the assembly order'}.</p>
          </div>
          <div className="ml-sheet__side">
            <h3>Make</h3>
            <table className="ml-table">
              <tbody>
                {plan.totals.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="ml-table__box">☐</td>
                    <td><MotifGlyph design={plan.designs[r.design]} colors={r.colors} size={26} /></td>
                    <td><b>{r.count}</b> × {plainly(r.designTitle)}{r.partLabel ? ` (${r.partLabel.toLowerCase()})` : ''}<br /><span className="muted small">{r.colorwayName}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Yarn <span className="small muted">({ry.label}, ±{Math.round((ry.band.high - 1) * 100)} %)</span></h3>
            <table className="ml-table">
              <tbody>
                {Object.entries(y.byColor ?? {}).sort((a, b) => b[1].meters - a[1].meters).map(([k, a]) => {
                  const c = plan.colors[k];
                  const b = ballsNeeded((a.grams ?? 0) * (1 + ry.allowance), ry.ballGrams);
                  return (
                    <tr key={k}>
                      <td><i className="ml-dot" style={{ background: c?.hex }} /></td>
                      <td>{c?.name ?? k}</td>
                      <td className="ml-num">{formatLength(a.meters, yu)}</td>
                      <td className="ml-num">{formatMass(a.grams ?? 0, yu)}</td>
                      <td className="ml-num"><b>{b.balls}</b> ball{b.balls === 1 ? '' : 's'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="small muted">Balls of {formatMass(ry.ballGrams, yu)} with {Math.round(ry.allowance * 100)} % allowance. Total {formatLength(y.net.meters, yu)}.</p>
          </div>
        </div>
        <section className="ml-sheet__sec">
          <h3>Motif pattern{used.length > 1 ? 's' : ''}</h3>
          {used.map((d) => (
            <div key={d.id} className="ml-sheet__motif">
              <b>{plainly(d.title)}</b> <span className="small muted">{fmt(2 * d.edge.apothemMm, u, 1)} across · {d.edge.stitchesPerSide} {d.edge.stitch} per side</span>
              <pre className="ml-code">{designInTerms(d.text, terms).split('\n').filter((l) => l.trim() && !/^(title|colors):/i.test(l)).join('\n')}</pre>
            </div>
          ))}
        </section>
        <section className="ml-sheet__sec">
          <h3>Joining: {words(j.method.name)}</h3>
          <p className="small">{j.seams} seams, {(j.seamMm / 1000).toFixed(1)} m in all{j.pointJoins ? `, ${j.pointJoins} touch points` : ''}; joining colour {plan.colors[plan.spec.join.color]?.name ?? plan.spec.join.color}; about {Math.round(j.cost.meters * plan.spec.copies)} m of yarn.</p>
          {j.perSeam.map((s) => <p key={s.label} className="small"><b>{plainly(s.label)}:</b> {plainly(words(s.text))}</p>)}
          {ok && check!.guide.length > 0
            ? check!.guide.map((g, i) => <p key={i} className="small"><b>{g.label}</b> ({g.names}){g.text ? <>: <span className="ml-sheet__rnd">{words(g.text)}</span></> : '.'}</p>)
            : j.jaygRounds.map((r) => <p key={r.design + r.sides} className="small"><b>Last round, {r.sides} joined side{r.sides > 1 ? 's' : ''}:</b> {words(r.text)}</p>)}
          {ok && check!.emit.fallbacks.map((f, i) => <p key={`f${i}`} className="small"><b>In words, not checked:</b> {plainly(f.what)}. {plainly(f.why).replace(/\.$/, '')}.</p>)}
          <ol className="ml-steps small">{compressSteps(j.assembly.summary ?? j.assembly.steps).map((s, i) => <li key={i}>{s}</li>)}</ol>
          <p className="small muted">The numbers on the layout are the order, motif by motif.</p>
        </section>
        {plan.border.enabled && (
          <section className="ml-sheet__sec">
            <h3>Border <span className="small muted">({ok && check!.border.compiled ? 'checked' : 'in words, not checked'})</span></h3>
            {ok && check!.border.compiled
              ? <>{check!.border.lines.map((t, i) => <p key={i} className="small ml-sheet__rnd">{words(t)}</p>)}{check!.border.words.map((t, i) => <p key={`w${i}`} className="small">{words(t)}</p>)}</>
              : plan.border.text.map((t, i) => <p key={i} className="small">{words(t)}</p>)}
          </section>
        )}
        <footer className="ml-sheet__foot small muted">
          <Icon name="info" size={14} /> {ok ? `${plainly(checkBadge(check as never).text)}. The joins and the border above are the checked ones; the whole pattern can be copied from the page.` : 'Joins and the border are written in words here (they could not be checked yet), so they are not checked.'} Yarn: {yarnStatusWords(y.status === 'calibrated' ? 'calibrated' : 'nominal')}. {plan.warnings.concat(plan.notes).map(plainly).join(' ')}
        </footer>
      </article>
  );
}

export { paramSetById };
