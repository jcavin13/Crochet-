// Crochet along: the counter counts in steps, the graph in stitches. Here the two are held against
// each other at every place of every pattern the app has: corpus, projects, presets, pixel grids,
// fixtures, examples and the lace ornaments.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { compilePattern } from '../notation/index';
import type { Item } from '../notation/ast';
import type { Pattern } from '../graph/types';
import {
  astRounds, buildSteps, GRANULARITIES, migrateProgress, newProgress, next, patternAst, prev, setGranularity, type CounterProgress, type StepList,
} from '../counter/index';
import { advance, back, inWords, intoOf, leftOver, placeAt, positionAt, roundEnd, RUN_MIN, sayPlace, startingChainSaid, whereToLook } from './index';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
function files(dir: string): string[] {
  return readdirSync(`${root}${dir}`).flatMap((f) => { const p = `${dir}/${f}`; return statSync(`${root}${p}`).isDirectory() ? files(p) : f.endsWith('.cro') ? [p] : []; });
}
const compile = (text: string): Pattern => { const r = compilePattern(text); if (!r.pattern) throw new Error(r.diagnostics[0]?.message); return r.pattern; };
const read = (p: string) => compile(readFileSync(`${root}${p}`, 'utf8'));

interface One { name: string; p: Pattern; group: StepList }
const all: One[] = [];
beforeAll(() => {
  for (const f of ['data', 'spec/fixtures', 'spec/examples', 'app/src/core/form/recorded'].flatMap(files).sort()) { const p = read(f); all.push({ name: f, p, group: buildSteps(p, { granularity: 'group' }) }); }
}, 180_000);

/* ---------------------------------------------------------------- an independent reader of step texts */

function clauses(text: string): string[] {
  const out: string[] = [];
  let d = 0, from = 0;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if ('(['.includes(c)) d++; else if (')]'.includes(c)) d--; else if (c === ',' && !d) { out.push(text.slice(from, i).trim()); from = i + 1; } }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}
