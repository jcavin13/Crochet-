// The chart beside the counter, drawn on a canvas: only what is near the place of work, so a tap
// is answered at once in a blanket as in a coaster. Pure but for the canvas; the turning and the
// marks come from core/along.
import { buildHitIndex, glyph, haloEdge, hitTest, lodGlyph, magicRingGlyph, paddingRingGlyph, scFeet, type ChartLayout, type HitIndex } from '@/core/chart';
import type { Graph } from '@/core/graph';
import type { Into, Place, Range, Seat } from '@/core/along';

/** How the picture lies: a point of the chart in the middle, a way up, the size of a unit on the screen. */
export interface Camera {
  x: number; y: number;
  /** angle of the way up, radians (chart coordinates, y down) */
  a: number;
  /** 1 as drawn, −1 seen from the back; in between while the work is being turned */
  m: number;
  /** CSS pixels per chart unit */
  s: number;
  /** where the point (x, y) is on the screen, CSS pixels */
  px: number; py: number;
}

export interface Colors {
  paper: string; ink: string; pale: string; accent: string; accentSoft: string; mark: string; markSoft: string; dark: boolean;
  /** the yarn of a pattern that names no colours */
  yarn: string;
}

export function readColors(el: Element = document.documentElement): Colors {
  const cs = getComputedStyle(el), v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  const paper = v('--surface', '#fffcf5');
  const m = /^#([0-9a-f]{6})$/i.exec(paper), dark = m ? parseInt(m[1].slice(2, 4), 16) < 110 : false;
  return {
    paper, ink: v('--ink', '#2a241d'), pale: v('--ink-3', '#706455'), accent: v('--accent', '#a3412a'), accentSoft: v('--accent-soft', '#f3dfd5'),
    mark: v('--indigo', '#2f4f78'), markSoft: v('--indigo-soft', '#dde5ef'), dark, yarn: dark ? '#dcc9ac' : '#7ba6c4',
  };
}

