// The yarn look, step 4: the strands on the graphics card. Every segment of yarn is one instance of
// a short tube, all reading one shared buffer of points, so a stitch costs about a kilobyte. The
// piece is cut into groups of neighbouring stitches; each group is drawn in as much detail as its
// size on the screen can show, and the full paths are only built for groups seen close enough.
import * as THREE from 'three';
import type { Network } from '@/core/sim';
import { categoryKey } from '@/core/yarn';
import { buildYarnModel, placeFrames, type YarnFrames, type YarnModel } from './yarnFrames';
import { drawRings, finishStrands, groupNodes, Neighbours, StitchPen, Strands, STRIDE, type Tubes } from './yarnPaths';
import { fuzzMaterial, strandDepthMaterial, strandMaterial } from './yarnMaterial';

/** Tube detail: sides round, rings along a segment. */
const TUBES = [
  { sides: 4, rings: 1 },   // far: simple paths
  { sides: 5, rings: 1 },
  { sides: 7, rings: 2 },
  { sides: 14, rings: 4 },  // close-up: the plies show in the outline
] as const;
/** Strand radius on the screen (device pixels) from which each detail is used. */
export const DETAIL_PX = [0, 1.15, 2.8, 7];
/** Most triangles drawn at once; above it the details step down. Fewer on a phone or tablet. */
export const TRIANGLE_BUDGET = 1_500_000, TOUCH_BUDGET = 900_000;

/** A strand as a flat band that always faces the viewer, two triangles a segment: a tube of two pixels looks no different. For a growing piece (`grows`). */
const BAND = { sides: 1, rings: 1 } as const;
const one = (level: number) => TUBES[level].sides * TUBES[level].rings * 2;
/** Triangles for this many segments (close up, the loose fibres are a second, coarser tube). */
const triangles = (level: number, segments: number, bands = false) => segments * (bands && level === 0 ? 2 : one(level) + (level === 3 ? one(2) : 0));

/**
 * Detail level per group, from its strand size on screen: the sizes ask, the budget limits.
 * Pure, so it is tested without a graphics card.
 */
export function chooseDetail(px: number[], simple: number[], full: (k: number) => number, budget = TRIANGLE_BUDGET, bands = false): number[] {
  let scale = 1, level: number[] = [];
  for (let tries = 0; tries < 14; tries++) {
    level = px.map((v) => { const s = v * scale; let l = 0; for (let k = 1; k < DETAIL_PX.length; k++) if (s >= DETAIL_PX[k]) l = k; return v <= 0 ? -1 : l; });
    let sum = 0;
    level.forEach((l, k) => { if (l >= 0) sum += triangles(l, l === 0 ? simple[k] : full(k), bands); });
    if (sum <= budget) break;
    scale *= 0.75;
  }
  return level;
}

function tubeBase(sides: number, rings: number): { position: THREE.BufferAttribute; index: THREE.BufferAttribute } {
  const pos = new Float32Array(3 * (sides + 1) * (rings + 1)), idx = new Uint16Array(6 * sides * rings);
  let o = 0;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) { pos[o++] = i / sides; pos[o++] = j / rings; o++; }
  o = 0;
  for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, b = a + 1, c = a + sides + 1, d = c + 1;
    idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = b; idx[o++] = d; idx[o++] = c;
  }
  return { position: new THREE.BufferAttribute(pos, 3), index: new THREE.BufferAttribute(idx, 1) };
}

/** The points of some strands as GPU buffers, reused while they fit. */
class Points {
  private cap = 0;
  private main!: THREE.InstancedInterleavedBuffer; private occ!: THREE.InstancedInterleavedBuffer; private col!: THREE.InstancedBufferAttribute;
  private geo = new Map<number, THREE.InstancedBufferGeometry>();
  tubes!: Tubes;
  /** points drawn: fewer while the piece is still being made (`upTo`) */
  private cut = Infinity;
  constructor(private bases: ReturnType<typeof tubeBase>[], private sphere: THREE.Sphere) {}

