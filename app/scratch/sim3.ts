import { designBlanket, DEFAULT_SPEC } from '../src/core/blanket';
for (let cm = 15; cm <= 60; cm++) {
  const d = designBlanket({ ...DEFAULT_SPEC, construction: 'round', size: { widthCm: cm, heightCm: cm }, round: { style: 'mitred-square', textures: ['sc'], corner: 'auto' }, stripes: { kind: 'solid' } }, undefined, { compile: false });
  const rs = d.text.split('\n').filter(l => /^Rnd/.test(l));
  const last = rs[rs.length - 1];
  if (/\(2 sc in next st/.test(last)) console.log(cm, rs.length, last.slice(0, 80));
}
