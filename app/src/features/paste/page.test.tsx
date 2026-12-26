// The paste page rendered as a reader gets it, and what happens to a pasted pattern when it is shared.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PASTE_EXAMPLES } from './examples';
import { PasteView } from './index';
import { EMPTY, type PasteState } from './state';

const render = (s: PasteState) => renderToStaticMarkup(<MemoryRouter><PasteView state={s} setState={() => {}} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

describe('the paste page', () => {
  it('empty: where the words go, three examples, and what becomes of the words', () => {
    const t = text(render(EMPTY));
    expect(t).toContain('Paste in a pattern New');
    for (const e of PASTE_EXAMPLES) expect(t).toContain(e.label);
    expect(t).toContain('It is read here on your device and sent nowhere');
    expect(t).toContain('A pattern you bought is for your own use.');
    expect(render(EMPTY)).toMatch(/<input[^>]*type="file"[^>]*accept="\.txt,text\/plain"/);
  });
  it('read: how much, the question with its readings, both texts side by side', () => {
    const t = text(render({ text: PASTE_EXAMPLES[2].text, answers: {} }));
    expect(t).toContain('All 4 rows read 1 question');
    expect(t).toContain('Question 1 of 1');
    expect(t).toContain('How many rows shall it have in all?');
    expect(t).toContain('As it was written As the app reads it');
    expect(t).toContain('28 ch. Row 1: 1 tr into 4th ch from hook');
    expect(t).toMatch(/Row 1 ch 28, tr in 4th ch from hook .* 26 stitches/);
    expect(t).toContain('Open the pattern');
    expect(t).not.toMatch(/undefined|NaN|\bnull\b/);
  });
  it('a number the pattern gives too has a tick, one that is only read has none, and the top says how many', () => {
    const html = render({ text: 'Rnd 1: 6 sc in magic ring (6)\nRnd 2: inc around (12)\nRnd 3: sc 1, inc around\nRnds 4-6: sc around', answers: {} }), t = text(html);
    expect(t).toContain('2 rounds have no number to check against. Compare those with the paper. The ones with a tick have the same number in the pattern.');
    const marks = [...html.matchAll(/<span class="pa-count( is-same)?"[^>]*>([\s\S]*?)(?:<span class="visually-hidden">([^<]*)<\/span>)?<\/span>/g)].map((m) => [text(m[2]).trim(), !!m[1], m[3] ?? '']);
    expect(marks).toEqual([['6 stitches', true, ', the same as in the pattern'], ['12 stitches', true, ', the same as in the pattern'], ['18 stitches', false, ''], ['18 stitches', false, '']]);
    expect(t).toContain('Taken without asking');
  });
  it('no number in the whole pattern: that is the first thing said, and nothing is green', () => {
    const html = render({ text: 'Rnd 1: 6 sc in magic ring\nRnd 2: inc around\nRnd 3: sc 1, inc around', answers: {} }), t = text(html);
    expect(t.indexOf('This pattern gives no stitch counts.')).toBeGreaterThan(0);
    expect(t.indexOf('This pattern gives no stitch counts.')).toBeLessThan(t.indexOf('All 3 rounds read'));
    expect(html).not.toMatch(/is-done|is-same/);
  });
  it('a round that does not add up: no all-clear above it', () => {
    const html = render({ text: 'Rnd 1: 6 sc in magic ring (6)\nRnd 2: inc in each st around (12)\nRnd 3: *sc, inc* repeat around (19)', answers: {} }), t = text(html);
    expect(t).toContain('1 does not add up'); expect(t).toContain('the pattern says 19'); expect(t).not.toContain('nothing left to ask'); expect(html).not.toContain('is-done');
  });
  it('an answered question leaves the way free, and can be looked at again', () => {
    const t = text(render({ text: PASTE_EXAMPLES[2].text, answers: { 'rows:8': '40' } }));
    expect(t).toContain('nothing left to ask'); expect(t).not.toContain('not add up');
    expect(t).toContain('1 question answered. Look at it again');
    expect(t).toContain('Rows 2-40');
  });
  it('what is not understood: its words, the reason, and a way to say it differently; the rest can be opened', () => {
    const t = text(render({ text: 'Rnd 1: 6 sc in magic ring (6)\nRnd 2: florble in every stitch\nRnd 3: sc around', answers: {} }));
    expect(t).toContain('1 of 3 rounds read');
    expect(t).toContain('2 not read');
    expect(t).toContain('Say it in other words');
    expect(t).toContain('It waits for round 2.');
    expect(t).toContain('Open what was read');
  });
  it('no pattern in it: it says so and what helps', () => {
    const html = render({ text: 'Dear all, it rains today.\nYours', answers: {} });
    expect(text(html)).toContain('No rounds or rows were found in this text.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Open/);
  });
  it('every control has a name', () => {
    for (const s of [EMPTY, { text: PASTE_EXAMPLES[1].text, answers: {} }, { text: PASTE_EXAMPLES[2].text, answers: {} }]) {
      const html = render(s);
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
      const ids = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
      for (const [tag] of html.matchAll(/<(?:input|textarea)\b[^>]*>/g)) { const id = tag.match(/ id="([^"]+)"/)?.[1]; expect(/aria-label="[^"]+"/.test(tag) || (id && ids.has(id)), tag).toBeTruthy(); }
    }
  });
});

describe('sharing a pasted pattern', () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); });
  it('is asked first; the link is made on the second tap only; other patterns are shared at once', async () => {
    const said: { message: unknown; action?: { label: string; onClick: () => void } }[] = [];
    vi.doMock('@/ui', async (orig) => ({ ...(await orig<object>()), toast: (message: unknown, o?: { action?: { label: string; onClick: () => void } }) => { said.push({ message, action: o?.action }); } }));
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const shareLink = vi.fn(() => Promise.resolve('https://example.org/#/shared?p=x'));
    vi.doMock('@/store/share', () => ({ shareLink }));
    const { copyShareLink } = await import('@/app/patternActions');
    const { readPattern } = await import('@/core/paste');
    const pasted = readPattern('Rnd 1: 6 sc in magic ring').text;
    copyShareLink(pasted);
    await Promise.resolve();
    expect(shareLink).not.toHaveBeenCalled();
    expect(said).toHaveLength(1);
    expect(String(said[0].message)).toMatch(/pasted in\. If you bought it, it is for your own use/);
    said[0].action!.onClick();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    copyShareLink('title: Mine\nnotation: 2\nRnd 1: mr, 6 sc in ring.');
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    vi.doUnmock('@/ui'); vi.doUnmock('@/store/share');
  });
});
