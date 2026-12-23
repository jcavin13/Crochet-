// Shaded drawings of a stitch surface, and outlines, as SVG; and SVG to PNG through the installed Playwright.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { allTriangles, axisOf } from '../../../app/src/core/sim/closedSurface';
import type { ClosedSurface, P2 } from './lib';
export interface Strip { tri: number[]; color: [number, number, number] }
/** the surface from the side, tilted, axis up: standing on `by`, centred at cx, K px per mm; `more`: further triangles (a skirt) in their own colour */
export function draw(s: ClosedSurface, X: ArrayLike<number>, cx: number, by: number, K = 1.45, tilt = 15, more: Strip[] = [], flip = false): string {
  const ax = axisOf(s, X).map((v) => (flip ? -v : v)), d0 = Math.abs(ax[0]) < 0.9 ? 0 : 1, e = [0, 0, 0]; e[d0] = 1;
  let u = e.map((v, i) => v - ax[d0] * ax[i]); const l = Math.hypot(...u); u = u.map((v) => v / l);
  const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]], c = Math.cos((tilt * Math.PI) / 180), sn = Math.sin((tilt * Math.PI) / 180);
  const mids = s.lids.map(({ rim }) => [0, 1, 2].map((d) => rim.reduce((t, i) => t + X[3 * i + d], 0) / rim.length));
  const eye = (i: number) => { const v = i < 0 ? mids[-1 - i] : [X[3 * i], X[3 * i + 1], X[3 * i + 2]], dot = (q: number[]) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2]; return [dot(u), dot(ax) * c - dot(w) * sn, dot(w) * c + dot(ax) * sn]; };
  const strips: Strip[] = [{ tri: allTriangles(s), color: [1, 0.8, 0.62] }, ...more], all = strips.flatMap((q) => q.tri);
  const Q = new Map([...new Set(all)].map((i) => [i, eye(i)] as const)), V = [...Q.values()], own = [...new Set(strips[0].tri)].map((i) => Q.get(i)!), lo = Math.min(...V.map((q) => q[1])), mx = (Math.min(...own.map((q) => q[0])) + Math.max(...own.map((q) => q[0]))) / 2;
  const out: [number, string][] = [];
  for (const { tri: T, color } of strips) for (let t = 0; t < T.length; t += 3) {
    const [a, b, g] = [0, 1, 2].map((q) => Q.get(T[t + q])!), U = b.map((v, i) => v - a[i]), W = g.map((v, i) => v - a[i]);
    const n = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]], L = (Math.hypot(...n) || 1) * (n[2] > 0 ? -1 : 1);
    const light = 90 + 150 * Math.min(1, Math.max(0, (-0.35 * n[0] + 0.5 * n[1] - 0.8 * n[2]) / L));
    out.push([a[2] + b[2] + g[2], `<path d="M${[a, b, g].map((v) => `${(cx + K * (v[0] - mx)).toFixed(1)} ${(by - K * (v[1] - lo)).toFixed(1)}`).join('L')}Z" fill="rgb(${color.map((m) => Math.round(m * light)).join()})" stroke="rgba(60,40,20,.35)" stroke-width=".5"/>`]);
  }
  return out.sort((a, b) => b[0] - a[0]).map((v) => v[1]).join('');
}
export const line = (p: P2[], cx: number, by: number, col: string, w: number, K = 1.45) => `<path d="M${[...p.map((q) => [-q.r, q.z]).reverse(), ...p.map((q) => [q.r, q.z])].map(([r, z]) => `${(cx + K * r).toFixed(1)} ${(by - K * z).toFixed(1)}`).join('L')}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
export const label = (x: number, y: number, t: string, bold = false, at = 'middle') => `<text x="${x}" y="${y}" text-anchor="${at}"${bold ? ' font-weight="600"' : ''}>${t}</text>`;
export function png(svg: string, W: number, H: number, file: string) {
  const html = `${mkdtempSync(`${tmpdir()}/stuffed-`)}/a.html`;
  writeFileSync(html, `<body style="margin:0;background:#fff"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil(H)}" font-family="sans-serif" font-size="13">${svg}</svg>`);
  execFileSync('node', ['-e', `const{chromium}=require('/opt/node22/lib/node_modules/playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:${W},height:${Math.ceil(H)}}});await p.goto('file://${html}');await p.screenshot({path:${JSON.stringify(file)}});await b.close()})()`]);
}