  /**
   * Draw only the stitches before `made`; of 12.4 the first 12 and four tenths of the yarn of the next. The strands must lie in
   * working order (YarnScene `grows`), so what is made is a first part of the buffer and nothing is built again.
   */
  upTo(made: number) {
    const { node, points } = this.tubes;
    const at = (q: number) => (node[q] < 0 ? -1 - node[q] : node[q]);
    const first = (n: number) => { let lo = 0, hi = points; while (lo < hi) { const m = (lo + hi) >> 1; if (at(m) < n) lo = m + 1; else hi = m; } return lo; };
    const whole = Math.floor(made), a = first(whole);
    this.cut = made > whole ? a + Math.floor((made - whole) * (first(whole + 1) - a)) : a;
    for (const g of this.geo.values()) g.instanceCount = this.segments;
  }

  set(t: Tubes, shade: Int8Array | null, live: boolean) {
    this.tubes = t;
    if (t.points > this.cap || !this.main) {
      this.dispose();
      this.cap = live ? Math.ceil(t.points * 1.4) + 256 : t.points;
      const usage = live ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage;
      this.main = new THREE.InstancedInterleavedBuffer(live ? new Float32Array(this.cap * STRIDE) : t.data, STRIDE, 1).setUsage(usage) as THREE.InstancedInterleavedBuffer;
      this.occ = new THREE.InstancedInterleavedBuffer(new Int8Array(4 * this.cap), 4, 1);
      this.col = new THREE.InstancedBufferAttribute(new Uint8Array(4 * this.cap), 4, true).setUsage(usage) as THREE.InstancedBufferAttribute;
    }
    if (this.main.array !== t.data) (this.main.array as Float32Array).set(t.data);
    const range = (b: { clearUpdateRanges(): void; addUpdateRange(a: number, n: number): void; needsUpdate: boolean }, k: number) => { b.clearUpdateRanges(); b.addUpdateRange(0, k * t.points); b.needsUpdate = true; };
    range(this.main, STRIDE);
    if (shade) (this.occ.array as Int8Array).set(shade); else (this.occ.array as Int8Array).fill(0);
    range(this.occ, 4);
    for (const g of this.geo.values()) g.instanceCount = this.segments;
  }
  /** the part of it that is drawn, 0…1 */
  get share() { return this.tubes.points < 2 ? 1 : this.segments / (this.tubes.points - 1); }
  get segments() { return Math.max(0, Math.min(this.cut, this.tubes.points) - 1); }

  paint(rgb: Uint8Array) {
    const c = this.col.array as Uint8Array, { node, stuff, points } = this.tubes;
    for (let q = 0; q < points; q++) {
      const n = node[q], o = 4 * q;
      if (n < 0) { c[o + 3] = 0; continue; }
      const s = stuff[q];
      // a cord and a ring are not the pattern's yarn: undyed cotton, pale wood
      if (s === 1) { c[o] = 178; c[o + 1] = 160; c[o + 2] = 128; } else if (s === 2) { c[o] = 160; c[o + 1] = 104; c[o + 2] = 52; } else { c[o] = rgb[3 * n]; c[o + 1] = rgb[3 * n + 1]; c[o + 2] = rgb[3 * n + 2]; }
      c[o + 3] = s === 2 ? 40 : 255;
    }
    this.col.clearUpdateRanges(); this.col.addUpdateRange(0, 4 * points); this.col.needsUpdate = true;
  }

  geometry(level: number): THREE.InstancedBufferGeometry {
    let g = this.geo.get(level);
    if (!g) {
      g = new THREE.InstancedBufferGeometry();
      const b = this.bases[level];
      g.setIndex(b.index); g.setAttribute('position', b.position); g.setAttribute('normal', b.position);   // three shades flat without a normal; the shader makes its own
      const at = (size: number, offset: number) => new THREE.InterleavedBufferAttribute(this.main, size, offset);
      // the two ends of a segment are neighbouring points of the same buffer
      g.setAttribute('aP0', at(4, 0)); g.setAttribute('aN0', at(4, 4)); g.setAttribute('aT0', at(3, 8));
      g.setAttribute('aP1', at(4, STRIDE)); g.setAttribute('aN1', at(4, STRIDE + 4)); g.setAttribute('aT1', at(3, STRIDE + 8));
      g.setAttribute('aO0', new THREE.InterleavedBufferAttribute(this.occ, 3, 0, true)); g.setAttribute('aO1', new THREE.InterleavedBufferAttribute(this.occ, 3, 4, true));
      g.setAttribute('aCol', this.col);
      g.boundingSphere = this.sphere;
      g.instanceCount = this.segments;
      this.geo.set(level, g);
    }
    return g;
  }
  get bytes() { return this.cap * (STRIDE * 4 + 8); }
  dispose() { for (const g of this.geo.values()) g.dispose(); this.geo.clear(); }
}

