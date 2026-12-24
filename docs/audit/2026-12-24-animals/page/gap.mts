// The clear space between the edge of an eye and the edge of the muzzle, on the solved animal: straight distance eye middle to the muzzle's seam ring.
const A = process.env.APP!, T = await import(`${A}/src/core/animal/index.ts`) as any, W = await import(`${A}/src/features/animals/work.ts`) as any;
const show = async (label: string, d: any) => { const a = await W.make(d, async () => true); if (!a.ok) return console.log(label, a.message); const { shape, plan, pattern } = a.made, toy = shape.report.toy, g = pattern.graph, X = shape.positions;
  const eye = toy.details.filter((x: any) => x.kind === 'eye').flatMap((x: any) => x.lines.map((l: any) => ({ at: l[0].at, mm: x.mm }))); const P = process.env.ALL ? null : g.pieces.find((p: any) => /Muzzle|Snout|Bill|Beak|Trunk/.test(p.name)); if ((!P || !eye.length) && !process.env.ALL) return console.log(label, 'none');
  let best = 1e9; for (let r = P.firstRound; r <= P.lastRound; r++) for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) for (const e of eye) best = Math.min(best, Math.hypot(X[3 * i] - e.at[0], X[3 * i + 1] - e.at[1], X[3 * i + 2] - e.at[2]) - e.mm / 2);
  console.log(label.padEnd(34), `eye ${eye[0].mm} mm, ${best.toFixed(1)} mm clear of the ${P.name}`); };
const [mode] = process.argv.slice(2);
if (mode === 'own') for (const s of T.SPECIES) await show(s, T.animal(s));
if (mode === 'large') for (const s of ['bear', 'bunny', 'cat', 'dog', 'fox', 'pig', 'mouse', 'elephant', 'dragon', 'penguin', 'duck']) { const d = T.animal(s); await show(`${s} muzzle 1.35 eyes 1.35`, { ...d, proportions: { ...d.proportions, muzzle: 1.35, eyes: 1.35 } }); await show(`${s} muzzle 1.15 eyes 1.3`, { ...d, proportions: { ...d.proportions, muzzle: 1.15, eyes: 1.3 } }); }
if (mode === 'seeds') for (const s of [945958, 852995, 947186, 638541, 734325, 273208]) { const d = T.randomAnimal(s); await show(`${s} ${d.species} m${d.proportions.muzzle} e${d.proportions.eyes} ${d.sizeCm} cm`, d); }
