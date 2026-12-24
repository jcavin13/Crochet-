// The "Lace balls" section on Home: six designs read from the data, and nothing heavy for them.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BALL_STYLES, showcase, type BallStyle } from '@/core/ball/styles';
import { resolveRoute } from '@/app/routes';
import HomePage from './index';

const html = renderToStaticMarkup(<MemoryRouter><HomePage /></MemoryRouter>), text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const section = html.split('<section').find((s) => s.includes('gal-balls'))!;

describe('lace balls on Home', () => {
  it('stands between the examples and the vintage patterns, marked as new, with a link to all of them', () => {
    const heads = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => text(m[1]).trim()), at = heads.indexOf('Lace balls New'); expect(heads.slice(at - 1, at + 2)).toEqual(['Example patterns', 'Lace balls New', 'Vintage patterns']);
    expect(text(section)).toContain('Lace balls New'); expect(text(section)).toContain(`All ${BALL_STYLES.length}`); expect(section).toMatch(/href="\/balls"/);
  });
  it('six cards that open their design, with a picture that loads when it is seen, how it is made, size and thread', () => {
    const links = [...section.matchAll(/href="(\/balls\?design=([^"]+))"/g)]; expect(links).toHaveLength(6);
    for (const [, url, id] of links) { const s = BALL_STYLES.find((x) => x.id === id)!; expect(resolveRoute(url).page).toBe('balls'); expect(text(section)).toContain(s.label); }
    expect((section.match(/<img[^>]*loading="lazy"/g) ?? []).length).toBe(6); expect(text(section)).toMatch(/Two halves 9 cm \(3\.5 in\) across Crochet cotton no\. 10/); expect(text(section)).toContain('One spiral');
  });
  it('the six look different: every idea once, every construction, several colours', () => {
    const six = showcase(6); expect(new Set(six.map((s) => s.design.idea)).size).toBe(6); expect(new Set(six.map((s) => s.design.construction)).size).toBe(3); expect(new Set(six.map((s) => s.design.color.hex)).size).toBeGreaterThan(2);
    // one of them dropped, or many more designs: still six, still different
    for (const gone of six) { const left = showcase(6, BALL_STYLES.filter((s) => s !== gone)); expect(left).toHaveLength(6); expect(left).not.toContain(gone); expect(new Set(left.map((s) => s.design.idea)).size).toBe(6); }
    const twin: BallStyle = { ...six[0], id: 'another-star' }, rest = showcase(6, [twin, ...BALL_STYLES.filter((s) => s !== six[2])]); expect(rest).toHaveLength(6); expect(rest).not.toContain(twin);
    const one: BallStyle = BALL_STYLES[0]; expect(showcase(6, [one])).toEqual([one]);
  });
  it('Home does not load the designer: only the designs, their words and the addresses of the pictures', () => {
    const src = (f: string) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8'), real = (f: string) => [...src(f).matchAll(/^import (?!type)[^;]*? from '([^']+)'/gm)].map((m) => m[1]);
    expect(real('./index.tsx').filter((x) => /ball/i.test(x)).sort()).toEqual(['@/core/ball/styles', '@/features/balls/pictures', '@/features/balls/words']);
    expect(real('../balls/words.ts')).toEqual(['@/core/ball/types']); expect(real('../balls/pictures.ts')).toEqual([]); expect(real('../../core/ball/styles.ts')).toEqual([]); expect(real('../../core/ball/types.ts')).toEqual([]);
  });
});
