/**
 * The animal in 3D, from what the worker has worked out (work.ts). One picture for as long as the page is open: another animal takes the
 * place of the one before in it, seen from the same side, so the view never jumps while someone is turning it.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { ROLE_KEY, ROLES, type AnimalDesign } from '@/core/animal';
import { colorOf } from '@/core/graph';
import Scene3D from '@/features/sim/Scene3D';
import { SvgView } from '@/features/sim/SvgView';
import { usePalette, webglAvailable } from '@/features/sim/SimView';
import { buildTopology, hexRgb, rotationToY, type ColorInputs } from '@/features/sim/topology';
import type { Made, Shape } from './work';

/** It stands on the table, up is up. */
const UPRIGHT = rotationToY([0, 0, 1]);
/** Seen from a little to its left and a little above, so that ears, tail and belly all show. */
export const FIRST_LOOK = { turn: 24, elevation: 13 } as const;
/** On a phone the buttons take the lower edge of the picture: there it stands a little higher and smaller, so that no foot is covered. */
const onPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 759px)').matches;

/** `made`: one that has been put together (its `shape` is there). */
export default memo(function AnimalView({ made, colours, reset, spin, onDrawn }: { made: Made; colours: AnimalDesign['colours']; /** change it to look from the front again */ reset: number; /** degrees it has been turned by the buttons */ spin: number; /** this animal is in the picture now */ onDrawn?: (key: string) => void }) {
  const { pattern } = made, shape: Shape = made.shape!, palette = usePalette(), [failed, setFailed] = useState(false), [small] = useState(onPhone), graph = pattern.graph;
  const topology = useMemo(() => buildTopology(shape.network), [shape.network]);
  const inks = ROLES.map((r) => colours[r].hex).join(' '), hexes = useMemo(() => new Map(ROLES.map((r, k) => [ROLE_KEY[r], inks.split(' ')[k]])), [inks]);
  const colors = useMemo<ColorInputs>(() => {
    const rgb = new Map([...hexes].map(([k, h]) => [k, hexRgb(h)] as const));
    return { by: 'yarn', palette, slack: shape.network.slack, roundClass: [], strainScale: 1, border: topology.border, piece: topology.piece, yarn: graph.nodes.map((n) => { const k = colorOf(graph, n.id); return k ? rgb.get(k) ?? null : null; }) };
  }, [palette, shape.network, topology, graph, hexes]);
  const list = shape.report.toy?.details, details = useMemo(() => (list?.length ? { list, colours: hexes } : null), [list, hexes]);
  useEffect(() => { const t = requestAnimationFrame(() => onDrawn?.(made.key)); return () => cancelAnimationFrame(t); }, [made.key, shape, onDrawn]);
  if (failed || !webglAvailable()) return <SvgView topology={topology} positions={shape.positions} rotation={UPRIGHT} colors={colors} elevation={FIRST_LOOK.elevation} />;
  return (
    <Scene3D topology={topology} look="yarn" network={shape.network} settled positions={shape.positions} rotation={UPRIGHT} colors={colors} fitKey={`animal ${reset}`} autoFit={false} keepView spin={spin}
      elevation={FIRST_LOOK.elevation} turn={FIRST_LOOK.turn} distance={small ? 1.2 : 1.05} lift={small ? 0.17 : 0} filling={shape.surfaces} tight details={details} onContextLost={() => setFailed(true)} />
  );
});