const lum = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); const n = m ? parseInt(m[1], 16) : 0x888888; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(' ')})`;
}

/** Everything about one chart that does not change from stitch to stitch. */
export class Sheet {
  readonly hit: HitIndex;
  private strokes: (Path2D | null)[]; private fills: (Path2D | null)[]; private ready: Uint8Array;
  private feet: ReturnType<typeof scFeet>;
  private rough: { first: number; last: number; color: string | undefined; path: Path2D }[] | null = null;
  private ringPath: Path2D | null;
  /** how far a symbol reaches from its middle (chart units): what lies just outside the picture may reach in */
  readonly reach: number;
  constructor(readonly layout: ChartLayout, readonly graph: Graph, readonly colorOf: (id: number) => string | undefined) {
    this.hit = buildHitIndex(layout);
    const n = layout.nodes.length;
    this.strokes = new Array(n).fill(null); this.fills = new Array(n).fill(null); this.ready = new Uint8Array(n);
    this.feet = scFeet(layout.nodes, {});
    let reach = 1;
    for (const n of layout.nodes) for (const l of n.legs) reach = Math.max(reach, Math.hypot(l.x - n.cx, l.y - n.cy));
    this.reach = Math.min(4, reach) + 0.4;
    const R = layout.ring;
    const g = R?.kind === 'magic' ? magicRingGlyph(R.r) : R?.kind === 'padding' ? paddingRingGlyph(R.r, R.wraps) : null;
    this.ringPath = g ? new Path2D(g.stroke) : null;
  }
  get ring() { return this.ringPath; }
  glyphOf(i: number): { stroke: Path2D | null; fill: Path2D | null } {
    if (!this.ready[i]) {
      this.ready[i] = 1;
      const g = glyph(this.layout.nodes[i], { feet: this.feet });
      if (g.stroke) this.strokes[i] = new Path2D(g.stroke);
      if (g.fill) this.fills[i] = new Path2D(g.fill);
    }
    return { stroke: this.strokes[i], fill: this.fills[i] };
  }
  /** The whole chart in short lengths of one colour, in plain strokes, for the overview of a big piece. */
  lengths() {
    if (this.rough) return this.rough;
    const out: NonNullable<Sheet['rough']> = [];
    const N = this.layout.nodes;
    for (const r of this.layout.rounds) {
      if (r.first < 0) continue;
      let a = r.first;
      while (a <= r.last) {
        const color = this.colorOf(a);
        let b = a, d = '';
        while (b <= r.last && b - a < 160 && this.colorOf(b) === color) { const g = lodGlyph(N[b], {}); d += g.stroke + g.fill; b++; }
        out.push({ first: a, last: b - 1, color, path: new Path2D(d) });
        a = b;
      }
    }
    return (this.rough = out);
  }
  /** Stitches whose symbol lies within the box (chart units). */
  near(x0: number, y0: number, x1: number, y1: number, out: number[]): number[] {
    const { cell, minX, minY, cols, rows, buckets } = this.hit;
    const i0 = Math.max(0, Math.floor((x0 - minX) / cell)), i1 = Math.min(cols - 1, Math.floor((x1 - minX) / cell));
    const j0 = Math.max(0, Math.floor((y0 - minY) / cell)), j1 = Math.min(rows - 1, Math.floor((y1 - minY) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const b = buckets.get(j * cols + i); if (b) for (const id of b) out.push(id); }
    return out;
  }
}

/** Chart point → screen, as a canvas matrix (CSS pixels). */
export function matrixOf(c: Camera): [number, number, number, number, number, number] {
  const ux = Math.cos(c.a), uy = Math.sin(c.a);
  const a = -c.s * c.m * uy, b = -c.s * ux, cc = c.s * c.m * ux, d = -c.s * uy;
  return [a, b, cc, d, c.px - a * c.x - cc * c.y, c.py - b * c.x - d * c.y];
}
export function toChart(c: Camera, sx: number, sy: number): { x: number; y: number } {
  const [a, b, cc, d, e, f] = matrixOf(c), D = a * d - b * cc || 1e-9;
  const x = sx - e, y = sy - f;
  return { x: (d * x - cc * y) / D, y: (-b * x + a * y) / D };
}

/** Which stitch a tap means: the nearest one within a finger's width. */
export function stitchAt(sheet: Sheet, c: Camera, sx: number, sy: number): number {
  const p = toChart(c, sx, sy);
  return hitTest(sheet.hit, p.x, p.y, Math.max(0.5, Math.min(1.6, 26 / c.s)));
}

export interface Scene {
  sheet: Sheet; place: Place; colors: Colors;
  /** stitches a hint is about */
  look?: ReadonlySet<number>;
  /** the stitch tapped ("go on from here") */
  picked?: number;
  hand: 'right' | 'left';
}

/** Where the hook goes in, in chart coordinates: the foot of the stitch, or the middle of the gap. */
export function intoSpots(layout: ChartLayout, graph: Graph, into: readonly Into[], now: Range): { x: number; y: number; space: boolean }[] {
  const N = layout.nodes, out: { x: number; y: number; space: boolean }[] = [];
  for (const e of into) {
    const a = e.anchor;
    // the feet of the stitches that go there, as they are drawn
    let x = 0, y = 0, k = 0;
    for (const id of e.by) {
      const n = N[id];
      const legs = n.legs;
      if (!legs.length) continue;
      const li = graph.nodes[id].into.indexOf(a), p = legs[Math.min(legs.length - 1, Math.max(0, li))];
      x += p.x; y += p.y; k++;
    }
    if ('space' in a) {
      const sp = graph.spaces[a.space];
      if (k) out.push({ x: x / k, y: y / k, space: true });
      else if (sp?.chains.length) { const m = N[sp.chains[Math.floor(sp.chains.length / 2)]]; if (m) out.push({ x: m.cx, y: m.cy, space: true }); }
      continue;
    }
    if (k) out.push({ x: x / k, y: y / k, space: false });
    else { const t = N[a.node]; if (t && (a.node < now.first || a.node > now.last)) out.push({ x: t.x, y: t.y, space: false }); }
  }
  return out;
}

const seen: number[] = [];

/** Clears a layer and puts the camera on it. Returns one CSS pixel in chart units. */
function onto(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, cam: Camera, clear: boolean): number {
  if (clear) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); }
  const M = matrixOf(cam);
  ctx.setTransform(M[0] * dpr, M[1] * dpr, M[2] * dpr, M[3] * dpr, M[4] * dpr, M[5] * dpr);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  return 1 / cam.s;
}

/** Is the whole piece so small on the screen that single symbols do not matter? */
const farOff = (sc: Scene, cam: Camera) => sc.sheet.layout.nodes.length > 600 && cam.s < 11;

const edgeColor = new Map<string, string>();
function edgeOf(hex: string, C: Colors): string {
  const k = `${hex}${C.ink}${C.paper}`;
  let e = edgeColor.get(k);
  if (!e) edgeColor.set(k, (e = mixHex(hex, Math.abs(lum(hex) - lum(C.ink)) < 0.2 ? C.paper : C.ink, haloEdge(hex) || C.dark ? 0.5 : 0.42)));
  return e;
}

function paint(ctx: CanvasRenderingContext2D, sheet: Sheet, id: number, color: string, width: number) {
  const g = sheet.glyphOf(id);
  ctx.strokeStyle = color; ctx.lineWidth = width;
  if (g.stroke) ctx.stroke(g.stroke);
  if (g.fill) { ctx.fillStyle = color; ctx.fill(g.fill); if (width > 0.12) ctx.stroke(g.fill); }
}
/** A stitch that is made, as yarn: a darker edge, then the colour. */
function paintMade(ctx: CanvasRenderingContext2D, sc: Scene, id: number, px: number) {
  const hex = sc.sheet.colorOf(id) ?? sc.colors.yarn, wide = Math.max(0.2, 2.4 * px);
  paint(ctx, sc.sheet, id, edgeOf(hex, sc.colors), wide + 2 * Math.max(0.055, 0.8 * px));
  paint(ctx, sc.sheet, id, hex, wide);
}
function paintSoon(ctx: CanvasRenderingContext2D, sc: Scene, id: number, px: number) {
  ctx.globalAlpha = 0.75;
  paint(ctx, sc.sheet, id, sc.colors.pale, Math.max(0.085, px));
  ctx.globalAlpha = 1;
}
/** The rest of the step, and the step after it: pale, but a little stronger than what follows. */
function soonOf(p: Place): [number, number] {
  if (!p.now || !p.whole) return [0, -1];
  return [p.now.last + 1, p.next && p.next.last - p.whole.last < 60 ? p.next.last : p.whole.last];
}

/**
 * The stitches: what is made in its yarn, what follows pale. `from`: the picture of an earlier tap
 * is still there and only what was made since is painted over it (nothing is cleared), so that a tap
 * is answered at once however many stitches there are.
 */
export function drawStitches(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, cam: Camera, sc: Scene, from?: number): void {
  const { sheet, place, colors: C } = sc, N = sheet.layout.nodes;
  const px = onto(ctx, w, h, dpr, cam, from === undefined);
  const done = place.done, nowFirst = place.now?.first ?? done, nowLast = place.now?.last ?? done - 1;
  const far = farOff(sc, cam), [s0, s1] = soonOf(place);
  if (from !== undefined) {
    if (!far) for (let i = s0; i <= s1; i++) paintSoon(ctx, sc, i, px);
    for (let i = from; i < done; i++) paintMade(ctx, sc, i, px);
    return;
  }
  // the part of the chart in the picture
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [sx, sy] of [[0, 0], [w, 0], [0, h], [w, h]]) { const p = toChart(cam, sx, sy); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  if (sheet.ring) {
    const hex = sheet.colorOf(0) ?? C.yarn;
    ctx.strokeStyle = done > 0 ? edgeOf(hex, C) : C.pale; ctx.lineWidth = 0.12; ctx.stroke(sheet.ring);
    if (done > 0) { ctx.strokeStyle = hex; ctx.lineWidth = 0.07; ctx.stroke(sheet.ring); }
  }
  if (far) {
    // a big piece in one look: plain strokes, by lengths of one colour
    for (const l of sheet.lengths()) {
      if (l.last < done) {
        const hex = l.color ?? C.yarn, wd = Math.max(0.2, 1.1 * px);
        ctx.strokeStyle = edgeOf(hex, C); ctx.lineWidth = wd + 1.1 * px; ctx.stroke(l.path);
        ctx.strokeStyle = hex; ctx.lineWidth = wd; ctx.stroke(l.path);
        continue;
      }
      ctx.strokeStyle = C.pale; ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(0.05, 0.5 * px); ctx.stroke(l.path); ctx.globalAlpha = 1;
      for (let i = l.first; i < Math.min(done, l.last + 1); i++) paintMade(ctx, sc, i, px);
    }
    return;
  }
  const pad = sheet.reach;
  seen.length = 0;
  sheet.near(x0 - pad, y0 - pad, x1 + pad, y1 + pad, seen);
  seen.sort((a, b) => a - b);
  ctx.globalAlpha = 0.36;
  for (const id of seen) if (id >= done && (id < nowFirst || id > nowLast) && (id < s0 || id > s1)) paint(ctx, sheet, id, C.pale, Math.max(0.06, px));
  ctx.globalAlpha = 1;
  for (const id of seen) if (id >= s0 && id <= s1) paintSoon(ctx, sc, id, px);
  for (const id of seen) if (id < done) paintMade(ctx, sc, id, px);
  void N;
}

/** Under the stitches: the group being made on a ground of its own, a shape round it that no other stitch has. */
export function drawGround(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, cam: Camera, sc: Scene): void {
  const px = onto(ctx, w, h, dpr, cam, true), { sheet, place, colors: C } = sc, N = sheet.layout.nodes;
  if (!place.now || farOff(sc, cam)) return;
  const p = new Path2D();
  let lx = NaN, ly = NaN;
  for (let i = place.now.first; i <= place.now.last; i++) {
    const n = N[i];
    if (!Number.isNaN(lx) && Math.hypot(n.cx - lx, n.cy - ly) < 3.5) { p.moveTo(lx, ly); p.lineTo(n.cx, n.cy); }
    if (n.kind !== 'stitch') { p.moveTo(n.cx, n.cy); p.lineTo(n.cx + 0.01, n.cy); }
    for (const l of n.legs) if (Math.hypot(l.x - n.x, l.y - n.y) < 8) { p.moveTo(n.x, n.y); p.lineTo(n.x + (l.x - n.x) * 0.86, n.y + (l.y - n.y) * 0.86); }
    lx = n.cx; ly = n.cy;
  }
  const r = Math.max(0.82, 20 * px);
  ctx.strokeStyle = C.accent; ctx.lineWidth = r + 2 * Math.max(0.09, 2.6 * px); ctx.stroke(p);
  ctx.strokeStyle = C.accentSoft; ctx.lineWidth = r; ctx.stroke(p);
}

/** Over the stitches: what is made now, where the hook goes in, what a hint is about. */
export function drawMarks(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, cam: Camera, sc: Scene): void {
  const px = onto(ctx, w, h, dpr, cam, true), { sheet, place, colors: C } = sc, N = sheet.layout.nodes;
  // stitches a hint is about, and the one tapped
  if (sc.look?.size) {
    ctx.strokeStyle = C.mark; ctx.lineWidth = Math.max(0.1, 2.4 * px); ctx.setLineDash([0.28, 0.2]);
    for (const id of sc.look) { const n = N[id]; ctx.beginPath(); ctx.arc(n.cx, n.cy, Math.max(0.62, 9 * px), 0, 7); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  if (sc.picked !== undefined) {
    const n = N[sc.picked];
    for (const [c, wd] of [[C.paper, 6.5], [C.mark, 3.4]] as const) { ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.14, wd * px); ctx.beginPath(); ctx.arc(n.cx, n.cy, Math.max(0.7, 12 * px), 0, 7); ctx.stroke(); }
  }
  const now = place.now;
  if (!now) return;
  const far = farOff(sc, cam);
  if (far || cam.s < 13) {
    // far away: one big ring where the work is
    let x = 0, y = 0; const k = Math.min(now.last, now.first + 12) - now.first + 1;
    for (let i = now.first; i < now.first + k; i++) { x += N[i].cx / k; y += N[i].cy / k; }
    for (const [c, wd] of [[C.paper, 7], [C.accent, 4]] as const) { ctx.strokeStyle = c; ctx.lineWidth = wd * px; ctx.beginPath(); ctx.arc(x, y, 15 * px, 0, 7); ctx.stroke(); }
    if (far) { ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(x, y, 5 * px, 0, 7); ctx.fill(); return; }
  }
  // now: heavy strokes on the ground drawn below
  for (let i = now.first; i <= now.last; i++) {
    const g = sheet.glyphOf(i);
    ctx.strokeStyle = C.accentSoft; ctx.lineWidth = Math.max(0.3, 5 * px); if (g.stroke) ctx.stroke(g.stroke);
    ctx.strokeStyle = ctx.fillStyle = C.accent; ctx.lineWidth = Math.max(0.155, 3 * px);
    if (g.stroke) ctx.stroke(g.stroke);
    if (g.fill) { ctx.fill(g.fill); ctx.stroke(g.fill); }
  }
  // where the hook goes in: a ring, and the hook itself on the first of them
  // (a whole round in one tap: only where it begins)
  const spots = intoSpots(sheet.layout, sheet.graph, place.into.length > 8 ? place.into.slice(0, 1) : place.into, now);
  const r = Math.max(0.3, 7 * px);
  // a space: its chains too, so that one sees it is the gap that is meant
  for (const e of place.into.slice(0, 8)) if ('space' in e.anchor) for (const id of sheet.graph.spaces[e.anchor.space]?.chains ?? []) {
    if (id >= now.first && id <= now.last) continue;
    const g = sheet.glyphOf(id);
    if (g.stroke) { ctx.strokeStyle = C.mark; ctx.lineWidth = Math.max(0.1, 2 * px); ctx.stroke(g.stroke); }
  }
  for (const s of spots) {
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7);
    ctx.strokeStyle = C.paper; ctx.lineWidth = Math.max(0.24, 5.5 * px); ctx.stroke();
    ctx.strokeStyle = C.mark; ctx.lineWidth = Math.max(0.13, 3 * px); ctx.stroke();
  }
  if (spots.length && cam.s >= 13) hookAt(ctx, spots[0], cam, dpr, C, sc.hand);
}

/** A crochet hook with its head at the place, its handle towards the working hand (below, on the hand's side). */
function hookAt(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, cam: Camera, dpr: number, C: Colors, hand: 'right' | 'left') {
  const M = matrixOf(cam), sx = M[0] * at.x + M[2] * at.y + M[4], sy = M[1] * at.x + M[3] * at.y + M[5];
  const f = hand === 'right' ? 1 : -1;
  ctx.setTransform(dpr * f, 0, 0, dpr, dpr * sx, dpr * sy);
  const k = Math.max(0.9, Math.min(1.7, cam.s / 32));
  ctx.scale(k, k);
  ctx.rotate(-0.62);
  const body = new Path2D('M1 -4.5C-2.6 -4.6 -4 -1.6 -3 1.4L-1.4 9L-1.4 62Q0 66 1.4 62L1.4 6L-0.2 2.4Q-1 0.4 1 0.2Q2.6 0 2.8 -1.6Q2.9 -4.2 1 -4.5Z');
  ctx.strokeStyle = C.paper; ctx.lineWidth = 5; ctx.stroke(body);
  ctx.fillStyle = C.mark; ctx.fill(body);
  ctx.strokeStyle = C.mark; ctx.lineWidth = 1.6; ctx.stroke(body);
}

/** The camera that follows the work: the place of work always at the same spot of the picture. */
export function follow(seat: Seat, w: number, h: number): Camera {
  // near enough to see the neighbourhood: about eleven stitches across, more for a wide group
  const across = Math.min(20, Math.max(10.5, 2 * seat.w + 5)), high = Math.min(16, Math.max(8, 2 * seat.h + 4.5));
  const s = Math.min(48, Math.min(w / across, h / high));
  return { x: seat.x, y: seat.y, a: Math.atan2(seat.uy, seat.ux), m: seat.over ? -1 : 1, s, px: w / 2, py: h * 0.44 };
}

/** The whole piece in one look, turned the same way. */
export function overall(layout: ChartLayout, seat: Seat, w: number, h: number): Camera {
  const ux = seat.ux, uy = seat.uy;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const n of layout.nodes) { const p = n.cx * -uy + n.cy * ux, q = -(n.cx * ux + n.cy * uy); if (p < x0) x0 = p; if (p > x1) x1 = p; if (q < y0) y0 = q; if (q > y1) y1 = q; }
  const p = (x0 + x1) / 2, q = (y0 + y1) / 2;
  const s = Math.min(64, w / (x1 - x0 + 3), h / (y1 - y0 + 3));
  return { x: -uy * p - ux * q, y: ux * p - uy * q, a: Math.atan2(uy, ux), m: seat.over ? -1 : 1, s, px: w / 2, py: h / 2 };
}

/** Between two cameras: the shorter way round; the back comes up like a leaf that is turned. */
export function between(a: Camera, b: Camera, t: number): Camera {
  const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, L = (p: number, q: number) => p + (q - p) * e;
  let d = b.a - a.a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return { x: L(a.x, b.x), y: L(a.y, b.y), a: a.a + d * e, m: L(a.m, b.m) || 0.001, s: Math.exp(L(Math.log(a.s), Math.log(b.s))), px: L(a.px, b.px), py: L(a.py, b.py) };
}