/** A strand drawn by itself (`YarnScene.loose`). */
export interface LooseYarn { mesh: THREE.Mesh; points: { paint(rgb: Uint8Array): void; dispose(): void } }

interface Group { /** the part it belongs to, with `partOf` */ part: number; nodes: number[]; box: THREE.Box3; sphere: THREE.Sphere; mesh: THREE.Mesh; fuzz: THREE.Mesh; simple: Points; full?: Points; level: number }

/** Average points per stitch of the full drawing, before a group has been built (for the budget). */
const GUESS = 27;
/** `grows`: this much detail that is out of use is kept for going back and forth. */
const DETAIL_BYTES = 16e6;

export interface YarnStats { stitches: number; groups: number; buildMs: number; bytes: number; triangles: number }

export class YarnScene {
  /** The piece lies on a form with a tip this wide from its middle; 0: none (placeFrames). */
  tip = 0;
  /** Another way to put the stitches into groups than by where they lie; the meshes of group k are the children 2k and 2k + 1 of `group`. */
  grouping?: (f: YarnFrames) => number[][];
  readonly group = new THREE.Group();
  readonly model: YarnModel;
  readonly box = new THREE.Box3();
  private bases = TUBES.map((t) => tubeBase(t.sides, t.rings));
  private mat = strandMaterial(false);
  private nearMat = strandMaterial(true);
  private farMat: THREE.Material;
  private depth = strandDepthMaterial();
  private fuzzMat: THREE.Material;
  private groups: Group[] = [];
  private frames: YarnFrames | null = null;
  private near: Neighbours | null = null;
  private rgb: Uint8Array;
  private live = false;
  stats: YarnStats = { stitches: 0, groups: 0, buildMs: 0, bytes: 0, triangles: 0 };

  /**
   * `grows`: the piece is shown as far as it is made (`show`), stitch by stitch, for crocheting along.
   * `thin`: one of many pieces in a picture: seen from far its strands have three sides.
   * `partOf`: the part each stitch belongs to, for a piece whose parts can be moved (`shift`).
   */
  constructor(net: Network, public budget = TRIANGLE_BUDGET, private grows = false, thin = false, private partOf?: ArrayLike<number>) {
    this.farMat = grows ? strandMaterial(false, true) : this.mat;
    if (grows) this.bases[0] = tubeBase(BAND.sides, BAND.rings);
    else if (thin) this.bases[0] = tubeBase(3, 1);
    this.fuzzMat = fuzzMaterial(/^thread|^lace/.test(categoryKey(net.params.yarn_weight)) ? 0.35 : 1);
    this.model = buildYarnModel(net);
    this.rgb = new Uint8Array(3 * this.model.n).fill(160);
  }

  /**
   * New positions. `settled` false: the simulation is still running, so one group in the simplest
   * detail without the shade between strands; true: everything.
   */
  place(positions: ArrayLike<number>, rotation: number[], settled: boolean) {
    const t0 = performance.now();
    const f = (this.frames = placeFrames(this.model, positions, rotation, this.tip));
    const live = !settled;
    const sets = live ? [groupNodes(f, Infinity)[0] ?? []] : this.grouping?.(f) ?? (this.partOf ? groupParts(f, this.partOf) : groupNodes(f));
    if (this.live !== live || sets.length !== this.groups.length || !live) this.clear();
    this.live = live;
    const r = this.model.r, built: Tubes[] = [];
    if (this.grows) sets.forEach((s) => s.sort((a, b) => a - b));
    let raw: Strands[] = [];
    sets.forEach((nodes, k) => {
      const s = new Strands(), pen = new StitchPen(f, s);
      for (const i of nodes) { if (this.grows) this.ringsAt(i, s); pen.draw(i, false); }
      if (!this.grows && k === 0) drawRings(f, s);
      raw.push(s);
    });
    // a very large growing piece (some 35,000 stitches on a phone): fewer bends in every strand, until all of it fits
    for (let t = 0; this.grows && t < 3 && triangles(0, raw.reduce((a, s) => a + s.count, 0), true) > this.budget; t++) raw = raw.map(thinned);
    for (const s of raw) built.push(finishStrands(s));
    this.near = null;
    if (settled) {
      const n = built.reduce((a, b) => a + b.points, 0), all = new Float32Array(n * STRIDE);
      let o = 0;
      for (const b of built) { all.set(b.data, o); o += b.points * STRIDE; }
      this.near = new Neighbours({ data: all, points: n, node: new Int32Array(0), stuff: new Uint8Array(0) }, r);
    }
    this.box.makeEmpty();
    built.forEach((t, k) => {
      let g = this.groups[k];
      const sphere = g?.sphere ?? new THREE.Sphere();
      const box = g?.box ?? new THREE.Box3();
      bounds(t, box, sphere, 3 * r);
      this.box.union(box);
      if (!g) {
        const mesh = new THREE.Mesh(undefined, this.farMat);
        mesh.customDepthMaterial = this.depth;
        mesh.castShadow = mesh.receiveShadow = true;
        const fuzz = new THREE.Mesh(undefined, this.fuzzMat);
        fuzz.visible = false;
        g = { part: this.partOf?.[sets[k][0]] ?? 0, nodes: sets[k], box, sphere, mesh, fuzz, simple: new Points(this.bases, sphere), level: 0 };
        this.groups.push(g); this.group.add(mesh, fuzz);
      }
      g.nodes = sets[k];
      g.simple.set(t, this.near ? this.near.shade(t, r) : null, live);
      g.simple.paint(this.rgb);
      g.mesh.geometry = g.simple.geometry(0); g.mesh.material = this.farMat; g.level = 0; g.fuzz.visible = false;
    });
    this.stats.buildMs = performance.now() - t0;
    if (this.grows) this.show(this.made);
    this.count();
  }

