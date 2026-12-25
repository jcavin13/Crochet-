// The yarn look, step 3: how a strand is shaded. A strand is one instanced tube per segment; the
// vertex shader bends it along the curve between two points, the fragment shader adds the twist of
// the plies, loose fibres and the shade between strands. Everything is computed: no image files.
import * as THREE from 'three';

/** Plies in the yarn and how fast they turn (radians per strand radius along the strand). */
const PLIES = 4, TWIST = 0.8;

const STRAND_VERTEX = /* glsl */`
attribute vec4 aP0; attribute vec4 aN0; attribute vec3 aT0;
attribute vec4 aP1; attribute vec4 aN1; attribute vec3 aT1;
attribute vec3 aO0; attribute vec3 aO1; attribute vec4 aCol;
varying vec3 vTan; varying vec2 vTw; varying vec3 vOcc; varying vec4 vYarn;
uniform float uGrow;
vec3 sPos; vec3 sNrm; vec3 sTan; vec2 sTw; vec3 sOcc;
void strand() {
  float t = position.y, a = position.x * 6.28318530718, q = 1.0 - t;
  vec3 d = aP1.xyz - aP0.xyz;
  float L = length(d);
  vec3 m0 = aT0 * L, m1 = aT1 * L;
  vec3 c = (1.0 + 2.0 * t) * q * q * aP0.xyz + t * q * q * m0 + t * t * (3.0 - 2.0 * t) * aP1.xyz - t * t * q * m1;
  sTan = normalize(6.0 * t * q * d + q * (1.0 - 3.0 * t) * m0 + t * (3.0 * t - 2.0) * m1 + 1e-7 * vec3(1.0, 2.0, 3.0));
  vec3 n = mix(aN0.xyz, aN1.xyz, t);
  n = normalize(n - dot(n, sTan) * sTan);
  vec3 b = cross(sTan, n);
  sNrm = cos(a) * n + sin(a) * b;
  sTw = vec2(a, mix(aN0.w, aN1.w, t));
  float r = mix(aP0.w, aP1.w, t) * uGrow;
  #ifdef PLY_SHAPE
    float h = abs(cos(0.5 * ${PLIES.toFixed(1)} * (sTw.x + ${TWIST} * sTw.y)));
    r *= mix(1.0, 0.9 + 0.14 * h, step(0.9, aCol.a));
  #endif
  sPos = c + r * sNrm;
  #ifdef BAND
    // across the strand as the viewer sees it, its two edges leaning away like a tube's
    vec3 eye = cameraPosition - (modelMatrix * vec4(c, 1.0)).xyz;
    eye = eye * mat3(modelMatrix);
    vec3 v = normalize(eye - dot(eye, sTan) * sTan + 1e-7 * n), side = (2.0 * position.x - 1.0) * cross(sTan, v);
    sPos = c + r * side;
    sNrm = normalize(0.8 * side + 0.6 * v);
  #endif
  sOcc = mix(aO0, aO1, t);
  if (aCol.a < 0.01) sPos = aP0.xyz;
}
`;

const STRAND_FRAGMENT = /* glsl */`
varying vec3 vTan; varying vec2 vTw; varying vec3 vOcc; varying vec4 vYarn;
float yHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float yNoise(vec2 p, float wrap) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, wrap), x1 = mod(i.x + 1.0, wrap);
  return mix(mix(yHash(vec2(x0, i.y)), yHash(vec2(x1, i.y)), f.x), mix(yHash(vec2(x0, i.y + 1.0)), yHash(vec2(x1, i.y + 1.0)), f.x), f.y);
}
`;

