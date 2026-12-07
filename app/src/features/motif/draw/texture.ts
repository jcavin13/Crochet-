/**
 * Texture marks for one band (round or row) of a motif, as a few combined SVG path strings so a
 * band costs at most four elements however many stitches it shows (a 500-motif layout stays a few
 * thousand nodes). Pure geometry, mm, centred on (0, 0), y down. Polygon corners follow the layout
 * planner's convention (core/motif/layout `baseAngle`): vertex k at 90° + 180°/n + k·360°/n, so a
 * flat side is at the bottom.
 *
 * Ten looks, chosen so each reads at a 40 px thumbnail and in a layout of hundreds:
 *   granny  groups of three posts, dark gaps (the chain spaces) between them, open corner holes
 *   solid   fine posts, one per stitch            ridge   a raised line along the round
 *   moss    staggered dots                        mesh    square holes in a row (filet grid)
 *   v       V shapes                              shell   fans opening outward
 *   bobble  raised ovals (clusters, puffs, bobbles, popcorns)
 *   petal   pointed petals                        arch    lace arches (scallops over holes)
 *
 * Level of detail: 'full' (posts inside groups, outlines, row hints), 'hatch' (the signature mark
 * only, coarser and bolder), 'flat' (no marks: colour bands only).
 */
export type Stitchy = 'granny' | 'solid' | 'ridge' | 'moss' | 'mesh' | 'v' | 'shell' | 'bobble' | 'petal' | 'arch';
export type Lod = 'full' | 'hatch' | 'flat';

export const STITCHY_LABEL: Record<Stitchy, string> = {
  granny: 'Granny clusters', solid: 'Solid stitches', ridge: 'Back-loop ridge', moss: 'Moss (linen) stitch', mesh: 'Filet mesh',
  v: 'V-stitches', shell: 'Shells / fans', bobble: 'Clusters, puffs, bobbles', petal: 'Petals', arch: 'Lace arches',
};

/** Layer kind (core/motif LAYERS key) → look. Unknown kinds fall back on the band's coarse texture. */
export const STITCHY_OF_LAYER: Record<string, Stitchy> = {
  granny: 'granny', 'granny-start': 'granny', 'shape-granny': 'granny', 'edge-granny': 'granny',
  ring: 'solid', band: 'solid', 'solid-start': 'solid', 'shape-graded': 'solid', 'shape-pins': 'solid', solid: 'solid', crunch: 'solid', edge: 'solid',
  ridge: 'ridge', moss: 'moss',
  mesh: 'mesh', loops: 'mesh', spokes: 'mesh', wheel: 'mesh',
  vstitch: 'v', shells: 'shell', 'edge-shell': 'shell',
  clusters: 'bobble', bobbles: 'bobble', puffs: 'bobble', popcorns: 'bobble', starburst: 'bobble', 'shape-clusters': 'bobble', 'cluster-row': 'bobble', 'puff-row': 'bobble', 'bobble-row': 'bobble',
  petals: 'petal', flower: 'petal',
  lace: 'arch', 'edge-picot': 'arch',
  'cross-start': 'granny', 'flower-start': 'bobble', 'wheel-start': 'mesh', bridge: 'granny', 'block-bar': 'mesh', 'edge-fans': 'shell', turned: 'ridge', 'mesh-border': 'mesh', 'popcorn-row': 'bobble', 'edge-fringe': 'arch', 'edge-scallop': 'arch',
};

export interface BandGeom {
  rInner: number;
  rOuter: number;
  /** sides of this band's outline (0 = circle) */
  n: number;
  stitchy: Stitchy;
  /** stitch-counting nodes of the round, when known */
  sts?: number;
  /**
   * A flower centre (flower-start): its petals, drawn one oval each, evenly round with the motif's
   * corners (`petalSides` sides) between petal groups — so a 4- or 8-petal flower shows 4 or 8.
   */
  petals?: number;
  petalSides?: number;
}

export interface Marks {
  /** filled with the hole colour (chain spaces, mesh holes) */
  holes: string;
  /** stroked dark (posts, V's, fans, ridge lines) */
  dark: string;
  darkW: number;
  /** filled light, outlined dark (bobbles, petals) */
  light: string;
  lightW: number;
  /** filled dark (moss dots, hatch bobbles) */
  dots: string;
}

const TAU = 2 * Math.PI;
const f2 = (x: number) => (Math.abs(x) < 1e-9 ? '0' : x.toFixed(2));

