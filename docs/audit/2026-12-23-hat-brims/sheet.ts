// Contact sheets from page.cjs' pictures: the page's drawing, before, and after from the side, above and below.
// tsx sheet.ts <before folder> <after folder> <out.jpg> <large|small> name,name,...
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { HAT_STYLES } from '../../../app/src/core/hat';
import { HatPicture } from '../../../app/src/features/hats/HatPicture';
import { grid, hatOf, surprises } from './lib';
const need = createRequire(`${__dirname}/../../../app/package.json`), { createElement } = need('react'), { renderToStaticMarkup } = need('react-dom/server');
const [before, after, out, size, list] = process.argv.slice(2), large = size === 'large', W = large ? 230 : 132, H = large ? 170 : 104, Q = large ? 80 : 74;
const all = new Map([...grid(), ...surprises(), ...HAT_STYLES.map((s) => [s.id, s.design] as [string, typeof s.design])]);
const cell = (dir: string, n: string, v: string) => { const p = `${dir}/${n.replace(/ \(.*/, '').replace(/ /g, '-')}-${v}.png`; return existsSync(p) ? `<div class="c" style="background-image:url(data:image/png;base64,${readFileSync(p).toString('base64')})"></div>` : '<div class="c"></div>'; };
const rows = [...all].filter(([n]) => list.split(',').some((q) => n === q || n.replace(/ \(.*/, '') === q)).map(([n, d]) => {
  const pic = renderToStaticMarkup(createElement(HatPicture, { plan: hatOf(n, d).plan, label: n }));
  return `<div class="n">${n}</div><div class="c d">${pic}</div>${cell(before, n, 'side')}${cell(before, n, 'above')}${cell(after, n, 'side')}${cell(after, n, 'above')}${cell(after, n, 'below')}`;
});
const heads = ['drawing', 'before', 'before, above', 'after', 'after, above', 'after, below'], html = `${mkdtempSync(`${tmpdir()}/hats-`)}/a.html`;
const group = (r: string[]) => `<div class="g">${heads.map((h) => `<b>${h}</b>`).join('')}${r.join('')}</div>`, two = Math.ceil(rows.length / (large ? 1 : 2));
writeFileSync(html, `<style>body{margin:6px;font:${large ? 13 : 11}px sans-serif;background:#fff;display:flex;gap:14px;align-items:flex-start;width:max-content}.g{display:grid;grid-template-columns:repeat(6,${W}px);gap:2px}.n{grid-column:1/-1;font-weight:600;margin-top:4px}.c{width:${W}px;height:${H}px;background:#fbf8f2 center 56%/${large ? 'auto' : '150px'} no-repeat;overflow:hidden}.d{display:flex;align-items:center;justify-content:center}.d svg{width:80%;height:90%}</style>${group(rows.slice(0, two))}${rows.length > two ? group(rows.slice(two)) : ''}`);
execFileSync('node', ['-e', `const{chromium}=require('/opt/node22/lib/node_modules/playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:${large ? 1420 : 1680},height:600}});await p.goto('file://${html}');await p.screenshot({path:${JSON.stringify(out)},type:'jpeg',quality:${Q},fullPage:true});await b.close()})()`]);
