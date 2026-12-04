import { designBlanket, DEFAULT_SPEC } from '../src/core/blanket';
const d = designBlanket({ ...DEFAULT_SPEC, size: { widthCm: 40, heightCm: 40 }, terms: process.argv[2] as any });
console.log(d.text.split('\n').filter(l => /^(Rows?|Rnds?|Foundation|colors|shape|#)/.test(l)).slice(0, 30).join('\n'));
const r = designBlanket({ ...DEFAULT_SPEC, construction: 'round', round: { style: 'circle-to-square', textures: ['dc'], corner: 'auto' }, size: { widthCm: 60, heightCm: 60 }, stripes: { kind: 'even', rows: 3, colors: ['A', 'B'] } });
console.log(r.text.split('\n').filter(l => /^(Rows?|Rnds?|Foundation|colors|shape|#)/.test(l)).map(l=>l.slice(0,60)).join('\n'));
