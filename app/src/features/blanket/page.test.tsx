// The blanket page as a reader gets it: its order, its names, its settings, what it says of size and faults, what may be crocheted, and
// that no line of a pattern is lost when it is set for reading.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { shortWords } from '@/app/PatternToRead';
import { DEFAULT_SPEC, designBlanket, ROUND_STYLES, STITCH_PATTERNS, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { copyIn, designInTerms } from '@/core/notation';
import { useSettings } from '@/store';
import { DEMOS, DEMO_BY_ID } from './demos';
import { designOf, FILTERS, labelOf, markOf, STARTS } from './designs';
import { livePicture, sameStitches } from './live';
import { askSize, changeMotifs, motifSizeView } from './motifSize';
import { pictured, pictureOf } from './pictures';
import { BlanketPreview } from './Preview';
import { PART_NAMES, placesOf, readBlanket } from './read';
import { blanketWords, ChartPaper, PrintSheet, type BlanketTab, type Shown } from './Results';
import { CARDS, drawn } from './Start';
import { initialState, migrateState, type BlanketState } from './state';
import { Studio } from './Studio';
import { designWithProject, patternText } from './withProject';
import { faults, isTooBig, largeWarning } from './words';

const kept = new Map<string, BlanketDesign>();
const made = (spec: BlanketSpec) => { const k = JSON.stringify(spec); if (!kept.has(k)) kept.set(k, designWithProject(spec)); return kept.get(k)!; };
const stateOf = (spec: BlanketSpec, p: Partial<BlanketState> = {}): BlanketState => migrateState({ ...initialState, spec, ...p });
const small: BlanketSpec = { ...DEFAULT_SPEC, size: { widthCm: 40, heightCm: 50 } }, squares: BlanketSpec = { ...DEFAULT_SPEC, construction: 'motif', motif: { ...DEFAULT_SPEC.motif, cols: 3, rows: 4 } };
const page = (s: BlanketState, tab?: BlanketTab, there: BlanketSpec | null = s.spec) => renderToStaticMarkup(<MemoryRouter><Studio state={s} setState={() => {}} tab={tab} there={there ? { design: made(there), spec: there } : undefined} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));
const folds = (html: string) => [...html.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);