  /** `grows`: a ring or cord is drawn with the first stitch that holds it, not before. */
  private ringsAt(i: number, s: Strands) {
    if (!this.begins) {
      const m = this.model, seen = new Set<number>();
      this.begins = new Set(m.over.map((v) => v.nodes[0]));
      for (let k = 0; k < m.n; k++) for (let q = m.legStart[k]; q < m.legStart[k + 1]; q++) { const p = m.legAt[q]; if (m.ring[p] && !seen.has(p)) { seen.add(p); this.begins.add(k); } }
    }
    if (this.begins.has(i)) drawRings(this.frames!, s, (first) => first === i);
  }
  private begins: Set<number> | null = null;
  private made = Infinity;
  /** With `partOf`: moves a part away from its place (view frame, mm). */
  shift(part: number, x: number, y: number, z: number) {
    for (const g of this.groups) if (g.part === part) { g.mesh.position.set(x, y, z); g.fuzz.position.set(x, y, z); }
  }
  /** The piece as far as it is made: stitches 0 … made − 1. Costs nothing but a count per group. */
  show(made: number) {
    this.made = made;
    for (const g of this.groups) { g.simple.upTo(made); g.full?.upTo(made); g.mesh.visible = g.simple.segments > 0; }
    this.count();
  }

  private now: { points: Points; mesh: THREE.Mesh } | null = null;
  /** The stitches being made, a little thicker and in one colour (linear, 0…255), over the rest. */
  mark(nodes: readonly number[], rgb: readonly [number, number, number]) {
    const f = this.frames;
    if (!this.now) {
      const sphere = new THREE.Sphere(new THREE.Vector3(), Infinity), mesh = new THREE.Mesh(undefined, this.mat);
      this.now = { points: new Points(this.bases, sphere), mesh };
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    const s = new Strands();
    if (f) { const pen = new StitchPen(f, s); for (const i of nodes) if (f.ok[i]) pen.draw(i, true); }
    const t = finishStrands(s);
    this.now.mesh.visible = t.points > 1;
    if (t.points < 2) return;
    for (let q = 0; q < t.points; q++) t.data[STRIDE * q + 3] *= 1.12;
    this.now.points.set(t, null, true);
    const all = new Uint8Array(3 * this.model.n);
    for (const i of nodes) { all[3 * i] = rgb[0]; all[3 * i + 1] = rgb[1]; all[3 * i + 2] = rgb[2]; }
    this.now.points.paint(all);
    this.now.mesh.geometry = this.now.points.geometry(2);
  }

  /**
   * A strand of its own, not part of any stitch: the working yarn, the ball. `strands`: runs of x, y, z, radius; one colour (linear,
   * 0…255). Give the mesh back to draw it anew in the same place; `live` when that happens often. The caller adds it to the picture.
   */
  loose(strands: readonly ArrayLike<number>[], rgb: ArrayLike<number>, level = 1, live = false, had?: LooseYarn): LooseYarn {
    const s = new Strands();
    for (const p of strands) { for (let q = 0; q + 3 < p.length; q += 4) s.put(p[q], p[q + 1], p[q + 2], p[q + 3]); s.end(0); }
    const t = finishStrands(s), l = had ?? { mesh: new THREE.Mesh(undefined, this.mat), points: new Points(this.bases, new THREE.Sphere(new THREE.Vector3(), Infinity)) };
    l.mesh.frustumCulled = false;
    l.mesh.visible = t.points > 1;
    if (t.points < 2) return l;
    (l.points as Points).set(t, null, live); l.points.paint(Uint8Array.from([rgb[0], rgb[1], rgb[2]]));
    l.mesh.geometry = (l.points as Points).geometry(level);
    return l;
  }

  /** Where some stitches stand, which way they go up and which way they face (`weight`: how much each says); undefined when not placed. */
  stand(nodes: readonly number[], weight: (i: number) => number = () => 1): { at: THREE.Vector3; up: THREE.Vector3; out: THREE.Vector3 } | undefined {
    const f = this.frames;
    if (!f) return undefined;
    const at = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3(), v = new THREE.Vector3();
    let k = 0;
    for (const i of nodes) {
      if (!f.ok[i]) continue;
      const o = 3 * i, w = weight(i);
      this.middle(i, v); at.addScaledVector(v, w); k += w;
      up.x += w * f.U[o]; up.y += w * f.U[o + 1]; up.z += w * f.U[o + 2]; out.x += w * f.N[o]; out.y += w * f.N[o + 1]; out.z += w * f.N[o + 2];
    }
    if (!k) return undefined;
    return { at: at.divideScalar(k), up, out };
  }

  /** The middle of a particle (a stitch's top, a chain, a ring's centre) in the view's frame. */
  spot(p: number, to: THREE.Vector3): boolean {
    const f = this.frames;
    if (!f || !Number.isFinite(f.pos[3 * p])) return false;
    to.set(f.pos[3 * p], f.pos[3 * p + 1], f.pos[3 * p + 2]);
    return true;
  }

  /** A ball round what is made so far. */
  madeBall(made: number, to = new THREE.Sphere()): THREE.Sphere {
    const f = this.frames, v = new THREE.Vector3(), box = new THREE.Box3(), n = f ? Math.min(made, f.model.n) : 0;
    to.makeEmpty();
    for (let i = 0; i < n; i++) if (f!.ok[i]) box.expandByPoint(v.set(f!.pos[3 * i], f!.pos[3 * i + 1], f!.pos[3 * i + 2]));
    if (box.isEmpty()) return to;
    box.getCenter(to.center);
    let r = 0;
    for (let i = 0; i < n; i++) if (f!.ok[i]) r = Math.max(r, v.set(f!.pos[3 * i], f!.pos[3 * i + 1], f!.pos[3 * i + 2]).distanceToSquared(to.center));
    to.radius = Math.sqrt(r);
    return to;
  }

  /** Colour per stitch, linear 0…255 per channel. */
  paint(rgb: Uint8Array) {
    this.rgb = rgb;
    for (const g of this.groups) { g.simple.paint(rgb); g.full?.paint(rgb); }
  }

  /** The middle of stitch i as drawn; false when it is not placed. */
  middle(i: number, to: THREE.Vector3): boolean {
    const f = this.frames;
    if (!f || !f.ok[i]) return false;
    const h = 0.45 * this.model.height[i], o = 3 * i;
    to.set(f.pos[o] - f.U[o] * h, f.pos[o + 1] - f.U[o + 1] * h, f.pos[o + 2] - f.U[o + 2] * h);
    return true;
  }

  /** Choose each group's detail for this camera. Returns true when more is still to be built. */
  update(camera: THREE.PerspectiveCamera, height: number): boolean {
    if (this.live || !this.frames) return false;
    const scale = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ball = new THREE.Sphere(), eye = new THREE.Vector3();
    const px = this.groups.map((g) => (view.intersectsSphere(ball.set(eye.copy(g.sphere.center).add(g.mesh.position), g.sphere.radius))
      ? (this.model.r * scale) / Math.max(camera.near, g.box.distanceToPoint(eye.copy(camera.position).sub(g.mesh.position))) : 0));
    const want = chooseDetail(px, this.groups.map((g) => g.simple.segments), (k) => this.groups[k].full?.segments ?? GUESS * this.groups[k].nodes.length * this.groups[k].simple.share, this.budget, this.grows);
    let spent = 0, more = false;
    this.groups.forEach((g, k) => {
      let l = want[k];
      if (l < 0 || !g.mesh.visible) return;
      if (l > 0 && !g.full) {
        if (spent > 24) { more = true; l = 0; } else { const t = performance.now(); this.detail(g); spent += performance.now() - t; }
      }
      if (l === g.level) return;
      g.level = l;
      g.mesh.geometry = (l === 0 ? g.simple : g.full!).geometry(l);
      g.mesh.material = l === 3 ? this.nearMat : l === 0 ? this.farMat : this.mat;
      g.fuzz.visible = l === 3;
      if (l === 3) g.fuzz.geometry = g.full!.geometry(2);
    });
    if (spent > 0) this.stats.buildMs += spent;
    // a growing piece is seen from close by only while it is small: detail no longer looked at is given back
    if (this.grows && !more) {
      let kept = this.groups.reduce((s, g) => s + (g.full?.bytes ?? 0), 0);
      for (const g of this.groups) if (kept > DETAIL_BYTES && g.full && g.level === 0) { kept -= g.full.bytes; g.full.dispose(); g.full = undefined; }
    }
    this.count();
    return more;
  }

  private detail(g: Group) {
    const s = new Strands(), pen = new StitchPen(this.frames!, s);
    for (const i of g.nodes) { if (this.grows) this.ringsAt(i, s); pen.draw(i, true); }
    if (!this.grows && g === this.groups[0]) drawRings(this.frames!, s);
    const t = finishStrands(s);
    g.full = new Points(this.bases, g.sphere);
    g.full.set(t, this.near ? this.near.shade(t, this.model.r) : null, false);
    g.full.paint(this.rgb);
    if (this.grows) g.full.upTo(this.made);
  }

  private count() {
    let tri = 0, bytes = 0, n = 0;
    for (const g of this.groups) { if (g.mesh.visible) tri += triangles(g.level, (g.level ? g.full! : g.simple).segments, this.grows); bytes += g.simple.bytes + (g.full?.bytes ?? 0); n += g.nodes.length; }
    this.stats = { ...this.stats, stitches: n, groups: this.groups.length, bytes, triangles: tri };
  }

  private clear() {
    for (const g of this.groups) { g.simple.dispose(); g.full?.dispose(); this.group.remove(g.mesh, g.fuzz); }
    this.groups = [];
  }

  dispose() { this.clear(); this.now?.points.dispose(); this.mat.dispose(); this.farMat.dispose(); this.nearMat.dispose(); this.depth.dispose(); this.fuzzMat.dispose(); }
}

/** Every other point of every strand, and its last. */
export function thinned(s: Strands): Strands {
  const out = new Strands();
  for (let k = 0; k < s.strands; k++) {
    const a = s.start[k], b = s.start[k + 1] - 1;
    for (let q = a; q < b; q += 2) out.put(s.pts[4 * q], s.pts[4 * q + 1], s.pts[4 * q + 2], s.pts[4 * q + 3]);
    out.put(s.pts[4 * b], s.pts[4 * b + 1], s.pts[4 * b + 2], s.pts[4 * b + 3]);
    out.end(s.node[k], s.stuff[k]);
  }
  return out;
}

/** Groups that never hold stitches of two parts. */
function groupParts(f: YarnFrames, partOf: ArrayLike<number>): number[][] {
  const by = new Map<number, number[]>();
  for (let i = 0; i < f.model.n; i++) if (f.ok[i]) { const l = by.get(partOf[i]); if (l) l.push(i); else by.set(partOf[i], [i]); }
  const most = Math.max(1, Math.floor(40 / by.size));
  return [...by.values()].flatMap((ids) => groupNodes(f, 420, most, ids));
}

function bounds(t: Tubes, box: THREE.Box3, sphere: THREE.Sphere, pad: number) {
  const v = new THREE.Vector3();
  box.makeEmpty();
  for (let q = 0; q < t.points; q++) box.expandByPoint(v.set(t.data[STRIDE * q], t.data[STRIDE * q + 1], t.data[STRIDE * q + 2]));
  if (box.isEmpty()) { sphere.set(v.set(0, 0, 0), 0); return; }
  box.getBoundingSphere(sphere);
  sphere.radius += pad;
}