export interface TrackPt { x: number; y: number; nx: number; ny: number; tx: number; ty: number }

/** Points of a flower centre's petals: evenly round, the first group starting just past corner 0. */
function petalPts(count: number, sides: number, r: number): TrackPt[] {
  const a0 = sides ? vertexAngle(sides, 0) : Math.PI / 2;
  return Array.from({ length: count }, (_, j) => {
    const a = a0 + (TAU * (j + 0.5)) / count;
    return { x: r * Math.cos(a), y: r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) };
  });
}

/** Polygon vertex angle (radians), layout convention. */
export const vertexAngle = (n: number, k: number) => Math.PI / 2 + Math.PI / n + (TAU * k) / n;

export function polygonPts(n: number, apothem: number): [number, number][] {
  const R = apothem / Math.cos(Math.PI / n);
  return Array.from({ length: n }, (_, k) => [R * Math.cos(vertexAngle(n, k)), R * Math.sin(vertexAngle(n, k))]);
}

/** Outline path of a polygon (apothem r) or circle (radius r), corners slightly rounded. */
export function outlinePath(n: number, r: number, round = 0): string {
  if (!n) return `M${f2(r)} 0A${f2(r)} ${f2(r)} 0 1 0 ${f2(-r)} 0A${f2(r)} ${f2(r)} 0 1 0 ${f2(r)} 0Z`;
  const pts = polygonPts(n, r);
  if (!round) return `M${pts.map((p) => `${f2(p[0])} ${f2(p[1])}`).join('L')}Z`;
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const p = pts[k], a = pts[(k + n - 1) % n], b = pts[(k + 1) % n];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const q = Math.min(round, da / 3), s = Math.min(round, db / 3);
    out.push(`${k ? 'L' : 'M'}${f2(p[0] + ((a[0] - p[0]) / da) * q)} ${f2(p[1] + ((a[1] - p[1]) / da) * q)}Q${f2(p[0])} ${f2(p[1])} ${f2(p[0] + ((b[0] - p[0]) / db) * s)} ${f2(p[1] + ((b[1] - p[1]) / db) * s)}`);
  }
  return `${out.join('')}Z`;
}

/**
 * Points spread along the band's midline: per side (k per side, evenly, corners excluded) for a
 * polygon, evenly round for a circle. `count` overrides the pitch (per side for polygons).
 */
export function along(n: number, r: number, pitch: number, count?: number): TrackPt[] {
  const out: TrackPt[] = [];
  if (!n) {
    const c = Math.max(6, Math.min(240, count ?? Math.round((TAU * r) / pitch)));
    for (let j = 0; j < c; j++) {
      const a = Math.PI / 2 + (TAU * (j + 0.5)) / c;
      out.push({ x: r * Math.cos(a), y: r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) });
    }
    return out;
  }
  const pts = polygonPts(n, r);
  const L = 2 * r * Math.tan(Math.PI / n);
  const k = Math.max(1, Math.min(60, count ?? Math.round(L / pitch)));
  for (let s = 0; s < n; s++) {
    const p = pts[s], q = pts[(s + 1) % n];
    const tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L;
    const na = vertexAngle(n, s) + Math.PI / n;
    for (let j = 0; j < k; j++) {
      const f = (j + 0.5) / k;
      out.push({ x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f, nx: Math.cos(na), ny: Math.sin(na), tx, ty });
    }
  }
  return out;
}

/** Corner points of the midline (none for a circle), with the outward bisector as normal. */
export function cornersOf(n: number, r: number): TrackPt[] {
  if (!n) return [];
  return polygonPts(n, r).map((p, k) => { const a = vertexAngle(n, k); return { x: p[0], y: p[1], nx: Math.cos(a), ny: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) }; });
}

