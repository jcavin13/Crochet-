// A reference sheet of the motif drawing (#/motifs?sheet=textures): the ten texture looks on
// square, hexagon and circle at thumbnail sizes, every preset at 48 px, and the half / quarter
// pieces — for checking legibility (screenshots), not linked from the app.
import { useEffect, useState } from 'react';
import { paramSetById, paramsFile } from '@/core/params';
import { MOTIF_PRESETS, designMotif, partialMotif, partsFor, type MotifDesign } from '@/core/motif';
import { MotifDrawing, MotifFigure, type DrawBand } from './MotifDrawing';
import { STITCHY_LABEL, type Stitchy } from './texture';

const LOOKS = Object.keys(STITCHY_LABEL) as Stitchy[];
const HEX = ['#f3d27a', '#e98a63', '#7a9e7e', '#3f6f8f', '#efe6d2'];

/** Five rounds: a solid centre, then four rounds of `look`, each about 11 mm deep. */
function sampleBands(n: number, look: Stitchy): DrawBand[] {
  return Array.from({ length: 5 }, (_, i) => ({ rInner: i * 12, rOuter: (i + 1) * 12, n: i === 0 && n ? n : n, stitchy: i === 0 ? 'solid' : look, hex: HEX[i] }));
}

function Swatch({ n, look, px }: { n: number; look: Stitchy; px: number }) {
  const bands = sampleBands(n, look);
  const a = 60, R = n ? a / Math.cos(Math.PI / n) : a;
  const v = R * 1.04;
  const lod = px >= 150 ? 'full' : px >= 22 ? 'hatch' : 'flat';
  return (
    <svg width={px} height={px} viewBox={`${-v} ${-v} ${2 * v} ${2 * v}`} aria-label={`${STITCHY_LABEL[look]}, ${px} px`} role="img">
      <MotifDrawing bands={bands} n={n} lod={lod} minW={(2 * v) / px} />
    </svg>
  );
}

export function TextureSheet() {
  const [designs, setDesigns] = useState<MotifDesign[]>([]);
  useEffect(() => {
    const P = paramSetById('worsted-4_5.0mm') ?? paramsFile.sets[0];
    const t = setTimeout(() => setDesigns(MOTIF_PRESETS.map((p) => designMotif(p.spec, P))), 20);
    return () => clearTimeout(t);
  }, []);
  const P = paramSetById('worsted-4_5.0mm') ?? paramsFile.sets[0];
  const pick = ['classic-granny', 'solid-granny', 'solid-hexagon', 'granny-hexagon', 'octagon'];
  const parts = designs.filter((_d, i) => pick.includes(MOTIF_PRESETS[i]?.id)).flatMap((d) => partsFor(d.shape).map((p) => ({ parent: d, part: p, made: partialMotif(d, p, P) })));
  return (
    <div className="mo-texsheet">
      <h2>Motif textures</h2>
      <table className="mo-texsheet__grid">
        <thead><tr><th>Look</th><th>40 px</th><th>56 px</th><th>hexagon 56</th><th>circle 56</th><th>160 px (full)</th></tr></thead>
        <tbody>
          {LOOKS.map((l) => (
            <tr key={l}>
              <th scope="row">{STITCHY_LABEL[l]}</th>
              <td><Swatch n={4} look={l} px={40} /></td>
              <td><Swatch n={4} look={l} px={56} /></td>
              <td><Swatch n={6} look={l} px={56} /></td>
              <td><Swatch n={0} look={l} px={56} /></td>
              <td><Swatch n={4} look={l} px={160} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Presets at 48 px and 96 px</h3>
      <div className="mo-texsheet__row">
        {designs.map((d) => <figure key={d.title}><MotifFigure design={d} size={48} /><MotifFigure design={d} size={96} /><figcaption>{d.title}</figcaption></figure>)}
      </div>
      <h3>Half and quarter motifs (their own rows; cut edge with row-end ticks; chevrons = row direction)</h3>
      <div className="mo-texsheet__row">
        {parts.map(({ parent, part, made }) => made && (
          <figure key={parent.title + part}><MotifFigure design={made} size={56} /><MotifFigure design={made} size={150} /><figcaption>{made.title}</figcaption></figure>
        ))}
      </div>
    </div>
  );
}
