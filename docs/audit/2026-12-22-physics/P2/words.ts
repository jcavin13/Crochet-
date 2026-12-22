// Every word the Blocking card and the join list show, for all presets, corpus pieces, projects and fixtures.
// Single pieces are read from the cached states (P2_CACHE), projects are solved.
// npx tsx words.ts <out.json> k/n   (run before and after a wording change, then words_diff.py)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { createElement as h } from '../../../../app/node_modules/react/index.js'; import { renderToStaticMarkup } from '../../../../app/node_modules/react-dom/server.node.js';
import { CACHE, sources } from './cache'; import { run, paramsFor } from './lib'; import { plainFlatness, analyzeFlatness } from '../../../../app/src/core/flatness'; import { joinReport, simulate } from '../../../../app/src/core/sim/index';
import * as X from '../../../../app/src/features/sim/explain'; import * as V from '../../../../app/src/features/sim/BlockVerdict';
// (as it stood in features/sim/index.tsx)
function pinnedOut(s: number, natural: number, bound: 'min' | 'ref' | null): string {
  const p = (x: number) => `${Math.round(x * 100)} %`;
  if (bound === 'ref') return `pinned out to ${p(s)} of the chart size; the pins never pull`;
  if (Math.abs(s - natural) < 1e-9) {
    return bound === 'min'
      ? `pinned out to ${p(s)} of the chart size, the smallest tried; it comes taut smaller still`
      : `pinned out to ${p(s)} of the chart size, where the pins come taut`;
  }
  return `pinned out to ${p(s)} of the chart size; taut at ${bound === 'min' ? '≤ ' : ''}${p(natural)}`;
}
const [k, n] = process.argv[3].split('/').map(Number), out: any = {}, strip = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
for (const [q, s] of sources().entries()) { if (q % n !== k - 1) continue; try { const pat = s.load(); if (pat.graph.nodes.length > 9000) continue; const c = !pat.graph.pieces?.length && `${CACHE}/${s.name}.json`; let net: any, b: any; if (c && existsSync(c)) { b = JSON.parse(readFileSync(c, 'utf8')); if (b.nodes !== pat.graph.nodes.length) ({ net, b } = run(pat)); else { net = {}; b.convergence = { converged: b.converged }; } } else ({ net, b } = run(pat)); const f: any = b; const kind = X.pieceKind(pat.graph, analyzeFlatness(pat.graph, paramsFor(pat), { rule: 'v0.4.4' }), pat.meta.params);
  const head = strip(renderToStaticMarkup(h(V.BlockVerdict, { flat: f }))); let card: string;
  if ((V as any).BlockExplain) card = strip(renderToStaticMarkup(h((V as any).BlockExplain, { flat: f, kind })));
  else { const r = X.verdictReliability(f); card = `${r ? r.note + ' ' : ''}${plainFlatness(f.message)} ${X.pinsSentence(f, kind)} ${Math.round(f.needed * 100) === 0 ? 'Needs no stretch to block' : `Needs ${Math.round(f.needed * 100)} % stretch to block`}${f.s !== null ? ` (${pinnedOut(f.s, f.natural, f.naturalBound)})` : ''}.`; }
  let joins: string[] = []; if (net.project) { const Y = simulate(pat, paramsFor(pat), { gtolRound: 1e-3, gtolFinal: 1e-4 } as any).positions; joins = net.project.joins.map((J: any) => { const j = joinReport(net, Y, J); return `${j.verdict} | ${j.message}`; }); }
  out[`${s.set} ${s.name}`] = { verdict: b.verdict, s: b.shownS, needed: b.needed, head, card: strip(card).replace(/\s+([.;,)])/g, '$1'), joins, disagrees: b.disagrees }; console.log(q, s.name); } catch (e: any) { out[`${s.set} ${s.name}`] = { error: e.message.slice(0, 80) }; } writeFileSync(process.argv[2], JSON.stringify(out)); }
