// How much the stuffed shape hangs on numbers nobody has measured: each stiffness three times larger and
// three times smaller, the asked stretch held. Worst change over the pieces, against the app's own numbers.
import { buildNetwork, compile, f, outline, paramsFor, pieces, rms, stuffed, STUFFED_STRETCH, toLine, dense, type Network } from './lib';
const COURSE = 0, WALE = 1, SHEAR = 2;
const cases: [string, (kind: number) => number][] = [];
for (const [n, x] of [['3 x', 3], ['1/3 x', 1 / 3]] as [string, number][]) cases.push(
  [`stretch, all three (${n})`, (k) => (k <= SHEAR ? x : 1)], [`bending (${n})`, (k) => (k > SHEAR ? x : 1)], [`shear (${n})`, (k) => (k === SHEAR ? x : 1)],
  [`along the rounds only (${n})`, (k) => (k === COURSE ? x : 1)], [`up the rounds only (${n})`, (k) => (k === WALE ? x : 1)]);
const all = pieces().map((p) => { const pat = compile(p.text); return { name: p.name, net: buildNetwork(pat, paramsFor(pat)) }; });
for (const [firm, e] of Object.entries(STUFFED_STRETCH)) {
  console.log(`\n${firm} (${100 * e} %): worst change of width, height, outline (rms, % of the width, best height), over ${all.length} pieces`);
  const base = all.map(({ net }) => { const { j, X } = stuffed(net, e); return outline(j.surfaces[0], X); });
  for (const [n, by] of cases) {
    const w = [0, 0, 0], who = ['', '', '']; let bad = 0;
    all.forEach(({ name, net }, i) => {
      const N: Network = { ...net, k: net.k.map((k, q) => k * by(net.kind[q])) }, { j, X } = stuffed(N, e), o = outline(j.surfaces[0], X), b = base[i];
      if (!j.converged()) bad++;
      const at = (dz: number) => rms(dense(o.line).filter((_, q) => q % 2 === 0).map((p) => toLine(b.line, { r: p.r, z: p.z + dz })));
      const d = [o.width / b.width - 1, o.height / b.height - 1, Math.min(...Array.from({ length: 41 }, (_, q) => at((q - 20) * 0.02 * Math.max(5, Math.abs(o.height - b.height))))) / b.width];
      d.forEach((v, q) => { if (Math.abs(v) > Math.abs(w[q])) { w[q] = v; who[q] = name; } });
    });
    console.log(`  ${n.padEnd(34)} width ${f(100 * w[0], 1).padStart(5)} % (${who[0]})  height ${f(100 * w[1], 1).padStart(5)} % (${who[1]})  outline ${f(100 * w[2], 1).padStart(4)} % (${who[2]})${bad ? `  ${bad} NOT SETTLED` : ''}`);
  }
}
