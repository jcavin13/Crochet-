// Random mixtures of choices: does every one compile without a word, at the size asked?
const A = process.env.APP!, T = await import(`${A}/src/core/animal/index.ts`) as any, { compilePattern } = await import(`${A}/src/core/notation/index.ts`);
let s = Number(process.env.SEED ?? 1); const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, one = (a: readonly any[]) => a[Math.floor(rnd() * a.length)];
const seen = new Map<string, number>(), N = Number(process.env.N ?? 600); let bad = 0; const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const sp = one(T.SPECIES), b = T.animal(sp), low = b.posture === 'low' || b.posture === 'arms';
  const d = { ...b, sizeCm: +(b.sizeCm * (0.8 + rnd())).toFixed(1), posture: low ? b.posture : one(['sitting', 'standing', 'fours']), ears: one(T.EARS), muzzle: one(T.MUZZLES), arms: one(T.ARMS), legs: one(T.LEGS), tail: one(T.TAILS), extras: T.EXTRAS.filter(() => rnd() < 0.3), eyes: one(['safety', 'stitched']), onePiece: rnd() < 0.3, proportions: Object.fromEntries(Object.keys(b.proportions).map((k) => [k, +(0.75 + 0.6 * rnd()).toFixed(2)])) };
  try {
    const p = T.planAnimal(d), c = compilePattern(p.text); let f = 0;
    for (const q of c.diagnostics) { f = 1; const k = `${q.code} ${q.message.replace(/[\d.]+/g, '#').replace(/Left |Right /g, '')}`; seen.set(k, (seen.get(k) ?? 0) + 1); if (seen.get(k) === 1) console.log(sp, d.posture, d.onePiece, d.ears, d.muzzle, d.arms, d.legs, d.tail, d.extras.join('+'), '|', q.message); }
    if (Math.abs(p.heightCm / d.sizeCm - 1) > 0.06) { f = 1; const k = 'height'; seen.set(k, (seen.get(k) ?? 0) + 1); if (seen.get(k)! < 4) console.log(sp, 'height', d.sizeCm, p.heightCm, JSON.stringify(d.proportions)); }
    bad += f;
  } catch (e) { bad++; const k = 'ERROR ' + (e as Error).message.slice(0, 90); seen.set(k, (seen.get(k) ?? 0) + 1); if (seen.get(k) === 1) console.log(sp, k); }
}
console.log('\n' + [...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}  ${k}`).join('\n')); console.log(N, 'mixtures,', bad, 'with a fault,', ((Date.now() - t0) / 1000).toFixed(0), 's');
