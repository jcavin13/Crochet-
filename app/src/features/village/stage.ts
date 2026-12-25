/**
 * The scene of the village: a snowy ground, the pieces standing on it, day and evening light. One drawing of every different piece (as yarn,
 * sim/yarnScene.ts, as fine as its size on the screen asks), however many of it there are. Nothing is drawn while nothing moves. In view
 * space y is up and the front faces the viewer; positions of pieces are in mm on the ground, x to the right and z to the front.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { marksOf } from '@/features/sim/Details';
import { fillingMesh } from '@/features/sim/Filling';
import { turned } from '@/features/sim/Forms';
import { placing } from '@/core/sim';
import { hexRgb } from '@/features/sim/topology';
import { YarnScene } from '@/features/sim/yarnScene';
import { nextSlow } from '@/features/sim/YarnPiece';
import type { Built } from './build';
import { bySide, seen, type Way } from './sides';

/** Pattern space (z up, front −y) to view space (y up, front +z), row by row. */
export const VIEW = [1, 0, 0, 0, 0, 1, 0, -1, 0];
const toView = (p: readonly number[], v = new THREE.Vector3()) => v.set(p[0], p[2], -p[1]);
export type Inks = Record<string, string>;

const LINEAR = Uint8Array.from({ length: 256 }, (_, v) => { const c = v / 255; return Math.round(255 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); });
const rgbOf = (hex: string) => (hexRgb(hex) ?? [0.7, 0.65, 0.6]).map((v) => LINEAR[Math.round(v * 255)]);

/** Triangles for everything together: fewer on a phone. */
export const BUDGET = { mouse: 2_600_000, touch: 900_000 } as const;

