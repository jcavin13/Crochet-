/** The ideas as rows: which units stand where, and which rows are net, in every shape. */
import { fits, type Border } from './border';
import { diamonds, net, pines, plain, workFront, type Band } from './front';
import { wingNet, wingRow, type Below, type Cell } from './lattice';
import type { RowText } from './rows';
import { ShawlError, type ShawlDesign } from './types';

/**
 * Figures for a triangle, on squared paper whose rows run along the long edge and whose first column stands at the spine: `#` cloth,
 * `o` a cluster, anything else open. A figure comes again after as many squares either way, so its rows do too.
 */
const PICTURES = {
  diamonds: ['....#...', '...###..', '..#####.', '.###o###', '..#####.', '...###..', '....#...', '........'],
  lozenges: ['.....#....', '....###...', '...##.##..', '..##...##.', '.##..o..##', '..##...##.', '...##.##..', '....###...', '.....#....', '..........'],
  // (slim leaves with an open vein, two and two, that meet at their tips: a trellis)
  leaves: [
    '#..............#',
    '.##..........##.',
    '.####......####.',
    '..#.##....##.#..',
    '..##.#....#.##..',
    '...####..####...',
    '.....##..##.....',
    '.......##.......',
    '.......##.......',
    '.....##..##.....',
    '...####..####...',
    '..##.#....#.##..',
    '..#.##....##.#..',
    '.####......####.',
    '.##..........##.',
    '#..............#',
  ],
  steps: ['###...', '###...', '###...', '...###', '...###', '...###'],
  frames: ['########', '#......#', '#.####.#', '#.#oo#.#', '#.#oo#.#', '#.####.#', '#......#', '########'],
  star: ['......#.......', '.....###......', '..##.###.##...', '..#########...', '...#######....', '.####...####..', '#####.o.#####.', '.####...####..', '...#######....', '..#########...', '..##.###.##...', '.....###......', '......#.......', '..............'],
} as const;
const mod = (x: number, n: number) => ((x % n) + n) % n;
const draw = (rows: readonly string[], u: number, v: number): Cell => { const c = rows[mod(v, rows.length)][mod(u, rows.length)]; return c === '#' ? 'solid' : c === 'o' ? 'bead' : 'post'; };

/** How a triangle is filled: the unit `u` from the spine and `v` from the long edge, in row r = u + v; or a row of net. */
interface Wing { period: number; cell: (u: number, v: number) => Cell; net?: (r: number) => boolean; color: (r: number) => string | undefined }

const KEYS = ['A', 'B', 'C'];
/** Stripes, as many rows of each colour as said, over and over. */
const stripes = (d: ShawlDesign, widths: readonly number[]) => (r: number) => { if (d.colors.length < 2) return undefined; const w = widths.slice(0, widths.length), n = w.reduce((a, b) => a + b, 0); let x = r % n, k = 0; while (x >= w[k]) x -= w[k++]; return KEYS[k % d.colors.length]; };

function wing(d: ShawlDesign): Wing {
  const one = () => (d.colors.length > 1 ? 'A' : undefined), figure = (rows: readonly string[]): Wing => ({ period: rows.length, cell: (u, v) => draw(rows, u, v), color: one });
  switch (d.idea) {
    case 'net': return { period: 1, cell: () => 'bead', net: (r) => r > 1 && r % 6 !== 1, color: one };
    case 'clusters': return { period: 1, cell: () => 'solid', color: stripes(d, d.colors.length > 2 ? [4, 2, 2] : [3, 3]) };
    case 'bands': return d.form ? { period: 1, cell: () => 'solid', net: (r) => r > 2 && r % 7 >= 3, color: stripes(d, [3, 4]) }
      : { period: 8, cell: (u, v) => ((u + v) % 8 < 4 ? 'solid' : (u + v) % 8 === 5 ? 'bead' : 'post'), color: stripes(d, [4, 4]) };
    case 'diamonds': return figure(d.form ? PICTURES.lozenges : PICTURES.diamonds);
    case 'leaves': return figure(PICTURES.leaves);
    case 'steps': return figure(d.form ? PICTURES.frames : PICTURES.steps);
    case 'star': return figure(PICTURES.star);
    default: throw new ShawlError(`There is no ${d.idea} triangle.`);
  }
}

function bands(d: ShawlDesign): Band[] {
  const two = d.colors.length > 1, c = (k: number) => (two ? KEYS[k % d.colors.length] : undefined), a = c(0), b = c(1), crescent = d.shape === 'crescent';
  switch (d.idea) {
    case 'net': return [net(5, a), plain(1, 'bead', a)];
    case 'clusters': return d.colors.length > 2 ? [plain(4, 'solid', a), plain(2, 'solid', b), plain(2, 'solid', c(2))] : two ? [plain(4, 'solid', a), plain(2, 'solid', b)] : [plain(4, 'solid')];
    case 'bands': return d.form ? [plain(3, 'solid', a), net(4, b)] : [plain(4, 'solid', a), plain(2, 'post', b), plain(1, 'bead', b), plain(1, 'post', b)];
    case 'diamonds': return d.form ? [plain(1, 'post', a), diamonds(4, 7, 'solid', 'post', 'bead', a), plain(1, 'post', a), plain(1, 'solid', b)] : [plain(2, 'solid', b), plain(1, 'post', a), diamonds(3, 5, 'solid', 'post', undefined, a), plain(1, 'post', a)];
    case 'pineapples': if (!crescent) return [plain(4, 'post', a), plain(2, 'solid', b), plain(12, 'post', a), pines(a), plain(2, 'solid', b), plain(4, 'post', a)];
    // falls through
    default: throw new ShawlError(`There is no ${d.idea} ${d.shape}.`);
  }
}

/** The colour of the border: the second of two, the first of three. */
export const edgeColor = (d: Pick<ShawlDesign, 'colors'>): string | undefined => (d.colors.length < 2 ? undefined : d.colors.length > 2 ? 'A' : 'B');

/** The rows of the shawl before its border: about `count` of them, as many as the border fits. `turn`: how far a crescent bends. */
export function fillRows(d: ShawlDesign, count: number, border: Border, turn?: number): { rows: RowText[]; below: Below } {
  if (d.shape !== 'triangle') { const f = workFront(d.shape, bands(d), count, d.shape === 'crescent' ? 'dtr' : 'dc', (n) => fits(border, n, false), turn); return { rows: f.rows, below: f.below }; }
  const w = wing(d), rows: RowText[] = [];
  let below: Below | null = null;
  // the nearest number of rows that the border fits, and that does not end in the middle of a band
  const good = (n: number) => fits(border, n, true) && !(w.net && w.net(n - 1) && !w.net(n)) || (n > count + 7 && fits(border, n, true));
  let n = Math.max(6, count);
  while (!good(n)) n++;
  for (let r = 0; r < n; r++) {
    const x: { text: string; next: Below } = w.net?.(r) && below ? wingNet(below, 'tr') : wingRow(below, Array.from({ length: r + 1 }, (_, v) => w.cell(r - v, v)), 'tr', w.period), color = w.color(r);
    rows.push({ text: x.text, ...(color ? { color } : {}) });
    below = x.next;
  }
  return { rows, below: below! };
}
