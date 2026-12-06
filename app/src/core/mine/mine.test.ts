// core/mine: signatures on hand-checked rounds, computed coverage, deterministic mining and
// transitions, reconstructions ("after …" presets) and the vintage sampler.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { buildSequences } from '../symmetry';
import { generateDoily } from '../generate';
import { paramSetById } from '../params';
import { roundSignature } from './signature';
import { mineCorpus, transitions, type CorpusFile } from './corpus';
import { coverageOf, designerKeys } from './coverage';
import { compareReconstruction, reconstruct } from './reconstruct';
import { moreLike, vintageSpec } from './vintage';
import catalogue from './catalogue.json';
import type { Catalogue } from './catalogue';

const ps = paramSetById('thread-10_1.5mm')!;
const root = new URL('../../../../', import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), 'utf8');
function corpusFiles(): CorpusFile[] {
  const out: CorpusFile[] = [];
  for (const dir of ['data/corpus/', 'data/corpus/projects/']) {
    const u = new URL(dir, root);
    if (!existsSync(u)) continue;
    for (const f of readdirSync(u).sort()) if (f.endsWith('.cro')) out.push({ path: dir + f, text: read(dir + f) });
  }
  return out;
}
function sig(text: string, round: number) {
  const c = compilePattern(text);
  const g = c.pattern!.graph;
  return roundSignature(g, round - 1, buildSequences(g))!;
}

describe('round signatures (hand-checked rounds)', () => {
  const r4 = read('data/corpus/vintage-beeton-doyley-rosette-4.cro');
  it('Beeton No. 5/3 Rnd 3: "1 dc into the 3rd of the 6, 13 chain" → loops anchored on stitches', () => {
    const s = sig(r4, 3);
    expect(s.key).toBe('E[S]@st ch');
    expect(s.repeats).toBe(4);
    // "miss 2, dc, ch 13, miss 3" over 6 dc a repeat: 5 stitches between anchors
    expect(s.unit).toEqual([{ t: 'E', base: 'sc', n: 1, into: 'st', skip: 5 }, { t: 'C', n: 13 }]);
    expect(s.coverage).toBe(1);
  });
  it('Rnd 4: "17 dc into the 13 chain" → a loop covered solid', () => {
    const s = sig(r4, 4);
    expect(s.key).toBe('FILL[S]');
    expect(s.unit[0]).toMatchObject({ t: 'G', items: [{ k: 'st', base: 'sc', n: 17 }], into: 'sp', intoLen: 13 });
  });
  it('Rnd 6: alternate loops get a ch-5 point', () => {
    expect(sig(r4, 6).key).toBe('G[S,c,S]@sp ch G[S]@sp ch');
  });
  it('Kerzman Rnd 4: three picots on a dc in each loop (trefoil)', () => {
    const s = sig(read('data/corpus/vintage-kerzman-rosette-8.cro'), 4);
    expect(s.key).toBe('E[S]@st ch G[T]@sp (p)+ ch');
    expect(s.repeats).toBe(8);
  });
  it('Priscilla Fig. 3 Rnd 2: the first repeat\'s ch 2 is a round-start artefact — dominant repeat, coverage recorded', () => {
    const s = sig(read('data/corpus/vintage-priscilla-irish-doily-16.cro'), 2);
    expect(s.key).toBe('E[T]@st ch');
    expect(s.repeats).toBe(10);
    expect(s.coverage).toBeCloseTo(0.9, 5);
    expect(s.unit[1]).toEqual({ t: 'C', n: 3 });
  });
  it('Beeton star Rnd 10: points worked back along a chain', () => {
    const s = sig(read('data/corpus/vintage-beeton-doyley-star-16.cro'), 10);
    expect(s.key).toBe('E[S]@st G[c,S,T*]@own');
    expect(s.repeats).toBe(16);
    expect(s.words).toBe('sk 5, sc in next st, ch 7, then back along it: sc, 2 dc, 3 tr');
  });
  it('travel slip stitches and counting turning chains do not change a round', () => {
    const a = `title: a\n\nRnd 1: ch 6, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)\nRnd 3: sl st in next st, ch 1, sc in same st, ch 5, sk 1 st, *sc in next st, ch 5, sk 1 st* x11, join. (12 sc, 12 ch-5 sps)\n`;
    const b = `title: b\n\nRnd 1: mr, 12 dc in ring, join. (12)\nRnd 2: 2 dc in each st around, join. (24)\nRnd 3: *sc in next st, ch 5, sk 1 st* x12, join. (12 sc, 12 ch-5 sps)\n`;
    for (const r of [1, 2, 3]) expect({ ...sig(a, r), round: 0, label: '' }.key).toBe(sig(b, r).key);
    expect(sig(a, 2).key).toBe('SOLID[T]+inc');
    expect(sig(b, 3).repeats).toBe(12);
  });
  it('uneven anchors ("sk 5 … sk 4") are one technique; the numbers keep both', () => {
    const s = sig(read('data/corpus/vintage-beeton-doyley-rosette-6.cro'), 3);
    expect(s.key).toBe('E[S]@st ch');
    expect(s.uneven).toBe(true);
    expect(s.repeats).toBe(12);
  });
});

