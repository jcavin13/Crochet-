/**
 * Edging and insertion presets: designs made with the layers of this designer, each solved so its
 * rows divide evenly and keep the strip's length. Inspired by the techniques of the corpus pieces
 * credited in the layer catalogue; none is a transcription.
 */
import type { EdgingSpec } from './types';

export interface EdgingPreset { id: string; label: string; blurb: string; spec: EdgingSpec }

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
];

/** The presets, each titled with its name. */
export const EDGING_PRESETS: EdgingPreset[] = PRESETS.map((p) => ({ ...p, spec: { ...p.spec, title: p.label } }));
