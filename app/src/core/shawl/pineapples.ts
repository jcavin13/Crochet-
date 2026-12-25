/**
 * A round of pineapples for a half circle, on a row of 6 n + 1 spaces between two straight edges: a shell in the first space and
 * in every sixth from there, a fan between each two shells. The fan opens, then goes on in clusters, one fewer in every row,
 * down to a point. (Clusters, not the usual loops of sc and ch 3: those are half as high as the shells beside them, so the pineapple stays
 * small and hangs on long threads.) Each shell divides after three rows, and a mesh grows between its halves.
 */
import type { Even } from './lattice';
import type { RowText } from './rows';

/** How many spaces one pineapple takes, and the rows it has. */
export const PINEAPPLE_SPACES = 6, PINEAPPLE_ROWS = 9;
const S = '(2 dc, ch 2, 2 dc)', AT = 'in next ch-2 sp', MESH = 4;
const START = 'ch 3 (counts as dc)', END = 'dc in top of tch', begin = (n: number) => `ch ${3 + n} (counts as dc, ch ${n})`;

/** `room(r)`: how wide the piece is there for one pineapple and one shell, in stitches, in row r of these; `chain`: a chain's width in stitches. */
export function pineapples(below: Even, room: (r: number) => number, chain: number): { rows: RowText[]; next: Even } {
  const n = (below.spaces - 1) / PINEAPPLE_SPACES;
  if (!Number.isInteger(n) || n < 3 || below.half) throw new Error(`pineapples on ${below.spaces} spaces`);
  // what is left on either side of the pineapple, in chains; never as few as another space of the row has
  const side = (r: number, used: number, least: number) => `ch ${Math.max(least, Math.min(8, Math.round((room(r) - used) / 2 / chain / 0.9)))}`;
  const beads = (k: number, into: number) => [`cl in next ch-${into} sp`, ...(k > 2 ? [`(ch 2, cl in next ch-${into} sp) x${k - 1}`] : k > 1 ? [`ch 2, cl in next ch-${into} sp`] : [])].join(', ');
  const rows: RowText[] = [], say = (...parts: (string | string[])[]) => rows.push({ text: parts.flat().filter(Boolean).join(', ') }), some = (k: number, step: string) => Array<string>(k).fill(step);
  const off = 'sk next 2 dc', a = side(0, 14.4, 3), b = side(1, 16.6, 3);
  say(START, `${S} in next sp`, `*${a}, sc in next sp, ch 1, sk next sp, 7 dc in next sp, ch 1, sk next sp, sc in next sp, ${a}, ${S} in next sp* to end`, below.cloth ? 'sk next dc' : '', END);
  say(START, `${S} ${AT}`, `*${b}, sk next 3 sts, dc in next dc, (ch 1, dc in next dc) x6, ${b}, ${S} ${AT}* x${n}`, off, END);
  // What stands between two pineapples: a shell; the shell doubled; two shells; two shells with a mesh of k posts between them that
  // grows by one in each row. At the edges stands half of it. A wide half circle has less to fill, and begins to divide a row later
  const early = room(8) > 32 ? 1 : 0, W = MESH * chain * 0.8;
  for (let r = 2; r < PINEAPPLE_ROWS; r++) {
    const k = r - 5 + early, sc = 8 - r, pine = sc ? sc + (sc - 1) * 2 * chain : 0, lone = `${S} ${AT}`, post = `dc in next ch-${MESH} sp`;
    const mid = k < -2 ? lone : k === -2 ? `(2 dc, ch 2, 2 dc, ch 2, 2 dc) ${AT}` : k === -1 ? `${lone}, ch 1, ${lone}` : [lone, ...some(k, `ch ${MESH}, ${post}`), `ch ${MESH}`, lone].join(', ');
    const used = pine + (k < -2 ? 5.4 : k === -2 ? 8.8 : k === -1 ? 11.5 : 10.8 + k + (k + 1) * W), odd = k > 0 && k % 2 === 1, h = Math.max(0, k >> 1);
    const first = k < -1 ? [START, lone] : [begin(odd ? MESH : 1), ...some(h, `${post}, ch ${MESH}`), lone];
    // (the row below began with half a mesh as well: its first post is passed, or the two trebles of the shell there)
    const last = k < -1 ? [lone, off, END] : odd ? [lone, ...some(h, `ch ${MESH}, ${post}`), `ch ${MESH}`, h ? 'sk next dc' : off, END] : [lone, ...some(h, `ch ${MESH}, ${post}`), 'ch 1', h ? '' : off, END];
    const ch = sc ? side(r, used, 5) : side(r, used, 1).replace(/[5-9]/, '5'), body = sc ? `${ch}, ${beads(sc, r === 2 ? 1 : 2)}, ${ch}` : ch;
    say(first, `*${body}, ${mid}* x${n - 1}`, body, last);
  }
  // the spaces of the last row: two shells, the mesh and one between two shells to every pineapple
  const k = PINEAPPLE_ROWS - 6 + early;
  return { rows, next: { spaces: (k + 4) * n + (k % 2 ? 0 : 1), half: k % 2 === 0 } };
}
