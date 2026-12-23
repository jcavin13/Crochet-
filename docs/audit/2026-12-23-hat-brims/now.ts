// Every brim hat, its band and edge against the stitch counts, and the drop against the page's drawing. tsx now.ts [part of a name] [old: as before]
import { asked, brimOf, coneDrop, f, filled, grid, hatOf, surprises } from './lib';
const [pick, how] = process.argv.slice(2), old = how === 'old';
for (const [n, d] of [...grid(), ...surprises()].filter(([n]) => !pick || pick.split(',').some((p) => n.includes(p)))) {
  const h = hatOf(n, d), { r, X, ms, j } = filled(h, old ? {} : { brim: h.brim }), want = asked(h.plan), got = brimOf(h, X, r.axis), e = got.length - 1;
  console.log(n.padEnd(34), `band ${f(got[0].r / 5)} of ${f(want[0].r / 5)}; edge ${f(got[e].r / 5)} of ${f(want[e].r / 5)} cm (${f(100 * (got[e].r / want[e].r - 1))} %); drop ${f(-got[e].z)} mm (drawing ${f(-want[e].z)}, even cone ${f(coneDrop(h.plan))}); waves ${f(got[e].wave)}; ${j.converged() ? '' : 'NOT SETTLED '}${r.crossings ? `${r.crossings} CROSSINGS ` : ''}${f(ms, 0)} ms, ${j.filling.iterations} steps`);
}
