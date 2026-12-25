// The time-lapse of a pattern: played on the page, and saved as a film.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork } from '@/core/sim';
import { haveShape, useShape, type Shape } from '@/features/counter/along/shape';
import { chartStepLabel } from '@/features/chart/stepLabel';
import { roundProgressLabel } from '@/core/project';
import { usePalette, webglAvailable } from '@/features/sim/SimView';
import { TOUCH_BUDGET, TRIANGLE_BUDGET } from '@/features/sim/yarnScene';
import { slugify } from '@/store';
import { Button, Icon, IconButton, SegmentedControl, Slider, Toggle } from '@/ui';
import type { GrowProps } from './GrowButton';
import { paintPoster } from './poster';
import { filmWay, makeFilm, type Film } from './record';
import { GrowStage, type Look } from './stage';

type Way = 'grow' | 'undo';
type Cut = 'square' | 'upright';
const SIZES: Record<Cut, [number, number]> = { square: [1080, 1080], upright: [1080, 1920] };
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const count = (n: number) => n.toLocaleString('en-GB');

export default function Grow({ pattern, params: given, title, solved }: GrowProps) {
  const params = useMemo(() => given ?? paramsFor(pattern), [given, pattern]);
  useState(() => { if (solved) haveShape(pattern, { axis: [0, 0, 1], ...solved, network: solved.network ?? buildNetwork(pattern.graph, params, simConfig) }); });
  const s = useShape(pattern, params), [lost, setLost] = useState(false);
  if (lost || !webglAvailable()) return <p className="film-wait" role="note">This view needs WebGL, which this browser does not offer.</p>;
  if (s.state === 'error') return <p className="film-wait" role="alert">The shape of this piece could not be worked out.</p>;
  if (s.state === 'held') {
    return (
      <div className="film-wait" role="note">
        <p>This piece has {count(s.stitches)} stitches and chains. Working out its shape once may take minutes and warm up a phone.</p>
        <Button variant="primary" onClick={s.run}>Work it out</Button>
      </div>
    );
  }
  if (s.state === 'solving') return <p className="film-wait" role="status">Working out the finished shape, once…{s.part !== undefined && s.part > 0.02 ? ` ${Math.round(100 * s.part)} %` : ''}</p>;
  return <Player pattern={pattern} params={params} shape={s} title={title ?? pattern.meta.title} onLost={() => setLost(true)} />;
}

/** From which moment the piece is pulled out again: shown whole for a moment first. */
const LEAD = 1.1, EMPTY = 0.9;
/** A film of growing begins with the finished piece for this long: it is the picture that messengers and photo albums show of it. */
const COVER = 0.8;