const close = (t: string) => { let d = 0; for (let i = 0; i < t.length; i++) { if ('(['.includes(t[i])) d++; else if (')]'.includes(t[i]) && --d === 0) return i; } return -1; };
/** How many stitches and chains a step text tells one to make; undefined: "each ch of ring" does not say how many. */
function told(text: string): number | undefined {
  let n = 0;
  for (const c0 of clauses(text)) {
    const c = c0.replace(/ \(reverse (sc|dc) — .*\)$/, '');
    if (/^(sk|miss|turn|do not turn|don't turn|without turning|magic ring|fasten off|working|drop (cord|ring)|padding ring|pr|leaving|leave|along)\b/.test(c) && !c.startsWith('drop loop')) continue;
    if (c === 'join' || c === 'join to form ring' || / to join$/.test(c) || /to form ring$/.test(c)) { n++; continue; }
    if (c.startsWith('(')) {
      const e = close(c), tail = c.slice(e + 1), k = told(c.slice(1, e));
      if (k === undefined) return undefined;
      n += k * Number(/ x(\d+)$/.exec(tail)?.[1] ?? 1) * Number(/ (?:each of )?next (\d+) /.exec(tail)?.[1] ?? 1);
      continue;
    }
    const ch = /^ch(?: (\d+))?( \(.*\))?$/.exec(c);
    if (ch) { n += Number(ch[1] ?? 1); continue; }
    if (/ each ch of /.test(c)) { const s = /next ch-(\d+) sp/.exec(c); if (!s) return undefined; n += Number(/^(\d+) /.exec(c)?.[1] ?? 1) * Number(s[1]); continue; }
    const many = /^(\d+) /.exec(c);
    let r = many ? c.slice(many[0].length) : c, per = 1;
    const shell = /^(\d+)-\w+ shell/.exec(r);
    if (/^(\w+ )?inc\b/.test(r)) per = 2; else if (shell) per = Number(shell[1]); else if (/^shell/.test(r)) per = 5; else if (/^v-st/.test(r)) per = 3; else if (/^clones knot/.test(r)) per = 2;
    // the legs of a decrease, and what an increase is, are no further stitches
    r = r.replace(/\((?:\d+ legs? )?in .*\)$/, '').replace(/^((?:\w+ )?inc) \(2 .* in next st\)/, '$1');
    per *= Number(/ x(\d+)$/.exec(r)?.[1] ?? 1);
    const places = / next (\d+) /.exec(r), tog = /(\d+)tog /.exec(r);
    if (places && !/between/.test(r) && tog?.[1] !== places[1]) per *= Number(places[1]);
    n += Number(many?.[1] ?? 1) * per;
  }
  return n;
}

describe('steps and stitches agree at every place of every pattern', () => {
  it('there are patterns of every kind', () => {
    expect(all.length).toBeGreaterThanOrEqual(500);
    expect(all.some((a) => a.p.graph.pieces)).toBe(true);
    expect(all.some((a) => a.p.graph.rounds.some((r) => r.reversed))).toBe(true);
    expect(all.some((a) => a.p.graph.rounds.some((r) => r.short))).toBe(true);
  });

  it('by stitch, by group and by round: the steps of a round are exactly its stitches, in working order, none twice, none missing', () => {
    let steps = 0;
    for (const { name, p, group } of all) for (const g of GRANULARITIES) {
      const L = g === 'group' ? group : buildSteps(p, { granularity: g });
      p.graph.rounds.forEach((R, r) => {
        if (R.first < 0) return;
        let at = R.first;
        for (let k = L.rounds[r].firstStep; k <= L.rounds[r].lastStep; k++) {
          const s = L.steps[k];
          if (s.first !== at || s.last < s.first || s.round !== r) throw new Error(`${name} ${R.label} (${g}): step ${k} begins at ${s.first}, not ${at}`);
          at = s.last + 1; steps++;
        }
        if (at !== R.last + 1) throw new Error(`${name} ${R.label} (${g}): the steps end at ${at - 1}, the round at ${R.last}`);
      });
    }
    expect(steps).toBeGreaterThan(800_000);
  });

  it('tap after tap from the first stitch to the last: now, done, next and the place of the hook', () => {
    let taps = 0;
    for (const { name, p, group: L } of all) {
      const g = p.graph, N = g.nodes.length;
      let at = 0;
      for (;;) {
        const pl = placeAt(L, g, at);
        if (at >= N) { expect(pl.finished).toBe(true); break; }
        const fail = (what: string) => { throw new Error(`${name} at ${at}: ${what}`); };
        if (!pl.now || !pl.whole || pl.done !== at || pl.now.first !== at) return fail('does not begin where the last tap ended');
        if (pl.now.last < at || pl.now.last > pl.whole.last || g.nodes[pl.now.last].round !== g.nodes[at].round) return fail('runs over the end of its step or round');
        if (pl.whole.last + 1 < N ? pl.next?.first !== pl.whole.last + 1 : pl.next) return fail('what comes next is not the stitch after it');
        // every place the stitches go into is marked, once
        const want = new Set<string>();
        for (let i = at; i <= pl.now.last; i++) for (const a of g.nodes[i].into) if (!('node' in a && a.node >= at && a.node <= pl.now.last)) want.add(JSON.stringify(a));
        const got = pl.into.map((x) => JSON.stringify(x.anchor));
        if (new Set(got).size !== got.length || got.length > want.size || [...want].some((w) => !intoOf(g, pl.now!).some((x) => JSON.stringify(x.anchor) === w) && !/around/.test(w))) return fail('the places the hook goes into are not marked');
        at = pl.now.last + 1; taps++;
      }
    }
    expect(taps).toBeGreaterThan(200_000);
  });

  it('what a step says is what it makes: the number of stitches in its text', () => {
    let read = 0, open = 0;
    for (const { name, group: L } of all) for (const s of L.steps) {
      if (s.join) continue;
      const n = told(s.text);
      if (n === undefined) { open++; continue; }
      if (n !== s.last - s.first + 1) throw new Error(`${name} step ${s.index}: "${s.text}" says ${n}, the graph has ${s.last - s.first + 1}`);
      read++;
    }
    expect(read).toBeGreaterThan(200_000);
    expect(open).toBeLessThan(40);
  });

  it('no skipped stitch is left unsaid: each "sk" of a round is in its steps, as often as it is worked', () => {
    // (it was not, once: a "sk" after a shell, after a repeat or beside a change of colour got lost)
    const skips = (items: readonly Item[]): number => items.reduce((n, it) => {
      if (it.kind === 'skip') return n + 1;
      if (it.kind !== 'repeat' && !(it.kind === 'group' && !it.target)) return n;
      return n + skips(it.items) * (it.times?.kind === 'n' ? it.times.n : 1);
    }, 0);
    let rounds = 0;
    for (const { name, p, group: L } of all) {
      const by = new Map(astRounds(patternAst(p)!).map((r) => [r.label.span.line, r]));
      p.graph.rounds.forEach((R, r) => {
        const ast = R.src && by.get(R.src.line);
        if (R.first < 0 || !ast || ast.label.range) return;
        const endless = (items: readonly Item[]): boolean => items.some((i) => (i.kind === 'repeat' || (i.kind === 'group' && !i.target)) && ((i.times && i.times.kind !== 'n' && skips(i.items) > 0) || endless(i.items)));
        if (endless(ast.items)) return;
        let got = 0;
        for (let k = L.rounds[r].firstStep; k <= L.rounds[r].lastStep; k++) got += (L.steps[k].text.replace(/\([^()]*\)/g, '').match(/\b(sk|miss) /g) ?? []).length;
        if (got !== skips(ast.items)) throw new Error(`${name} ${R.label}: ${skips(ast.items)} skips in the pattern, ${got} in the steps`);
        rounds++;
      });
    }
    expect(rounds).toBeGreaterThan(5000);
  });

  it('in full words no abbreviation is left, in US and in UK terms, step by step and stitch by stitch', () => {
    for (const terms of ['US', 'UK'] as const) {
      const seen = new Set<string>();
      for (const { name, p, group } of all) for (const g of ['group', 'stitch'] as const) {
        const L = terms === 'US' && g === 'group' ? group : buildSteps(p, { granularity: g, terms });
        for (const s of L.steps) {
          if (seen.has(s.text)) continue;
          seen.add(s.text);
          const w = inWords(s.text, terms), left = leftOver(w, terms);
          if (left) throw new Error(`${name}: "${s.text}" → "${w}" leaves "${left}"`);
        }
      }
      expect(seen.size).toBeGreaterThan(1000);
    }
  });
});

const L1 = (p: Pattern, granularity: 'stitch' | 'group' | 'round' = 'group', terms: 'US' | 'UK' = 'US') => buildSteps(p, { granularity, terms });
const doily = () => read('spec/fixtures/simple_doily.cro');
const scarf = () => compile(['title: Scarf', '', 'Row 1: ch 32, dc in 4th ch from hook (skipped ch count as dc), dc in next 28 chs. (30)', ...[2, 3, 4].map((r) => `Row ${r}: ch 3 (counts as dc), dc in next 28 sts, dc in top of tch. (30)`)].join('\n'));
const start = (p: Pattern) => newProgress('x', p, 0);

describe('words', () => {
  const say = (t: string, terms: 'US' | 'UK' = 'US') => inWords(t, terms);
  it('a step is a sentence', () => {
    expect(say('3 dc in next ch-2 sp')).toBe('3 double crochet in the next chain-2 space');
    expect(say('dc in next 2 sts')).toBe('Double crochet in each of the next 2 stitches');
    expect(say('(2 dc, ch 2, 2 dc) in next ch-2 sp')).toBe('2 double crochet, chain 2, 2 double crochet, all in the next chain-2 space');
    expect(say('ch 3 (counts as dc)')).toBe('Chain 3 (counts as a double crochet)');
    expect(say('ch 3, sk 2 sts')).toBe('Chain 3, then skip 2 stitches');
    expect(say('ch 9, sk 1 ch-2 sp, sk 1 ch-2 sp')).toBe('Chain 9, then skip 2 chain-2 spaces');
    expect(say('inc (2 sc in next st)')).toBe('Increase: 2 single crochet in the next stitch');
    expect(say('dc3tog')).toBe('Double crochet the next 3 stitches together');
    expect(say('tr5tog in next 5 sts')).toBe('Treble crochet the next 5 stitches together');
    expect(say('sc blo in next st')).toBe('Single crochet in the back loop only of the next stitch');
    expect(say('sl st to join, fasten off')).toBe('Slip stitch to join the round, then fasten off');
    expect(say('sc')).toBe('Single crochet in the next stitch');
    expect(say('fpdc around next st')).toBe('Front post double crochet around the next stitch');
  });
  it('in UK terms the same words mean the UK stitches', () => {
    expect(say('3 tr in next ch-2 sp', 'UK')).toBe('3 treble crochet in the next chain-2 space');
    expect(say('ch 1, miss 1 st', 'UK')).toBe('Chain 1, then skip 1 stitch');
    expect(say('htr in next st', 'UK')).toBe('Half treble crochet in the next stitch');
  });
  it('now, next, and how far one is', () => {
    const p = doily(), L = L1(p), g = p.graph;
    const at = placeAt(L, g, L.steps.find((s) => s.round === 2 && s.text === '2 dc in next ch-1 sp')!.first), t = sayPlace(g, L, at, 'US')!;
    expect(t.now).toEqual({ words: '2 double crochet in the next chain-1 space', short: '2 dc in next ch-1 sp' });
    expect(t.position!.text).toBe('Stitches 3 to 4 of 32');
    expect(t.next!.words).toBe('Chain 1');
    expect(at.into).toHaveLength(1);
    expect('space' in at.into[0].anchor).toBe(true);
    // the last step of a round names the next one
    const end = sayPlace(g, L, placeAt(L, g, g.rounds[2].last), 'US')!;
    expect(end.next!.round).toBe('Round 4');
  });
  it('stitch by stitch: which chain of how many, and what they count as', () => {
    const p = doily(), S = L1(p, 'stitch'), g = p.graph;
    const words = [6, 7, 8, 9].map((i) => sayPlace(g, S, placeAt(S, g, i), 'US')!.now.words);
    expect(words).toEqual(['Slip stitch in the first chain to form a ring', 'Chain: 1 of 3 (the 3 together count as a double crochet)', 'Chain: 2 of 3 (the 3 together count as a double crochet)', 'Chain: 3 of 3 (the 3 together count as a double crochet)']);
  });
  it('the stitch being made cannot be read as the one just made', () => {
    const p = scarf(), L = L1(p), g = p.graph;
    expect(positionAt(g, L, { first: 64, last: 64 }).text).toBe('Stitch 2 of 30');
    expect(positionAt(g, L, { first: 61, last: 61 }).text).toBe('Before stitch 1 of 30');
  });
  it('crab stitch says which way, for either hand', () => {
    const p = read('data/presets/motif/crab-square.cro'), g = p.graph, L = L1(p);
    const at = placeAt(L, g, g.nodes.find((n) => n.type === 'rsc')!.id);
    expect(sayPlace(g, L, at, 'US')!.now.words).toMatch(/working backwards, left to right$/);
    expect(sayPlace(g, L, at, 'US', 'left')!.now.words).toMatch(/working backwards, right to left$/);
  });
  it('seams say which edges go together', () => {
    const p = read('data/corpus/projects/solid-squares-whipstitched.cro'), g = p.graph, L = L1(p);
    const seam = g.pieces!.find((q) => q.role === 'seam')!;
    expect(sayPlace(g, L, placeAt(L, g, seam.firstNode), 'US')!.now.words).toMatch(/^Sew side 3 of Motif 1 to side 1 of Motif 4 with whip stitch: 15 stitches$/);
  });
});

describe('long runs count down and can be taken in one go', () => {
  it('"dc in next 28 sts": 28 to go, one by one, or all of them', () => {
    const p = scarf(), L = L1(p), g = p.graph, first = 64;
    let q: CounterProgress = { ...start(p), nodeIndex: first };
    expect(sayPlace(g, L, placeAt(L, g, first), 'US')!.left).toBe(28);
    q = advance(q, L, g, 1); q = advance(q, L, g, 2);
    expect(q.nodeIndex).toBe(first + 2);
    expect(sayPlace(g, L, placeAt(L, g, q.nodeIndex), 'US')!.left).toBe(26);
    const done = advance(q, L, g, 3, true);
    expect(done.nodeIndex).toBe(first + 28);
    // "back" undoes the tap that took them all, then goes one by one
    expect(back(done, L, g, 4).nodeIndex).toBe(first + 2);
    expect(back(back(done, L, g, 4), L, g, 5).nodeIndex).toBe(first + 1);
    // without a history (an old record): one unit back
    expect(back({ ...done, history: [] }, L, g, 6).nodeIndex).toBe(first + 27);
  });
  it('"2 dc in each st around" is one run of many pairs', () => {
    const p = read('spec/fixtures/flat_dc_circle.cro'), g = p.graph, L = L1(p);
    const s = L.steps.find((x) => x.round === 1 && placeAt(L, g, x.first).run);
    expect(s).toBeDefined();
    const at = placeAt(L, g, s!.first);
    expect(at.run!.unit).toBe(2);
    expect(at.now!.last - at.now!.first + 1).toBe(2);
    expect(sayPlace(g, L, at, 'US')!.now.words).toMatch(/^2 double crochet in each of the next \d+ stitches$/);
  });
  it('a few stitches are one tap, and stitches in one place are no run', () => {
    const p = doily(), L = L1(p), g = p.graph;
    expect(RUN_MIN).toBe(8);
    // 15 dc in the ring: all in one place
    expect(placeAt(L, g, 10).run).toBeUndefined();
    expect(placeAt(L, g, 10).now).toEqual({ first: 10, last: 24 });
  });
});

describe('the pointer stays the stored one', () => {
  it('a place saved before (versions 1 and 2, in the middle of a step too) is read as it was', () => {
    const p = doily(), g = p.graph, L = L1(p);
    for (let i = 0; i <= g.nodes.length; i++) {
      const old = { ...start(p), v: 1 as const, nodeIndex: i, history: [Math.max(0, i - 1)] };
      const now = migrateProgress(old)!;
      expect(now.nodeIndex).toBe(i);
      const at = placeAt(L, g, now.nodeIndex);
      expect(at.done).toBe(i);
      if (i < g.nodes.length) expect(at.now!.first).toBe(i);
    }
  });
  it('changing how one counts never moves the place', () => {
    const p = read('data/corpus/granny-square-motif.cro'), g = p.graph;
    for (let i = 0; i < g.nodes.length; i += 7) for (const gr of GRANULARITIES) {
      const q = setGranularity({ ...start(p), nodeIndex: i }, gr, 1);
      expect(q.nodeIndex).toBe(i);
      expect(placeAt(L1(p, gr), g, q.nodeIndex).now!.first).toBe(i);
    }
  });
  it('where there is no run, the taps go where the counter always went', () => {
    const p = read('data/corpus/granny-square-motif.cro'), g = p.graph, L = L1(p);
    let a = start(p), b = start(p);
    while (a.nodeIndex < g.nodes.length) { a = next(a, L, g, 1); b = advance(b, L, g, 1); expect(b).toEqual(a); }
    while (a.nodeIndex > 0) { a = prev(a, L, g, 2); b = back(b, L, g, 2); expect(b.nodeIndex).toBe(a.nodeIndex); }
  });
  it('forward to the end and back again passes the same places (colour changes too)', () => {
    for (const f of ['data/corpus/projects/circle-trio-coasters.cro', 'data/pixel/rect-mosaic-linked-diamonds.cro', 'data/presets/amigurumi/bead.cro', 'data/presets/snowflake/tiny.cro']) {
      const p = read(f), g = p.graph, L = L1(p);
      let q = start(p);
      const way: string[] = [];
      const key = (x: CounterProgress) => `${x.nodeIndex}/${x.colorDone === x.nodeIndex}`;
      for (let i = 0; i < 150 && q.nodeIndex < g.nodes.length; i++) { way.push(key(q)); q = advance(q, L, g, i); }
      for (const w of way.reverse()) { q = back(q, L, g, 999); expect(key(q), f).toBe(w); }
      expect(q.nodeIndex).toBe(0);
    }
  });
});

describe('the end of a round', () => {
  const end = (p: Pattern, r: number) => roundEnd(p, r, 'US', L1(p).rounds[r].line);
  it('rows: the count, the turning chain, turn', () => {
    const e = end(scarf(), 1);
    expect(e.total).toBe(30);
    expect(e.tch).toBe('The chain 3 at the start counts as one of them (a double crochet).');
    expect(e.todo.map((t) => t.kind)).toEqual(['turn']);
  });
  it('a joined round needs nothing more; a spiral goes on with the marker', () => {
    expect(end(doily(), 1).todo).toEqual([]);
    expect(end(read('data/presets/amigurumi/sphere.cro'), 4).todo.map((t) => t.kind)).toEqual(['spiral']);
  });
  it('a change of colour, the next piece, sewing together, the end', () => {
    const w = read('data/corpus/projects/solid-squares-whipstitched.cro'), g = w.graph;
    const motif = end(w, g.pieces![0].lastRound);
    expect(motif.todo.map((t) => t.kind)).toEqual(expect.arrayContaining(['fasten', 'piece']));
    expect(motif.todo.find((t) => t.kind === 'piece')!.text).toMatch(/Motif 2/);
    const beforeSeam = g.pieces!.findIndex((q) => q.role === 'seam');
    expect(end(w, g.pieces![beforeSeam - 1].lastRound).todo.map((t) => t.kind)).toContain('sew');
    expect(end(w, g.rounds.length - 1).todo.map((t) => t.kind)).toEqual(['fasten', 'done']);
    const c = read('data/presets/blanket/moss-throw.cro');
    const change = c.graph.rounds.findIndex((R, r) => end(c, r).todo.some((t) => t.kind === 'colour') && R.first >= 0);
    expect(end(c, change).todo.find((t) => t.kind === 'colour')!.hex).toMatch(/^#/);
  });
  it('a second piece: worked like the first, joined to it later, or begun in it', () => {
    const ball = read('data/presets/ball/first-frost.cro');
    expect(end(ball, ball.graph.pieces![0].lastRound).todo.map((t) => t.text)).toContain('In its round 15 it is joined to First half.');
    for (const { name, p } of all) for (const P of p.graph.pieces ?? []) {
      if (!P.worksInto?.length || P.id === 0) continue;
      const said = end(p, p.graph.pieces![P.id - 1].lastRound).todo.map((t) => t.text).join(' ');
      const first = p.graph.nodes.slice(P.firstNode, P.lastNode + 1).find((n) => n.into.some((a) => 'node' in a ? a.node < P.firstNode : p.graph.spaces[a.space].round < P.firstRound))!;
      expect(said, `${name}: ${P.name}`).toMatch(first.round === P.firstRound ? /It begins in/ : /it is joined to/);
    }
  });
  it('mosaic rows: the yarn is cut and the work is not turned', () => {
    const m = read('data/pixel/rect-mosaic-linked-diamonds.cro');
    expect(end(m, 4).todo.map((t) => t.kind)).toEqual(expect.arrayContaining(['fasten', 'back']));
  });
});

describe('"my count is different"', () => {
  it('one too few: the turning chain, the last stitch, a place that is not full', () => {
    const g = doily().graph, hints = whereToLook(g, 2, 31).map((h) => h.text);
    expect(hints[0]).toMatch(/^The chain 3 at the start counts as the first double crochet/);
    expect(hints.join(' ')).toMatch(/just before the join/);
    expect(hints.join(' ')).toMatch(/hold 2 stitches each/);
    expect(whereToLook(g, 2, 32)).toEqual([]);
  });
  it('a whole repeat too few is said to be one', () => {
    const g = read('data/corpus/petal-doily-12.cro').graph, r = 5;
    const each = g.rounds[r].stitchCount / 12;
    expect(whereToLook(g, r, g.rounds[r].stitchCount - each).some((h) => /exactly 1 repeat/.test(h.text))).toBe(true);
  });
  it('too many: what is not counted comes first', () => {
    const p = read('data/corpus/teaching-cup-basket.cro'), g = p.graph;
    const r = g.rounds.findIndex((R, i) => R.first >= 0 && /does not count/.test(startingChainSaid(g, i, 'US') ?? ''));
    expect(r).toBeGreaterThanOrEqual(0);
    expect(whereToLook(g, r, g.rounds[r].stitchCount + 1)[0].text).toMatch(/does not count here/);
  });
  it('every hint of every round points at stitches of that round, and none is empty', () => {
    for (const { name, p } of all) {
      if (p.graph.nodes.length > 2500) continue;
      p.graph.rounds.forEach((R, r) => {
        if (R.first < 0 || !R.stitchCount) return;
        for (const off of [-3, -1, 1, 2]) {
          const hints = whereToLook(p.graph, r, R.stitchCount + off);
          if (!hints.length) throw new Error(`${name} ${R.label}: nothing to say for ${off}`);
          for (const h of hints) if (!h.text || h.nodes.some((n) => n < R.first || n > R.last)) throw new Error(`${name} ${R.label}: ${h.text}`);
        }
      });
    }
  });
});
