// which choices change the pattern at all
const A = process.env.APP!, T = await import(`${A}/src/core/animal/index.ts`) as any;
const body = (d: any) => T.planAnimal(d).text.split('\n').filter((l: string) => !l.startsWith('colors:')).join('\n');
for (const s of T.SPECIES) {
  const b = T.animal(s), base = body(b), none: string[] = [];
  const t = (what: string, d: any) => { try { if (body(d) === base) none.push(what); } catch (e) { none.push(`${what}!`); } };
  for (const v of T.EARS) if (v !== b.ears) t(`ears ${v}`, { ...b, ears: v });
  for (const v of T.MUZZLES) if (v !== b.muzzle) t(`muzzle ${v}`, { ...b, muzzle: v });
  for (const v of T.ARMS) if (v !== b.arms) t(`arms ${v}`, { ...b, arms: v });
  for (const v of T.LEGS) if (v !== b.legs) t(`legs ${v}`, { ...b, legs: v });
  for (const v of T.TAILS) if (v !== b.tail) t(`tail ${v}`, { ...b, tail: v });
  for (const v of T.EXTRAS) t(`extra ${v}`, { ...b, extras: b.extras.includes(v) ? b.extras.filter((x: string) => x !== v) : [...b.extras, v] });
  for (const v of ['sitting', 'standing', 'fours']) if (v !== b.posture && !['low', 'arms'].includes(b.posture)) t(`posture ${v}`, { ...b, posture: v });
  t('onePiece', { ...b, onePiece: !b.onePiece });
  for (const k of Object.keys(b.proportions)) t(`prop ${k}`, { ...b, proportions: { ...b.proportions, [k]: 1.3 } });
  console.log(s, b.posture, '| no effect:', none.join(', '));
}
