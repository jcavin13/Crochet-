// The colour preview: the whole blanket at scale, rows or rounds as coloured bands with the
// border — drawn from the design's own rows/rounds (heights, colours) and finished size.
import { useId, useMemo } from 'react';
import type { BlanketDesign, BlanketSpec, PaletteColor, ThumbKind } from '@/core/blanket';
import { BORDERS, STITCH_BY_ID } from '@/core/blanket';

const colorOf = (palette: PaletteColor[], key: string) => palette.find((c) => c.key === key)?.hex ?? '#ccc';

function polygon(n: number, apothem: number, rot = 0): string {
  const R = apothem / Math.cos(Math.PI / n);
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i * 2 * Math.PI) / n;
    pts.push(`${(R * Math.cos(a)).toFixed(2)},${(R * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** A faint texture for the body, per stitch pattern, in body units (mm). */
function Texture({ id, kind, colW, rowH }: { id: string; kind: ThumbKind; colW: number; rowH: number }) {
  const w = colW * (kind === 'granny' ? 4 : kind === 'shell' ? 6 : kind === 'v' ? 3 : kind === 'ripple' ? 12 : kind === 'bobble' ? 4 : 2);
  const h = rowH * 2;
  let body: React.ReactNode;
  switch (kind) {
    case 'granny':
      body = <><path d={`M${w * 0.1} ${h / 2}L${w * 0.35} ${h * 0.05}M${w * 0.35} ${h / 2}V${h * 0.05}M${w * 0.6} ${h / 2}L${w * 0.35} ${h * 0.05}`} /><path d={`M${w * 0.6} ${h}L${w * 0.85} ${h * 0.55}M${w * 0.85} ${h}V${h * 0.55}M${w * 1.1} ${h}L${w * 0.85} ${h * 0.55}`} /></>;
      break;
    case 'shell':
      body = <path d={`M${w * 0.1} ${h / 2}Q${w * 0.5} ${-h * 0.1} ${w * 0.9} ${h / 2}M${w * 0.6} ${h}Q${w} ${h * 0.4} ${w * 1.4} ${h}M${-w * 0.4} ${h}Q0 ${h * 0.4} ${w * 0.4} ${h}`} />;
      break;
    case 'v':
      body = <path d={`M${w * 0.2} ${h * 0.1}L${w / 2} ${h * 0.45}L${w * 0.8} ${h * 0.1}M${w * 0.2} ${h * 0.6}L${w / 2} ${h * 0.95}L${w * 0.8} ${h * 0.6}`} />;
      break;
    case 'mesh':
      body = <rect x={w * 0.15} y={h * 0.1} width={w * 0.7} height={h * 0.32} rx={w * 0.05} />;
      break;
    case 'moss':
      body = <path d={`M${w * 0.1} ${h * 0.25}H${w * 0.4}M${w * 0.6} ${h * 0.75}H${w * 0.9}`} />;
      break;
    case 'bobble':
      body = <circle cx={w / 2} cy={h / 4} r={Math.min(w, h) * 0.16} />;
      break;
    case 'griddle':
      body = <path d={`M${w * 0.25} ${h * 0.05}V${h * 0.45}M${w * 0.75} ${h * 0.55}V${h * 0.95}`} />;
      break;
    case 'ripple':
      body = null;
      break;
    default:
      body = <path d={`M${w * 0.25} ${h * 0.08}V${h * 0.42}M${w * 0.75} ${h * 0.58}V${h * 0.92}`} />;
  }
  return (
    <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
      <g fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth={Math.max(0.6, colW * 0.12)} strokeLinecap="round">{body}</g>
    </pattern>
  );
}

export function BlanketPreview({ design, spec, className, label }: { design: BlanketDesign; spec: BlanketSpec; className?: string; label?: string }) {
  const W = design.size.achieved.widthCm * 10;
  const H = design.size.achieved.heightCm * 10;
  const pad = Math.max(W, H) * 0.03;
  // ids unique per preview instance (issue B5): two previews on one page must not share defs
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const ids = useMemo(() => ({ tex: `bk-tex-${uid}`, shadow: `bk-shadow-${uid}`, granny: `bk-granny-${uid}` }), [uid]);
  const content = useMemo(() => draw(design, spec, ids), [design, spec, ids]);
  return (
    <svg data-widened={content.widened || undefined} className={className} viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} role="img" aria-label={label ?? `Colour preview, ${design.size.achieved.widthCm} by ${design.size.achieved.heightCm} cm`} preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id={ids.shadow} x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy={Math.max(W, H) * 0.004} stdDeviation={Math.max(W, H) * 0.006} floodOpacity="0.25" /></filter>
        {content.defs}
      </defs>
      <g filter={`url(#${ids.shadow})`}>{content.body}</g>
    </svg>
  );
}