function Player({ pattern, params, shape, title, onLost }: Required<Pick<GrowProps, 'pattern' | 'params' | 'title'>> & { shape: Shape; onLost: () => void }) {
  const palette = usePalette(), graph = pattern.graph;
  const room = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<GrowStage | null>(null), gl = useRef<THREE.WebGLRenderer | null>(null);
  const [playing, setPlaying] = useState(false), [way, setWay] = useState<Way>('grow'), [shown, setShown] = useState(0);
  const [saving, setSaving] = useState(false);
  // what the drawing loop reads: the moment, the turn by hand, how sharp
  const now = useRef({ t: 0, look: { az: 0, el: 0 } as Look, sharp: 1, slow: 0, gaps: [] as number[], busy: false, dirty: true });
  const end = stage?.pace.total ?? 0, begin = stage ? stage.pace.grow + stage.pace.join + LEAD : 0;

  // ---- the picture
  useEffect(() => {
    const r = new THREE.WebGLRenderer({ canvas: canvas.current!, antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.current = r;
    const gone = (e: Event) => { e.preventDefault(); if (canvas.current?.isConnected) onLost(); }, el = canvas.current!;
    el.addEventListener('webglcontextlost', gone);
    const s = new GrowStage(r, shape, pattern, params, matchMedia('(pointer: coarse)').matches ? TOUCH_BUDGET : TRIANGLE_BUDGET);
    s.paint(pattern, palette);
    const n = now.current;
    n.t = calm() ? s.pace.total : 0; n.dirty = true;
    setShown(n.t); setStage(s);
    if (!calm()) setPlaying(true);
    return () => { el.removeEventListener('webglcontextlost', gone); s.dispose(); r.dispose(); gl.current = null;
      // a browser keeps only some sixteen pictures of this kind: this one is given back at once, not when it is next tidied up
      setTimeout(() => { if (!el.isConnected) r.forceContextLoss(); }, 0);
      setStage(null); setPlaying(false); };
  }, [shape, params]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage?.paint(pattern, palette); now.current.dirty = true; }, [stage, pattern, palette]);

  const drawNow = useCallback((sharp: number) => {
    const el = canvas.current, r = gl.current, b = room.current;
    if (!el || !r || !b || !stage) return;
    const k = Math.min(2, window.devicePixelRatio || 1) * sharp, w = Math.max(2, Math.round(b.clientWidth * k)), h = Math.max(2, Math.round(b.clientHeight * k));
    if (el.width !== w || el.height !== h) r.setSize(w, h, false);
    const n = now.current;
    if (stage.draw({ t: n.t, undo: way === 'undo', look: n.look }, w, h)) n.dirty = true;
  }, [stage, way]);

  useEffect(() => {
    if (!stage || saving) return;
    let id = 0, last = 0, told = 0;
    const n = now.current;
    n.dirty = true;
    const tick = (at: number) => {
      id = requestAnimationFrame(tick);
      const gap = last ? at - last : 16; last = at;
      if (playing) {
        // a slow device draws a coarser picture, not fewer of them
        n.slow = gap > 45 ? n.slow + 1 : Math.max(0, n.slow - 0.2);
        if (n.slow > 5 && n.sharp > 0.6) { n.sharp *= 0.75; n.slow = 0; }
        n.gaps.push(gap); if (n.gaps.length > 90) n.gaps.shift();
        const dt = Math.min(0.35, gap / 1000);
        n.t = way === 'grow' ? n.t + dt : n.t - 1.25 * dt;
        const over = way === 'grow' ? n.t >= stage.pace.total : n.t <= 0;
        if (over) { n.t = way === 'grow' ? stage.pace.total : 0; setPlaying(false); }
        if (over || at - told > 120) { told = at; setShown(n.t); }
        n.dirty = true;
      }
      if (!n.dirty) return;
      n.dirty = false;
      const t0 = performance.now();
      drawNow(playing ? n.sharp : 1);
      const el = canvas.current;
      if (el) { el.dataset.t = n.t.toFixed(2); el.dataset.gap = (n.gaps.reduce((a, b) => a + b, 0) / Math.max(1, n.gaps.length)).toFixed(1); el.dataset.cost = (performance.now() - t0).toFixed(1); el.dataset.sharp = n.sharp.toFixed(2); el.dataset.yarn = JSON.stringify(stage.yarn.stats); }
    };
    id = requestAnimationFrame(tick);
    const ro = new ResizeObserver(() => { n.dirty = true; });
    if (room.current) ro.observe(room.current);
    return () => { cancelAnimationFrame(id); ro.disconnect(); };
  }, [stage, playing, way, saving, drawNow]);

  // ---- by hand
  const goTo = (t: number) => { setPlaying(false); now.current.t = t; now.current.dirty = true; setShown(t); };
  const play = (w: Way = way) => {
    if (playing && w === way) { setPlaying(false); return; }
    const n = now.current;
    if (w === 'grow' && n.t >= end - 0.05) n.t = 0;
    if (w === 'undo' && (n.t <= 0.05 || n.t > begin)) n.t = begin;
    n.slow = 0; n.gaps = [];
    setWay(w); setPlaying(true);
  };
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const turn = (x: number, y: number) => { const l = now.current.look; l.az -= x; l.el = Math.max(-1.6, Math.min(1.6, l.el + y)); now.current.dirty = true; };

  const made = stage ? stage.pace.made(Math.min(shown, stage.pace.grow)) : 0, at = Math.min(graph.nodes.length - 1, Math.max(0, Math.ceil(made) - 1));
  const round = graph.nodes[at].round;
  const where = !stage || shown <= 0 ? 'Not begun' : shown >= stage.pace.grow ? (stage.parts && shown < stage.pace.grow + stage.pace.join ? 'Putting it together' : 'Finished') : graph.pieces?.length ? roundProgressLabel(graph, round) : chartStepLabel(graph.rounds, round);
  const label = `The piece growing stitch by stitch. ${where}. Drag or use the arrow keys to turn it.`;

  return (
    <div className="film-view" data-ready={!!stage || undefined}>
      <div className="film-room" ref={room} data-saving={saving || undefined}>
        <canvas
          ref={canvas} role="img" aria-label={label} tabIndex={0}
          onPointerDown={(e) => { if (saving) return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== e.pointerId) return; turn((e.clientX - d.x) * 0.008, (e.clientY - d.y) * 0.008); d.x = e.clientX; d.y = e.clientY; }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onKeyDown={(e) => { const k = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key]; if (k) { e.preventDefault(); turn(k[0], k[1]); } else if (e.key === ' ') { e.preventDefault(); play(); } }}
        />
        <p className="film-where" aria-hidden="true"><b>{where}</b><span>{count(Math.ceil(made))} of {count(graph.nodes.length)} stitches</span></p>
      </div>
      {saving && stage && gl.current ? (
        <Save stage={stage} gl={gl.current} palette={palette} title={title} way={way} seconds={way === 'grow' ? COVER + end : begin / 1.25 + EMPTY} moment={(t) => (way === 'grow' ? (t < COVER ? end : t - COVER) : Math.max(0, begin - 1.25 * t))} onClose={() => { now.current.dirty = true; setSaving(false); }} />
      ) : (
        <>
          <Slider label="Moment" min={0} max={Math.max(0.1, end)} step={0.05} value={Math.min(shown, end)} onChange={goTo} disabled={!stage} format={() => `${Math.floor(shown)} of ${Math.round(end)} s`} />
          <div className="film-tools">
            <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} className="film-play" onClick={() => play()} disabled={!stage} />
            <SegmentedControl<Way> label="Direction" value={way} onChange={(w) => { if (playing) { setWay(w); } else play(w); }} options={[{ value: 'grow', label: 'Grow' }, { value: 'undo', label: 'Unravel' }]} />
            <Button icon="film" onClick={() => { setPlaying(false); setSaving(true); }} disabled={!stage}>Save a film</Button>
          </div>
          <p className="film-note small muted">It grows in its finished shape, which was worked out before. How it hangs while you make it is not shown.</p>
        </>
      )}
    </div>
  );
}

