// Pictures of the premade squares and layouts for the rows on their page (src/features/motif/pictures/<id>.webp), drawn by the page's own
// drawings. Needs Playwright with a browser. From app/: npx tsx scripts/motif-cards.ts [id …]
// It also records what each picture shows (pictures/shown.json), so that a test notices a design that has changed since.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { designMotif, MOTIF_PRESETS } from '@/core/motif';
import { planLayout, PROJECT_TEMPLATES, sampleMotifs } from '@/core/motif/layout';
import { paramSetById } from '@/core/params';
import { MotifFigure } from '@/features/motif/draw/MotifDrawing';
import { LayoutPreview } from '@/features/motif/layout/LayoutPreview';
import { cardSpec, layoutMark, squareMark } from '@/features/motif/cards';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/features/motif/pictures'), SIZE = 240, YARN = 'worsted-4_5.0mm';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), shown: Record<string, string> = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
const params = paramSetById(YARN)!, samples = sampleMotifs(YARN), none = { order: false, arrows: false, seams: false, clashes: false };
const cards = [
  ...MOTIF_PRESETS.map((p) => ({ id: p.id, draw: () => { const d = designMotif(p.spec, params); return { mark: squareMark(d), html: renderToStaticMarkup(createElement(MotifFigure, { design: d, size: SIZE, lod: 'full' })) }; } })),
  ...PROJECT_TEMPLATES.map((t) => ({ id: `layout-${t.id}`, draw: () => ({ mark: layoutMark(t, samples), html: renderToStaticMarkup(createElement(LayoutPreview, { plan: planLayout(cardSpec(t), samples, params), overlay: none, interactive: false, lod: 'hatch' })) }) })),
];
const br = await chromium.launch();
try {
  mkdirSync(OUT, { recursive: true });
  const page = await br.newPage();
  for (const c of cards) {
    if (only.length && !only.includes(c.id)) continue;
    const { mark, html } = c.draw(), svg = /<svg[\s\S]*<\/svg>/.exec(html)![0].replace(/^<svg (?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg" ');
    const webp: string = await page.evaluate(async ([data, size]: [string, number]) => {
      const doc = new DOMParser().parseFromString(data, 'image/svg+xml').documentElement; doc.setAttribute('width', String(size)); doc.setAttribute('height', String(size)); doc.removeAttribute('style');
      const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(doc))}`; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.8).split(',')[1];
    }, [svg, SIZE]);
    writeFileSync(`${OUT}/${c.id}.webp`, Buffer.from(webp, 'base64')); shown[c.id] = mark;
    console.log(c.id, Math.round((webp.length * 3) / 4 / 1024), 'KB', mark);
  }
  writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(shown).sort()), null, 2)}\n`);
} finally { await br.close(); }