type Ids = { tex: string; shadow: string; granny: string };

function draw(d: BlanketDesign, spec: BlanketSpec, ids: Ids): { defs: React.ReactNode; body: React.ReactNode; widened?: boolean } {
  const W = d.size.achieved.widthCm * 10;
  const H = d.size.achieved.heightCm * 10;
  const pal = spec.palette;
  if (spec.construction === 'rect') {
    const pat = STITCH_BY_ID[spec.body.pattern];
    const border = d.lines.filter((l) => l.section === 'border');
    const rows = d.lines.filter((l) => l.label === 'Row');
    // border rounds are a few mm in a blanket a metre and more across: each is drawn at least
    // ~0.6 % of the blanket (a few pixels on a phone) so a border reads as rounds (issue B5);
    // the caption says when that widens it
    const minBand = Math.max(W, H) * 0.006;
    const last = border[border.length - 1];
    const edging = last ? BORDERS.find((b) => b.name === last.note)?.kind : undefined;
    const scalloped = edging === 'shell' || edging === 'picot' || edging === 'ruffle';
    // an edging needs a little more room to show its shells / picots
    const hv = border.map((l, i) => Math.max(l.height, minBand * (scalloped && i === border.length - 1 ? 1.8 : 1)));
    const bw = hv.reduce((a, h) => a + h, 0);
    const bodyW = W - 2 * bw, bodyH = H - 2 * bw;
    const rowH = rows.length ? bodyH / rows.length : bodyH;
    const colW = d.size.body ? bodyW / d.size.body.columns : 5;
    // one stitch of the edging's base round: a C2C body has no columns of stitches (its "columns"
    // are tiles), so the shells and picots are spaced by the stitches of the round they are worked
    // into, round the blanket's outline (one shell over 6 sts, a picot every 3 sc)
    const base = border.length > 1 ? Number(/\d+/.exec(String(border[border.length - 2].count))?.[0]) : 0;
    const edgeSt = d.c2c && base > 0 ? (2 * (W + H)) / base : colW;
    const out: React.ReactNode[] = [];
    // border rounds: outermost first; the last round's edging (shells, picots, ruffle) drawn as such
    let inset = bw;
    const rects: { x: number; y: number; w: number; h: number; c: string; hv: number }[] = [];
    border.forEach((l, i) => {
      inset -= hv[i];
      rects.push({ x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset, c: colorOf(pal, l.color), hv: hv[i] });
    });
    const sepW = Math.max(0.5, minBand * 0.1);
    rects.reverse().forEach((r, i) => {
      const outer = i === 0;
      if (outer && scalloped) {
        out.push(<path key={`b${i}`} d={edgingPath(W, H, edging as 'shell' | 'picot' | 'ruffle', r.hv, edgeSt)} fill={r.c} stroke="#000" strokeOpacity={edging === 'picot' ? 0.4 : 0.2} strokeWidth={edging === 'picot' ? sepW * 1.6 : sepW} strokeLinejoin="round" />);
      } else out.push(<rect key={`b${i}`} x={r.x} y={r.y} width={r.w} height={r.h} rx={Math.min(W, H) * 0.004} fill={r.c} />);
    });
    // a fine line between border rounds (and round the body), so same-coloured rounds still count
    rects.slice(1).forEach((r, i) => out.push(<rect key={`sep${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth={sepW} />));
    const ripple = pat?.id === 'ripple';
    if (d.c2c) {
      // corner-to-corner: the tiles in their colours, Row 1 at the bottom-left; the posts of each
      // tile drawn faintly (alternately up and across) when the tiles are big enough to see
      const c = d.c2c, tw = bodyW / c.W, th = bodyH / c.H;
      const marks = c.W * c.H <= 1600;
      for (let i = 0; i < c.W; i++) for (let j = 0; j < c.H; j++) {
        const x = bw + i * tw, y = bw + bodyH - (j + 1) * th;
        out.push(<rect key={`t${i}-${j}`} x={x} y={y} width={tw + Math.min(0.6, tw * 0.05)} height={th + Math.min(0.6, th * 0.05)} fill={colorOf(pal, c.tiles[i][j])} />);
        if (marks) {
          const up = (i + j) % 2 === 0;
          const p = [1, 2, 3].map((q) => (up ? `M${x + (q * tw) / 4} ${y + th * 0.15}V${y + th * 0.85}` : `M${x + tw * 0.15} ${y + (q * th) / 4}H${x + tw * 0.85}`)).join('');
          out.push(<path key={`m${i}-${j}`} d={p} stroke="#000" strokeOpacity="0.14" strokeWidth={Math.max(0.5, tw * 0.05)} fill="none" />);
        }
      }
    } else rows.forEach((l, i) => {
      const y = bw + bodyH - (i + 1) * rowH;
      out.push(<rect key={i} x={bw} y={y} width={bodyW} height={rowH + Math.min(0.6, rowH * 0.1)} fill={colorOf(pal, l.color)} />);
    });
    if (pat) out.push(<rect key="tex" x={bw} y={bw} width={bodyW} height={bodyH} fill={`url(#${ids.tex})`} />);
    if (ripple) {
      // the wavy top and bottom edges
      const period = 12 * colW, amp = Math.min(rowH * 2.2, bw > 0 ? bw * 0.9 : rowH * 2);
      const wave = (y0: number, dir: number) => {
        let p = `M${bw} ${y0}`;
        for (let x = 0; x < bodyW - 1e-6; x += period / 2) p += `L${bw + Math.min(bodyW, x + period / 2)} ${y0 + (Math.round(x / (period / 2)) % 2 ? -1 : 1) * dir * amp * 0.5}`;
        return p;
      };
      out.push(<path key="wave-t" d={wave(bw, 1)} fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth={Math.max(1, colW * 0.4)} />);
      out.push(<path key="wave-b" d={wave(bw + bodyH, -1)} fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth={Math.max(1, colW * 0.4)} />);
    }
    if (border.length) out.push(<rect key="sep-body" x={bw} y={bw} width={bodyW} height={bodyH} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth={sepW} />);
    return { defs: pat ? <Texture id={ids.tex} kind={pat.thumb} colW={colW} rowH={rowH} /> : null, body: out, widened: bw > 1.15 * border.reduce((a, l) => a + l.height, 0) + 1e-9 };
  }
  if (spec.construction === 'motif' && d.motif) {
    const m = d.motif;
    const a = m.acrossMm;
    const rounds = m.lines.filter((l) => l.label === 'Rnd');
    const radii: number[] = [];
    let r = 0;
    for (const l of rounds) { r += l.height; radii.push(r); }
    const scale = a / 2 / (radii[radii.length - 1] || 1);
    const cells: React.ReactNode[] = [];
    const joinC = colorOf(pal, m.joinColor);
    const granny = m.shape === 'square' && spec.motif.style === 'granny-square';
    m.grid.forEach((row, i) => row.forEach((cw, j) => {
      const colours = m.colorways[cw]?.rounds ?? [];
      let cx: number, cy: number;
      if (m.shape === 'square') { cx = j * a + a / 2; cy = i * a + a / 2; }
      else { const side = a / Math.sqrt(3); cx = j * a + a / 2 + (i % 2 ? a / 2 : 0); cy = side + i * 1.5 * side; }
      const shapes = radii.map((rr, k) => ({ rr: rr * scale, c: colorOf(pal, colours[k] ?? colours[0]) })).reverse();
      cells.push(
        <g key={`${i}-${j}`} transform={`translate(${cx} ${cy})`}>
          {shapes.map((s, k) => (m.shape === 'square'
            ? <rect key={k} x={-s.rr} y={-s.rr} width={2 * s.rr} height={2 * s.rr} fill={s.c} stroke={k === 0 ? joinC : 'none'} strokeWidth={a * 0.012} />
            : <polygon key={k} points={polygon(6, s.rr, Math.PI / 6)} fill={s.c} stroke={k === 0 ? joinC : 'none'} strokeWidth={a * 0.012} />))}
          {granny && <use href={`#${ids.granny}`} />}
        </g>,
      );
    }));
    // granny squares: the chain spaces between the clusters and at the corners, drawn once and reused
    const gr: React.ReactNode[] = [];
    if (granny) radii.forEach((rr, k) => {
      const rIn = (k ? radii[k - 1] : 0) * scale, rOut = rr * scale, t = rOut - rIn, mid = (rIn + rOut) / 2;
      if (k === 0 || mid <= t) return;
      const side = 2 * mid, groups = Math.max(1, Math.round(side / (t * 1.6))), period = side / groups, gap = Math.min(period * 0.22, t * 0.45);
      gr.push(<rect key={k} x={-mid} y={-mid} width={side} height={side} fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth={t * 0.62} strokeDasharray={`${gap} ${period - gap}`} strokeDashoffset={gap / 2} />);
    });
    return { defs: granny ? <g id={ids.granny}>{gr}</g> : null, body: cells };
  }
  // in the round: nested shapes from the round heights, scaled to the finished size
  const style = spec.round.style;
  const rounds = d.lines.filter((l) => l.label === 'Rnd');
  const total = rounds.reduce((a, l) => a + l.height, 0) || 1;
  const cx = W / 2, cy = H / 2;
  const out: React.ReactNode[] = [];
  const isRect = style === 'rect-round';
  const core = isRect ? Math.max(0, W - H) : 0;
  const half = (isRect ? H : Math.min(W, H)) / 2;
  const k = half / total;
  let acc = 0;
  const bands = rounds.map((l, i) => { acc += l.height; return { r: acc * k, c: colorOf(pal, l.color), i, note: l.note }; });
  let squareFrom = 0;
  if (style === 'circle-to-square') squareFrom = rounds.findIndex((l) => l.note === 'squaring round');
  const lace = style === 'mandala' && rounds.length >= 2 && rounds[rounds.length - 1].note?.startsWith('lace');
  bands.slice().reverse().forEach((b) => {
    const key = `r${b.i}`;
    if (style === 'circle' || style === 'mandala' || (style === 'circle-to-square' && b.i < squareFrom)) {
      if (lace && b.i === bands.length - 1) out.push(<path key={key} d={scallop(cx, cy, b.r, 48)} fill={b.c} />);
      else out.push(<circle key={key} cx={cx} cy={cy} r={b.r} fill={b.c} />);
    } else if (style === 'hexagon' || style === 'octagon') {
      const n = style === 'hexagon' ? 6 : 8;
      out.push(<polygon key={key} points={polygon(n, b.r, style === 'hexagon' ? Math.PI / 6 : Math.PI / 8)} transform={`translate(${cx} ${cy})`} fill={b.c} />);
    } else if (isRect) {
      out.push(<rect key={key} x={cx - core / 2 - b.r} y={cy - b.r} width={core + 2 * b.r} height={2 * b.r} rx={b.r * 0.05} fill={b.c} />);
    } else {
      out.push(<rect key={key} x={cx - b.r} y={cy - b.r} width={2 * b.r} height={2 * b.r} rx={b.r * 0.015} fill={b.c} />);
    }
  });
  // a giant granny square: the chain spaces between the 3-dc groups, and the corner spaces, as
  // short dark dashes along each round — not plain nested bands (B5)
  if (style === 'granny-square') {
    bands.forEach((b, i) => {
      const rIn = i ? bands[i - 1].r : 0;
      const t = b.r - rIn;
      const m = (b.r + rIn) / 2;
      if (m <= t) return;
      const side = 2 * m;
      const groups = Math.max(1, Math.round(side / (t * 1.6)));
      const period = side / groups, gap = Math.min(period * 0.22, t * 0.45);
      out.push(<rect key={`g${i}`} x={cx - m} y={cy - m} width={side} height={side} fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth={t * 0.62}
        strokeDasharray={`${gap} ${period - gap}`} strokeDashoffset={gap / 2} />);
    });
  }
  return { defs: null, body: out };
}

function scallop(cx: number, cy: number, r: number, n: number): string {
  let p = '';
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI, am = (a0 + a1) / 2;
    const x0 = cx + (r * 0.96) * Math.cos(a0), y0 = cy + (r * 0.96) * Math.sin(a0);
    const xm = cx + r * 1.04 * Math.cos(am), ym = cy + r * 1.04 * Math.sin(am);
    const x1 = cx + (r * 0.96) * Math.cos(a1), y1 = cy + (r * 0.96) * Math.sin(a1);
    p += `${i ? '' : `M${x0} ${y0}`}Q${xm} ${ym} ${x1} ${y1}`;
  }
  return `${p}Z`;
}

/**
 * The outline of a blanket whose last border round is an edging: the round's band with its outer
 * edge drawn as shells (scallops), picots (small points) or a ruffle, round all four sides (B5).
 * `band`: the round's drawn width; `st`: one stitch's width (mm).
 */
export function edgingPath(W: number, H: number, kind: 'shell' | 'picot' | 'ruffle', band: number, st: number): string {
  // how far the bumps stand out from the band (picots a little further: at phone size a picot of
  // the band's own height read as a faint fringe)
  const amp = band * (kind === 'picot' ? 0.85 : 0.55);
  const period = Math.max(band * 0.9, st * (kind === 'shell' ? 6 : kind === 'picot' ? 3 : 2));
  const f = (x: number) => x.toFixed(2);
  // clockwise from the top-left corner of the base line: [start, end, outward normal]
  const sides: [number, number, number, number, number, number][] = [
    [amp, amp, W - amp, amp, 0, -1],
    [W - amp, amp, W - amp, H - amp, 1, 0],
    [W - amp, H - amp, amp, H - amp, 0, 1],
    [amp, H - amp, amp, amp, -1, 0],
  ];
  let p = `M${f(amp)} ${f(amp)}`;
  for (const [x0, y0, x1, y1, nx, ny] of sides) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(L / period));
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, sg = L / n;
    for (let k = 0; k < n; k++) {
      const ax = x0 + ux * sg * k, ay = y0 + uy * sg * k;
      const mx = ax + ux * sg / 2, my = ay + uy * sg / 2;
      if (kind === 'picot') {
        const w = Math.min(sg * 0.42, amp * 1.4);
        p += `L${f(mx - ux * w / 2)} ${f(my - uy * w / 2)}Q${f(mx + nx * amp * 2.2)} ${f(my + ny * amp * 2.2)} ${f(mx + ux * w / 2)} ${f(my + uy * w / 2)}L${f(ax + ux * sg)} ${f(ay + uy * sg)}`;
      } else {
        p += `Q${f(mx + nx * amp * 2)} ${f(my + ny * amp * 2)} ${f(ax + ux * sg)} ${f(ay + uy * sg)}`;
      }
    }
  }
  return `${p}Z`;
}

/** True when the preview draws the border rounds wider than to scale (see draw()). */
export function borderWidened(d: BlanketDesign): boolean {
  const minBand = Math.max(d.size.achieved.widthCm, d.size.achieved.heightCm) * 10 * 0.006;
  const border = d.lines.filter((l) => l.section === 'border');
  const real = border.reduce((a, l) => a + l.height, 0);
  const drawn = border.reduce((a, l) => a + Math.max(l.height, minBand), 0); // (edgings get a little more; this is the lower bound)
  return border.length > 0 && drawn > 1.15 * real;
}
