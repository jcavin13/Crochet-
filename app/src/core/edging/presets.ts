/**
 * Edging and insertion presets: designs made with the layers of this designer, each solved so its
 * rows divide evenly and keep the strip's length. Inspired by the techniques of the corpus pieces
 * credited in the layer catalogue; none is a transcription.
 */
import type { EdgingSpec } from './types';

export interface EdgingPreset {
  id: string; label: string; blurb: string; spec: EdgingSpec;
  /** an id kept so saved designs and links still open it unchanged, not shown in the gallery */
  hidden?: true;
  /** the preset shown in its place */
  replacedBy?: string;
}

const reps = (n: number) => ({ mode: 'repeats' as const, repeats: n });

const PRESETS: EdgingPreset[] = [
  {
    id: 'scallop', label: 'Simple scallops', blurb: 'A dc row on an sc heading and a 7-dc scallop: the everyday pillowcase edging.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops', params: { size: 7 } }, length: reps(8) },
  },
  {
    id: 'mesh-picot', label: 'Mesh and picot', blurb: 'An open mesh under picot scallops: light lace for a handkerchief.',
    spec: { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'mesh', params: { st: 'dc' } }], edge: { kind: 'picot-scallops', params: { size: 6 } }, length: reps(8) },
  },
  {
    id: 'v-shell', label: 'V-stitch with shells', blurb: 'A V-stitch row, then shells with picots between them.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'vstitch', params: { st: 'dc' } }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'shell-picot', params: { size: 3 } }, length: reps(10) },
  },
  {
    id: 'points', label: 'Pointed lace', blurb: 'A mesh heading, a mesh row and graduated points with a picot at each tip.',
    spec: { v: 1, kind: 'edging', heading: 'mesh', body: [{ kind: 'mesh', params: { st: 'dc' } }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'points', params: { size: 6 } }, length: reps(8) },
  },
  {
    id: 'fringe', label: 'Loop fringe trim', blurb: 'A firm dc band with chain loops hanging from it: a trim for a shawl or a lampshade.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'fringe', params: { every: 4, ch: 8 } }, length: reps(12) },
  },
  {
    id: 'corded-shell', label: 'Corded shells', blurb: 'Shells on a dc heading, a row of sc, and a corded crab-stitch edge.',
    spec: { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'shells', params: { size: 5 } }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'crab' }, length: reps(8) },
  },
  {
    id: 'cluster-scallop', label: 'Cluster scallops', blurb: 'A band of 3-dc clusters under deep 9-dc scallops.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'sc' } }, { kind: 'clusters', params: { cluster: 'cl', gap: 1 } }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'scallops', params: { size: 9 } }, length: reps(6) },
  },
  {
    id: 'filet-diamond', label: 'Filet diamond insertion', blurb: 'Open mesh with a five-mesh diamond outlined in solid meshes, a mesh row each side.',
    spec: { v: 1, kind: 'insertion', heading: 'mesh', body: [{ kind: 'filet', params: { motif: 'diamond', meshes: 5 } }], length: reps(4) },
  },
  {
    id: 'filet-checks', label: 'Filet checks insertion', blurb: 'Two rows of chequered meshes between plain mesh rows.',
    spec: { v: 1, kind: 'insertion', heading: 'mesh', body: [{ kind: 'mesh', params: { st: 'dc' } }, { kind: 'filet', params: { motif: 'checks', meshes: 2 } }], length: reps(8) },
  },
  {
    id: 'popcorn-band', label: 'Popcorn band', blurb: 'A dc band with a line of popcorns down its middle, sc both sides: an insertion or a belt.',
    spec: { v: 1, kind: 'insertion', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }, { kind: 'popcorn', params: { every: 6 } }], length: reps(8) },
  },
  {
    id: 'puff-insertion', label: 'Puff insertion', blurb: 'One row of puffs set between plain rows — the cluster stitch as an insertion.',
    spec: { v: 1, kind: 'insertion', heading: 'sc', body: [{ kind: 'solid', params: { st: 'sc' } }, { kind: 'clusters', params: { cluster: 'puff', gap: 2 } }], length: reps(8) },
  },
  {
    id: 'v-insertion', label: 'V-stitch ladder', blurb: 'A tall tr mesh, V-stitches and the mesh again between dc rows: an open ladder to thread a ribbon through.',
    spec: { v: 1, kind: 'insertion', heading: 'dc', body: [{ kind: 'mesh', params: { st: 'tr' } }, { kind: 'vstitch', params: { st: 'dc' } }], length: reps(8) },
  },
  // ---- round 2: the corpus vocabulary (fans on arches, graduated fans, picot arches, trefoils, rings, shell-and-V)
  {
    id: 'fan-arches', label: 'Fans on arches', blurb: 'A V-stitch row, chain arches, and a fan of dc filling every arch.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'vstitch', params: { st: 'dc' } }], edge: { kind: 'arch-fans', params: { size: 3 } }, length: reps(10) },
  },
  {
    id: 'graduated-fans', label: 'Graduated fans', blurb: 'An arch heading, a dc row, and arches filled short–tall–short for soft points.',
    spec: { v: 1, kind: 'edging', heading: 'arches', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'graduated-fans', params: { size: 5 } }, length: reps(6) },
  },
  {
    id: 'picot-arch-lace', label: 'Shell-and-V lace', blurb: 'A band of V-stitches and shells by turns, finished with chain arches crowned by picots.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'shell-v' }], edge: { kind: 'picot-arches', params: { size: 2 } }, length: reps(4) },
  },
  {
    id: 'trefoil-mesh', label: 'Trefoil points', blurb: 'An open mesh heading, an sc row, chain arches and little clover leaves of three picots on tr pairs set in the arches.',
    spec: { v: 1, kind: 'edging', heading: 'mesh', body: [{ kind: 'solid', params: { st: 'sc' } }, { kind: 'arches', params: { size: 5 } }], edge: { kind: 'trefoil', params: { every: 6, st: 'tr' } }, length: reps(6) },
  },
  {
    id: 'ring-trim', label: 'Ring trim', blurb: 'A dc band with little rings hung from it, each covered with sc as it is made.',
    spec: { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'rings', params: { every: 4, ring: 'sc' } }, length: reps(10) },
  },
  {
    id: 'clover-rings', label: 'Clover rings', blurb: 'V-stitches and a dc row carrying rings covered as clover leaves — dc parted by picots.',
    spec: { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'vstitch', params: { st: 'dc' } }, { kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'rings', params: { every: 8, ring: 'clover' } }, length: reps(5) },
  },
  {
    id: 'arch-insertion', label: 'Arched insertion', blurb: 'Chain arches both sides of a V-stitch row: a light insertion to sew between two edges.',
    spec: { v: 1, kind: 'insertion', heading: 'arches', body: [{ kind: 'solid', params: { st: 'sc' } }, { kind: 'vstitch', params: { st: 'dc' } }], length: reps(8) },
  },
  {
    id: 'shell-v-insertion', label: 'Shell-and-V insertion', blurb: 'One band of shell-and-V lace between dc rows.',
    spec: { v: 1, kind: 'insertion', heading: 'dc', body: [{ kind: 'shell-v' }], length: reps(4) },
  },
  // ---- crosswise: short rows across, a fan every second row
  {
    id: 'crosswise-fan', label: 'Crosswise fans', blurb: 'Worked across: a dc band with a fan in a chain loop every second row, the heading worked into the row ends last.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: 'solid', size: 5, fan: 7, loop: 5 }, length: reps(10) },
  },
  {
    id: 'crosswise-picot-mesh', label: 'Crosswise picot fans', blurb: 'Worked across: an open-mesh band and fans parted by two picots — grows a fan at a time.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: 'mesh', size: 2, fan: 7, loop: 5, picots: true }, length: reps(10) },
  },
  // ---- mitred frames: whole repeats on every side, the corners increased row by row
  {
    id: 'frame-scallop', label: 'Mitred scallop frame', blurb: 'Simple scallops round a 20 × 15 cm cloth, mitred at the corners.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops', params: { size: 7 } }, length: { mode: 'frame', widthCm: 20, heightCm: 15 } },
  },
  {
    id: 'frame-fan-arches', label: 'Mitred fans on arches', blurb: 'V-stitches and fans on arches round a square, the corners turned in every row.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'vstitch', params: { st: 'dc' } }], edge: { kind: 'arch-fans', params: { size: 3 } }, length: { mode: 'frame', widthCm: 15, heightCm: 15 } },
  },
  {
    id: 'frame-filet', label: 'Mitred filet frame', blurb: 'A filet-checks insertion turned round a rectangle: a frame to set a panel into.',
    spec: { v: 1, kind: 'insertion', heading: 'dc', body: [{ kind: 'filet', params: { motif: 'checks', meshes: 2 } }], length: { mode: 'frame', widthCm: 18, heightCm: 12 } },
  },
  {
    id: 'frame-crab', label: 'Mitred corded border', blurb: 'An sc band finished with crab stitch, mitred: the plainest firm border for a square.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'sc' } }, { kind: 'solid', params: { st: 'hdc' } }], edge: { kind: 'crab' }, length: { mode: 'frame', widthCm: 12, heightCm: 12 } },
  },
  // ---- round 3: vintage stitches, the arch heading fitted to the layer, crosswise shapes, insertion and corners
  {
    id: 'knot-shell-v', label: 'Shell-and-V with knot loops', blurb: 'An arch heading sized to the shell-and-V repeat (ch-4 arches), the lace, and drooping loops of knot (Solomon\'s) stitches between sc.',
    spec: { v: 1, kind: 'edging', heading: 'arches', body: [{ kind: 'shell-v' }], edge: { kind: 'knot-loops', params: { every: 4 } }, length: reps(6) },
  },
  {
    id: 'roll-fans', label: 'Roll-stitch fans', blurb: 'V-stitches and plump fans of roll (bullion) stitches, each set in one stitch.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'vstitch', params: { st: 'dc' } }], edge: { kind: 'roll-fans', params: { every: 6, wraps: 10 } }, length: reps(8) },
  },
  // ---- round 4: rings made mid-row in a body row, rows worked over them (notation 3.4)
  {
    id: 'ring-band', label: 'Ring band', blurb: 'A row of little rings covered with sc, set between dc rows — the next row passes over the rings, which sit on the face — and scallops to finish.',
    spec: { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'ring-band', params: { every: 6, ring: 'sc' } }, { kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops' }, length: reps(6) },
  },
  {
    id: 'crosswise-insertion', label: 'Crosswise V insertion', blurb: 'Worked across, straight on both sides: a V-stitch band row after row, one side finished into the row ends.',
    spec: { v: 1, kind: 'insertion', heading: 'sc', body: [], crosswise: { band: 'vstitch', size: 2, fan: 7, loop: 5 }, length: reps(10) },
  },
  {
    id: 'crosswise-frame', label: 'Crosswise points frame', blurb: 'Soft graduated points worked across round a small cloth, each corner turned with short rows that open the band like a fan.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: 'solid', size: 5, fan: 7, loop: 5, shape: 'graduated' }, length: { mode: 'frame', widthCm: 12, heightCm: 9 } },
  },
];

