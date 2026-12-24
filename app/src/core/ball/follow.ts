/**
 * For tests only: a ball's round read as a person with a hook reads it, without the app's own compiler. Every place named has to be the next one
 * there; a loop that is passed over has to be named (but not in the middle of stitches taken together), stitches on the way to a loop need not be.
 * The round it makes is counted.
 */
export interface Made { /** the round's stitches in order, each with the chains after it */ sts: { type: string; ch: number; colour: string }[]; /** the thread in hand at the end */ hand: string }
type Place = { st: number } | { len: number; st: number };

/** `a, (b, c) in d, *e, f* x3` → its steps; commas inside brackets and stars do not part them. */
function steps(text: string): string[] {
  const out: string[] = []; let from = 0, deep = 0, star = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') deep++; else if (c === ')' || c === ']') deep--; else if (c === '*') star = !star;
    if (i === text.length || (c === ',' && !deep && !star)) { const s = text.slice(from, i).trim(); if (s) out.push(s); from = i + 1; }
  }
  return out;
}

/** The round `text` worked on `below` (null: into a ring). Throws where it cannot be followed. */
export function follow(text: string, below: Made | null, colour = 'A'): Made {
  // the places below, from the stitch the join was made in; that one comes round again at the end
  const places: Place[] = [], sts: Made['sts'] = [];
  below?.sts.forEach((s, st) => { places.push({ st }); if (s.ch) places.push({ len: s.ch, st }); });
  let at = 0, used = false, ink = colour, start = true, legs = 0, round = false, viaLoop = false;
  const no = (why: string): never => { throw new Error(`${why} — "${text.slice(0, 60)}…", place ${at} of ${places.length}`); };
  const isLoop = (p: Place | undefined): p is { len: number; st: number } => !!p && 'len' in p;
  const next = (): Place => { const k = at + 1; if (k < places.length) { at = k; return places[k]; } if (k === places.length && !used) { at = k; round = true; return places[0]; } return no('nothing is left to work into'); };
  const nextSt = () => { const p = next(); if (isLoop(p)) no(`a ch-${p.len} loop is in the way`); };
  const nextLeg = () => { let p = next(); while (isLoop(p)) p = next(); };
  const nextLoop = (len: number) => { let p = next(); while (!isLoop(p)) p = next(); if (p.len !== len) no(`the next loop has ${p.len} chains, not ${len}`); };
  const sameSt = () => { if (at === 0) used = true; };
  const make = (type: string, n = 1) => { for (let k = 0; k < n; k++) sts.push({ type, ch: 0, colour: ink }); start = false; };
  const chain = (n: number) => { if (!sts.length) no('a loop before any stitch'); sts[sts.length - 1].ch += n; };
  const NAME = '(?:sc|hdc|dc|tr|dtr|puff|\\d-dc cl)';
  const group = (body: string) => { for (const s of steps(body)) { const c = /^ch (\d+)$/.exec(s), m = new RegExp(`^(\\d+ )?(${NAME})$`).exec(s); if (c) chain(+c[1]); else if (m) make(m[2], +(m[1] ?? 1)); else if (s !== 'picot') no(`what is "${s}"?`); } };
  const run = (s: string): void => {
    let m: RegExpExecArray | null;
    if ((m = /^\*(.*)\* x(\d+)$/.exec(s)) || (m = /^\[(.*)\] x(\d+)$/.exec(s))) { for (let k = 0; k < +m[2]; k++) steps(m[1]).forEach(run); return; }
    if (s === 'mr' || s === 'join' || s === 'fasten off') return;
    if ((m = /^change to ([A-Z])$/.exec(s))) { ink = m[1]; return; }
    if ((m = /^ch \d+ \(counts as (\w+)\)$/.exec(s))) { sameSt(); if (m[1] === 'leg') legs = 1; else make(m[1]); return; }
    if ((m = /^ch (\d+)$/.exec(s))) { if (start) return; chain(+m[1]); return; } // (a chain before the first stitch only lifts the hook)
    if ((m = /^sl st in next (?:(\d+) sts|st)$/.exec(s))) { for (let k = 0; k < +(m[1] ?? 1); k++) nextSt(); return; }
    if ((m = /^sl st in next ch-(\d+) sp$/.exec(s))) { nextLoop(+m[1]); viaLoop ||= start; return; }
    if ((m = /^sk next (?:(\d+) sts|st)$/.exec(s))) { for (let k = 0; k < +(m[1] ?? 1); k++) nextSt(); return; }
    if ((m = /^sk next (?:(\d+) )?ch-(\d+) sps?$/.exec(s))) { for (let k = 0; k < +(m[1] ?? 1); k++) nextLoop(+m[2]); return; }
    if ((m = /^(dc|tr)2tog \(in same st, in next st\)$/.exec(s))) { sameSt(); nextLeg(); make(m[1]); return; }
    if ((m = /^(dc|hdc|sc|tr)(\d+)tog$/.exec(s))) { for (let k = 0; k < +m[2]; k++) nextLeg(); legs = 0; make(m[1]); return; }
    if ((m = new RegExp(`^(\\d+ )?(${NAME}) in (?:each of )?next (\\d+) sts$`).exec(s))) { for (let k = 0; k < +m[3]; k++) { nextSt(); make(m[2], +(m[1] ?? 1)); } return; }
    const where = /^(.*) in (ring|same st|same sp|next st|next ch-(\d+) sp)(?: x(\d+))?$/.exec(s);
    if (!where) return no(`what is "${s}"?`);
    for (let k = 0; k < +(where[4] ?? 1); k++) {
      if (where[2] === 'next st') nextSt(); else if (where[3]) nextLoop(+where[3]); else if (where[2] === 'same st') sameSt();
      if (/^\d-dc cl$/.test(where[1])) legs = 0; // (the chain at the start is its first leg)
      group(where[1].replace(/^\((.*)\)$/, '$1'));
    }
  };
  steps(text).forEach(run);
  if (legs) no('a stitch is left half done');
  // nothing may be left over; but the stitches between the last loop and the one the round began in are passed over like any on the way to a loop
  const rest = places.slice(at + 1).concat(below && !used && !round ? [places[0]] : []);
  const together = steps(text).filter((s) => !/^(mr|join|fasten off|ch \d+( \(counts as leg\))?)$/.test(s)).every((s) => /^\*?(dc|tr)\d+tog/.test(s));
  // (a last round of stitches taken together is drawn up with the thread's end, and what loops there are with it)
  if ((!together && rest.some((p) => isLoop(p))) || (rest.length && !viaLoop && !together && !isLoop(places[at]))) no(`${rest.length} places are left over`);
  return { sts, hand: ink };
}

