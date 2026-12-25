/** The written pattern of a lace shawl. */
import { print, parse, copyIn } from '../notation';
import { paramSetById, type ParamSet } from '../params';
import { foldRows, type RowText } from './rows';
import { YARNS, type Measures, type ShawlDesign } from './types';

/** Lengths as they are said, in the pattern and in the blocking plan alike: whole centimetres; from pin to pin, half ones. */
export const cm = (x: number) => String(Math.round(x));
export const halfCm = (x: number) => String(Math.round(2 * x) / 2);
export const paramsOf = (d: Pick<ShawlDesign, 'yarn'>): ParamSet => { const s = paramSetById(YARNS.find((y) => y.id === d.yarn)!.params); if (!s) throw new Error(`no stitch sizes for ${d.yarn}`); return s; };

/** How the three shapes begin, grow and are kept straight, in the words a pattern needs. */
const START: Readonly<Record<ShawlDesign['shape'], string>> = {
  triangle: 'Begin in the middle of the long edge, at the neck. Rows run from one end of the long edge down to the spine and up to the other end; turn after every row. The spine is the ch-2 sp in the middle of each row (a longer one in rows of net): mark it.',
  'half circle': 'Begin in the middle of the straight edge, at the neck. Rows run round it from one end of the straight edge to the other; turn after every row.',
  crescent: 'Begin in the middle of the top edge, at the neck. Rows run from wing to wing; turn after every row.',
};
const GROW: Readonly<Record<ShawlDesign['shape'], string>> = {
  triangle: 'Every row has two groups or loops more than the last one, one in each wing; there are always as many before the spine as after it. The tr at both ends keep the long edge as long as the rows need it: do not work them tightly.',
  'half circle': 'Rows with two groups in some spaces are the increase rows. The rows between them have the same number of groups, or half a group at either end instead of a whole one.',
  crescent: 'Two groups in the first space of a row draw the wings out; two groups in some of the other spaces make the lower edge longer than the upper one. The dtr at both ends keep the top edge loose.',
};

/** The rows with what they count to: a row by itself its own number of stitches, a block of repeated rows its last one's. */
export function rowLines(rows: readonly RowText[], counts: readonly number[]): string[] {
  let r = 0;
  return foldRows(rows).map((l) => {
    const m = /^Rows? (\d+)(?:-(\d+))?/.exec(l);
    if (!m) return l;
    r = Number(m[2] ?? m[1]);
    return `${l} (${counts[r - 1]})`;
  });
}

export interface Made { design: ShawlDesign; rows: readonly RowText[]; /** the border's rows among them */ borderRows: number; counts: readonly number[]; size: Measures; loose: Measures; /** metres and grams to buy */ metres: number; grams: number; points: number; pointed: boolean; /** cm from pin to pin along the lower edge */ apart: number }

/** Blocking, step by step. */
export function blockingSteps(p: Pick<Made, 'design' | 'size' | 'points' | 'pointed' | 'apart'>): string[] {
  const { shape } = p.design, { span, depth, rise, neck } = p.size, n = p.points - 2 - (shape === 'triangle' ? 1 : 0), apart = halfCm(p.apart);
  return [
    'Weave the ends in, but do not cut them yet. Soak the shawl in cool water for a quarter of an hour, press the water out in a towel; do not wring it.',
    shape === 'crescent' ? `Thread a flexible blocking wire through the end stitch of every row along the top edge, or pin every other one. Lay it in an even curve from either tip to the neck, the tips ${cm(span)} cm apart${rise >= 0.5 ? ` and ${cm(rise)} cm higher than the middle of the neck` : ''}.${neck >= 0.5 ? ` There, where you began, the edge rises a little: the middle stands ${cm(neck)} cm above the lowest places on either side of it.` : ''}`
      : `Thread a blocking wire through the end stitch of every row along the long edge, or pin every other one. Lay it straight, ${cm(span)} cm from tip to tip, its row ends evenly spread, and pin its ends.`,
    shape === 'triangle' ? `Pin the end of the spine ${cm(depth)} cm straight down from the middle of the long edge; the spine lies straight.` : `Pin the middle of the lower edge ${cm(depth)} cm straight down from the middle of the ${shape === 'crescent' ? 'neck' : 'straight edge'}.`,
    p.pointed ? `Put a pin in each of the ${n} points of the lower edge, about ${apart} cm apart, one on the left and its twin on the right in turn, all pulled out to the same line.` : `Pin the lower edge every ${apart} cm, one pin on the left and its twin on the right in turn, all on the same line.`,
    'Let it dry completely before you take the pins out. Then cut the ends.',
  ];
}