describe('the blanket page', () => {
  it('stands in the order of the shared page: the way of making it, the blanket, the designs, then size and colours before the rest', () => {
    const html = page(stateOf(small)), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['>Blankets<', '>In rows<', '>In the round<', '>From squares<', 'aria-label="The blanket"', 'in its colours', '>Surprise me<', 'class="ds-line__name"', 'Start from a design', '>Change it<', '<h3>Size</h3>', '<h3>Colours and stripes</h3>', '<h3>Stitch</h3>', '<h3>Border</h3>', '<h3>Yarn and gauge</h3>', '<h3>Surprise me</h3>'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b)); expect(text(html)).toMatch(/Custom blanket in moss \(linen\) stitch 40 × 50 cm ?, [\d,]+ stitches/); expect(text(html)).not.toMatch(/undefined|NaN|\bnull\b|\bseed\b/);
    expect([...html.matchAll(/role="tab"[^>]*>([^<]*)/g)].map((m) => m[1])).toEqual(['Change it', 'Pattern', 'Chart', 'Yarn', 'In 3D']);
  });
  it('the settings are those of the way it is made; each shows its answer', () => {
    expect(folds(page(stateOf(small)))).toEqual(['Size', 'Colours and stripes', 'Stitch', 'Border', 'Yarn and gauge', 'Surprise me']);
    expect(folds(page(stateOf(DEMO_BY_ID.hexagon!.spec)))).toEqual(['Size', 'Colours and stripes', 'Shape and rounds', 'Yarn and gauge', 'Surprise me']);
    expect(folds(page(stateOf(squares)))).toEqual(['Size', 'Colours', 'Squares', 'Yarn and gauge', 'Surprise me']);
    const said = (html: string) => [...html.matchAll(/class="ds-fold__now">([\s\S]*?)<\/span>/g)].map((m) => text(m[1]).trim());
    expect(said(page(stateOf(small)))).toEqual(['40 × 50 cm', '5 colours, even stripes', 'Moss (linen) stitch', 'Shell edge, 3 rounds', 'Worsted (CYC 4), 5.0 mm hook', 'a new one, in rows']);
    expect(said(page(stateOf(squares)))[2]).toBe('3 × 4 granny squares'); expect(said(page(stateOf(DEMO_BY_ID['c2c-square']!.spec)))[2]).toMatch(/^Corner to corner, \d+ × \d+ tiles$/);
  });
  it('opens with the group that was open last, as an example asks for', () => {
    const open = (html: string) => [...html.matchAll(/<details class="ds-fold" open=""><summary><h3>([^<]*)/g)].map((m) => m[1]);
    expect([0, 1, 2, 3, 4, 9].map((step) => open(page(stateOf(small, { step }))))).toEqual([['Size'], ['Size'], ['Stitch'], ['Colours and stripes'], ['Border'], ['Size']]);
    expect(open(page(stateOf(squares, { step: 2 })))).toEqual(['Squares']);
  });
  it('every control has a name, and no id stands twice', () => {
    for (const s of [stateOf(small, { myGauge: true }), stateOf(DEMO_BY_ID['circle-to-square']!.spec), stateOf({ ...squares, motif: { ...squares.motif, layout: 'random' } }), stateOf({ ...small, stripes: { kind: 'random', seed: 3, min: 1, max: 4 } }), stateOf({ ...DEMO_BY_ID['c2c-square']!.spec, stripes: { kind: 'custom', seq: [{ color: 'A', rows: 3 }] } })]) for (const tab of ['change', 'pattern', 'yarn'] as const) {
      const html = page(s, tab), ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), labelled = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of html.matchAll(/<(?:input|select)\b[^>]*>/g)) {
        const tag = m[0], id = / id="([^"]+)"/.exec(tag)?.[1], before = html.slice(0, m.index);
        expect(/aria-label="[^"]+"/.test(tag) || (!!id && labelled.has(id)) || before.lastIndexOf('<label') > before.lastIndexOf('</label>'), tag).toBe(true);
      }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
  it('the words follow the terms of the page', () => {
    const initial = useSettings.getInitialState(), before = initial.terms; initial.terms = 'UK';
    let change = '', read = ''; const s = stateOf({ ...small, body: { pattern: 'hdc' } }); try { change = page(s); read = page(s, 'pattern'); } finally { initial.terms = before; }
    expect(text(read)).toMatch(/\bhtr\b/); expect(text(read)).not.toMatch(/\bhdc\b/); expect(text(change)).toContain('Edge round (dc)'); expect(text(change)).not.toMatch(/\bsc\b|\bhdc\b|[Ss]ingle crochet/);
  });
});

describe('what is crocheted, printed and saved is the blanket that is shown', () => {
  it('nothing to press before there is one, while another is worked out, or when it cannot be made', () => {
    const off = (html: string) => ['Crochet it', 'Print', 'Save'].map((b) => { expect(button(html, b), b).toHaveLength(1); return button(html, b)[0][1].includes('disabled=""'); });
    expect(off(page(stateOf(small)))).toEqual([false, false, false]);
    expect(off(page(stateOf(small), 'change', null))).toEqual([true, true, true]); expect(text(page(stateOf(small), 'change', null))).toContain('Working out your blanket…');
    // another stitch, another size, another colour: the design that is there is the one before
    for (const next of [{ ...small, body: { pattern: 'dc' } }, { ...small, size: { widthCm: 42, heightCm: 50 } }, { ...small, stripes: { kind: 'solid' as const } }]) {
      const html = page(stateOf(next), 'pattern', small); expect(off(html)).toEqual([true, true, true]); expect(button(html, 'Copy')[0][1]).toContain('disabled=""'); expect(text(html)).toContain('This is not yet the pattern of your settings'); expect(text(html)).toContain('Working it out…');
    }
  });
  it('whether it is there is read off what was asked for, not off a flag that is set later', () => {
    const src = readFileSync(fileURLToPath(new URL('useDesign.ts', import.meta.url)), 'utf8'), studio = readFileSync(fileURLToPath(new URL('Studio.tsx', import.meta.url)), 'utf8');
    expect(src).toContain('here = good?.key === key'); expect(src).toContain('pending: !here && failed === undefined'); expect(studio).toContain('ready = !!design && !made.pending && !error'); expect(studio).toMatch(/paper && shown && ready && <Paper/);
  });
  it('one too large for the counter says so, and is crocheted with the tally counter', () => {
    const big: BlanketSpec = { ...DEFAULT_SPEC, size: { preset: 'king', widthCm: 275, heightCm: 230 } }, html = page(stateOf(big)); expect(isTooBig(made(big))).toBe(true);
    expect(text(html)).toContain('A large one: the counter does not take it stitch by stitch.'); expect(text(html)).toContain(largeWarning(made(big))!); expect(html).toContain('href="/counter/tally"');
    expect(isTooBig(made(small))).toBe(false); expect(text(page(stateOf(small)))).not.toContain('A large one');
  });
});