const seg = (x1: number, y1: number, x2: number, y2: number) => `M${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}`;
const dot = (x: number, y: number, r: number) => `M${f2(x - r)} ${f2(y)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`;
/** Ellipse with its long half-axis `a` along (nx, ny), short half-axis `b`. */
const oval = (p: TrackPt, cx: number, cy: number, a: number, b: number) => {
  const deg = (Math.atan2(p.ny, p.nx) * 180) / Math.PI;
  const x0 = cx - p.nx * a, y0 = cy - p.ny * a, x1 = cx + p.nx * a, y1 = cy + p.ny * a;
  return `M${f2(x0)} ${f2(y0)}A${f2(a)} ${f2(b)} ${deg.toFixed(1)} 1 0 ${f2(x1)} ${f2(y1)}A${f2(a)} ${f2(b)} ${deg.toFixed(1)} 1 0 ${f2(x0)} ${f2(y0)}Z`;
};
/** Quadrilateral hole centred at (cx, cy): `w` along the tangent, `h` along the normal. */
const quad = (p: TrackPt, cx: number, cy: number, w: number, h: number) => {
  const ax = p.tx * w / 2, ay = p.ty * w / 2, bx = p.nx * h / 2, by = p.ny * h / 2;
  return `M${f2(cx - ax - bx)} ${f2(cy - ay - by)}L${f2(cx + ax - bx)} ${f2(cy + ay - by)}L${f2(cx + ax + bx)} ${f2(cy + ay + by)}L${f2(cx - ax + bx)} ${f2(cy - ay + by)}Z`;
};

/**
 * The marks of one band. `minW`: the thinnest stroke worth drawing, mm (≈ 1 device pixel at the
 * size it will be shown), so marks stay visible on thumbnails without clogging big drawings.
 */