export function shawlText(p: Made): string {
  const d = p.design, set = paramsOf(d), yarn = YARNS.find((y) => y.id === d.yarn)!, { span, depth } = p.size, body = p.rows.length - p.borderRows, keys = ['A', 'B', 'C'];
  // how high a row begins, as its last stitch: dc 3, tr 4, dtr 5 chains
  const top = { 'half circle': '3rd', triangle: '4th', crescent: '5th' }[d.shape], has = (w: string) => p.rows.some((r) => new RegExp(`\\b${w}\\b`).test(r.text));
  const lines = [
    `title: ${d.title}`, 'terms: US', 'notation: 2', `yarn: ${set.yarn_weight}`, `hook: ${set.hook_mm}mm`, `params: ${set.id}`,
    `colors: ${d.colors.map((c, k) => `${keys[k]} ${c.name} ${c.hex}`).join('; ')}`, 'source: generated (lace shawl designer)', 'license: CC0-1.0', '',
    `# ${d.shape === 'half circle' ? 'A half circle' : `A ${d.shape}`}, about ${cm(span)} cm from tip to tip and ${cm(depth)} cm deep at the middle when it is pinned out; perhaps ${cm(p.loose.span)} by ${cm(p.loose.depth)} cm before. The sizes are worked out from usual stitch sizes, not measured: make a swatch, pin it out, and add or leave out rows.`,
    `# Yarn: about ${p.metres} m of ${yarn.name === 'DK' ? 'DK' : yarn.name.toLowerCase()} weight, ${p.grams} g, with a tenth to spare. An estimate, 20 % more or less.`,
    `# ${START[d.shape]} Row 1 is the right side.`,
    `# ${GROW[d.shape]}`,
    `# The number at the end of a row is its stitches, the turning chain as one, chains not counted; after a row that repeats others it is the last row's. "sp" is any chain space, long or short.`,
    `# mr: magic ring. tch: the turning chain; its top is the last of the chains that stand for a stitch, as a rule the ${top}.${has('cl') ? ' cl: 3 dc in the same place, drawn together.' : ''}${has('picot') ? ' picot: ch 3, sl st in the top of the stitch before it.' : ''}`,
    ...(d.colors.length > 1 ? ['# The letter after the number of a row is its colour. Draw the last loop of the row before through with the new yarn, and carry the other one up the edge when it is wanted again within a few rows.'] : []), '',
  ];
  lines.push(...rowLines(p.rows, p.counts));
  lines.push('Fasten off.', '', `# Rows 1 to ${body} are the shawl, ${p.borderRows > 1 ? `the last ${p.borderRows} its border` : 'the last one its border'}.`, '# Blocking', ...blockingSteps(p).map((s, k) => `# ${k + 1}. ${s}`));
  return lines.join('\n') + '\n';
}

/** The pattern in UK terms, its notes too, line for line. */
export function inTerms(text: string, terms: 'US' | 'UK'): string {
  if (terms === 'US') return text;
  // (the printer puts "fasten off" into the last row; here it keeps its own line)
  const plain = (l: string) => l.trim() !== '' && !l.startsWith('#') && l !== 'Fasten off.', lines = text.split('\n'), made = print(parse(text).ast, { terms }).split('\n').filter(plain).map((l) => l.replace(/, fasten off(?=\.)/, ''));
  if (made.length !== lines.filter(plain).length) throw new Error('This pattern cannot be written in UK terms.');
  let k = 0;
  return lines.map((l) => (plain(l) ? made[k++] : copyIn(l, terms))).join('\n');
}
