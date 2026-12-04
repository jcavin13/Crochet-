import { readFileSync, writeFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { blockFlat, buildNetwork } from '../src/core/sim/index';
import { COURSE, WALE } from '../src/core/sim/network';
import { paramsFor, simConfig } from '../src/core/params/index';
const root = new URL('../../', import.meta.url).pathname; (globalThis as any).FANBUMP = !!process.env.BUMP; (globalThis as any).NORAY = !!process.env.NORAY;
const [out, ...names] = process.argv.slice(2);
const cells: string[] = [];
for (const nm of names) {
  const [f, mode] = nm.split('@');
  const path = f.includes('/') ? root + f : root + 'data/corpus/' + f + '.cro';
  const pat = path.endsWith('.cro') ? compilePattern(readFileSync(path, 'utf8')).pattern! : JSON.parse(readFileSync(path, 'utf8'));
  const net = buildNetwork(pat, paramsFor(pat), simConfig);
  const cfg: any = process.env.SMIN ? { ...simConfig, blocking: { ...(simConfig as any).blocking, s_min: +process.env.SMIN, ...(process.env.SMAX ? { s_max: +process.env.SMAX } : {}) } } : simConfig;
  const b = blockFlat(net, { config: cfg, mode: (mode as any) ?? 'auto' });
  const P = b.positions, E = b.embedding.P;
  const draw = (X: ArrayLike<number>, st: number, title: string, pins: boolean) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let p = 0; p < net.nParticles; p++) { const x = X[st * p], y = X[st * p + 1]; if (!Number.isFinite(x)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const S = ((+(process.env.W ?? 400)) - 20) / Math.max(x1 - x0, y1 - y0);
    const tx = (x: number) => 10 + (x - x0) * S, ty = (y: number) => 30 + (y - y0) * S;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${process.env.W ?? 400}" height="${process.env.W ? +process.env.W + 20 : 420}" style="background:#fff"><text x="8" y="18" font-size="12" font-family="sans-serif">${title}</text>`;
    for (let q = 0; q < net.m; q++) {
      const a = net.I[q], c = net.J[q];
      if (!Number.isFinite(X[st * a]) || !Number.isFinite(X[st * c])) continue;
      let col = '', w = 1;
      if (net.kind[q] === COURSE) { col = net.slack[q] ? '#c47' : '#222'; w = net.slack[q] ? 0.8 : 1.2; } else if (net.kind[q] === WALE) { col = '#59a'; w = 0.6; } else continue;
      s += `<line x1="${tx(X[st*a]).toFixed(1)}" y1="${ty(X[st*a+1]).toFixed(1)}" x2="${tx(X[st*c]).toFixed(1)}" y2="${ty(X[st*c+1]).toFixed(1)}" stroke="${col}" stroke-width="${w}"/>`;
    }
    if (pins) for (const p of b.pins) s += `<circle cx="${tx(p.x).toFixed(1)}" cy="${ty(p.y).toFixed(1)}" r="3" fill="red"/>`;
    return s + '</svg>';
  };
  let cx = 0; for (const [, [k, m]] of b.crossings) if (m) cx = Math.max(cx, k / m);
  const label = `${f.split('/').pop()} ${mode ?? ''}: ${b.verdict}, need ${(b.needed * 100).toFixed(0)}%, s ${b.s?.toFixed(2)}, cross ${(cx * 100).toFixed(1)}%`;
  cells.push(draw(E, 2, 'reference: ' + f.split('/').pop(), false), draw(P, 3, label, true));
}
writeFileSync(out, `<html><body style="margin:0;display:grid;grid-template-columns:repeat(4,${process.env.W ?? 400}px)">${cells.join('')}</body></html>`);