describe('coverage by the designer is computed', () => {
  const keys = designerKeys(ps, ['spokes', 'mesh', 'points', 'covered']);
  it('classifies yes / partly / layer / no', () => {
    expect(coverageOf({ key: 'E[T]@st ch', ranges: { chain: { lo: 1, hi: 3 }, repeats: { lo: 8, hi: 16 } } }, keys)).toMatchObject({ status: 'yes', by: ['spokes'] });
    const loops = coverageOf({ key: 'E[S]@st ch', ranges: { chain: { lo: 4, hi: 17 }, repeats: { lo: 4, hi: 48 } } }, keys);
    expect(loops.status).toBe('partly');
    expect(loops.by).toContain('mesh');
    expect(loops.layers).toContain('covered');
    expect(loops.gap).toMatch(/ch 4–17/);
    expect(coverageOf({ key: 'E[S]@st G[c,S,T*]@own', ranges: { repeats: { lo: 16, hi: 16 } } }, keys)).toMatchObject({ status: 'layer', layers: ['points'] });
    expect(coverageOf({ key: 'G[S*,p,S*,p,S*,p,S*]@sp', ranges: { repeats: { lo: 4, hi: 4 } } }, keys).status).toBe('no');
  });
});

describe('mining the corpus', () => {
  const files = corpusFiles();
  const m = mineCorpus(files);
  it('picks up every corpus file, projects included, and every vintage round', () => {
    expect(m.patterns.length).toBe(files.length);
    const vin = m.patterns.filter((p) => p.vintage);
    expect(vin.length).toBeGreaterThanOrEqual(13);
    for (const p of vin) {
      expect(p.compiles, p.slug).toBe(true);
      expect(p.year, p.slug).toBeGreaterThanOrEqual(1840);
      for (const piece of p.pieces) expect(piece.rounds.length, p.slug).toBeGreaterThan(0);
    }
  });
  it('is deterministic (and independent of file order)', () => {
    const again = mineCorpus([...files].reverse());
    expect(JSON.stringify(again.techniques)).toBe(JSON.stringify(m.techniques));
    expect(JSON.stringify(transitions(again))).toBe(JSON.stringify(transitions(m)));
  });
  it('transition counts add up to the vintage rounds', () => {
    const tr = transitions(m);
    const pieces = tr.pieces.length;
    const rounds = tr.pieces.reduce((a, p) => a + p.rounds, 0);
    const counted = Object.values(tr.families).reduce((a, row) => a + Object.values(row).reduce((b, c) => b + c, 0), 0);
    expect(counted).toBe(rounds - pieces);
    expect(Object.values(tr.openings).reduce((a, c) => a + c, 0)).toBe(pieces);
  });
});

