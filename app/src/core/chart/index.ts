/**
 * Chart package (pure; no React / DOM):
 *
 *   layoutChart(graph, params, opts?) → ChartLayout      positions, stems, arcs, round radii, bounds
 *   glyph(node, { set, sc })            → { stroke, fill } SVG path data for one symbol
 *   legendEntries(layout, terms)       → symbols used, with US/UK names
 *   chartToSvg(layout, opts)           → standalone SVG document (export)
 *   hitTest(index, x, y)               → nearest node (pointer / tap)
 *   chartVerdict(layout, graph)        → is the drawing a faithful chart of the graph? (beside the layout; faithful.ts, check.ts)
 */
export type * from './types';
export { layoutChart, boundsUpto, outlineRadius, waveZ, DIM } from './layout';
export { solveOrdered } from './solve';
export {
  glyph, lodGlyph, scFeet, symbolOf, spikeSymbol, hatchesOf, legendEntries, legendName, sampleGlyph, magicRingGlyph, paddingRingGlyph, SYM,
} from './symbols';
export type { SymbolOptions, SymbolSet, ScGlyph, Glyph, LegendEntry } from './symbols';
export { chartToSvg, tierNote, behindDashed, behindLoopPaths, yarnColorsOf, yarnHalos, haloEdge, c2cTileFills, YARN_FALLBACK, DEFAULT_COLORS, BORDER_NOTE, POINTED_NOTE, POINTED_KEY, wedgeNote, roundBandPath, bandPath, edgePath, outlinePath, hullPath, startMarkPath } from './svg';
export { wedgeView, cornerView, symmetryWedge } from './wedge';
export { chartTiers, tierLevels, tierOfRound, levelBounds } from './tiers';
export type { ChartTier } from './tiers';
export { offsetFrame, frameOf, framePath, frameHeight, regularCore } from './frames';
export type { FrameSpec, OffsetFrame } from './frames';
export { cornerGroups, detectPolygon, detectStadium, borderCornerGroups } from '../flatness/corners';
export type { PolygonInfo } from '../flatness/corners';
export type { WedgeView, WedgeLabel, WedgeOptions } from './wedge';
export type { ChartColors, SvgOptions, YarnColors } from './svg';
export { buildHitIndex, hitTest, roundAt } from './hit';
export type { HitIndex } from './hit';
export { symbolRoom } from './room';
export { cordRuns, CORD_WIDTH, CORD_DASH } from './cords';
export type { CordRun } from './cords';
export { layoutProject, placePt, unplacePt, placeTransform, fanLayout, mirrorLayout, EDGE_PAD, SEAM_GAP } from './assembly';
export {
  assemblyToSvg, assemblyViewBounds, assemblyPoses, pieceFocus, pieceAt, pieceOfChartNode, joinSpots, spotBounds, copiesNote, fitColor, seamKey, pieceBands, insidePolygon,
} from './assemblyView';
export type { AssemblyView, AssemblySvgOptions, SeamFit } from './assemblyView';
export { planClosing, noteLines, NOTE_LH } from './closing';
export { chartVerdict, roundTangle, MIN_CROSSINGS, TANGLED_SHARE, MIN_TANGLED, ROUND_WRONG } from './faithful';
export { chartFaults } from './check';
export type { ChartFault, ChartFaultKind } from './check';
export type { ChartVerdict, RoundTangle } from './faithful';
