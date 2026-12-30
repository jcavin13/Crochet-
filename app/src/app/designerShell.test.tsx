// The shared page of the designers: its order, its names, and that no line of a pattern is lost when it is set to be read.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BALL_STYLES, inTerms, makingUp, planBall } from '@/core/ball';
import { FORM_STYLES, makingForm, makingUp as formMakingUp, planForm } from '@/core/form';
import { recorded } from '@/core/form/recorded';
import { AllDesigns, DesignerShell, DesignRow, Fold, Folds, KeptFold, KindRow } from './DesignerShell';
import { PatternToRead, readText, shortWords } from './PatternToRead';

const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const none = () => {};

describe('the page', () => {
  const html = renderToStaticMarkup(<MemoryRouter><DesignerShell<'change' | 'pattern' | 'chart'> page="pixel" kind="round" how={<p>So.</p>} ready onCrochet={none} print={[{ label: 'The pattern', onSelect: none }]} onSave={none} more={[{ label: 'Open in the editor', onSelect: none }]}
    kinds={<KindRow label="What" now="b" items={[{ key: 'a', label: 'Kind A', to: '/a' }, { key: 'b', label: 'Kind B', to: '/b' }]} />}
    piece={{ label: 'The piece', picture: <b>PICTURE</b>, corner: <b>CORNER</b>, name: 'Its name', line: '9 cm', bad: 'lies badly' }} surprise={{ onClick: none }} history={{ undo: none }} safety={{ short: 'Not a toy.', whole: <p>Really not.</p> }} notes={<p>NOTES</p>}
    designs={<DesignRow now="x" onPick={none} filters={[{ value: 'all', label: 'All', say: '', has: () => true }]} designs={[{ id: 'x', label: 'Design X', picture: null }]} />}
    tabs={[{ id: 'change', label: 'Change it', panel: <Folds><Fold title="Size" now="9 cm" open>SLIDER</Fold><KeptFold kept={[{ key: 's', word: '9 cm', let: none }]} /></Folds> }, { id: 'pattern', label: 'Pattern', panel: 'ROUNDS' }, { id: 'chart', label: 'Chart', panel: 'SYMBOLS' }]} tab="change" onTab={none} /></MemoryRouter>);
  it('stands in one order on every designer', () => {
    const at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['<h1', 'Pixel pictures', 'Crochet it<', '>Print<', '>Save<', 'aria-label="More"', 'Kind A', 'Kind B', 'PICTURE', 'CORNER', '>Surprise me<', 'aria-label="Undo"', 'aria-label="Redo"', 'Its name', '9 cm', 'lies badly', 'Not a toy.', 'NOTES', 'Start from a design', 'All 1', 'Design X', '>Change it<', '>Pattern<', '>Chart<', 'Size', 'SLIDER', 'keeps 9 cm', 'ROUNDS', 'SYMBOLS'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b)); expect(html).toMatch(/aria-current="page"[^>]*><[^>]*>Kind B|aria-current="page"[^>]*>.{0,60}Kind B/); expect(html).toMatch(/aria-label="Redo"[^>]*disabled=""/); expect(html).not.toMatch(/aria-label="Undo"[^>]*disabled=""/);
    expect((html.match(/role="tabpanel"[^>]*hidden=""/g) ?? []).length).toBe(2); expect(html).toMatch(/aria-label="More"[^>]*aria-haspopup="menu"|aria-haspopup="menu"[^>]*aria-label="More"/);
  });
  it('without a Surprise me the two buttons for undo and redo stand at the right by themselves, and say so', () => {
    const page = renderToStaticMarkup(<MemoryRouter><DesignerShell<'a'> page="amigurumi" how={null} ready onCrochet={none} print={[]} more={[]} onSave={none} piece={{ label: 'The piece', picture: null, name: 'x', line: null }} history={{ undo: none }} tabs={[{ id: 'a', label: 'A', panel: null }]} tab="a" onTab={none} /></MemoryRouter>);
    expect(page).toContain('aria-label="Undo and redo"'); expect(page).not.toContain('Surprise me');
    const css = readFileSync(fileURLToPath(new URL('designerShell.css', import.meta.url)), 'utf8');
    expect(css).toMatch(/\.ds-tools \{[^}]*justify-content: flex-end/); expect(css).not.toContain('.ds-tools > :first-child');   // or Undo is moved away in place of the button that is not there
  });
  it('a filter shows only what it is for, with how many there are', () => {
    const all = renderToStaticMarkup(<AllDesigns onPick={none} designs={[{ id: 'x', label: 'X', sub: 'one', picture: null }, { id: 'y', label: 'Y', picture: null }]} filters={[{ value: 'x', label: 'Only X', say: 'What X is.', has: (id) => id === 'x' }, { value: 'all', label: 'All', say: '', has: () => true }]} />);
    expect(words(all)).toMatch(/Only X 1 All 2 What X is\. X one/); expect(all).not.toContain('data-id="y"');
  });
  it('the piece stays by being sticky and scaled, never by script; those who want little movement get one step; targets for a finger', () => {
    const css = readFileSync(fileURLToPath(new URL('designerShell.css', import.meta.url)), 'utf8'), src = readFileSync(fileURLToPath(new URL('DesignerShell.tsx', import.meta.url)), 'utf8');
    expect(css).toMatch(/\.ds-piece \{ position: sticky/); expect(css).toMatch(/@supports \(animation-timeline: view\(\)\) \{\s*@media \(prefers-reduced-motion: no-preference\)/); expect(src).not.toMatch(/addEventListener\('scroll'/); expect(css.slice(css.indexOf('@media (pointer: coarse)'))).toContain('min-height: var(--tap)');
  });
});

describe('a pattern to read', () => {
  const texts: { id: string; text: string; tail: string[] }[] = [
    ...BALL_STYLES.map((s) => { const p = planBall(s.design), m = makingUp(p); return { id: s.id, text: p.text, tail: [m.close, m.loop, ...m.stiffen] }; }),
    ...FORM_STYLES.map((s) => ({ id: s.id, text: recorded(s.id), tail: [] })),
  ];
  it('no line is lost: every round, every note, every part, in their order and in the words of the text, in both terms', () => {
    for (const { id, text } of texts) for (const t of [text, inTerms(text, 'UK')]) {
      const body = t.slice(t.indexOf('\n\n')).split('\n').filter((l) => l.trim()), r = readText(t);
      const back = [...r.before.map((n) => `# ${n}`), ...r.parts.flatMap((p) => [...p.lead.map((n) => `# ${n}`), ...(p.name ? [`piece ${p.name}:`] : []), ...p.steps.map((s) => (s.kind === 'round' ? `${s.label}${s.thread ? ` (${s.thread})` : ''}: ${s.text}${s.count ? ` ${s.count}` : ''}` : s.kind === 'note' ? `# ${s.text}` : s.text))]), ...r.after.map((s) => `# ${s.text}`)];
      expect(back, id).toEqual(body.filter((l) => !l.startsWith('make '))); expect(r.parts.reduce((n, p) => n + p.make, 0), id).toBe(Math.max(1, body.filter((l) => l.startsWith('make ')).length)); expect(r.parts.every((p) => p.make > 0 && p.steps.some((s) => s.kind === 'round')), id).toBe(true);
    }
  });
  it('the finishing stands once: what the page sets as steps is what the notes at the end say', () => {
    for (const { id, text, tail } of texts.filter((x) => x.tail.length)) { const said = readText(text).after.map((s) => s.text).join(' '); for (const t of tail) expect(said, id).toContain(t); expect(readText(text).after, id).toHaveLength(4); }
    const p = planForm(FORM_STYLES.find((s) => s.id === 'chapel-bell')!.design), m = formMakingUp(p.design, p), said = readText(p.text).after.map((s) => s.text); expect(said).toEqual([m.finish, ...makingForm(p.design, p), `Stiffening: ${m.steps.map((s, k) => `${k + 1}. ${s}`).join(' ')}`, ...m.use]);
  });
  it('part names, bold numbers, notes, the thread by its colour where there are two; nothing that looks like code', () => {
    const of = (id: string) => texts.find((x) => x.id === id)!.text, two = words(renderToStaticMarkup(<PatternToRead text={of('red-roofs')} threads={[{ mark: 'A', name: 'White', hex: '#fff' }, { mark: 'B', name: 'Holly red', hex: '#a83232' }]} finishing={null} />));
    expect(two).toMatch(/Rnd 1 \(A\) White mr, .*Rnd 2 \(B\) Holly red sl st/);
    const html = renderToStaticMarkup(<PatternToRead text={of('mistletoe')} />), seen = words(html.replace(/<details class="written-details[\s\S]*?<\/details>/, '')); expect(html).toMatch(/<h3>First half<\/h3><p class="ptr-rnd"><b>Rnd 1<\/b> mr/); expect(seen).toContain('Second half Rnd 1 to 11'); expect(seen).not.toMatch(/piece (First|Second)|make (First|Second)|# |Rnd 1 \(A\)/);
    // what leads into the second half is in sight while the half itself is folded
    expect(html.indexOf('The second half is the same')).toBeLessThan(html.indexOf('class="ptr-part"')); expect(words(renderToStaticMarkup(<PatternToRead text={of('pleated-angel')} />))).toContain('Wing make 2');
  });
  it('the short words are those that occur, in the terms of the text', () => {
    const t = texts[0].text, us = new Map(shortWords(t)), uk = new Map(shortWords(inTerms(t, 'UK'))); expect(us.get('dc')).toBe('double crochet'); expect(uk.get('tr')).toBe('treble crochet'); expect(uk.get('dc')).toBe('double crochet'); expect(uk.has('sc')).toBe(false); expect(us.has('puff')).toBe(false); expect(us.get('join')).toBe('slip stitch into the first stitch of the round');
    // every short word of every pattern is explained: what is left are words of plain English
    const open = new Set<string>();
    for (const { id, text } of texts) for (const x of [text, inTerms(text, 'UK')]) {
      const known = new Set([...shortWords(x).flatMap(([w]) => w.split(/[\s,]+/)), ...'in next same each of ring loop as counts begin round first last turn fasten off work to form change through back other only behind st sts sp sps loops'.split(' ')]);
      const used = new Set(readText(x).parts.flatMap((p) => p.steps).filter((s) => s.kind === 'round').flatMap((s) => s.text.match(/\b[a-z][a-z0-9]*\b/g) ?? [])); for (const w of used) if (!known.has(w) && !/^x\d+$/.test(w)) open.add(w);
    }
    expect([...open].sort()).toEqual(['corresponding', 'half', 'leg']);
  });
});

describe('the styles of one designer', () => {
  // hats once stacked the buttons on their picture under a class that shawls and balls carry as well, and the shawl's buttons lay on the shawl
  it('change the shared page only under a name of their own, not under one that several pages carry', () => {
    const dir = fileURLToPath(new URL('../features/', import.meta.url));
    const sheets = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'));
    expect(sheets.length).toBeGreaterThan(20);
    for (const f of sheets) expect(readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(/\.(?:ht|lb|dz)-page[^{},]*\.ds-[^{},]*/g), f).toBeNull();
  });
});
