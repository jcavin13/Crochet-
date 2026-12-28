// Pictures of the premade mandalas for the row on their page (src/features/designer/mandala/pictures/<id>.webp), drawn by the page's own
// RingPreview. Needs Playwright with a browser. From app/: npx tsx scripts/mandala-cards.ts [id …]
// It also records what each picture shows (pictures/shown.json), so that a test notices a design that has changed since.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ringThumb } from '@/features/designer/make';
import { MANDALA_DESIGNS, markOf } from '@/features/designer/mandala/designs';
import { RingPreview } from '@/features/designer/mandala/RingPreview';
import { mandalaParams } from '@/features/designer/mandala/state';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/features/designer/mandala/pictures'), SIZE = 240;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright');
const only = process.argv.slice(2), shown: Record<string, string> = existsSync(`${OUT}/shown.json`) ? JSON.parse(readFileSync(`${OUT}/shown.json`, 'utf8')) : {};
const br = await chromium.launch();
try {
  mkdirSync(OUT, { recursive: true });
  const page = await br.newPage();
  for (const { preset: p } of MANDALA_DESIGNS) {
    if (only.length && !only.includes(p.id)) continue;
    const { rings } = ringThumb(p.id, p.spec, mandalaParams(p));
    const svg = renderToStaticMarkup(createElement(RingPreview, { rounds: rings, size: SIZE })).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const webp: string = await page.evaluate(async ([data, size]: [string, number]) => {
      const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.8).split(',')[1];
    }, [svg, SIZE]);
    writeFileSync(`${OUT}/${p.id}.webp`, Buffer.from(webp, 'base64')); shown[p.id] = markOf(rings);
    console.log(p.id, Math.round((webp.length * 3) / 4 / 1024), 'KB', shown[p.id]);
  }
  writeFileSync(`${OUT}/shown.json`, `${JSON.stringify(Object.fromEntries(Object.entries(shown).sort()), null, 2)}\n`);
} finally { await br.close(); }
