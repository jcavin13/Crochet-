// The time-lapse, step 3: one picture of the film for any moment, on a WebGL canvas. The piece keeps its finished shape, solved before;
// the yarn's path through every stitch is built once, and a moment only says how much of it is drawn. The same moment always gives the
// same picture, so that a film can be made frame by frame, however slow the device is.
import * as THREE from 'three';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { colorOf } from '@/core/graph';
import { analyzeFlatness } from '@/core/flatness';
import { formOptions } from '@/features/sim/onForm';
import { hatView } from '@/features/sim/hat';
import { pieceKind, turnedByRows } from '@/features/sim/explain';
import { buildTopology, hexRgb, rotationToY, tierOffset, uprightRows, type Palette, type RGB } from '@/features/sim/topology';
import { plainYarn, yarnColors } from '@/features/sim/yarnColors';
import { marksOf } from '@/features/sim/Details';
import { YarnScene, type LooseYarn } from '@/features/sim/yarnScene';
import type { Shape } from '@/features/counter/along/shape';
import { apart } from './apart';
import { paceOf, type Pace } from './pace';
import { hookMesh } from './hook';
import { GROUND } from './poster';

const FOV = 30, TAU = 2 * Math.PI, RAD = Math.PI / 180;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 0…1, slow at both ends */
const smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export interface Look { /** turned by hand, radians, on top of the slow turn of the film */ az: number; el: number }
export interface Moment { /** seconds from the beginning */ t: number; /** the yarn is being pulled out: no hook, and the freed yarn is wavy */ undo?: boolean; look?: Look; /** draw every detail before returning (a film), or as much as fits into a frame */ whole?: boolean }

/** Where the camera looks and from where, at evenly spaced moments. */
interface Track { step: number; /** x, y, z of the spot, log of the distance, round, up; whether the hook comes from below (0) or from above (1); half the depth of what is made */ at: Float64Array[] }

