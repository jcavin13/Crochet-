/**
 * Real-time spring sim (spec/physics.md as amended by lab/SPEC_NOTES.md). Pure TS: runs in node,
 * the browser and Web Workers.
 *
 *   buildNetwork(graph, params, config?)         → Network   (identical to crolab.network, metric)
 *   simulate(graph, params, opts?)               → SimResult (growth P0–P6 + L-BFGS, synchronous)
 *   createSim(graph, params, opts?)              → SimHandle (incremental: step(budgetMs), snapshots)
 *   shapeMetric(X, nodeRounds, config?)          → {class, A, W, Rg, outer_radius, axis, centroid}
 *   block(network, X, config?)                   → BlockResult (physics.md §6, with a verdict)
 *   referenceEmbedding(network)                  → planar start (physics.md §7, = crolab.embedding)
 *   blockFlat(network, opts?)                    → blocked from the reference, pins a blocker uses, blocking verdict (§7)
 *   regionShape(network, X)                      → per-region shape of rows / borders / polygons (or null)
 *   networkMetric(network, X)                    → shapeMetric with the row-piece axis rule
 *   projectReport(network, X)                    → a project's pieces, join verdicts, border (SPEC_NOTES N11–N16)
 */
export {
  buildNetwork, springsOf, countsAsStitch, COURSE, WALE, SHEAR, BEND_COURSE, BEND_WALE, KIND_NAMES,
} from './network';
export type { Network, Spring, SpringKind } from './network';
export { simulate, networkEnergy, springStrain, Grower, Placer, GOLDEN } from './solve';
export type { SimResult, SolveOptions } from './solve';
export { Lbfgs, springEnergy } from './lbfgs';
export type { SpringSet, LbfgsOptions, LbfgsStatus } from './lbfgs';
export { shapeMetric, networkMetric, usesPcaAxis } from './metrics';
export type { ShapeMetric } from './metrics';
export { block, setupBlock, blockVerdict, alignPins, pinOverstretch, PIN_OVERSTRETCH } from './blocking';
export type { BlockResult, BlockVerdict, BlockPin, PinStretch } from './blocking';
export { findSpines } from './spine';
export { roundLayers, ringsUnder } from './layers';
export type { RoundLayers } from './layers';
export { buildOutline, outlinePins, polygonRuns } from './outline';
export type { Outline, OutlineCourse, OutlineKind, Poly } from './outline';
export { regionShape, REGION_TAU, RECT_SIDE_LABELS, RECT_CORNER_LABELS } from './regions';
export type { RegionReport, RegionSide, RegionCorner, SideClass, CornerClass } from './regions';
export type { Spine } from './spine';
export { addTableEnergy, TABLE_GRAVITY, TABLE_STIFFNESS } from './table';
export { restOnTable } from './rest';
export { mayStand, setDown, standsFree, wayUp } from './standing';
export { BestStart, formOf, startFor, wrongSideOut, FORM_MIN_RISE } from './formStart';
export type { TableOptions } from './table';
export { closedParts, setupStuffing, STUFFED_STRETCH } from './stuff';
export { isToy, setupToy } from './toy';
export type { ShownDetail, ToyReport } from './toy';
export { ballOf, setupBall } from './onBall';
export { formParts, placing, setupForm } from './onForm';
export type { FormFit, FormOptions, FormReport, NoForm } from './onForm';
export type { BallOptions, BallReport, BallResult, BallRound, NoBall } from './onBall';
export type { Firmness, StuffOptions, StuffReport } from './stuff';
export { closedSurface, GATHER_MAX } from './closedSurface';
export type { ClosedSurface, OpenReason } from './closedSurface';
export { createSim, FAST_TOLERANCES, AUTO_REFERENCE_MAX_NODES, PROJECT_MAX_NODES, referenceUsable } from './sim';
export type { FlatBlockSummary } from './sim';
export {
  referenceEmbedding, selectPins, pinTargets, pinRound, embeddingIssues, boundaryNodes, seenFromOutside, outerRoundNodes, repeatStructure, travelNodes,
  blockingConfig, PIN_MODES,
} from './embedding';
export type { Embedding, Pins, PinMode, BlockingConfig } from './embedding';
export { blockFlat, setupFlatBlock, roundStrains, courseCrossings, ringRounds, solveKey } from './blockflat';
export type { FlatSolvePool, FlatSolveRequest, FlatSolveRaw, FlatServeJob } from './blockflat';
export type { FlatBlockResult, FlatVerdict, FlatReason, RoundStrain, FlatBlockJob, NotJudged } from './blockflat';
export { buildProjectNetwork, SEWN_FRACTION, pieceCorners, placeRigid, fitRigid } from './project';
export type { ProjectNet, ProjectJoin, PieceNet, PieceCorner, Rigid } from './project';
export { ProjectGrower, pieceTransform, placePiece } from './projectGrow';
export { projectReport, joinReport, JOIN_TAU } from './projectReport';
export type { ProjectReport, JoinReport, JoinVerdict, PieceShape } from './projectReport';
export { projectPins } from './projectPins';
export { surveyPattern } from './survey';
export type { SurveyRow, SurveyOptions } from './survey';
export type { SimHandle, StepResult, SimPhase, BlockSummary, CreateSimOptions } from './sim';