/** One piece as it is drawn, once for all of the same kind. */
class Model {
  readonly yarn: YarnScene;
  readonly extra = new THREE.Group();
  readonly glow: THREE.Mesh | null = null;
  readonly paper: THREE.MeshLambertMaterial[] = [];
  readonly box = new THREE.Box3();
  /** some of its stitches, to know how large it looks */
  readonly some: THREE.Vector3[] = [];
  /** which way every group of stitches faces; none: all of it is always drawn */
  ways: Way[] | null = null;
  constructor(readonly built: Built, inks: Inks, budget: number, thin: boolean) {
    const b = built, y = this.yarn = new YarnScene(b.network, budget, false, thin);
    // (what has card or stuffing behind every stitch)
    const what = b.plan.design.what, solid = what === 'house' || what === 'tree' || b.filling.length > 0;
    if (solid) y.grouping = (f) => { const s = bySide(f, b.network.graph, (name) => /^(Chimney|Awning|Wreath|Trunk)/.test(name), what === 'tree'); this.ways = s.ways; return s.groups; };
    y.place(b.positions, VIEW, true);
    this.paint(inks);
    this.box.copy(y.box);
    const X = b.positions, step = Math.max(1, Math.floor(b.stitches / 160)); for (let i = 0; i < b.stitches; i += step) if (Number.isFinite(X[3 * i])) this.some.push(toView([X[3 * i], X[3 * i + 1], X[3 * i + 2]]));
    // and the outermost one in every direction, or a tip would be cut off
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) for (const w of [-1, 0, 1]) { if (!u && !v && !w) continue; let at = -1, far = -Infinity; for (let i = 0; i < b.stitches; i++) { const q = u * X[3 * i] + v * X[3 * i + 1] + w * X[3 * i + 2]; if (q > far) { far = q; at = i; } } if (at >= 0) this.some.push(toView([X[3 * at], X[3 * at + 1], X[3 * at + 2]])); }
    /* the card */
    const byPaper = new Map<string, number[]>();
    for (const f of b.plan.card) { const l = byPaper.get(f.paper ?? 'wall') ?? []; const q = f.at.map((p) => toView(p)); for (let k = 1; k + 1 < q.length; k++) for (const v of [q[0], q[k], q[k + 1]]) l.push(v.x, v.y, v.z); byPaper.set(f.paper ?? 'wall', l); }
    for (const [paper, P] of byPaper) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
      const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.toneMapped = false; m.userData.paper = paper; this.paper.push(m);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; this.extra.add(mesh);
    }
    /* lace on a form: the form, in quiet card or as a jar */
    if (b.forms) {
      const { report, names } = b.forms, parts = report.parts.map((p) => ({ spec: p.fits, name: names[p.piece] ?? '' })); y.tip = Math.max(0, ...report.parts.map((p) => p.fits.tip ?? 0));
      if (y.tip) y.place(b.positions, VIEW, true);
      parts.forEach((p, k) => {
        if (p.spec.kind === 'flat') return;
        const m = turned(p.spec, placing(parts, k), VIEW, report.thread * 0.75), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setIndex(m.index); g.computeVertexNormals();
        const light = Object.values(inks).some((h) => { const [r, q, v] = hexRgb(h) ?? [0, 0, 0]; return 0.3 * r + 0.59 * q + 0.11 * v > 0.7; }), mat = new THREE.MeshLambertMaterial({ color: light ? 0x6f8a84 : 0xe4dccb, side: THREE.DoubleSide }); mat.toneMapped = false;
        const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; this.extra.add(mesh);
      });
    }
    /* windows with paper behind them, lit from inside */
    if (b.glows.length) {
      const P: number[] = [], C: number[] = []; let low = Infinity, high = -Infinity;
      for (const q of b.glows) for (const p of q) { low = Math.min(low, p[2]); high = Math.max(high, p[2]); }
      for (const q of b.glows) { const v = q.map((p) => toView(p)); for (const k of [0, 1, 2, 0, 2, 3]) { P.push(v[k].x, v[k].y, v[k].z); const t = (v[k].y - low) / Math.max(1, high - low); C.push(1, 0.78 - 0.16 * t, 0.36 - 0.18 * t); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.toneMapped = false;
      this.glow = new THREE.Mesh(g, m); this.extra.add(this.glow);
    }
    for (const k of b.plan.knots ?? []) { const mesh = new THREE.Mesh(new THREE.SphereGeometry(k.mm / 2, 14, 10), new THREE.MeshLambertMaterial({ color: k.hex })); toView(k.at, mesh.position); mesh.castShadow = true; this.extra.add(mesh); }
    /* stuffing, eyes and embroidery */
    const w = b.network.width.reduce((s: number, x: number) => s + x, 0) / b.network.width.length;
    for (const s of b.filling) {
      const m = fillingMesh(s, b.positions, VIEW, 0.25 * w), g = new THREE.BufferGeometry(), col = new Float32Array(3 * m.particle.length), c = new THREE.Color(); let last: readonly number[] = [0.6, 0.6, 0.6];
      m.particle.forEach((p, k) => { const h = p >= 0 ? inks[b.inks[p] ?? ''] : undefined; if (h) last = hexRgb(h) ?? last; c.setRGB(last[0], last[1], last[2], THREE.SRGBColorSpace); col[3 * k] = 0.6 * c.r; col[3 * k + 1] = 0.6 * c.g; col[3 * k + 2] = 0.6 * c.b; });
      g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(m.index);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.toneMapped = false; const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.receiveShadow = true; this.extra.add(mesh);
    }
    for (const k of marksOf(b.details, VIEW, w, new Map(Object.entries(inks)))) {
      const mesh = new THREE.Mesh(k.geo, new THREE.MeshStandardMaterial({ color: k.color, roughness: k.shine ? 0.18 : 0.95 })); mesh.position.copy(k.at); mesh.quaternion.copy(k.turn); mesh.scale.set(...k.scale); mesh.castShadow = true; this.extra.add(mesh);
    }
  }
  private paint(inks: Inks) {
    const n = this.built.inks.length, rgb = new Uint8Array(3 * n), of = new Map(Object.entries(inks).map(([k, h]) => [k, rgbOf(h)]));
    this.built.inks.forEach((k, i) => { const c = (k && of.get(k)) || [180, 170, 150]; rgb[3 * i] = c[0]; rgb[3 * i + 1] = c[1]; rgb[3 * i + 2] = c[2]; });
    this.yarn.paint(rgb);
    this.inks = inks;
  }
  private inks: Inks = {};
  /** Day or evening: the card, and what shines. */
  light(evening: number) {
    for (const m of this.paper) { const c = new THREE.Color(this.inks[m.userData.paper === 'roof' ? 'C' : 'A'] ?? '#cbb894'); if (m.userData.paper === 'light') { m.color.set(evening > 0.5 ? 0x000000 : 0xf3d489); m.emissive.set(evening > 0.5 ? 0xffc65e : 0x000000); } else m.color.copy(c).multiplyScalar(0.72); }
    if (this.glow) { const m = this.glow.material as THREE.MeshBasicMaterial; if (evening > 0.5) m.color.set(0xffffff); else m.color.setRGB(0.05, 0.075, 0.2); }
  }
  dispose() { this.yarn.dispose(); this.extra.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
}

export interface Standing { id: string; model: string; x: number; z: number; /** degrees, against the clock from above */ turn: number; /** how high the ground is under it */ up?: number }

/** A copy of a model at a place: meshes of its own that share the model's shapes. */
class Copy {
  readonly group = new THREE.Group();
  private meshes: THREE.Mesh[] = [];
  readonly pool: THREE.Mesh | null = null;
  constructor(readonly model: Model, spot: THREE.Material) {
    for (const o of model.extra.children) { const m = o as THREE.Mesh, c = new THREE.Mesh(m.geometry, m.material); c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; this.group.add(c); }
    if (model.glow || model.built.plan.design.what === 'lamp') {
      const s = model.built.plan.size, m = new THREE.Mesh(new THREE.PlaneGeometry(s[0] + 170, s[1] + 170), spot); m.rotation.x = -Math.PI / 2; m.position.y = 1.2; m.renderOrder = 2; this.pool = m; this.group.add(m);
    }
    this.sync();
  }
  back(): THREE.Matrix4 { this.group.updateMatrixWorld(); return this.group.matrixWorld.clone().invert(); }
  /** The yarn as it is drawn now, in the same detail as the model's; `eye`: what cannot be seen from there is left out. */
  sync(eye?: THREE.Vector3) {
    const from = this.model.yarn.group.children as THREE.Mesh[], ways = eye ? this.model.ways : null;
    while (this.meshes.length > from.length) this.group.remove(this.meshes.pop()!);
    from.forEach((m, k) => {
      let c = this.meshes[k];
      if (!c) { c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = m.castShadow; c.customDepthMaterial = m.customDepthMaterial; this.meshes.push(c); this.group.add(c); }
      c.geometry = m.geometry; c.material = m.material; c.visible = m.visible && (!ways || !ways[k >> 1] || seen(ways[k >> 1], eye!.x, eye!.y, eye!.z));
    });
  }
}

export interface StageOptions { touch: boolean; still: boolean; onTap?: (id: string | null) => void; onMove?: (id: string, x: number, z: number, done: boolean) => void }

const SKY = { day: ['#bcd3e6', '#eef3f7'], evening: ['#080e22', '#2c3761'] } as const;

export class Stage {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 10, 9000);
  readonly controls: OrbitControls;
  private models = new Map<string, Model>();
  private copies = new Map<string, { copy: Copy; at: Standing }>();
  private hemi = new THREE.HemisphereLight(); private sun = new THREE.DirectionalLight(); private fill = new THREE.DirectionalLight();
  private sky: THREE.Mesh; private floor: THREE.Mesh; private ring: THREE.Mesh; private spot: THREE.MeshBasicMaterial;
  private asked = 0; private evening = false; private gone = false;
  frames = 0;
  constructor(readonly canvas: HTMLCanvasElement, private o: StageOptions) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill);
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(o.touch ? 2048 : 4096);
    const air = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }); air.toneMapped = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 24, 48), air); this.sky.renderOrder = -1; this.scene.add(this.sky);
    const f = new THREE.MeshLambertMaterial({ color: 0xffffff }); f.toneMapped = false;
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(4900, 64), f); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,140,30,0.75)'); r.addColorStop(0.4, 'rgba(255,125,25,0.34)'); r.addColorStop(1, 'rgba(255,130,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    this.spot = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 72), new THREE.MeshBasicMaterial({ color: 0x2f7fd6, transparent: true, opacity: 0.9, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 3; this.scene.add(this.ring);
    this.camera.position.set(0, 120, 420); this.controls = new OrbitControls(this.camera, canvas); this.controls.enableDamping = !o.still; this.controls.maxPolarAngle = 1.5; this.controls.minDistance = 90; this.controls.maxDistance = 2600; this.controls.zoomToCursor = true;
    this.controls.addEventListener('change', () => this.draw()); this.controls.addEventListener('start', () => { this.again = null; });
    this.time(false); this.hands();
  }

  /** Something has changed: one picture, soon. */
  draw() { if (!this.asked && !this.gone) this.asked = requestAnimationFrame(() => { this.asked = 0; this.now(); }); }
  private now() {
    if (this.gone) return;
    this.pace();
    const moving = this.controls.update(); this.camera.updateMatrixWorld();
    this.haze();
    // (the shadow is thrown by all of it, seen or not: that picture is made first, and once more without what is hidden)
    const shade = this.gl.shadowMap.needsUpdate, more = this.details(shade) || shade; this.gl.render(this.scene, this.camera); this.frames++;
    this.canvas.dataset.stats = JSON.stringify({ frames: this.frames, triangles: this.gl.info.render.triangles, calls: this.gl.info.render.calls, pieces: this.copies.size, models: this.models.size });
    if (moving || more) this.draw();
  }
  /** On a slow device the picture is coarser while it moves, and sharp again at rest. */
  private pace() {
    const t = performance.now(), gap = t - this.last; this.last = t;
    if (gap < 1500) this.slow = nextSlow(this.slow, gap);
    const coarse = this.slow >= 3; if (coarse !== this.coarse) { this.coarse = coarse; this.sharp(); }
    clearTimeout(this.rest); if (coarse) this.rest = setTimeout(() => { this.slow = 0; this.last = 0; this.draw(); }, Math.max(350, Math.min(1500, 2.5 * gap)));
  }
  private last = 0; private slow = 0; private coarse = false; private rest: ReturnType<typeof setTimeout> | undefined; private ratio = 1; private wide = [1, 1];
  private sharp() { this.gl.setPixelRatio(this.coarse ? (this.ratio > 1 ? 1 : 0.6) : this.ratio); this.gl.setSize(this.wide[0], this.wide[1], false); }
  /** Every model as fine as its nearest copy asks. */
  private details(whole = false): boolean {
    let more = false; const h = this.canvas.height, eye = this.camera.position, eyes = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, this.camera.near, this.camera.far); eyes.projectionMatrix.copy(this.camera.projectionMatrix);
    for (const m of this.models.values()) {
      let best: Copy | null = null, d = Infinity;
      for (const { copy } of this.copies.values()) if (copy.model === m) { const k = copy.group.position.distanceTo(eye); if (k < d) { d = k; best = copy; } }
      if (!best) continue;
      best.group.updateMatrixWorld();
      const back = best.group.matrixWorld.clone().invert(); eyes.position.copy(eye).applyMatrix4(back); eyes.matrixWorldInverse.multiplyMatrices(this.camera.matrixWorldInverse, best.group.matrixWorld);
      if (m.yarn.update(eyes, h)) more = true;
      for (const { copy } of this.copies.values()) if (copy.model === m) { if (whole) copy.sync(); else copy.sync(eye.clone().applyMatrix4(copy.back())); }
    }
    return more;
  }
  private share() { const n = Math.max(1, this.copies.size), all = this.o.touch ? BUDGET.touch : BUDGET.mouse; for (const m of this.models.values()) m.yarn.budget = Math.max(20_000, all / n); }

  size(w: number, h: number, ratio = Math.min(this.o.touch ? 2 : 2, window.devicePixelRatio || 1)) { if (w < 2 || h < 2) return; this.ratio = ratio; this.wide = [w, h]; this.sharp(); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.again?.(); this.draw(); }

  has(model: string) { return this.models.has(model); }
  add(model: string, built: Built, inks: Inks) { if (this.models.has(model)) return; const m = new Model(built, inks, 200_000, this.o.touch); m.light(this.evening ? 1 : 0); this.models.set(model, m); }

  /** Everything that stands on the ground; what is not named goes. Pieces whose drawing is not there yet are left out. */
  stand(all: readonly Standing[]) {
    const keep = new Set(all.map((s) => s.id));
    for (const [id, c] of this.copies) if (!keep.has(id)) { this.scene.remove(c.copy.group); this.copies.delete(id); }
    for (const s of all) {
      const m = this.models.get(s.model); let c = this.copies.get(s.id);
      if (c && c.copy.model !== m) { if (!m) continue; this.scene.remove(c.copy.group); this.copies.delete(s.id); c = undefined; }
      if (!m) continue;
      if (!c) { c = { copy: new Copy(m, this.spot), at: s }; this.copies.set(s.id, c); this.scene.add(c.copy.group); if (c.copy.pool) c.copy.pool.visible = this.evening; }
      c.at = s; this.put(c.copy.group, s);
    }
    for (const [k, m] of this.models) if (![...this.copies.values()].some((c) => c.copy.model === m)) { m.dispose(); this.models.delete(k); }
    this.share(); this.shadows(); this.draw();
  }
  private put(g: THREE.Group, s: Standing) { g.position.set(s.x, s.up ?? 0, s.z); g.rotation.y = (s.turn * Math.PI) / 180; }
  private shadows() {
    const box = this.bounds(), c = box.getCenter(new THREE.Vector3()), r = Math.max(60, 0.55 * box.getSize(new THREE.Vector3()).length());
    this.sun.position.copy(c).add(new THREE.Vector3(-0.55, 0.8, 0.62).normalize().multiplyScalar(3 * r)); this.sun.target.position.copy(c); this.sun.target.updateMatrixWorld();
    const cam = this.sun.shadow.camera; cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = r; cam.far = 5 * r; cam.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.6; this.sun.shadow.bias = -0.0005; this.sun.shadow.radius = 2;
    this.reach = r; this.gl.shadowMap.needsUpdate = true;
  }
  bounds(): THREE.Box3 {
    const box = new THREE.Box3();
    for (const { copy } of this.copies.values()) { copy.group.updateMatrixWorld(); box.union(copy.model.box.clone().applyMatrix4(copy.group.matrixWorld)); }
    if (box.isEmpty()) box.set(new THREE.Vector3(-60, 0, -60), new THREE.Vector3(60, 60, 60));
    return box;
  }
  /** Looks at everything, or at one piece, from as near as it all fits in. */
  look(id?: string, turn = 24, up?: number, near = 1) { this.again = () => this.fit(id, turn, up ?? (this.camera.aspect < 1.15 ? 27 : 20), near); this.again(); }
  /** The last look, taken again when the picture changes its shape, until somebody turns it by hand. */
  private again: (() => void) | null = null;
  private fit(id: string | undefined, turn: number, up: number, near: number) {
    const some: THREE.Vector3[] = [...this.copies].flatMap(([k, { copy }]) => { if (id && this.copies.has(id) && k !== id) return []; copy.group.updateMatrixWorld(); return copy.model.some.map((p) => p.clone().applyMatrix4(copy.group.matrixWorld)); });
    if (!some.length) { const q = this.bounds(); some.push(q.min, q.max); }
    const all = new THREE.Box3().setFromPoints(some), c = all.getCenter(new THREE.Vector3()), t = Math.tan((this.camera.fov * Math.PI) / 360), a = (turn * Math.PI) / 180, e = (up * Math.PI) / 180;
    const back = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), high = back.clone().cross(right), pts = some.map((p) => p.clone().sub(c));
    // the distance at which the outermost corner touches the edge of the picture; the middle is moved until both sides do
    let d = 1, mx = 0, my = 0;
    for (let k = 0; k < 6; k++) {
      d = Math.max(...pts.map((p) => p.dot(back) + Math.max(Math.abs(p.dot(right) - mx) / t / this.camera.aspect, Math.abs(p.dot(high) - my) / t)));
      const xs = pts.map((p) => (p.dot(right) - mx) / (d - p.dot(back))), ys = pts.map((p) => (p.dot(high) - my) / (d - p.dot(back))); mx += 0.5 * d * (Math.max(...xs) + Math.min(...xs)); my += 0.5 * d * (Math.max(...ys) + Math.min(...ys));
    }
    d *= 1.07 * near; c.addScaledVector(right, mx).addScaledVector(high, my);
    this.controls.target.copy(c); this.camera.position.copy(c).addScaledVector(back, d); this.camera.near = Math.max(4, d / 60); this.camera.far = 9000; this.camera.updateProjectionMatrix(); this.controls.update(); this.draw();
  }

  /** Day or evening. */
  time(evening: boolean) {
    this.evening = evening;
    const s = SKY[evening ? 'evening' : 'day'], low = new THREE.Color(s[1]), top = new THREE.Color(s[0]), g = this.sky.geometry, P = g.getAttribute('position'), col = new Float32Array(3 * P.count), c = new THREE.Color();
    for (let k = 0; k < P.count; k++) { c.lerpColors(low, top, Math.min(1, Math.max(0, (P.getY(k) / 5000) * 2.6))); col.set([c.r, c.g, c.b], 3 * k); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.scene.fog = new THREE.Fog(new THREE.Color(s[1]), 900, 2600); this.haze();
    const [sky, ground, h, sun, k, fill] = evening ? [0xb9c4ee, 0x9a7350, 1.3, 0xb9c8ff, 0.85, 0.35] : [0xf4f8ff, 0xe6eaf0, 1.35, 0xfff6ea, 2.2, 0.8];
    this.hemi.color.set(sky); this.hemi.groundColor.set(ground); this.hemi.intensity = h; this.sun.color.set(sun); this.sun.intensity = k; this.fill.intensity = fill; this.fill.position.set(0.7, 0.4, 0.8);
    (this.floor.material as THREE.MeshLambertMaterial).color.set(evening ? 0x4c5a86 : 0xdfe8f2);
    for (const m of this.models.values()) m.light(evening ? 1 : 0);
    for (const x of this.copies.values()) if (x.copy.pool) x.copy.pool.visible = evening;
    this.draw();
  }

  /** The snow fades into the sky a little way behind the village, wherever one looks from. */
  private haze() { const f = this.scene.fog as THREE.Fog | null, d = this.camera.position.distanceTo(this.controls?.target ?? new THREE.Vector3()); if (f && d > 1) { const r = this.reach; f.near = d + 0.9 * r; f.far = d + 3.4 * r; } }
  private reach = 300;

  /** Marks the piece that is chosen. */
  mark(id: string | null) {
    const c = id ? this.copies.get(id) : undefined; this.ring.visible = !!c;
    if (c) { const q = c.copy.model.box, r = Math.max(Math.hypot(q.max.x, q.max.z), Math.hypot(q.min.x, q.min.z)) + 4; this.ring.scale.setScalar(r); this.ring.position.set(c.at.x, (c.at.up ?? 0) + 2.2, c.at.z); }
    this.marked = c ? id : null; this.draw();
  }
  private marked: string | null = null;

  /* ---------------------------------------------------------------- hands */
  private ray = new THREE.Raycaster();
  private aim(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera); }
  /** The piece under the finger: the nearest whose box the ray meets; the ground's own mat is none. */
  private under(): string | null {
    let best: string | null = null, d = Infinity; const p = new THREE.Vector3();
    for (const [id, { copy }] of this.copies) {
      if (copy.model.built.plan.design.what === 'ground') continue;
      const back = copy.group.matrixWorld.clone().invert(), ray = this.ray.ray.clone().applyMatrix4(back);
      if (ray.intersectBox(copy.model.box, p)) { const k = p.distanceTo(ray.origin); if (k < d) { d = k; best = id; } }
    }
    return best;
  }
  private hands() {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    let held: { id: string; dx: number; dz: number; x: number; y: number; moved: boolean; pointer: number } | null = null, down: { x: number; y: number; id: string | null } | null = null;
    const cv = this.canvas, off = (e: PointerEvent) => {
      if (held && held.pointer === e.pointerId) { const c = this.copies.get(held.id); if (held.moved && c) { this.shadows(); this.o.onMove?.(held.id, c.at.x, c.at.z, true); } held = null; this.controls.enabled = true; }
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) this.o.onTap?.(down.id);
      down = null;
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) { held = null; down = null; this.controls.enabled = true; return; }
      this.aim(e); const id = this.under(); down = { x: e.clientX, y: e.clientY, id };
      // the piece that is chosen goes with the finger, everything else turns the view
      if (id && id === this.marked && this.o.onMove) { const c = this.copies.get(id)!; if (this.ray.ray.intersectPlane(plane, hit)) { held = { id, dx: c.at.x - hit.x, dz: c.at.z - hit.z, x: e.clientX, y: e.clientY, moved: false, pointer: e.pointerId }; this.controls.enabled = false; cv.setPointerCapture(e.pointerId); } }
    }, { capture: true });
    cv.addEventListener('pointermove', (e) => {
      if (!held || held.pointer !== e.pointerId) return;
      if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 7) return;
      held.moved = true; this.aim(e);
      const c = this.copies.get(held.id); if (!c || !this.ray.ray.intersectPlane(plane, hit)) return;
      c.at = { ...c.at, x: Math.max(-900, Math.min(900, hit.x + held.dx)), z: Math.max(-900, Math.min(900, hit.z + held.dz)) }; this.put(c.copy.group, c.at); this.ring.position.set(c.at.x, this.ring.position.y, c.at.z); this.o.onMove?.(held.id, c.at.x, c.at.z, false); this.draw();
    });
    cv.addEventListener('pointerup', off); cv.addEventListener('pointercancel', off);
  }

  /** The picture as it is now, `scale` times as large. */
  picture(over?: (g: CanvasRenderingContext2D, w: number, h: number) => void, scale = 2): HTMLCanvasElement {
    const was = this.ratio, v = this.gl.getSize(new THREE.Vector2()), mark = this.ring.visible; this.ring.visible = false;
    this.gl.setPixelRatio(Math.min(scale * was, 3000 / Math.max(v.x, v.y))); this.gl.setSize(v.x, v.y, false); this.details(this.gl.shadowMap.needsUpdate); this.gl.render(this.scene, this.camera);
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; const g = c.getContext('2d')!; g.drawImage(this.canvas, 0, 0); over?.(g, c.width, c.height);
    this.ring.visible = mark; this.coarse = false; this.slow = 0; this.sharp(); this.draw(); return c;
  }

  dispose() { this.gone = true; clearTimeout(this.rest); cancelAnimationFrame(this.asked); this.controls.dispose(); this.sky.geometry.dispose(); this.floor.geometry.dispose(); for (const m of this.models.values()) m.dispose(); this.models.clear(); this.copies.clear(); this.spot.map?.dispose(); this.spot.dispose(); this.gl.dispose(); }
}