export class GrowStage {
  readonly pace: Pace;
  readonly yarn: YarnScene;
  /** the making in parts that are put together at the end */
  readonly parts: { first: number; last: number; name: string; like?: number }[] | null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 5000);
  private body = new THREE.Group();
  private shifts: [number, number, number][] = [];
  private partOf: Int16Array | null = null;
  private solid: boolean;
  private front: number; private high?: number;
  private w: number;
  private pos: Float32Array;
  private hook: THREE.Group;
  private strand?: LooseYarn;
  private skein: { group: THREE.Group; yarn: LooseYarn; core: THREE.Mesh };
  private eyes: { mesh: THREE.Mesh; scale: THREE.Vector3; late: number }[] = [];
  private key = new THREE.DirectionalLight(0xfff6ea, 2.35);
  private fill = new THREE.DirectionalLight(0xffffff, 0.7);
  private sky = new THREE.HemisphereLight(0xffffff, 0xcfc4b6, 1.25);
  private rgb!: Uint8Array;
  private tracks = new Map<string, Track>();
  private lowest = 0; private middle = new THREE.Vector3();

  constructor(private gl: THREE.WebGLRenderer, shape: Shape, pattern: Pattern, params: ParamSet, budget: number) {
    const { network, axis, kind } = shape, g = network.graph, topology = buildTopology(network);
    this.w = topology.wbar;
    this.solid = kind !== 'flat';
    if (kind === 'ball' || kind === 'form') this.scene.fog = this.haze = new THREE.Fog(0xffffff);
    const hat = hatView(pattern, params);
    this.front = shape.seen ? shape.seen[1] * RAD : kind === 'hat' ? (hat?.turn ?? 0) * RAD : 0; this.high = shape.seen?.[0];
    let rotation = rotationToY(axis);
    const plain = pieceKind(g, analyzeFlatness(g, params, { rule: 'v0.4.4' }), params.id);
    // (not one whose best side is known)
    if (!shape.seen && turnedByRows(plain, kind === 'stuffed' || kind === 'hat') && !network.shawl) rotation = uprightRows(g.rounds, shape.positions, rotation) ?? rotation;
    const positions = kind === 'flat' && topology.nLayers > 1 ? tierOffset(shape.positions, topology, rotation) : shape.positions;
    const pieces = g.sewing ? (g.pieces ?? []).filter((p) => p.firstNode >= 0) : [];
    this.parts = pieces.length > 1 ? pieces.map((p, k) => { const like = p.def ? pieces.findIndex((q) => q.def === p.def) : -1; return { first: p.firstNode, last: p.lastNode, name: p.name, ...(like >= 0 && like < k ? { like } : {}) }; }) : null;
    if (this.parts) { this.partOf = new Int16Array(network.nNodes); this.parts.forEach((p, k) => this.partOf!.fill(k, p.first, p.last + 1)); }
    this.pace = paceOf(g, this.parts);
    this.yarn = new YarnScene(network, budget, true, false, this.partOf ?? undefined);
    this.yarn.tip = kind === 'form' ? (formOptions(pattern, params)?.forms.find((f) => f.kind === 'cone')?.tip ?? 0) / 2 : 0;
    this.yarn.place(positions, rotation, true);
    // where every stitch's top is, in the view's frame
    this.pos = new Float32Array(3 * network.nNodes).fill(NaN);
    const v = new THREE.Vector3(), box = new THREE.Box3();
    for (let i = 0; i < network.nNodes; i++) if (this.yarn.spot(i, v)) { this.pos.set([v.x, v.y, v.z], 3 * i); box.expandByPoint(v); }
    if (!box.isEmpty()) { box.getCenter(this.middle); this.lowest = box.min.y; }
    if (this.parts) {
      const balls = this.parts.map((p) => { const b = this.ballOf(p.first, p.last); return { x: b.center.x, y: b.center.y, z: b.center.z, r: b.radius + 0.6 * this.w }; });
      this.shifts = apart(balls, 1.5 * this.w);
    }
    this.body.add(this.yarn.group);
    this.hook = hookMesh(this.yarn.model.r);
    this.scene.add(this.body, this.hook, this.sky, this.key, this.key.target, this.fill, this.fill.target);
    this.skein = this.wind();
    for (const m of marksOf(shape.details ?? [], rotation, this.w, new Map((pattern.meta.palette ?? []).flatMap((e) => (e.hex ? [[e.key, e.hex] as const] : []))))) {
      const mesh = new THREE.Mesh(m.geo, new THREE.MeshStandardMaterial({ color: m.color, roughness: m.shine ? 0.18 : 0.95, metalness: 0 }));
      mesh.position.copy(m.at); mesh.quaternion.copy(m.turn);
      // (a thread is drawn where it lies: it cannot grow out of its own middle)
      this.eyes.push({ mesh, scale: new THREE.Vector3(...m.scale), late: m.key.startsWith('eye') ? 0 : 0.35 });
      this.body.add(mesh);
    }
  }

  /** The yarn's colours, as the page has them now. */
  paint(pattern: Pattern, palette: Palette) {
    const g = pattern.graph, plain = plainYarn(palette), hex = new Map((pattern.meta.palette ?? []).map((e) => [e.key, hexRgb(e.hex) ?? plain] as const));
    this.rgb = yarnColors(g.nodes.length, { by: 'yarn', palette, yarn: g.nodes.map((n) => { const k = colorOf(g, n.id); return (k && hex.get(k)) || plain; }) as RGB[] } as never);
    this.yarn.paint(this.rgb);
    this.sky.groundColor.set(palette.dark ? 0x8a8078 : 0xcfc4b6); this.sky.intensity = palette.dark ? 1.15 : 1.25;
    this.haze?.color.setRGB(...GROUND[palette.dark ? 1 : 0][0], THREE.SRGBColorSpace);
    this.dyed = -1;
  }
  private dyed = -1;
  private haze: THREE.Fog | null = null;

  private ballOf(first: number, last: number): THREE.Sphere {
    const box = new THREE.Box3(), v = new THREE.Vector3(), out = new THREE.Sphere();
    for (let i = first; i <= last; i++) if (Number.isFinite(this.pos[3 * i])) box.expandByPoint(v.fromArray(this.pos, 3 * i));
    if (box.isEmpty()) return out;
    box.getCenter(out.center);
    for (let i = first; i <= last; i++) if (Number.isFinite(this.pos[3 * i])) out.radius = Math.max(out.radius, v.fromArray(this.pos, 3 * i).distanceTo(out.center));
    return out;
  }

  /** How far part k is from its place at time t: 1 as far as it goes, 0 sewn on. */
  private away(k: number, t: number): number {
    const p = this.pace, n = this.shifts.length;
    const x = (t - p.grow - 0.35 - (0.5 * k) / Math.max(1, n)) / (p.join - 1.05);
    if (x <= 0) return 1;
    if (x >= 1) return 0;
    // a little too far, and back
    const e = 1 - x; return e * e * (3.2 * e - 2.2);
  }

  /** A stitch's top at time t. */
  private spot(i: number, t: number, to: THREE.Vector3): boolean {
    const n = this.pos.length / 3, k = clamp(i, 0, n - 1);
    if (!Number.isFinite(this.pos[3 * k])) return false;
    to.fromArray(this.pos, 3 * k);
    if (this.partOf) { const p = this.partOf[k], a = this.away(p, t), s = this.shifts[p]; to.x += a * s[0]; to.y += a * s[1]; to.z += a * s[2]; }
    return true;
  }

  /** Where the yarn is at work at time t, evened over a moment so that a fast round does not flicker. */
  private work(t: number, to: THREE.Vector3): boolean {
    const v = new THREE.Vector3(), a = new THREE.Vector3(), t1 = Math.min(t, this.pace.grow);
    let k = 0;
    to.set(0, 0, 0);
    const middle = Math.max(0, Math.floor(this.pace.made(t1) - 1e-4));
    for (let j = -2; j <= 2; j++) {
      const m = clamp(this.pace.made(clamp(t1 + 0.018 * j, 0, this.pace.grow)) - 1e-4, 0, Infinity), i = Math.floor(m);
      if (this.partOf && this.partOf[Math.min(i, this.partOf.length - 1)] !== this.partOf[Math.min(middle, this.partOf.length - 1)]) continue;
      if (!this.spot(i, t, v)) continue;
      if (i > 0 && (!this.partOf || this.partOf[i] === this.partOf[i - 1]) && this.spot(i - 1, t, a) && a.distanceTo(v) < 6 * this.w) v.lerpVectors(a, v, smooth(m - i));
      to.add(v); k++;
    }
    if (k) to.divideScalar(k);
    return k > 0;
  }

  // ---- the camera

  private track(aspect: number): Track {
    const id = aspect.toFixed(2), had = this.tracks.get(id);
    if (had) return had;
    const { pace: p, solid } = this, n = this.pos.length / 3, step = 0.1, K = Math.ceil(p.total / step) + 1;
    const rows = Array.from({ length: 8 }, () => new Float64Array(K));
    const every = Math.max(1, Math.floor(n / 5000));
    const tanV = Math.tan((FOV * RAD) / 2), tanH = tanV * aspect;
    // ---- from which side
    const last = p.grow + p.join, endUp = this.high ?? (this.parts ? 9 : solid ? 17 : 66);
    const out = new THREE.Vector3(), near: number[] = [];
    for (let j = 0; j < K; j++) {
      const t = j * step, x = clamp(t / p.grow);
      let up = endUp * RAD, az = this.front;
      if (this.parts) {
        // from the front while the parts lie beside each other; then once round
        az += 0.16 * Math.sin((TAU * t) / 9) * (1 - smooth((t - p.grow + 1) / 1.2)) + TAU * smooth((t - last) / (p.rest - 0.6));
        up += 6 * RAD * (1 - smooth((t - p.grow) / 1.5));
      } else if (solid) {
        const m = Math.floor(p.made(t));
        near.length = 0;
        for (let i = Math.max(0, m - 60); i <= Math.min(n - 1, Math.max(12, m)); i++) near.push(i);
        const s = this.yarn.stand(near);
        const lean = s ? (out.copy(s.out).lengthSq() > 1e-6 ? Math.asin(clamp(out.normalize().y, -1, 1)) : up) : up;
        up = mix(clamp(lean, -48 * RAD, 58 * RAD), up, smooth((x - 0.3) / 0.6));
        az -= 0.85 * TAU * (1 - smooth(0.12 + (0.88 * t) / (p.total - 0.8)));
      } else {
        up = mix(52, endUp, smooth(x)) * RAD;
        az += 0.42 * Math.sin((TAU * 1.25 * t) / last) * (1 - smooth((t - last + 2) / 2.4)) - 0.1 * (1 - smooth(t / 2));
      }
      rows[4][j] = az; rows[5][j] = up;
    }
    even(rows[4], 5); even(rows[5], 9);
    // ---- how near: everything made is in the picture, with room for the ball of yarn below
    const c = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3();
    let widest = 0;
    for (let j = 0; j < K; j++) {
      const t = j * step, made = Math.max(3, Math.min(n, Math.ceil(p.made(Math.min(p.grow, t + 0.25)))));
      this.axes(rows[4][j], rows[5][j], s, u, b);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      const each = (f: (x: number, y: number, z: number) => void) => { for (let i = 0; i < made; i += made < 400 ? 1 : every) if (this.spot(i, t, v)) f(v.dot(s), v.dot(u), v.dot(b)); if (this.spot(made - 1, t, v)) f(v.dot(s), v.dot(u), v.dot(b)); };
      each((x, y, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      if (!(x1 >= x0)) { x0 = x1 = y0 = y1 = z0 = z1 = 0; }
      rows[7][j] = Math.max(2 * this.w, (z1 - z0) / 2);
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2;
      let d = (4.2 * this.w) / (Math.min(tanH, tanV));
      each((x, y, z) => { d = Math.max(d, z - mz + (Math.abs(x - mx) + this.w) / (0.93 * tanH), z - mz + (Math.abs(y - my) + this.w) / (0.81 * tanV)); });
      if (t <= p.grow) { widest = Math.max(widest, d); d = widest; }
      // the hook comes from the open side: from above where the edge being worked is on top, or it would go through the wall
      if (solid && t < p.grow) {
        const m = Math.ceil(p.made(t)), a = this.partOf ? this.parts![this.partOf[Math.min(n - 1, m)]].first : 0, from = Math.max(a, Math.min(m - 40, Math.floor(p.made(Math.max(0, t - 0.4))))), to = Math.min(n - 1, m);
        let all = 0, k = 0, now = 0, kn = 0, lo = Infinity, hi = -Infinity;
        const jump = Math.max(1, Math.floor((to - a) / 600));
        for (let i = a; i <= to; i += i >= from ? 1 : jump) { if (!this.spot(i, t, v)) continue; const y = v.dot(u); if (i >= from) { now += y; kn++; } all += y; k++; lo = Math.min(lo, y); hi = Math.max(hi, y); }
        rows[6][j] = kn && hi > lo + 2 * this.w ? clamp(((now / kn - all / k) / (hi - lo) - 0.05) / 0.2) : 0;
      } else rows[6][j] = j && t >= p.grow ? rows[6][j - 1] : 0;
      c.set(0, 0, 0).addScaledVector(s, mx).addScaledVector(u, my).addScaledVector(b, mz);
      c.addScaledVector(u, -0.04 * d * tanV);
      rows[0][j] = c.x; rows[1][j] = c.y; rows[2][j] = c.z; rows[3][j] = Math.log(d);
    }
    for (let r = 0; r < 4; r++) even(rows[r], 6);
    even(rows[6], 4); even(rows[7], 6);
    const out2 = { step, at: rows };
    this.tracks.set(id, out2);
    return out2;
  }

  /** To the right, up and towards the viewer, for a camera so far round and so high. */
  private axes(az: number, up: number, s: THREE.Vector3, u: THREE.Vector3, b: THREE.Vector3) {
    b.set(Math.cos(up) * Math.sin(az), Math.sin(up), Math.cos(up) * Math.cos(az));
    s.set(Math.cos(az), 0, -Math.sin(az));
    u.crossVectors(b, s);
  }

  // ---- a moment

  /** Draw time t. Returns whether more detail is still to come (without `whole`). */
  draw({ t: at, undo, look, whole }: Moment, width: number, height: number): boolean {
    const p = this.pace, t = clamp(at, 0, p.total), cam = this.camera, aspect = width / height;
    this.yarn.show(t >= p.grow ? Infinity : p.made(t));
    // the parts
    this.shifts.forEach((s, k) => { const a = this.away(k, t); this.yarn.shift(k, a * s[0], a * s[1], a * s[2]); });
    // ready: a filled piece gives a little, as if it had been put down
    const since = t - p.grow - p.join, soft = this.solid && since > 0 ? 0.035 * Math.exp(-3.2 * since) * Math.sin(11 * since) : 0;
    this.body.scale.set(1 + 0.5 * soft, 1 - soft, 1 + 0.5 * soft);
    this.body.position.set(-0.5 * soft * this.middle.x, soft * this.lowest, -0.5 * soft * this.middle.z);
    for (const e of this.eyes) { const x = clamp((since - 0.1 - e.late) / 0.3); e.mesh.visible = x > 0; e.mesh.scale.copy(e.scale).multiplyScalar(e.late ? 1 : x * (1 + 0.9 * (1 - x))); }
    // the camera
    const T = this.track(aspect), q = clamp(t / T.step, 0, T.at[0].length - 1), j = Math.min(T.at[0].length - 2, Math.floor(q)), f = q - j;
    const val = (r: number) => mix(T.at[r][j], T.at[r][j + 1], f);
    const s = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(val(0), val(1), val(2));
    this.axes(val(4) + (look?.az ?? 0), clamp(val(5) + (look?.el ?? 0), -1.45, 1.45), s, u, b);
    let d = Math.exp(val(3));
    const turned = Math.min(1, Math.abs(look?.az ?? 0) + Math.abs(look?.el ?? 0));
    if (turned > 0) d *= 1 + 0.12 * turned;
    cam.aspect = aspect; cam.near = Math.max(0.05, d / 60); cam.far = d * 12; cam.updateProjectionMatrix();
    // lace one can look through: its far side is paler, or front and back would be one tangle
    if (this.haze) { this.haze.near = d - 0.1 * val(7); this.haze.far = d + 1.75 * val(7); }
    cam.position.copy(c).addScaledVector(b, d);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, u, b));
    cam.updateMatrixWorld();
    const light = (l: THREE.DirectionalLight, x: number, y: number, z: number) => { l.position.copy(c).addScaledVector(s, 100 * x).addScaledVector(u, 100 * y).addScaledVector(b, 100 * z); l.target.position.copy(c); l.target.updateMatrixWorld(); };
    light(this.key, -0.55, 0.75, 0.62); light(this.fill, 0.7, -0.35, 0.7);
    this.tools(t, !!undo, { s, u, b, c, d, aspect, above: val(6) }, height);
    let more = this.yarn.update(cam, height);
    // (once more when the detail has changed: how much fits is known only when it is there)
    for (let k = 0, had = -1; whole && k < 60 && (more || had !== this.yarn.stats.triangles); k++) { had = this.yarn.stats.triangles; more = this.yarn.update(cam, height); }
    this.gl.render(this.scene, cam);
    return more;
  }

  /** The hook, the working yarn and its ball. */
  private tools(t: number, undo: boolean, { s, u, b, c, d, aspect, above }: { s: THREE.Vector3; u: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: number; aspect: number; above: number }, height: number) {
    const p = this.pace, r = this.yarn.model.r, tan = Math.tan((FOV * RAD) / 2), px = (2 * tan * d) / Math.max(1, height);
    const at = new THREE.Vector3(), here = this.work(t, at);
    // gone when the last stitch is made (when pulled out: there as soon as the first is loose)
    const gone = smooth((t - p.grow - 0.05) / 0.6), there = here && gone < 1;
    this.hook.visible = there && !undo;
    if (this.hook.visible) {
      const fast = (p.made(Math.min(p.grow, t + 0.05)) - p.made(Math.max(0, t - 0.05))) / 0.1, m = p.made(Math.min(t, p.grow)), dip = Math.cos(TAU * m) * smooth(1 - fast / 16);
      const way = new THREE.Vector3().addScaledVector(s, 0.6 + 0.1 * dip).addScaledVector(u, mix(-0.52, 0.72, above) - 0.1 * dip).addScaledVector(b, 0.62).normalize();
      this.hook.position.copy(at).addScaledVector(way, (0.35 * dip + 8 * gone) * this.w + gone * 0.5 * d).addScaledVector(b, 0.3 * this.w);
      const side = new THREE.Vector3().crossVectors(way, b).normalize();
      this.hook.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, way, new THREE.Vector3().crossVectors(side, way)));
      this.hook.scale.set(1, 1, 1).multiplyScalar(Math.max(1, (2.6 * px) / (1.6 * r)));
      this.hook.scale.y = Math.max(1, 0.75 * this.hook.scale.x);
    }
    // the ball stands at the lower left edge of the picture and gets smaller
    const n = this.pos.length / 3, left = 1 - p.made(Math.min(t, p.grow)) / n, R = (0.05 + 0.075 * Math.cbrt(left)) * tan * d * Math.min(1, aspect * 1.2) * (1 - gone);
    const home = c.clone().addScaledVector(s, -0.8 * tan * d * aspect).addScaledVector(u, -0.76 * tan * d);
    const S = this.skein;
    S.group.visible = R > 1e-3 && here;
    if (S.group.visible) {
      S.group.position.copy(home); S.group.scale.setScalar(R);
      const roll = 0.55 * TAU * Math.cbrt(p.made(Math.min(t, p.grow)));
      S.group.quaternion.setFromAxisAngle(b, -0.35 * roll).multiply(new THREE.Quaternion().setFromAxisAngle(s, roll));
    }
    // (where two yarns take turns many times a second, the ball does not: it would flicker)
    const quick = p.made(Math.min(p.grow, t + 0.2)) - p.made(Math.max(0, t - 0.2)) > 5, part = p.stretches.findLast((x) => x.from <= t), dyedAt = Math.min(p.grow, quick ? Math.max(Math.floor(t / 0.45) * 0.45, (part?.from ?? 0) + 0.02) : t);
    const k = Math.min(n - 1, Math.max(0, Math.ceil(p.made(dyedAt)) - 1)), rgb = this.rgb.subarray(3 * k, 3 * k + 3), dye = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
    if (dye !== this.dyed) { this.dyed = dye; S.yarn.points.paint(Uint8Array.from(rgb)); (S.core.material as THREE.MeshLambertMaterial).color.setRGB((0.45 * rgb[0]) / 255, (0.45 * rgb[1]) / 255, (0.45 * rgb[2]) / 255); }
    if (there) {
      const N = undo ? 120 : 40, P = new Float32Array(4 * (N + 1)), rad = Math.max(r, 1.5 * px), from = home.clone().addScaledVector(u, 0.6 * R).addScaledVector(b, 0.5 * R), to = at.clone(), L = from.distanceTo(to);
      const sway = Math.sin(1.7 * t) * 0.05 * L;
      const p1 = from.clone().addScaledVector(s, 0.1 * L + sway).addScaledVector(u, 0.34 * L).addScaledVector(b, 0.12 * L), p2 = to.clone().addScaledVector(s, -0.12 * L).addScaledVector(u, mix(-0.26, 0.3, above) * L + sway).addScaledVector(b, 0.22 * L);
      const v = new THREE.Vector3(), wide = undo ? Math.max(0.34 * this.w, 5 * px) : 0, long = Math.max(1.5 * this.w, 17 * px), run = Math.min(N / 5, (1.15 * L) / long);
      for (let q = 0; q <= N; q++) {
        // (the end is drawn back to the ball when the work is done)
        const x = (q / N) * (1 - gone), y = 1 - x;
        v.set(0, 0, 0).addScaledVector(from, y * y * y).addScaledVector(p1, 3 * y * y * x).addScaledVector(p2, 3 * y * x * x).addScaledVector(to, x * x * x);
        // yarn that has been worked keeps the waves of its stitches
        if (undo) { const a = TAU * run * x + 9 * p.made(Math.min(t, p.grow)), g = wide * Math.min(1, 6 * x, 6 * y); v.addScaledVector(u, g * Math.cos(a)).addScaledVector(b, 0.8 * g * Math.sin(a)).addScaledVector(s, -0.5 * g * Math.cos(a)); }
        P.set([v.x, v.y, v.z, rad], 4 * q);
      }
      this.strand = this.yarn.loose([P], rgb, 2, true, this.strand);
      if (!this.strand.mesh.parent) this.scene.add(this.strand.mesh);
    }
    if (this.strand) this.strand.mesh.visible = there;
  }

  /** The ball of yarn: wound in bands that cross each other, 1 in radius. */
  private wind() {
    const strands: Float32Array[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), v = new THREE.Vector3();
    const ways = [[0.2, 1, 0.1], [1, 0.25, 0.3], [-0.5, 0.4, 1], [0.8, -0.7, 0.5], [-0.9, -0.5, 0.35], [0.1, 0.6, -0.9]];
    ways.forEach((w, k) => {
      A.fromArray(w).normalize(); B.set(-A.y, A.x, 0.2).cross(A).normalize(); C.crossVectors(A, B);
      for (let j = -3; j <= 3; j++) {
        const a = 0.155 * j, h = 0.93 + 0.045 * (k % 3) - 0.012 * Math.abs(j), P = new Float32Array(4 * 33);
        for (let q = 0; q <= 32; q++) { const x = (TAU * q) / 32; v.set(0, 0, 0).addScaledVector(A, Math.sin(a) * h).addScaledVector(B, Math.cos(a) * h * Math.cos(x)).addScaledVector(C, Math.cos(a) * h * Math.sin(x)); P.set([v.x, v.y, v.z, 0.078], 4 * q); }
        strands.push(P);
      }
    });
    const yarn = this.yarn.loose(strands, [200, 200, 200], 1), core = new THREE.Mesh(new THREE.SphereGeometry(0.93, 24, 16), new THREE.MeshLambertMaterial()), group = new THREE.Group();
    (core.material as THREE.MeshLambertMaterial).toneMapped = false;
    group.add(yarn.mesh, core);
    this.scene.add(group);
    return { group, yarn, core };
  }

  /** Builds the close-up detail of the first seconds beforehand, a piece at a time; true while there is more. */
  warm(k: number, height: number, aspect: number): boolean {
    const t = 0.5 * k;
    if (t > Math.min(6, this.pace.grow)) return false;
    const w = Math.round(height * aspect);
    this.draw({ t, whole: true }, w, height);
    return true;
  }

  dispose() {
    this.yarn.dispose(); this.strand?.points.dispose(); this.skein.yarn.points.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== this.skein.yarn.mesh.material) { m.geometry?.dispose(); (m.material as THREE.Material).dispose?.(); } });
  }
}

/** Evens out a row of numbers over `reach` neighbours on both sides; the ends stay. */
export function even(row: Float64Array, reach: number) {
  const n = row.length, src = Float64Array.from(row);
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let k = -2 * reach; k <= 2 * reach; k++) { const g = Math.exp(-(k * k) / (reach * reach)); s += g * src[Math.max(0, Math.min(n - 1, i + k))]; w += g; }
    row[i] = s / w;
  }
}
