// The piece in 3D as far as it is made: yarn, stitch by stitch, the stitches being made marked, the
// piece turned as in the hand. The shape is the finished piece's, solved once (shape.ts); a step only
// changes how much of it is drawn. The view follows gently, and not at all once the person has
// turned the piece, until they ask for it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Pattern } from '@/core/graph';
import type { Hand, Place } from '@/core/along';
import { glideOf } from '@/features/sim/Scene3D';
import { formOptions } from '@/features/sim/onForm';
import { usePalette, webglAvailable } from '@/features/sim/SimView';
import { hexRgb, rotationToY, tierOffset, buildTopology, type Palette, type RGB } from '@/features/sim/topology';
import { plainYarn, yarnColors } from '@/features/sim/yarnColors';
import { TOUCH_BUDGET, TRIANGLE_BUDGET, YarnScene } from '@/features/sim/yarnScene';
import { paramsFor } from '@/core/params';
import { Button, Icon } from '@/ui';
import { useShape, type Shape } from './shape';
import { Cannot } from './Picture';

const KIND_NOTE = { flat: 'shown pinned out flat', stuffed: 'shown stuffed', ball: 'shown as on its balloon', form: 'shown as on its form', hat: 'shown filled out', free: 'shown as it falls' } as const;
/** How far the piece is tipped back, so that one sees it is a thing and not a drawing (radians). */
const TIP = 0.42;
const GLIDE_MS = 420;

export default function Along3D({ pattern, place, seatFrom, hand, overview, yarnOf, reduced, label, onWords, onOverview }: {
  pattern: Pattern; place: Place; seatFrom?: number; hand: Hand; overview: boolean; yarnOf: (id: number) => string | undefined; reduced: boolean; label: string; onWords: () => void; onOverview: (v: boolean) => void;
}) {
  const params = paramsFor(pattern);
  const [lost, setLost] = useState(false);
  const can = webglAvailable() && !lost;
  const s = useShape(pattern, params);
  const palette = usePalette();
  const [free, setFree] = useState(false), [again, setAgain] = useState(0);
  if (!can) return <Cannot text="The 3D picture needs WebGL, which this browser does not offer." onWords={onWords} />;
  if (s.state === 'error') return <Cannot text="The shape of this piece could not be worked out." onWords={onWords} />;
  if (s.state === 'held') {
    return (
      <div className="al-cannot" role="note">
        <p>This piece has {s.stitches.toLocaleString('en')} stitches and chains. Working out its shape once may take minutes and warm up a phone.</p>
        <div className="al-cannot__acts"><Button size="sm" variant="primary" onClick={s.run}>Work it out</Button><Button size="sm" onClick={onWords}>Words only</Button></div>
      </div>
    );
  }
  if (s.state === 'solving') return <p className="al-wait" role="status">Working out the shape, once…{s.part !== undefined && s.part > 0.02 ? ` ${Math.round(s.part * 100)} %` : ''}</p>;
  return (
    <>
      <div className="al-3d" data-hand={hand} data-testid="along-3d">
        <Canvas
          frameloop="demand" dpr={[1, 2]} camera={{ fov: 30, near: 0.1, far: 5000 }} gl={{ antialias: true, alpha: true }} style={{ touchAction: 'none' }}
          onCreated={({ gl }) => {
            gl.domElement.setAttribute('role', 'img'); gl.domElement.setAttribute('aria-label', label);
            gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (gl.domElement.isConnected) setLost(true); });
          }}
        >
          <Piece shape={s} tip={s.kind === 'form' ? (formOptions(pattern, params)?.forms.find((f) => f.kind === 'cone')?.tip ?? 0) / 2 : 0} place={place} seatFrom={seatFrom} hand={hand} overview={overview} yarnOf={yarnOf} reduced={reduced} palette={palette} again={again} onFree={setFree} />
        </Canvas>
      </div>
      <div className="al-pic__tools">
        {free && <button type="button" className="al-chip" onClick={() => setAgain((n) => n + 1)}><Icon name="hook" size={16} /> Back to the work</button>}
        <button type="button" className="al-chip" aria-pressed={overview} aria-label="Whole piece" onClick={() => onOverview(!overview)}><Icon name={overview ? 'zoom-in' : 'zoom-out'} size={16} /> <span>{overview ? 'Close up' : 'Whole piece'}</span></button>
      </div>
      <p className="al-key" aria-hidden="true">{place.now && <span className="al-key__now">now</span>}{place.now && place.into.length > 0 && <span className="al-key__in">hook goes in here</span>}<em>{s.kind === 'free' && s.seen ? 'shown in its finished shape' : KIND_NOTE[s.kind]}</em></p>
    </>
  );
}