/** The count at the end of a round, checked against what was made. Returns what is wrong, or nothing. */
export function miscount(r: Made, counted: string): string | null {
  const loops = new Map<number, number>(); for (const s of r.sts) if (s.ch) loops.set(s.ch, (loops.get(s.ch) ?? 0) + 1);
  const said = [...counted.matchAll(/(\d+) ch-(\d+) sps?/g)].map((m) => [+m[2], +m[1]] as const), sts = +/^\((\d+)/.exec(counted)![1];
  if (sts !== r.sts.length) return `${r.sts.length} stitches, not ${sts}`;
  if (said.length !== (counted.includes('sp') ? loops.size : 0) && counted.includes('sp')) return `${loops.size} kinds of loops, not ${said.length}`;
  for (const [len, n] of said) if (loops.get(len) !== n) return `${loops.get(len) ?? 0} ch-${len} loops, not ${n}`;
  return null;
}

export interface Read { n: number; text: string; counted: string; /** the letter after the number, if there is one */ letter?: string }
/** The rounds of the first piece as they stand in the file. */
export function roundsIn(file: string): Read[] {
  return [...file.split('piece Second half:')[0].matchAll(/^Rnd (\d+)(?: \(([AB])\))?: (.*)\. (\(\d+[^()]*\))$/gm)].map((m) => ({ n: +m[1], text: m[3], counted: m[4], ...(m[2] ? { letter: m[2] } : {}) }));
}
/** A whole file followed round by round; the rounds made. */
export function followed(file: string): (Made & Read)[] {
  const out: (Made & Read)[] = [];
  for (const r of roundsIn(file)) { const last = out[out.length - 1] ?? null, made = follow(r.text, last, r.letter ?? last?.hand), bad = miscount(made, r.counted); if (bad) throw new Error(`Rnd ${r.n}: ${bad}`); out.push({ ...made, ...r }); }
  return out;
}
