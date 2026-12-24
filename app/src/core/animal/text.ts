/** The words of an animal's pattern. */
import { rewrite } from '../notation';
import { hookLabel } from '../amigurumi';
import { paramSetById } from '../params';
import { ROLE_KEY } from './looks';
import { ROLES, type AnimalPlan, type PieceRound } from './types';

const r1 = (x: number) => String(+x.toFixed(1));


function roundLines(rounds: readonly PieceRound[], notes: Record<number, string[]> = {}): string[] {
  const out: string[] = [];
  for (let i = 0; i < rounds.length;) {
    let j = i;
    while (j + 1 < rounds.length && rounds[j + 1].text === rounds[i].text && rounds[j + 1].count === rounds[i].count && rounds[j + 1].role === rounds[i].role && !notes[j + 2]) j++;
    // the last round stands by itself: it ends with "fasten off"
    if (j === rounds.length - 1 && j > i) j--;
    for (const n of notes[i + 1] ?? []) out.push(`# ${n}`);
    const changed = i === 0 || rounds[i - 1].role !== rounds[i].role;
    out.push(`${j > i ? `Rnds ${i + 1}-${j + 1}` : `Rnd ${i + 1}`}${changed ? ` (${ROLE_KEY[rounds[i].role]})` : ''}: ${rounds[i].text}${j === rounds.length - 1 ? ', fasten off' : ''}. (${rounds[i].count})`);
    i = j + 1;
  }
  return out;
}

export function animalText(p: AnimalPlan): string {
  const d = p.design, used = new Set(p.defs.flatMap((x) => x.rounds.map((r) => ROLE_KEY[r.role])));
  for (const s of p.sewing) for (const m of s.text.matchAll(/\bin ([ABCDEK])\b/g)) used.add(m[1]);
  const lines: string[] = [], g = `${r1(p.gauge.stitches)} sts x ${r1(p.gauge.rows)} rounds = 10 cm in sc`;
  const head: [string, string][] = [['title', d.title], ['terms', 'US'], ['notation', '2'], ['yarn', p.params.yarn_weight], ['hook', hookLabel(d.hookMm ?? p.params.hook_mm)]];
  if (paramSetById(p.params.id)) head.push(['params', p.params.id]);
  head.push(['colors', ROLES.filter((r) => used.has(ROLE_KEY[r])).map((r) => `${ROLE_KEY[r]} ${d.colours[r].name} ${d.colours[r].hex}`).join('; ')]);
  const how = `tall as it ${d.posture === 'sitting' ? 'sits' : 'stands'}`;
  head.push(['source', 'generated (animal builder)'], ['license', 'CC0-1.0'],
    ['notes', `About ${r1(p.heightCm)} cm ${how}, stuffed firmly${d.ears !== 'none' ? ', to the top of the head' : ''}. Gauge ${g} before stuffing (${p.measured ? 'your own' : 'estimated, make a swatch'}). Worked in a spiral, right side out; mark the first stitch of each round. Left and right are the animal's own.`]);
  for (const [k, v] of head) lines.push(`${k}: ${v}`);
  lines.push('',
    '# Work tightly: the stuffing must not show between the stitches. If it does, take a smaller hook. The animal then comes out a little smaller, all its parts alike.',
    '# Leave a long end at every open edge and sew with it. Pin every part in place and look from the front before you sew.');
  if (p.defs.some((x) => x.rounds.some((r) => r.text.includes('bobble')))) lines.push('# A bobble is 5 dc closed together in one stitch (UK: 5 tr). Push each one out to the right side, and work the stitch after it tightly.');
  for (const x of p.defs) {
    lines.push('', `piece ${x.name}:`, ...x.before.map((b) => `# ${b}`), ...roundLines(x.rounds, x.notes), ...(x.after ?? []).map((b) => `# ${b}`));
  }
  lines.push('');
  for (const x of p.makes) lines.push(`make ${x.name}: ${x.def}.`);
  lines.push('', `# Sewing up. The start of the rounds lies ${d.posture === 'fours' ? 'at the back of the head and underneath the body' : 'at the back'}, where the small step of the spiral does not show; the ${d.posture === 'fours' ? 'front of the head and the middle of the back lie' : 'front lies'} opposite.`,
    '# In a spiral the start wanders to one side as you go up, by how much depends on your hand. So lay a thread up that middle line first, and set the parts from it by the rounds and the distances given here. The stitch numbers are for a spiral that wanders very little.');
  if (p.sewing.some((s) => s.text.startsWith('eye'))) lines.push(d.eyes === 'stitched'
    ? '# Embroidered eyes: the choice for children under 3, who could swallow safety eyes. Sew every other part on firmly, too.'
    : '# Safety eyes are not for children under 3: they can come off and be swallowed. Embroider the eyes for them.');
  for (const s of p.sewing) { for (const b of s.say ?? []) lines.push(`# ${b}`); lines.push(s.text); }
  return `${lines.join('\n')}\n`;
}

/** The pattern in US or UK terms, its notes included. */
export function animalInTerms(text: string, terms: 'US' | 'UK'): string {
  if (terms === 'US') return text;
  return rewrite(text, { terms }).replace('= 10 cm in sc before', '= 10 cm in dc before').replace('A bobble is 5 dc closed together in one stitch (UK: 5 tr).', 'A bobble is 5 tr closed together in one stitch.');
}
