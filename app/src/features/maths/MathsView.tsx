/** The piece in 3D, from what the worker has worked out: drawn as yarn, or as a map of its stitches. */
import { memo, useEffect, useMemo, useState } from 'react';
import { colorOf } from '@/core/graph';
import type { Yarn } from '@/core/maths';
import Scene3D from '@/features/sim/Scene3D';
import { SvgView } from '@/features/sim/SvgView';
import { usePalette, webglAvailable } from '@/features/sim/SimView';
import { buildTopology, hexRgb, rotationToY, type ColorInputs } from '@/features/sim/topology';
import type { Look } from '@/features/sim/look';
import { lookOf } from './words';
import type { Made } from './work';

/** `made`: one that has its shape. `highlight`: a stitch to be marked. */
export default memo(function MathsView({ made, reset = 0, spin = 0, look = 'yarn', highlight, onDrawn }: { made: Made; reset?: number; spin?: number; look?: Look; highlight?: number; onDrawn?: (key: string) => void }) {
  const shape = made.shape!, graph = made.pattern.graph, palette = usePalette(), [failed, setFailed] = useState(false), topology = useMemo(() => buildTopology(shape.network), [shape.network]);
  const inks = made.plan.yarns.map((y: Yarn) => `${y.key}${y.hex}`).join(' ');
  const colors = useMemo<ColorInputs>(() => {
    const rgb = new Map(inks.split(' ').map((v) => [v[0], hexRgb(v.slice(1))] as const));
    return { by: look === 'yarn' ? 'yarn' : 'round', palette, slack: shape.network.slack, roundClass: [], strainScale: 1, border: topology.border, piece: topology.piece, yarn: graph.nodes.map((n) => { const k = colorOf(graph, n.id); return k ? rgb.get(k) ?? null : null; }) };
  }, [palette, shape.network, topology, graph, inks, look]);
  const up = useMemo(() => rotationToY(shape.up), [shape.up]), [elevation, turn, distance] = lookOf(made.plan.design.piece);
  useEffect(() => { const t = requestAnimationFrame(() => onDrawn?.(made.key)); return () => cancelAnimationFrame(t); }, [made.key, shape, onDrawn]);
  if (failed || !webglAvailable()) return <SvgView topology={topology} positions={shape.positions} rotation={up} colors={colors} elevation={elevation} />;
  return <Scene3D topology={topology} look={look} network={shape.network} settled positions={shape.positions} rotation={up} colors={colors} highlightNode={highlight} fitKey={`maths ${made.plan.design.piece} ${reset}`} autoFit={false} keepView spin={spin} elevation={elevation} turn={turn} distance={distance} onContextLost={() => setFailed(true)} />;
});