export function bandMarks(band: BandGeom, lod: Lod, minW = 0.3): Marks {
  let b = band;
  const m: Marks = { holes: '', dark: '', darkW: 0, light: '', lightW: 0, dots: '' };
  if (lod === 'flat') return m;
  // a centre filled to the middle (magic ring, a part's first row): too small and too curved for
  // a texture of its own; solid posts at most
  if (b.rInner < 1e-6 && b.stitchy !== 'petal' && b.stitchy !== 'bobble') b = { ...b, stitchy: 'solid' };
  const t = Math.max(0.5, b.rOuter - b.rInner);
  const rm = (b.rInner + b.rOuter) / 2;
  const n = b.n;
  const full = lod === 'full';
  const H: string[] = [], D: string[] = [], Lt: string[] = [], Dt: string[] = [];
  // pitches in band thicknesses; hatch is coarser so the marks stay apart on small drawings
  const coarse = full ? 1 : 1.35;
  const minPitch = minW * (full ? 5 : 6);
  const pitch = (k: number) => Math.max(minPitch, t * k * coarse);
  let darkW = Math.max(minW, t * (full ? 0.07 : 0.1));
  switch (b.stitchy) {
    case 'granny': {
      // per side: half a corner group, k groups, half a corner group; a gap (chain space) between
      // each, a big hole in each corner. The gaps are what makes a granny read as a granny.
      // small drawings (hatch): fewer, wider gaps cut right across the band, so it reads as separate
      // blocks of colour (the clusters) — not as a row of small holes like mesh (issue M14)
      const p = full ? Math.max(minPitch * 1.6, t * 1.9) : Math.max(minPitch * 2.1, t * 2.2);
      const gapW = full ? Math.max(minW * 1.5, p * 0.12) : Math.max(minW * 2, p * 0.17), gapH = t * (full ? 0.7 : 0.96);
      if (!n) {
        const pts = along(0, rm, p);
        const c = pts.length;
        for (let j = 0; j < c; j++) {
          const a = Math.PI / 2 + (TAU * j) / c;
          const q: TrackPt = { x: rm * Math.cos(a), y: rm * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) };
          H.push(quad(q, q.x, q.y, gapW, gapH));
          if (full) grannyPosts(D, pts[j], t, Math.min(p * 0.22, t * 0.2));
        }
      } else {
        const L = 2 * rm * Math.tan(Math.PI / n);
        // a side: [half corner group] gap [group] gap … [group] gap [half corner group]
        const k = Math.max(0, Math.round(L / p) - 1);
        const U = k + 1;
        const pts = polygonPts(n, rm);
        for (let s = 0; s < n; s++) {
          const P0 = pts[s], P1 = pts[(s + 1) % n];
          const tx = (P1[0] - P0[0]) / L, ty = (P1[1] - P0[1]) / L;
          const na = vertexAngle(n, s) + Math.PI / n;
          const base = { nx: Math.cos(na), ny: Math.sin(na), tx, ty };
          const at = (f: number) => ({ x: P0[0] + (P1[0] - P0[0]) * f, y: P0[1] + (P1[1] - P0[1]) * f, ...base });
          for (let i = 0; i <= k; i++) { const q = at((0.5 + i) / U); H.push(quad(q, q.x, q.y, gapW, gapH)); }
          if (full) {
            const sp = Math.min((L / U) * 0.14, t * 0.2);
            grannyPosts(D, at(0.25 / U), t, sp, 0.7);
            grannyPosts(D, at(1 - 0.25 / U), t, sp, 0.7);
            for (let i = 0; i < k; i++) grannyPosts(D, at((1 + i) / U), t, sp);
          }
        }
        // corner spaces: open holes at the corners
        for (const c of cornersOf(n, rm)) H.push(dot(c.x - c.nx * t * 0.06, c.y - c.ny * t * 0.06, Math.max(minW * 1.6, t * (full ? 0.2 : 0.24))));
      }
      darkW = Math.max(minW, t * 0.075);
      break;
    }
    case 'solid': {
      // one post per stitch (the round's own count when known), short and faint: a quiet texture
      const per = b.sts && n ? Math.round(b.sts / n) : b.sts;
      const pts = along(n, rm, pitch(full ? 0.42 : 0.7), per && per * Math.max(1, n) <= 400 && full ? per : undefined);
      const h = t * 0.3;
      for (const p of pts) D.push(seg(p.x - p.nx * h, p.y - p.ny * h, p.x + p.nx * h, p.y + p.ny * h));
      darkW = Math.max(minW * 0.8, t * 0.045);
      break;
    }
    case 'ridge': {
      // the raised front loops: a bold line two-thirds out, a fainter one inside
      D.push(outlinePath(n, b.rInner + t * 0.68));
      if (full) D.push(outlinePath(n, b.rInner + t * 0.36));
      darkW = Math.max(minW * 1.2, t * 0.12);
      break;
    }
    case 'moss': {
      // staggered dots (the sc in each ch-1 space, row on row)
      const r = Math.max(minW * 0.9, t * 0.075);
      const pts = along(n, rm - t * 0.16, pitch(0.5));
      for (const p of pts) Dt.push(dot(p.x, p.y, r));
      if (full || t > minW * 12) {
        const q = along(n, rm + t * 0.16, pitch(0.5), n ? Math.round(2 * (rm + t * 0.16) * Math.tan(Math.PI / n) / pitch(0.5)) + 1 : undefined);
        for (const p of q) Dt.push(dot(p.x, p.y, r));
      }
      break;
    }
    case 'mesh': {
      // filet: square holes, the posts between them in the band colour
      const s = Math.max(minW * 1.8, t * 0.36);
      for (const p of along(n, rm, Math.max(s + minW * 1.6, s * 1.55))) H.push(quad(p, p.x, p.y, s, s));
      for (const c of cornersOf(n, rm)) H.push(quad({ ...c }, c.x, c.y, s, s));
      // the grid's row lines: a thin line along each edge of the row of holes — drawn on small
      // drawings too, where the "ladder" (rails and many small holes) is what tells mesh from granny
      const rail = Math.min(s * 0.75, t * 0.46);
      D.push(outlinePath(n, rm - rail)); D.push(outlinePath(n, rm + rail));
      darkW = full ? Math.max(minW * 0.7, t * 0.03) : Math.max(minW * 0.85, t * 0.04);
      break;
    }
    case 'v': {
      const h = t * 0.62;
      for (const p of along(n, rm, pitch(0.8))) {
        const bx = p.x - p.nx * h / 2, by = p.y - p.ny * h / 2;
        const w = t * 0.3;
        D.push(`M${f2(bx + p.nx * h - p.tx * w)} ${f2(by + p.ny * h - p.ty * w)}L${f2(bx)} ${f2(by)}L${f2(bx + p.nx * h + p.tx * w)} ${f2(by + p.ny * h + p.ty * w)}`);
      }
      darkW = Math.max(minW, t * 0.085);
      break;
    }
    case 'shell': {
      // fans: from a base point on the inner edge, opening outward
      const spokes = full ? 5 : 3;
      for (const p of along(n, rm, pitch(1.5))) {
        const bx = p.x - p.nx * t * 0.36, by = p.y - p.ny * t * 0.36;
        const L = t * 0.68;
        for (let i = 0; i < spokes; i++) {
          const a = ((i / (spokes - 1)) - 0.5) * 2 * 1.05;
          const dx = p.nx * Math.cos(a) + p.tx * Math.sin(a), dy = p.ny * Math.cos(a) + p.ty * Math.sin(a);
          D.push(seg(bx, by, bx + dx * L, by + dy * L));
        }
      }
      darkW = Math.max(minW, t * 0.06);
      break;
    }
    case 'bobble': {
      // raised ovals; on small drawings dark dots, which read better than light ones
      const pts = b.petals ? petalPts(b.petals, b.petalSides ?? 0, rm) : along(n, rm, pitch(0.85));
      if (full) { for (const p of pts) Lt.push(oval(p, p.x, p.y, t * 0.3, t * 0.22)); }
      else for (const p of pts) Dt.push(dot(p.x, p.y, Math.max(minW * 1.2, t * 0.2)));
      break;
    }
    case 'petal': {
      const pts = along(n, rm, pitch(1.25), n ? undefined : Math.max(5, Math.min(16, Math.round(TAU * rm / (t * 1.25)))));
      for (const p of pts) {
        // a pointed petal: two arcs from the inner to the outer edge
        const w = t * 0.34, x0 = p.x - p.nx * t * 0.44, y0 = p.y - p.ny * t * 0.44, x1 = p.x + p.nx * t * 0.44, y1 = p.y + p.ny * t * 0.44;
        Lt.push(`M${f2(x0)} ${f2(y0)}Q${f2(p.x + p.tx * w * 1.9)} ${f2(p.y + p.ty * w * 1.9)} ${f2(x1)} ${f2(y1)}Q${f2(p.x - p.tx * w * 1.9)} ${f2(p.y - p.ty * w * 1.9)} ${f2(x0)} ${f2(y0)}Z`);
      }
      break;
    }
    case 'arch': {
      // lace arches: a hole under each chain arch, the arch drawn as a scallop
      const pts = along(n, rm, pitch(1.2));
      for (const p of pts) {
        const half = Math.min(t * 0.42, (n ? 2 * rm * Math.tan(Math.PI / n) : TAU * rm) / (pts.length / Math.max(1, n)) * 0.36);
        const bx = p.x - p.nx * t * 0.32, by = p.y - p.ny * t * 0.32;
        const ax = bx - p.tx * half, ay = by - p.ty * half, cx = bx + p.tx * half, cy = by + p.ty * half;
        const tx = bx + p.nx * t * 0.95, ty = by + p.ny * t * 0.95;
        if (full) {
          // full size: the arch is a chain loop — a light crescent of hole under a thin arch line,
          // not a solid dark scallop (issue M14: arches were heavy at full size)
          const ix = bx + p.nx * t * 0.62, iy = by + p.ny * t * 0.62;
          H.push(`M${f2(ax)} ${f2(ay)}Q${f2(tx)} ${f2(ty)} ${f2(cx)} ${f2(cy)}Q${f2(ix)} ${f2(iy)} ${f2(ax)} ${f2(ay)}Z`);
          D.push(`M${f2(ax)} ${f2(ay)}Q${f2(tx)} ${f2(ty)} ${f2(cx)} ${f2(cy)}`);
        } else H.push(`M${f2(ax)} ${f2(ay)}Q${f2(tx)} ${f2(ty)} ${f2(cx)} ${f2(cy)}Z`);
      }
      darkW = Math.max(minW, t * (full ? 0.04 : 0.06));
      break;
    }
  }
  m.holes = H.join('');
  m.dark = D.join('');
  m.darkW = darkW;
  m.light = Lt.join('');
  m.lightW = Math.max(minW * 0.8, t * 0.045);
  m.dots = Dt.join('');
  return m;
}

/** Three posts of a granny group, fanning slightly outward. */
function grannyPosts(D: string[], p: Pick<TrackPt, 'x' | 'y' | 'nx' | 'ny' | 'tx' | 'ty'>, t: number, sp: number, scale = 1) {
  const L = t * 0.36;
  for (let j = -1; j <= 1; j++) {
    const o = j * sp * scale;
    D.push(seg(p.x + p.tx * o * 0.7 - p.nx * L, p.y + p.ty * o * 0.7 - p.ny * L, p.x + p.tx * o * 1.3 + p.nx * L, p.y + p.ty * o * 1.3 + p.ny * L));
  }
}

/** Number of SVG elements a band draws (for tests and the performance budget). */
export function markElements(m: Marks): number {
  return (m.holes ? 1 : 0) + (m.dark ? 1 : 0) + (m.light ? 1 : 0) + (m.dots ? 1 : 0);
}