interface Pose { target: THREE.Vector3; q: THREE.Quaternion; dist: number }

const linear = (c: RGB): [number, number, number] => { const f = (v: number) => Math.round(255 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return [f(c[0]), f(c[1]), f(c[2])]; };

function Piece({ shape, tip, place, seatFrom, hand, overview, yarnOf, reduced, palette, again, onFree }: {
  shape: Shape; /** of the form it lies on (yarnFrames.ts) */ tip: number; place: Place; seatFrom?: number; hand: Hand; overview: boolean; yarnOf: (id: number) => string | undefined; reduced: boolean; palette: Palette; again: number; onFree: (v: boolean) => void;
}) {
  const { network, axis, kind } = shape;
  const gl = useThree((s) => s.gl), camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, invalidate = useThree((s) => s.invalidate), size = useThree((s) => s.size);
  const graph = network.graph;
  const topology = useMemo(() => buildTopology(network), [network]);
  const rotation = useMemo(() => rotationToY(axis), [axis]);
  // the tiers of a layered flat piece lie a little below each other, as in the 3D view
  const positions = useMemo(() => (kind === 'flat' && topology.nLayers > 1 ? tierOffset(shape.positions, topology, rotation) : shape.positions), [shape.positions, kind, topology, rotation]);
  const yarn = useMemo(() => {
    const y = new YarnScene(network, matchMedia('(pointer: coarse)').matches ? TOUCH_BUDGET : TRIANGLE_BUDGET, true);
    y.tip = tip;
    y.place(positions, rotation, true);
    return y;
  }, [network, positions, rotation, tip]);
  useEffect(() => () => yarn.dispose(), [yarn]);
  useLayoutEffect(() => {
    const plain = plainYarn(palette);
    yarn.paint(yarnColors(network.nNodes, { by: 'yarn', palette, yarn: graph.nodes.map((n) => { const h = yarnOf(n.id); return h ? hexRgb(h) ?? plain : plain; }) } as never));
    invalidate();
  }, [yarn, network, graph, yarnOf, palette, invalidate]);

  // ---- how much is made, what is made now, where the hook goes in
  const rings = useRef<THREE.Group>(null);
  const nowNodes = useMemo(() => { const out: number[] = []; if (place.now) for (let i = place.now.first; i <= Math.min(place.now.last, place.now.first + 400); i++) out.push(i); return out; }, [place.now?.first, place.now?.last]); // eslint-disable-line react-hooks/exhaustive-deps
  const [spots, setSpots] = useState<[number, number, number][]>([]);
  useLayoutEffect(() => {
    yarn.show(place.done);
    yarn.mark(nowNodes, linear(NOW[palette.dark ? 1 : 0]));
    const v = new THREE.Vector3(), out: [number, number, number][] = [];
    for (const { anchor } of place.into.length > 8 ? place.into.slice(0, 1) : place.into) {
      if ('node' in anchor) { if (yarn.spot(anchor.node, v)) out.push([v.x, v.y, v.z]); continue; }
      const sp = graph.spaces[anchor.space], c = new THREE.Vector3();
      let k = 0;
      for (const id of sp?.chains ?? []) if (yarn.spot(id, v)) { c.add(v); k++; }
      if (k) { c.divideScalar(k); out.push([c.x, c.y, c.z]); } else for (const [p, s] of network.virtualSpace) if (s === anchor.space && yarn.spot(p, v)) out.push([v.x, v.y, v.z]);
    }
    setSpots(out);
    invalidate();
  }, [yarn, place, nowNodes, palette, graph, network, invalidate]);

  // ---- the view: the place of work in front, its stitches standing up, what is made to the hand's side
  const controls = useRef<OrbitControls | null>(null);
  const tween = useRef<{ from: Pose; to: Pose; t0: number } | null>(null);
  const free = useRef(false), first = useRef(true);
  // (before the first view is set below: new controls look at the origin)
  useLayoutEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = !reduced; c.dampingFactor = 0.12; c.rotateSpeed = 0.8;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const start = () => { tween.current = null; if (!free.current) { free.current = true; onFree(true); } };
    const change = () => invalidate();
    c.addEventListener('start', start); c.addEventListener('change', change);
    controls.current = c;
    return () => { c.removeEventListener('start', start); c.removeEventListener('change', change); c.dispose(); controls.current = null; };
  }, [camera, gl, reduced, invalidate, onFree]);
  // the picture is mirrored for the left hand (along.css): so is a drag from side to side
  useEffect(() => {
    const c = controls.current as unknown as Record<string, (a: number, m?: unknown) => void> | null;
    if (!c || hand === 'right') return;
    const turn = c._rotateLeft, pan = c._panLeft;
    if (typeof turn !== 'function' || typeof pan !== 'function') return;
    c._rotateLeft = function (a: number) { turn.call(this, -a); };
    c._panLeft = function (d: number, m: unknown) { pan.call(this, -d, m); };
    return () => { c._rotateLeft = turn; c._panLeft = pan; };
  }, [hand, camera, gl, reduced]);

  const aim = (p: Pose) => {
    const c = controls.current;
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(p.q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q);
    camera.up.copy(up);
    camera.position.copy(p.target).addScaledVector(back, p.dist);
    camera.quaternion.copy(p.q);
    if (c) {
      // the controls turn about the camera's own way up; they only read it when they are made
      const o = c as unknown as { _quat?: THREE.Quaternion; _quatInverse?: THREE.Quaternion };
      o._quat?.setFromUnitVectors(up, new THREE.Vector3(0, 1, 0)); if (o._quat) o._quatInverse?.copy(o._quat).invert();
      c.target.copy(p.target); c.update();
    }
  };
  const goal = useMemo((): Pose | null => {
    const at = place.now?.first ?? seatFrom ?? graph.nodes.length - 1;
    const r = graph.rounds[graph.nodes[at].round];
    // the way up and out, evened over the neighbours of the round
    const near: number[] = [];
    const last = Math.min(place.now?.last ?? at, at + 12);
    // (a row is straight, but its edges lean: more of it is asked)
    const reach = r.kind === 'round' ? 6 : 40, soft = r.kind === 'round' ? 2.2 : 25;
    for (let i = Math.max(r.first, at - reach); i <= Math.min(r.last, last + reach); i++) near.push(i);
    const wide = yarn.stand(near, (i) => Math.exp(-(((i < at ? at - i : i > last ? i - last : 0) / soft) ** 2))), here = yarn.stand(place.now ? Array.from({ length: last - at + 1 }, (_, k) => at + k) : [at]) ?? wide;
    if (!wide || !here) return null;
    const out = wide.out.normalize(), up = wide.up;
    // a round of crab stitch runs backwards without turning: the same side stays in front
    if (r.reversed) out.negate();
    if (out.lengthSq() < 0.5) out.set(0, 1, 0);
    up.addScaledVector(out, -up.dot(out));
    if (up.lengthSq() < 1e-6) up.set(0, 0, -1).addScaledVector(out, out.z);
    up.normalize();
    // tipped back a little
    const V = out.clone().multiplyScalar(Math.cos(TIP)).addScaledVector(up, -Math.sin(TIP)), U = up.clone().multiplyScalar(Math.cos(TIP)).addScaledVector(out, Math.sin(TIP));
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(U, V), U, V));
    const w = topology.wbar;
    const made = yarn.madeBall(overview || place.finished ? Infinity : Math.max(place.done, last + 1)), c = made.center.clone(), all = made.isEmpty() ? 8 * w : 2.16 * made.radius + 2 * w;
    // the whole of what is made while it is small; then the neighbourhood, half way between the two
    const span = overview || place.finished ? all : Math.min(Math.max(all, 8 * w), 24 * w);
    const close = overview || place.finished ? 0 : Math.max(0, Math.min(1, (all - 20 * w) / (10 * w)));
    const target = c.lerp(here.at.clone().addScaledVector(up, -3.5 * w * close), close);
    const fov = (camera.fov * Math.PI) / 180, aspect = Math.min(1, size.width / Math.max(1, size.height));
    return { target, q, dist: (0.5 * span) / Math.tan(fov / 2) / Math.max(0.35, aspect) };
  }, [yarn, place.now?.first, place.now?.last, place.done, place.finished, seatFrom, overview, graph, topology, size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!goal) return;
    camera.near = Math.max(0.05, goal.dist / 100); camera.far = goal.dist * 30; camera.updateProjectionMatrix();
    if (first.current || reduced) { first.current = false; free.current = false; onFree(false); aim(goal); invalidate(); return; }
    if (free.current) return;
    const c = controls.current;
    tween.current = { from: { target: c ? c.target.clone() : goal.target.clone(), q: camera.quaternion.clone(), dist: camera.position.distanceTo(c?.target ?? goal.target) }, to: goal, t0: performance.now() };
    invalidate();
  }, [goal]); // eslint-disable-line react-hooks/exhaustive-deps
  // asked to follow again, or to show the whole
  useLayoutEffect(() => {
    if (!goal || (!again && !overview && !free.current)) return;
    free.current = false; onFree(false);
    const c = controls.current;
    tween.current = { from: { target: c ? c.target.clone() : goal.target.clone(), q: camera.quaternion.clone(), dist: camera.position.distanceTo(c?.target ?? goal.target) }, to: goal, t0: performance.now() };
    invalidate();
  }, [again, overview]); // eslint-disable-line react-hooks/exhaustive-deps

  const ring = 0.4 * topology.wbar;
  const key = useRef<THREE.DirectionalLight>(null), fill = useRef<THREE.DirectionalLight>(null);
  useFrame((_, dt) => {
    const t = tween.current, c = controls.current;
    if (t) {
      const k = Math.min(1, (performance.now() - t.t0) / GLIDE_MS), e = 1 - (1 - k) ** 3;
      aim({ target: t.from.target.clone().lerp(t.to.target, e), q: t.from.q.clone().slerp(t.to.q, e), dist: t.from.dist + (t.to.dist - t.from.dist) * e });
      if (k >= 1) tween.current = null; else invalidate();
    } else if (c?.enableDamping) { c.dampingFactor = glideOf(dt); c.update(); }
    // the light comes over the person's shoulder, however the piece lies in the hand
    const off = (l: THREE.DirectionalLight | null, x: number, y: number, z: number) => { if (l && c) { l.position.set(x, y, z).applyQuaternion(camera.quaternion).multiplyScalar(100).add(c.target); l.target.position.copy(c.target); l.target.updateMatrixWorld(); } };
    off(key.current, -0.55, 0.75, 0.62); off(fill.current, 0.7, -0.35, 0.7);
    if (yarn.update(camera, size.height * gl.getPixelRatio())) invalidate();
    // (never smaller than a fingertip can be shown: 8 pixels round, however far away)
    const least = (8 * 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(c?.target ?? ORIGIN)) / Math.max(1, size.height);
    for (const m of rings.current?.children ?? []) { m.quaternion.copy(camera.quaternion); m.scale.setScalar(Math.max(ring, least)); }
    gl.domElement.dataset.yarn = JSON.stringify(yarn.stats);
  });

  const dark = palette.dark;
  return (
    <>
      <hemisphereLight args={[dark ? 0xf2f4ff : 0xffffff, dark ? 0x8a8078 : 0xcfc4b6, dark ? 1.15 : 1.25]} />
      <directionalLight ref={key} intensity={dark ? 2.3 : 2.35} color={0xfff6ea} />
      <directionalLight ref={fill} intensity={0.7} />
      <primitive object={yarn.group} />
      {/* where the hook goes in: a ring with a dark and a light rim, over everything, on any yarn */}
      <group ref={rings}>
        {spots.map((p, i) => (
          <group key={i} position={p} scale={ring}>
            <mesh renderOrder={5}><ringGeometry args={[0.72, 1.34, 36]} /><meshBasicMaterial color={new THREE.Color().setRGB(...palette.bg, THREE.SRGBColorSpace)} transparent depthTest={false} /></mesh>
            <mesh renderOrder={6}><ringGeometry args={[0.84, 1.2, 36]} /><meshBasicMaterial color={MARK[dark ? 1 : 0]} transparent depthTest={false} /></mesh>
          </group>
        ))}
      </group>
    </>
  );
}
const ORIGIN = new THREE.Vector3();
/** The stitches being made (--accent), a little lighter than in the chart, for the light falls on them. */
const NOW: [RGB, RGB] = [[0.76, 0.27, 0.16], [0.93, 0.52, 0.38]];
/** The mark of the chart (--indigo), light and dark theme. */
const MARK = [new THREE.Color('#2f4f78'), new THREE.Color('#9db8dc')];
