// Pictures of the solved shapes: the Free view as it is, stuffed light, stuffed firm (the stitch surface,
// shaded, seen a little from above), and the drawn outline (blue) with the light (grey) and firm (red) ones.
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createSim } from '../../../app/src/core/sim/sim';
import { allTriangles } from '../../../app/src/core/sim/closedSurface';
import { axisOf, leftOut, buildNetwork, compile, drawn, f, outline, paramsFor, pieces, root, stuffed, type ClosedSurface, type P2 } from './lib';
const K = 1.45, COL = 165;
/** the surface from the side, tilted, axis up: standing on `by`, centred at cx */
function draw(s: ClosedSurface, X: ArrayLike<number>, cx: number, by: number, tilt = 15): string {
  const ax = axisOf(s, X), d0 = Math.abs(ax[0]) < 0.9 ? 0 : 1, e = [0, 0, 0]; e[d0] = 1;
  let u = e.map((v, i) => v - ax[d0] * ax[i]); const l = Math.hypot(...u); u = u.map((v) => v / l);
  const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]], c = Math.cos((tilt * Math.PI) / 180), sn = Math.sin((tilt * Math.PI) / 180);
  const mids = s.lids.map(({ rim }) => [0, 1, 2].map((d) => rim.reduce((t, i) => t + X[3 * i + d], 0) / rim.length));
  const eye = (i: number) => { const v = i < 0 ? mids[-1 - i] : [X[3 * i], X[3 * i + 1], X[3 * i + 2]], dot = (q: number[]) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2]; return [dot(u), dot(ax) * c - dot(w) * sn, dot(w) * c + dot(ax) * sn]; };
  const T = allTriangles(s), Q = new Map([...new Set(T)].map((i) => [i, eye(i)] as const)), V = [...Q.values()], lo = Math.min(...V.map((q) => q[1])), mx = (Math.min(...V.map((q) => q[0])) + Math.max(...V.map((q) => q[0]))) / 2;
  const out: [number, string][] = [];
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, g] = [0, 1, 2].map((q) => Q.get(T[t + q])!), U = b.map((v, i) => v - a[i]), W = g.map((v, i) => v - a[i]);
    const n = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]], L = (Math.hypot(...n) || 1) * (n[2] > 0 ? -1 : 1);
    const light = 90 + 150 * Math.min(1, Math.max(0, (-0.35 * n[0] + 0.5 * n[1] - 0.8 * n[2]) / L));
    out.push([a[2] + b[2] + g[2], `<path d="M${[a, b, g].map((v) => `${(cx + K * (v[0] - mx)).toFixed(1)} ${(by - K * (v[1] - lo)).toFixed(1)}`).join('L')}Z" fill="rgb(${[1, 0.8, 0.62].map((m) => Math.round(m * light)).join()})" stroke="rgba(60,40,20,.35)" stroke-width=".5"/>`]);
  }
  return out.sort((a, b) => b[0] - a[0]).map((v) => v[1]).join('');
}
const line = (p: P2[], cx: number, by: number, col: string, w: number) => `<path d="M${[...p.map((q) => [-q.r, q.z]).reverse(), ...p.map((q) => [q.r, q.z])].map(([r, z]) => `${(cx + K * r).toFixed(1)} ${(by - K * z).toFixed(1)}`).join('L')}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
const rows: { h: number; draw: (x: number, by: number) => string }[] = [];
for (const p of pieces()) {
  const pat = compile(p.text), P = paramsFor(pat), net = buildNetwork(pat, P), s0 = createSim(pat, P, { network: net, start: 'form' });
  while (!s0.step(1000).done);
  const free = Float64Array.from(s0.positions), S = [0.03, 0.08].map((e) => stuffed(net, e)), s = S[0].j.surfaces[0], o = S.map(({ X }) => outline(s, X)), fo = outline(s, free), t = p.target && drawn(p.target);
  const size = (q: { width: number; height: number }) => `${f(q.width, 0)} x ${f(q.height, 0)}`;
  const tag = (x: number, by: number, a: string) => `<text x="${x}" y="${by + 18}" text-anchor="middle">${a}</text>`;
  rows.push({ h: K * (Math.max(o[1].height, fo.height) + 26) + 50, draw: (x, by) => `<text x="${x}" y="${by + 36}" font-weight="600">${p.name}${s.end === 'sewn' ? ' (open end, as if sewn on)' : ''}${leftOut(net) ? ': flat ring, left out of the view' : ''}</text>`
    + draw(s, free, x + 0.5 * COL, by) + tag(x + 0.5 * COL, by, `free ${size(fo)}`) + draw(s, S[0].X, x + 1.5 * COL, by) + tag(x + 1.5 * COL, by, `light ${size(o[0])}`) + draw(s, S[1].X, x + 2.5 * COL, by) + tag(x + 2.5 * COL, by, `firm ${size(o[1])}`)
    + line(o[0].line, x + 3.5 * COL, by, '#999', 1.2) + line(o[1].line, x + 3.5 * COL, by, '#c0392b', 1.4) + (t ? line(t, x + 3.5 * COL, by, '#1550c0', 2) + tag(x + 3.5 * COL, by, `drawn ${size({ width: 2 * Math.max(...t.map((q) => q.r)), height: Math.max(...t.map((q) => q.z)) })}`) : tag(x + 3.5 * COL, by, 'no drawn outline')) });
}
const dir = mkdtempSync(`${tmpdir()}/stuffed-`);
for (const [name, list] of [['shapes-presets', rows.slice(0, 9)], ['shapes-designer', rows.slice(9)]] as const) {
  let y = 10, svg = '';
  for (let k = 0; k < list.length; k += 2) { const pair = list.slice(k, k + 2), h = Math.max(...pair.map((r) => r.h)); pair.forEach((r, q) => { svg += r.draw(10 + q * (4 * COL + 30), y + h - 40); }); y += h; }
  const W = 8 * COL + 50, html = `${dir}/${name}.html`;
  writeFileSync(html, `<body style="margin:0;background:#fff"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" font-family="sans-serif" font-size="13">${svg}</svg>`);
  execFileSync('node', ['-e', `const{chromium}=require('/opt/node22/lib/node_modules/playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:${W},height:${Math.ceil(y)}}});await p.goto('file://${html}');await p.screenshot({path:${JSON.stringify(`${root}docs/audit/2026-12-23-stuffing/${name}.png`)}});await b.close()})()`]);
}
