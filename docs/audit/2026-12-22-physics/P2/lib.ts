// Shared helpers. Run from app/: npx tsx ../docs/audit/2026-12-22-physics/P2/<script>.ts
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { compilePattern } from '../../../../app/src/core/notation/index';
import { paramsFor, simConfig } from '../../../../app/src/core/params/index';
import { blockFlat, buildNetwork, referenceUsable, type FlatBlockResult } from '../../../../app/src/core/sim/index';
import { verdictReliability } from '../../../../app/src/features/sim/explain';
import { analyzeFlatness } from '../../../../app/src/core/flatness';
export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const HERE = fileURLToPath(new URL('./', import.meta.url));
export { paramsFor, simConfig, buildNetwork, blockFlat, compilePattern, verdictReliability, analyzeFlatness };
export function load(text: string) {
  const c = compilePattern(text);
  const err = (c.diagnostics ?? []).filter((d: any) => d.severity === 'error');
  if (!c.pattern || err.length) throw new Error('compile: ' + JSON.stringify(err.slice(0, 2)));
  return c.pattern;
}
export const loadFile = (rel: string) => load(readFileSync(ROOT + rel, 'utf8'));
export function displayed(b: FlatBlockResult) {
  const r = verdictReliability(b as any);
  return r ? `can't judge (${r.why})` : ({ 'blocks flat': 'FLAT', 'firm pinning': 'FIRM', 'will not block flat': 'NO', 'not judged': 'not judged' } as any)[b.verdict];
}
export function run(pat: any, cfg: any = simConfig, params: any = paramsFor(pat)) {
  const net = buildNetwork(pat, params, cfg);
  const usable = referenceUsable(net);
  const b = blockFlat(net, { config: cfg });
  return { net, b, usable };
}
/** Plain SVG of the blocked state: every course link by round colour, stems grey, pins black. */
export function svg(net: any, b: any, title: string, file: string) {
  const X = b.positions, n = net.nNodes, g = net.graph; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) if (!Number.isNaN(X[3 * i])) { x0 = Math.min(x0, X[3 * i]); x1 = Math.max(x1, X[3 * i]); y0 = Math.min(y0, X[3 * i + 1]); y1 = Math.max(y1, X[3 * i + 1]); }
  const S = 700 / Math.max(x1 - x0, y1 - y0, 1e-6), px = (i: number) => ((X[3 * i] - x0) * S + 20).toFixed(1), py = (i: number) => ((X[3 * i + 1] - y0) * S + 40).toFixed(1);
  let s = '';
  for (let q = 0; q < net.m; q++) {
    const a = net.I[q], c = net.J[q]; if (a >= n || c >= n || net.kind[q] > 1 || Number.isNaN(X[3 * a]) || Number.isNaN(X[3 * c])) continue;
    const r = g.nodes[Math.max(a, c)].round;
    s += `<line x1="${px(a)}" y1="${py(a)}" x2="${px(c)}" y2="${py(c)}" stroke="${net.kind[q] === 0 ? `hsl(${(r * 67) % 360} 80% 40%)` : '#999'}" stroke-width="${net.kind[q] === 0 ? 2 : 0.8}"/>`;
  }
  for (const p of b.pins) s += `<circle cx="${px(p.node)}" cy="${py(p.node)}" r="4" fill="#000"/>`;
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="740" height="${Math.round((y1 - y0) * S) + 60}"><rect width="100%" height="100%" fill="#fff"/><text x="10" y="18" font-size="14" font-family="sans-serif">${title.replace(/[<&]/g, '')}</text>${s}</svg>`);
}