describe('the size', () => {
  it('of squares: what they come to stands with the size buttons and the fields, and how far that is from what was asked', () => {
    const opened = changeMotifs(DEFAULT_SPEC, { construction: 'motif' }), html = page(stateOf(opened, { step: 1 })), fold = text(html.slice(html.indexOf('<h3>Size</h3>'), html.indexOf('<h3>Colours</h3>')));
    expect(fold).toContain('10 × 12 squares of 12.5 cm make 128 × 153 cm, the nearest to 127 × 152 cm.'); for (const w of ['Lovey', 'Throw', 'Width (cm)', 'Length (cm)']) expect(fold).toContain(w);
    const lovey = askSize(opened, { preset: 'lovey', widthCm: 30, heightCm: 30 }), far = page(stateOf(lovey)); expect(motifSizeView(lovey).preset).toBe('lovey');
    // under the picture too, whatever group is open
    expect(text(far.slice(far.indexOf('class="ds-notes"'), far.indexOf('ds-designs')))).toContain('That is 5 cm narrower and 5 cm shorter than you asked for. See the size'); expect(text(far)).toContain('instead of 5: 2 × 2 squares of 14.9 cm make 30 × 30 cm'); expect(button(far, 'Use this')).toHaveLength(2);
  });
});

describe('faults, and the way out of them', () => {
  it('an edge that does not fit is said under the picture, once for both sides, with the button that mends it', () => {
    const bad = DEMO_BY_ID['edge-fit']!.spec, d = made(bad), html = page(stateOf(bad)), notes = text(html.slice(html.indexOf('class="ds-notes"'), html.indexOf('ds-designs')));
    expect(d.warnings.length).toBeGreaterThan(1); expect(faults(d)).toHaveLength(d.warnings.length - 1); expect(notes).toMatch(/Left and right side: 3 sc per row end gives .* too many, the edge will wave; use 2 sc per row end/); expect(notes).toContain('Fix the sides');
    const mended = { ...bad, border: { ...bad.border, rowEnds: 'auto' as const } }; expect(faults(made(mended))).toEqual([]);
  });
});

