// A blanket's written pattern taken apart for reading (app/PatternToRead.tsx). It differs from the other designers' in two ways: its parts
// stand under lines of their own ("# Body", "# Border"), and a blanket from squares lists every square, every seam and where each one lies.
import type { ReadPart, ReadStep, ReadText } from '@/app/PatternToRead';

/** The names of the parts, as they are read. */
export const PART_NAMES: Record<string, string> = { Body: 'The rows', Border: 'The border', Rounds: 'The rounds', Edge: 'The edge', Foundation: 'The foundation', Pattern: 'The pattern' };
export const EACH = 'Each one', SEAMS = 'The seams', PLACES = 'Where each one lies';
const ROUND = /^(Foundation|(?:Rnds?|Rows?) [\d-]+(?: \((?:odd|even)\))?)(?: \(([A-Z][A-Z0-9]*)\))?: (.*)$/;

const round = (label: string, text: string, thread?: string): ReadStep => {
  const words = /^(.*[^\s]) (\([^()]*\))(\s*Fasten off\.)?$/.exec(text);
  return { kind: 'round', label, ...(words ? { text: words[1] + (words[3] ?? ''), count: words[2] } : { text }), ...(thread ? { thread } : {}) };
};

/** "Motif 4 at 62.4,187.2" of every square: its row from the top and its place from the left, worked out from where its middle lies. */
export function placesOf(assembly: string): { name: string; at: string; row: number; place: number }[] {
  const all = [...assembly.matchAll(/(Motif \d+) at (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,-?\d+(?:\.\d+)?)?/g)].map((m) => ({ name: m[1], at: m[0].slice(m[0].indexOf(' at ') + 4), x: +m[2], y: +m[3] }));
  const near = (a: number, b: number) => Math.abs(a - b) < 1, tops: number[] = [];
  for (const y of all.map((m) => m.y).sort((a, b) => a - b)) if (!tops.length || !near(tops[tops.length - 1], y)) tops.push(y);
  const rows = tops.map((t) => all.filter((m) => near(m.y, t)).sort((a, b) => a.x - b.x));
  const spot = new Map(rows.flatMap((r, i) => r.map((m, j) => [m.name, { row: i + 1, place: j + 1 }] as const)));
  return all.map(({ name, at }) => ({ name, at, ...spot.get(name)! }));
}

/** Which side is which: the pattern numbers them, and lays every square straight and every hexagon with a point up. */
function sidesOf(text: string): string[] {
  const shape = /^shape: (\w+)$/m.exec(text)?.[1], turned = / at -?[\d.]+,-?[\d.]+,(-?[\d.]+)/.exec(text)?.[1];
  if (shape === 'square' && turned === undefined) return ['The sides, as each one lies: side 1 is at the bottom, side 2 on the right, side 3 at the top, side 4 on the left.'];
  if (shape === 'hexagon' && turned === '-30') return ['The sides, as each one lies with a point up: side 1 is at the bottom right, side 2 on the right, side 3 at the top right, side 4 at the top left, side 5 on the left, side 6 at the bottom left.'];
  return [];
}

/** The text taken apart: every line of it is in here, in its order. */
export function readBlanket(text: string): ReadText {
  // the lines at the head end with the first empty one
  const all = text.split('\n'), out: ReadText = { before: [], parts: [], after: [] }, body = all.slice(Math.max(0, all.findIndex((l) => !l.trim())));
  let wait: string[] = [], seams = 0;
  const part = (name: string, lead: string[] = []): ReadPart => { const p: ReadPart = { name, make: 1, lead: [...wait, ...lead], steps: [] }; wait = []; out.parts.push(p); return p; };
  const now = () => out.parts[out.parts.length - 1] ?? part(PART_NAMES.Pattern), named = (name: string, lead: () => string[]) => (out.parts.length && now().name === name ? now() : part(name, lead()));
  const add = (p: ReadPart, s: ReadStep) => { p.steps.push(...wait.map((t): ReadStep => ({ kind: 'note', text: t })), s); wait = []; };
  for (let i = 0; i < body.length; i++) {
    const l = body[i]; if (!l.trim()) continue;
    const head = /^# (\w+)$/.exec(l), note = /^#\s?(.*)$/.exec(l), piece = /^piece (.+):$/.exec(l), make = /^make (Motif \d+): (.+)$/.exec(l), seam = /^seam(?: \(([A-Z][A-Z0-9]*)\))?: (.+)$/.exec(l), r = ROUND.exec(l);
    if (head && PART_NAMES[head[1]]) part(PART_NAMES[head[1]]);
    else if (note) {
      if (/^Seam line /.test(note[1])) named(SEAMS, () => sidesOf(text));
      // "# Rnd 2: Shell edging" says of the round below what it is
      const of = /^(?:Rnd|Row) (\d+): (.+)$/.exec(note[1]), next = ROUND.exec(body[i + 1] ?? ''); wait.push(of && next && next[1].split(' ')[1] === of[1] ? of[2] : note[1]);
    } else if (piece) part(piece[1]);
    else if (make) {
      const p = named(EACH, () => (/ colours /.test(text) ? ['“A=C” means: where the rounds say A, take colour C. Where nothing is said, take the colours as the rounds have them.'] : []).concat(/ joining side /.test(text) ? sidesOf(text) : [])); out.parts[0].make = p === out.parts[0] ? 1 : p.steps.length + 1;
      add(p, round(make[1], make[2]));
    } else if (seam) { const p = named(SEAMS, () => []); add(p, { kind: 'round', label: `Seam ${++seams}`, text: seam[2], ...(seam[1] ? { thread: seam[1] } : {}) }); } else if (/^assembly: /.test(l)) {
      let whole = l; while (/^\s+\S/.test(body[i + 1] ?? '')) whole += body[++i];
      const p = part(PLACES, ['The rows are counted from the top, the places from the left. In brackets: how far its middle is from the left and from the top, in mm.']);
      for (const m of placesOf(whole)) add(p, { kind: 'round', label: m.name, text: `row ${m.row}, place ${m.place}`, count: `(${m.at})` });
    } else if (r) add(now(), round(r[1], r[3], r[2]));
    else add(now(), { kind: 'line', text: /^shape: /.test(l) ? `S${l.slice(1)}` : l });
  }
  out.after.push(...wait.map((t): ReadStep => ({ kind: 'note', text: t })));
  return out;
}