describe('"after …" reconstructions', () => {
  const m = mineCorpus(corpusFiles());
  const vin = m.patterns.filter((p) => p.vintage && !p.project);
  it('rebuilds Beeton\'s rosettes exactly', () => {
    for (const slug of ['vintage-beeton-doyley-rosette-8', 'vintage-beeton-doyley-rosette-11', 'vintage-beeton-doyley-rosette-6']) {
      const p = vin.find((x) => x.slug === slug)!;
      const rec = reconstruct(p)!;
      const cmp = compareReconstruction(rec, p.pieces[0], ps);
      expect(cmp.exact, slug).toBe(cmp.total);
      expect(rec.spec.notes).toMatch(/reconstruction/);
    }
  });
  it('every vintage piece compiles as a reconstruction and reports what differs', () => {
    // A piece worked in rows (an edging or insertion: open rows on a foundation chain, `rows` on the
    // mined piece) is rebuilt by the doily designer as closed rounds round a centre ring, so only the
    // rows whose technique some designer layer makes at all (computed coverage) can come back: the
    // floor for those is a quarter of such rows. Pieces worked in rounds keep a quarter of all rounds.
    let keys: ReturnType<typeof designerKeys> | undefined;
    const makeable = (p: (typeof vin)[number]) => {
      keys ??= designerKeys(ps);
      return p.pieces[0].rounds.filter((r) => keys![r.key] ?? keys![r.key.replace(/\+colour$/, '')]).length;
    };
    for (const p of vin) {
      const rec = reconstruct(p)!;
      const r = generateDoily(rec.spec, ps);
      expect(r.diagnostics, p.slug).toEqual([]);
      const cmp = compareReconstruction(rec, p.pieces[0], ps, r);
      expect(cmp.total, p.slug).toBe(p.pieces[0].rounds.length);
      if (cmp.exact < cmp.total) expect(cmp.rounds.some((x) => x.match !== 'exact'), p.slug).toBe(true);
      expect(cmp.technique, p.slug).toBeGreaterThanOrEqual(Math.ceil((p.pieces[0].rows ? makeable(p) : cmp.total) / 4));
      if (p.pieces[0].rows) expect(rec.notes[0], p.slug).toMatch(/^Worked in rows/);
    }
  }, 300_000);
  it('a leaf made in two rounds is one points layer (the second side has no designer layer); loops round points keep theirs', () => {
    const mat = vin.find((x) => x.slug === 'vintage-white-mat-leaves-8')!;
    const rs = mat.pieces[0].rounds;
    expect(rs.filter((r) => r.leaf !== undefined).map((r) => [r.label, rs.find((q) => q.index === r.leaf)!.label]))
      .toEqual([['Rnd 4', 'Rnd 3'], ['Rnd 6', 'Rnd 5']]);
    const rec = reconstruct(mat)!;
    // the two-sided leaves layer (notation 3.13) makes both rings, each with its second side
    const leaves = rec.layers.filter((l) => l.spec.motif === 'leaves');
    expect(leaves.map((l) => [l.from, l.to, l.spec.params?.tiers])).toEqual([[2, 5, 2]]);
    expect(rec.notes.filter((t) => /a leaf made in two rounds/.test(t))).toHaveLength(0);
    const cmp = compareReconstruction(rec, mat.pieces[0], ps);
    expect(cmp.rounds.filter((x) => x.match === 'missing').map((x) => x.label)).toEqual([]);
    expect(cmp.rounds.slice(2, 6).map((x) => x.match)).toEqual(['exact', 'exact', 'exact', 'exact']);
    // Beeton's cone star: Rnd 4 is loops up one side of each point and down the other — a mesh layer makes it
    const cone = reconstruct(vin.find((x) => x.slug === 'vintage-beeton-doyley-cone-star-7')!)!;
    expect(cone.layers.map((l) => l.spec.motif)).toEqual(['covered', 'points', 'mesh']);
  });
});

describe('vintage sampler', () => {
  const cat = catalogue as unknown as Catalogue;
  it('ships a catalogue with priors and reconstructions', () => {
    expect(cat.counts.vintagePatterns).toBeGreaterThanOrEqual(13);
    expect(cat.priors.all.pieces).toBeGreaterThanOrEqual(10);
    expect(cat.patterns.filter((p) => p.recon).length).toBeGreaterThanOrEqual(10);
  });
  it('is deterministic and compiles', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const a = vintageSpec(seed, cat.priors.all, { params: ps });
      expect(vintageSpec(seed, cat.priors.all, { params: ps })).toEqual(a);
      const r = generateDoily(a, ps);
      expect(r.diagnostics, `seed ${seed}`).toEqual([]);
      expect(r.rounds.length).toBeGreaterThanOrEqual(4);
    }
  });
  it('"more like this" keeps the piece\'s layers and compiles', () => {
    const p = cat.patterns.find((x) => x.slug === 'vintage-beeton-doyley-rosette-8')!;
    for (const seed of [7, 8]) {
      const s = moreLike(p.recon!.spec, seed, cat.priors.all, { params: ps });
      expect(generateDoily(s, ps).diagnostics).toEqual([]);
      expect(s.rounds.filter((r) => r.motif === 'covered').length).toBeGreaterThanOrEqual(2);
    }
  });
});