describe('the premade blankets', () => {
  it('all of them are in the row, the one shown is marked, and every filter shows its own', () => {
    const html = page(stateOf(DEMO_BY_ID.hexagon!.spec)); expect([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(DEMOS.filter((d) => d.id !== 'edge-fit').map((d) => d.id));
    expect([...html.matchAll(/data-id="([^"]+)" aria-pressed="true"/g)].map((m) => m[1])).toEqual(['hexagon']); for (const d of STARTS) expect(designOf(stateOf(d.spec).spec), d.id).toBe(d.id); expect(designOf(small)).toBeUndefined();
    expect(new Set(STARTS.map(labelOf)).size).toBe(STARTS.length); const all = text(renderToStaticMarkup(<AllDesigns designs={CARDS} filters={FILTERS} onPick={() => {}} />)); expect(all).toMatch(/All 9 In rows 2 Corner to corner 2 In the round 4 From squares 1/);
  });
  it('the pictures on the cards show the blankets as they are now (after a change: npx tsx scripts/blanket-cards.ts)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>; expect(pictured().sort()).toEqual(STARTS.map((d) => d.id).sort()); expect(pictureOf('no-such-design')).toBeUndefined();
    for (const { id, spec } of STARTS) expect(shown[id], id).toBe(markOf(renderToStaticMarkup(<BlanketPreview design={made(spec)} spec={spec} />)));
  });
});

describe('Surprise me', () => {
  it('keeps to the way of making it, tells its number, and a blanket of squares has the size its squares make', () => {
    for (const way of ['rect', 'round', 'motif'] as const) for (const seed of [2027, 2028, 7]) {
      const spec = drawn(seed, way); expect(spec.construction).toBe(way); if (way === 'motif') expect(motifSizeView(spec).wish).toBeUndefined();
    }
    const spec = drawn(2030, 'round'), html = page(stateOf(spec, { seed: 2030 })); expect(text(html)).toContain('variation 2030'); expect(text(html)).toContain('Variation 2030 — this version of the app. Save the pattern to keep it.');
    // changed by hand, it is no longer the one of the number
    expect(text(page(stateOf({ ...spec, stripes: { kind: 'solid' } }, { seed: 2030 }), 'change', spec))).toContain('a new one, in the round');
  });
});

describe('a new colour shows at once, exactly as the pattern will have it', () => {
  const pal = DEFAULT_SPEC.palette, plans: Partial<BlanketSpec>[] = [{ stripes: { kind: 'solid', color: 'D' } }, { stripes: { kind: 'gradient', colors: ['A', 'C', 'E'] } }, { stripes: { kind: 'custom', seq: [{ color: 'B', rows: 5 }, { color: 'E', rows: 1 }] } }, { palette: pal.slice(0, 2) }, { palette: pal.map((c) => ({ ...c, hex: '#123456' })) }];
  it('rows, rounds and tiles', () => {
    for (const base of [small, { ...small, construction: 'round' as const }, { ...small, construction: 'round' as const, round: { style: 'rect-round' as const, textures: ['sc' as const], corner: 'auto' as const } }, { ...small, body: { pattern: 'c2c' } }]) for (const p of [...plans, ...(base.body.pattern === 'c2c' ? [{ c2c: { colorBy: 'across' as const } }, { c2c: { colorBy: 'up' as const } }] : [])]) {
      const next = { ...base, ...p }, live = livePicture(designBlanket(base), base, next), then = designBlanket(next), hex = (s: BlanketSpec, k: string) => s.palette.find((c) => c.key === k)?.hex;
      expect(live.design.lines.filter((l) => l.section !== 'border' && l.label !== 'Foundation' && !then.c2c).map((l) => hex(live.spec, l.color))).toEqual(then.lines.filter((l) => l.section !== 'border' && l.label !== 'Foundation' && !then.c2c).map((l) => hex(next, l.color)));
      expect(live.design.c2c?.tiles).toEqual(then.c2c?.tiles);
    }
  });
  it('anything else waits for the design: until then the picture is the blanket before, drawn with its own settings', () => {
    const next: BlanketSpec = { ...small, construction: 'round' }, d = designBlanket(small), live = livePicture(d, small, next); expect(sameStitches(small, next)).toBe(false); expect(live.design).toBe(d); expect(live.spec.construction).toBe('rect');
  });
});

describe('the written pattern, set for reading', () => {
  const specs: [string, BlanketSpec][] = [...DEMOS.map((d): [string, BlanketSpec] => [d.id, d.spec]), ...STITCH_PATTERNS.map((p): [string, BlanketSpec] => [p.id, { ...small, body: { pattern: p.id } }]), ...ROUND_STYLES.map((s): [string, BlanketSpec] => [s.id, { ...small, construction: 'round', round: { style: s.id, textures: s.defaultTextures, corner: 'auto' } }]),
    ...(['sc', 'whip', 'jaygo'] as const).flatMap((join) => (['granny-square', 'hexagon'] as const).map((style): [string, BlanketSpec] => [`${style} ${join}`, { ...squares, motif: { ...squares.motif, style, join } }]))];
  it('no line is lost: every row, every round, every note, every square and seam, in their order, in both terms', () => {
    for (const [id, spec] of specs) for (const terms of ['US', 'UK'] as const) {
      const t = designInTerms(patternText(made(spec)), terms), r = readBlanket(t), body = t.slice(t.indexOf('\n\n')).split('\n').filter((l) => l.trim()); let seam = 0;
      const heads: Record<string, string> = Object.fromEntries(Object.entries(PART_NAMES).map(([a, b]) => [b, `# ${a}`])), own = new Set(r.parts.flatMap((p) => p.lead).filter((l) => /^(“A=C”|The sides, as|The rows are counted)/.test(l)));
      const back: string[] = [];
      for (const p of r.parts) {
        const place = p.name === 'Where each one lies'; if (heads[p.name!]) back.push(heads[p.name!]); else if (!['Each one', 'The seams', 'Where each one lies'].includes(p.name!)) back.push(`piece ${p.name}:`);
        for (const s of [...p.lead.filter((l) => !own.has(l)).map((x) => ({ kind: 'note' as const, text: x, label: undefined, thread: undefined, count: undefined })), ...p.steps]) {
          if (place) { back.push(`${s.label} at ${s.count!.slice(1, -1)}`); continue; }
          if (s.kind === 'round' && /^Seam /.test(s.label!)) { expect(s.label).toBe(`Seam ${++seam}`); back.push(`seam${s.thread ? ` (${s.thread})` : ''}: ${s.text}`); } else if (s.kind === 'round') back.push(`${/^Motif /.test(s.label!) ? 'make ' : ''}${s.label}${s.thread ? ` (${s.thread})` : ''}: ${s.count && s.text.endsWith(' Fasten off.') ? `${s.text.slice(0, -12)} ${s.count} Fasten off.` : `${s.text}${s.count ? ` ${s.count}` : ''}`}`);
          else back.push(s.kind === 'note' ? `# ${s.text}` : s.text.replace(/^S(?=hape: )/, 's'));
        }
      }
      const want: string[] = [];
      for (let i = 0; i < body.length; i++) {
        if (/^assembly: /.test(body[i])) { let whole = body[i]; while (/^\s/.test(body[i + 1] ?? '')) whole += body[++i]; want.push(...whole.replace(/^assembly: place /, '').replace(/\.$/, '').split(/;\s+/)); } else {
          const of = /^# ((?:Rnd|Row) \d+): (.+)$/.exec(body[i]); want.push(of && (body[i + 1] ?? '').startsWith(of[1]) ? `# ${of[2]}` : body[i]);
        }
      }
      expect(back, `${id} ${terms}`).toEqual(want); expect(r.before).toEqual([]); expect(r.after, id).toEqual([]);
      const n = body.filter((l) => l.startsWith('make ')).length; expect(r.parts[0].make, id).toBe(Math.max(1, n));
    }
  });
  it('where each square lies, and which side is which, are true to the plan', () => {
    for (const style of ['granny-square', 'hexagon'] as const) for (const join of ['sc', 'jaygo'] as const) {
      const spec = { ...squares, motif: { ...squares.motif, style, join, cols: 4, rows: 3 } }, d = made(spec), t = patternText(d), spots = placesOf(t.slice(t.indexOf('assembly: '))), at = new Map(spots.map((s) => [s.name, s])), hex = style === 'hexagon';
      expect(spots).toHaveLength(12); expect(new Set(spots.map((s) => `${s.row} ${s.place}`)).size).toBe(12);
      // the colours of the square that lies there are those of the colourway in that place of the plan
      const first = d.motif!.colorways[0].rounds[0], makes = [...t.matchAll(/^make (Motif \d+): [^,.]*(?:, colours ([A-Z=, ]+))?/gm)];
      for (const [, name, map] of makes) { const s = at.get(name)!, want = d.motif!.colorways[d.motif!.grid[s.row - 1][s.place - 1]].rounds[0]; expect(new Map((map ?? '').trim().split(/[ ,]+/).filter(Boolean).map((x) => x.split('=') as [string, string])).get(first) ?? first, `${style} ${name}`).toBe(want); }
      const lead = readBlanket(t).parts.flatMap((p) => p.lead).join(' '), pairs = join === 'sc' ? [...t.matchAll(/^seam.*?: side (\d) of (Motif \d+) to side (\d) of (Motif \d+)/gm)].map((m) => [+m[1], m[2], +m[3], m[4]] as const) : [...t.matchAll(/^make (Motif \d+): .*joining (.*)\.$/gm)].flatMap((m) => [...m[2].matchAll(/side (\d) to side (\d) of (Motif \d+)/g)].map((x) => [+x[1], m[1], +x[2], x[3]] as const));
      expect(pairs.length).toBeGreaterThan(8); expect(lead).toContain(hex ? 'side 2 on the right, side 3 at the top right' : 'side 2 on the right, side 3 at the top');
      // [row down, place right] from a square to its neighbour across a side
      const go: Record<number, (a: { row: number }, b: { row: number }) => boolean> = hex ? { 1: (a, b) => b.row > a.row, 2: (a, b) => b.row === a.row, 3: (a, b) => b.row < a.row, 4: (a, b) => b.row < a.row, 5: (a, b) => b.row === a.row, 6: (a, b) => b.row > a.row } : { 1: (a, b) => b.row > a.row, 2: (a, b) => b.row === a.row, 3: (a, b) => b.row < a.row, 4: (a, b) => b.row === a.row };
      for (const [sa, a, sb, b] of pairs) { const A = at.get(a)!, B = at.get(b)!; expect(go[sa](A, B) && go[sb](B, A), `${style}: side ${sa} of ${a}, side ${sb} of ${b}`).toBe(true); if (sa === 2) expect(B.place).toBe(A.place + 1); if (sa === (hex ? 5 : 4)) expect(B.place).toBe(A.place - 1); }
    }
  });
  it('on the page: the parts under their names, the letters with their colours, the colourways of the squares; an example as it was published', () => {
    const rows = text(page(stateOf(small), 'pattern')); expect(rows).toMatch(/The rows Foundation \(A\) Oatmeal ch \d+\./); expect(rows).toMatch(/The border .*Rnd 1 \(E\) Walnut/); expect(rows).toContain('Checked: every row and round counts out'); expect(rows).toContain('It stays until the next letter.');
    const sq = text(page(stateOf(squares), 'pattern')); expect(sq).toContain('12 squares of 5 rounds, 12.5 cm across each.'); expect(sq).toContain('Granny square make 12'); expect(sq).toMatch(/3 × 4 squares of 12\.5 cm make 38 × 51 cm, with the joins/); expect(sq).toMatch(/Joins checked: \d+ joins/); expect(sq).toContain('Where each one lies'); expect(sq).not.toMatch(/make Motif|assembly:|# /);
  });
  it('the short words are explained: what is left are words of plain English', () => {
    const open = new Set<string>(), plain = 'in next same each of ring loop as counts count does not begin round rounds first last turn fasten off work to form change through back front other only st sts sp sps loops corner corners across row rows end ends ch chs colour from hook around post a the and side with one into along chain over skipped working'.split(' ');
    for (const [, spec] of specs) for (const terms of ['US', 'UK'] as const) {
      const t = designInTerms(patternText(made(spec)), terms), known = new Set([...[...shortWords(t), ...blanketWords((x) => copyIn(x, terms))].flatMap(([w]) => w.split(/[\s,-]+/)), ...plain]);
      for (const s of readBlanket(t).parts.flatMap((p) => p.steps)) if (s.kind === 'round' && !/^(Motif|Seam) /.test(s.label!)) for (const w of s.text.match(/\b[a-z][a-z0-9]*\b/g) ?? []) if (!known.has(w) && !/^x\d+$/.test(w)) open.add(w);
    }
    expect([...open].sort()).toEqual([]);
  });
});

describe('on paper', () => {
  const shown = (spec: BlanketSpec): Shown => ({ design: made(spec), spec, text: patternText(made(spec)), terms: 'US', units: 'cm', yarn: { value: 'about 100 m, 50 g', balls: 1, byColor: [{ key: 'A', length: '60 m', weight: '30 g', balls: 1 }] }, title: 'Mine' });
  it('the leaflet has the picture, the size, the yarn of each colour and every line of the pattern; the chart says of what it is', () => {
    for (const spec of [small, squares, DEMO_BY_ID.mandala!.spec]) {
      const sheet = text(renderToStaticMarkup(<MemoryRouter><PrintSheet shown={shown(spec)} /></MemoryRouter>)), steps = readBlanket(patternText(made(spec))).parts.flatMap((p) => p.steps); expect(sheet).toContain('60 m, 30 g');
      for (const s of steps) expect(sheet).toContain(text(s.text).trim()); expect(sheet).not.toMatch(/undefined|NaN/);
    }
    expect(text(renderToStaticMarkup(<MemoryRouter><ChartPaper shown={shown(small)} /></MemoryRouter>))).toContain('not the whole blanket');
  });
});