type Job = { state: 'ask' } | { state: 'making'; part: number } | { state: 'done'; film: Film; url: string } | { state: 'failed' };

function Save({ stage, gl, palette, title, way, seconds, moment, onClose }: { stage: GrowStage; gl: THREE.WebGLRenderer; palette: ReturnType<typeof usePalette>; title: string; way: Way; seconds: number; moment: (t: number) => number; onClose: () => void }) {
  const [cut, setCut] = useState<Cut>('square'), [line, setLine] = useState(true), [named, setNamed] = useState(true), [can, setCan] = useState<'steady' | 'live' | 'none' | null>(null);
  const [job, setJob] = useState<Job>({ state: 'ask' }), stop = useRef<AbortController | null>(null);
  useEffect(() => { let on = true; void filmWay().then((w) => { if (on) setCan(w); }); return () => { on = false; stop.current?.abort(); }; }, []);
  const url = job.state === 'done' ? job.url : null;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const painter = () => {
    const [w, h] = SIZES[cut], sheet = document.createElement('canvas');
    sheet.width = w; sheet.height = h;
    const g = sheet.getContext('2d', { alpha: false })!, p = stage.pace;
    gl.setSize(w, h, false);
    const paint = (t: number) => {
      const m = moment(t);
      stage.draw({ t: m, undo: way === 'undo', whole: true }, w, h);
      // the name comes up with the finished piece, or when nothing is left
      const card = way === 'grow' ? t < COVER ? 0 : (m - p.grow - p.join - 0.5) / 0.7 : (t - seconds + EMPTY) / 0.4;
      paintPoster(g, gl.domElement, w, h, palette, { line, name: named ? title : null }, p.made(Math.min(m, p.grow)) / stage.yarn.model.n, Math.max(0, Math.min(1, card)));
    };
    return { sheet, paint, w, h };
  };
  const make = async () => {
    const { sheet, paint, w, h } = painter(), c = new AbortController();
    stop.current = c;
    setJob({ state: 'making', part: 0 });
    let told = 0;
    try {
      const film = await makeFilm({ width: w, height: h, fps: 30, seconds, paint, canvas: sheet, signal: c.signal, progress: (part) => { const t = performance.now(); if (t - told > 150 || part >= 1) { told = t; setJob({ state: 'making', part }); } } });
      setJob({ state: 'done', film, url: URL.createObjectURL(film.blob) });
    } catch (e) { setJob((e as Error)?.name === 'AbortError' ? { state: 'ask' } : { state: 'failed' }); }
  };
  const name = `${slugify(title)}-${way === 'grow' ? 'grows' : 'unravels'}`;
  const picture = () => {
    const { sheet, paint } = painter();
    paint(way === 'grow' ? seconds : 0);
    sheet.toBlob((b) => { if (b) download(URL.createObjectURL(b), `${name}.png`, true); }, 'image/png');
  };
  const file = job.state === 'done' ? new File([job.film.blob], `${name}.${job.film.type}`, { type: job.film.blob.type }) : null;
  const sharing = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  if (job.state === 'done') {
    return (
      <div className="film-save" data-testid="film-done">
        <video className="film-video" data-cut={cut} src={job.url} controls playsInline muted loop autoPlay={!calm()} aria-label="The film" />
        <p className="small" role="status">Your film is ready: {Math.round(job.film.seconds)} seconds, {(job.film.blob.size / 1e6).toFixed(1)} MB.{job.film.steady ? '' : ' This browser films while it plays, so it may jump a little.'}</p>
        <div className="film-tools">
          <Button variant="primary" icon="download" onClick={() => download(job.url, file!.name)}>Save it</Button>
          {sharing && <Button icon="upload" onClick={() => { void navigator.share({ files: [file!], title }).catch(() => {}); }}>Share</Button>}
          <Button onClick={() => setJob({ state: 'ask' })}>Make another</Button>
          <Button variant="ghost" onClick={onClose}>Back</Button>
        </div>
      </div>
    );
  }
  if (job.state === 'making') {
    return (
      <div className="film-save">
        <p role="status">Making the film, picture by picture… {Math.round(100 * job.part)} %</p>
        <progress className="film-bar" value={job.part} max={1} aria-label="Film made so far" />
        <p className="small muted">It stays on this device. Keep this page open until it is done.</p>
        <div className="film-tools"><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
      </div>
    );
  }
  return (
    <div className="film-save">
      {can === 'none' || job.state === 'failed'
        ? <p role="alert">{can === 'none' ? 'This browser cannot make films.' : 'The film could not be made in this browser.'} A picture of the {way === 'grow' ? 'finished piece' : 'piece'} works.</p>
        : <p className="small">The piece {way === 'grow' ? 'grows' : 'is unravelled'}: about {Math.round(seconds)} seconds, no sound. The film is made on this device and goes nowhere else.</p>}
      <div className="film-choices">
        <SegmentedControl<Cut> label="Shape" value={cut} onChange={setCut} options={[{ value: 'square', label: 'Square' }, { value: 'upright', label: 'Upright', title: 'As tall as a phone' }]} />
        <Toggle label="Line that shows how far it is" checked={line} onChange={setLine} />
        <Toggle label="Name at the end" checked={named} onChange={setNamed} />
      </div>
      <div className="film-tools">
        {can !== 'none' && <Button variant="primary" icon="film" onClick={() => void make()} disabled={!can}>Make the film</Button>}
        <Button icon="download" onClick={picture}>Picture instead</Button>
        <Button variant="ghost" onClick={onClose}>Back</Button>
      </div>
    </div>
  );
}

function download(url: string, name: string, once = false) {
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  if (once) setTimeout(() => URL.revokeObjectURL(url), 4000);
}
