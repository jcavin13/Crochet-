// Contact sheet from page.cjs' pictures: rows of hats, the view as it opens, front, side, back, below. tsx sheet.ts <folder> <out.jpg> name,name,...
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const [dir, out, list] = process.argv.slice(2), views = [['opens', 'as it opens'], ['front', 'front'], ['side', 'side'], ['back', 'back'], ['below', 'from below']], html = `${mkdtempSync(`${tmpdir()}/flaps-`)}/a.html`;
const cell = (n: string, v: string) => `<div class="c" style="background-image:url(data:image/png;base64,${readFileSync(`${dir}/${n}-${v}.png`).toString('base64')})"></div>`;
writeFileSync(html, `<style>body{margin:6px;font:13px sans-serif;background:#fff}.g{display:grid;grid-template-columns:repeat(5,230px);gap:2px}.n{grid-column:1/-1;font-weight:600;margin-top:4px}.c{width:230px;height:215px;background:#fbf8f2 center 52% no-repeat}</style><div class="g">${views.map((v) => `<b>${v[1]}</b>`).join('')}${list.split(',').map((n) => `<div class="n">${n.replace(/-/g, ' ')}</div>${views.map((v) => cell(n, v[0])).join('')}`).join('')}</div>`);
execFileSync('node', ['-e', `const{chromium}=require('/opt/node22/lib/node_modules/playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1172,height:600}});await p.goto('file://${html}');await p.screenshot({path:${JSON.stringify(out)},type:'jpeg',quality:78,fullPage:true});await b.close()})()`]);