const titled = (p: EdgingPreset): EdgingPreset => ({ ...p, spec: { ...p.spec, title: p.label } });
const byId = (id: string) => PRESETS.find((p) => p.id === id)!;

/**
 * Round 5 (generator 2): the mitred frames turn their corners from Row 1 and size the increases from
 * the foundation; the crosswise frame has a 7-stitch band, whose corners turn a right angle (a pair of
 * short rows over 6, a point, a pair over 4: 91°) — the 5-stitch band turns only 73° and the frame did
 * not close. Each is shown in the gallery under its old label; the old ids stay loadable, unchanged.
 */
const ROUND5: EdgingPreset[] = [
  ...['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab'].map((id) => {
    const p = byId(id);
    return { ...p, id: `${id}-2`, spec: { ...p.spec, gen: 2 } };
  }),
  {
    id: 'crosswise-frame-2', label: 'Crosswise points frame', blurb: 'Soft graduated points worked across round a small cloth on a 7-stitch band; each corner turned with two pairs of short rows that open the band like a fan, a point between them.',
    spec: { v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: 'solid', size: 7, fan: 7, loop: 5, shape: 'graduated' }, length: { mode: 'frame', widthCm: 12, heightCm: 9 }, gen: 2 },
  },
];
const REPLACES = new Map(ROUND5.map((p) => [p.id.replace(/-2$/, ''), p.id]));

/** The presets as first published, each titled with its name: frozen (their texts are pinned). */
export const EDGING_PRESETS: EdgingPreset[] = PRESETS.map(titled);
/** Every preset id that opens: the frozen ones (those replaced marked hidden) and round 5's. */
export const ALL_EDGING_PRESETS: EdgingPreset[] = [
  ...EDGING_PRESETS.map((p) => (REPLACES.has(p.id) ? { ...p, hidden: true as const, replacedBy: REPLACES.get(p.id)! } : p)),
  ...ROUND5.map(titled),
];
/** The gallery: the presets in their order, each replaced one shown by its corrected preset. */
export const EDGING_PRESET_GALLERY: EdgingPreset[] = EDGING_PRESETS.map((p) => (REPLACES.has(p.id) ? ALL_EDGING_PRESETS.find((q) => q.id === REPLACES.get(p.id))! : p));
/** A preset by id, hidden ones included (saved designs and links). */
export const edgingPresetById = (id: string): EdgingPreset | undefined => ALL_EDGING_PRESETS.find((p) => p.id === id);