/** The visible strand. `near`: the plies also shape the outline (close-up only). `band`: a flat band facing the viewer, for far away. */
export function strandMaterial(near: boolean, band = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.toneMapped = false;   // the yarn keeps its own colour
  if (near) m.defines = { PLY_SHAPE: '' };
  if (band) m.defines = { BAND: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrow = { value: 1 };
    s.vertexShader = s.vertexShader
      .replace('void main() {', `${STRAND_VERTEX}\nvoid main() {\n  strand();`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = sNrm;')
      .replace('#include <begin_vertex>', 'vec3 transformed = sPos;\n  vTan = normalMatrix * sTan; vTw = sTw; vOcc = normalMatrix * sOcc; vYarn = aCol;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${STRAND_FRAGMENT}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        diffuseColor.rgb = vYarn.rgb;
        vec3 smoothN = normal;
        float isYarn = smoothstep(0.5, 0.95, vYarn.a);
        vec3 tg = normalize(vTan - dot(vTan, normal) * normal), bt = cross(tg, normal);
        float turn = vTw.x + ${TWIST} * vTw.y, ply = 0.5 * ${PLIES.toFixed(1)} * turn;
        // fade the detail out before it gets finer than the screen
        float fine = isYarn * (1.0 - smoothstep(0.45, 1.5, fwidth(ply)));
        float cs = cos(ply), h = abs(cs), sl = -sin(ply) * sign(cs) * smoothstep(0.0, 0.25, h);
        float fib = yNoise(vec2(turn * 34.0 / 6.28318530718, vTw.y * 0.8), 34.0);
        float fib2 = yNoise(vec2(turn * 84.0 / 6.28318530718 + 0.6 * vTw.y, vTw.y * 1.7), 84.0);
        float hair = isYarn * (1.0 - smoothstep(0.5, 2.0, fwidth(turn) * 9.0));
        normal = normalize(normal - fine * 0.62 * sl * (bt + ${TWIST} * tg) + hair * ((fib - 0.5) * 0.7 * bt + (fib2 - 0.5) * 0.8 * bt));
        diffuseColor.rgb *= mix(1.0, mix(0.52, 1.05, smoothstep(0.0, 0.55, h)), fine);
        diffuseColor.rgb *= 1.0 + hair * ((fib - 0.5) * 0.24 + (fib2 - 0.5) * 0.3);
      `)
      .replace('#include <aomap_fragment>', /* glsl */`
        #include <aomap_fragment>
        float facing = dot(smoothN, vOcc), closed = length(vOcc);
        float shade = (1.0 - 0.38 * closed) * (1.0 - 0.75 * smoothstep(0.0, 0.85, facing));
        reflectedLight.indirectDiffuse *= shade;
        reflectedLight.directDiffuse *= mix(1.0, shade, 0.7);
        // light caught in the loose fibres round the edge of the strand
        float rim = pow(1.0 - clamp(dot(smoothN, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        reflectedLight.indirectDiffuse += isYarn * rim * 0.3 * shade * (0.35 * vYarn.rgb + 0.65 * vYarn.rgb * vYarn.rgb + 0.05);
      `);
  };
  m.customProgramCacheKey = () => `strand${near ? '-near' : band ? '-band' : ''}`;
  return m;
}

/**
 * Loose fibres standing off the strand, drawn over it in close-up: a slightly thicker tube of which
 * only stray hairs are kept, most of them round the outline. `amount` 0…1: little on smooth thread.
 */
export function fuzzMaterial(amount = 1): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: amount });
  m.toneMapped = false;
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrow = { value: 1.24 };
    s.vertexShader = s.vertexShader
      .replace('void main() {', `${STRAND_VERTEX}\nvoid main() {\n  strand();`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = sNrm;')
      .replace('#include <begin_vertex>', 'vec3 transformed = sPos;\n  vTan = normalMatrix * sTan; vTw = sTw; vOcc = normalMatrix * sOcc; vYarn = aCol;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${STRAND_FRAGMENT}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        if (vYarn.a < 0.9) discard;
        float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        // stray hairs: thin level lines of a smooth noise, kept in patches
        vec2 q = vec2((vTw.x + 0.5 * vTw.y) * 11.0 / 6.28318530718, vTw.y * 0.42);
        float f1 = yNoise(q, 11.0) - 0.5, f2 = yNoise(q * vec2(2.0, 1.3) + vec2(3.0, 7.7), 22.0) - 0.5;
        float hairs = max(1.0 - abs(f1) / max(0.012, 1.1 * fwidth(f1)), 0.8 * (1.0 - abs(f2) / max(0.012, 1.1 * fwidth(f2))));
        float patches = yNoise(vec2(vTw.x * 5.0 / 6.28318530718, vTw.y * 0.6 + 11.0), 5.0);
        float keep = clamp(hairs, 0.0, 1.0) * smoothstep(0.45, 0.75, patches + 0.45 * smoothstep(0.3, 0.9, edge) - 0.12);
        if (keep < 0.05) discard;
        diffuseColor = vec4(vYarn.rgb * 1.15 + 0.03, 0.6 * keep * opacity);
      `);
  };
  m.customProgramCacheKey = () => 'strand-fuzz';
  return m;
}

/** The same bent tube for the shadow map. */
export function strandDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrow = { value: 1 };
    s.vertexShader = s.vertexShader
      .replace('void main() {', `${STRAND_VERTEX}\nvoid main() {\n  strand();`)
      .replace('#include <begin_vertex>', 'vec3 transformed = sPos;');
  };
  m.customProgramCacheKey = () => 'strand-depth';
  return m;
}
