/**
 * Multi-piece patterns ("projects", spec/project.md): pieces, sides, join rules, assembly
 * expansion, the perimeter of an assembly. See ./README.md for the API contract.
 */
export {
  piecesOf, isProject, pieceOfNode, pieceOfRound, pieceOfAnchor, yarnPrev, yarnNext, isJoin, joinTargets, joinsOf,
  pieceRounds, pieceView, pieceGraph, viewAnchorToGlobal, pieceName,
} from './pieces';
export type { JoinGroup, PieceView } from './pieces';
export { sidesOf, facing, seamPoints, sideWords, polygonAngle, roundDirection, CIRCLE_POINTS } from './sides';
export type { Side, PieceSides } from './sides';
export {
  jaygMatch, jaygCount, seamCount, seamCountOf, seamPairs, easeMap, easingAllowed, joinItems, buildPlan, seamStitch, mismatchMessage, isMismatch,
} from './joins';
export type { JaygMatch, JoinMismatch, PlannedJoin } from './joins';
export { expandAssembly } from './assembly';
export type { Expanded } from './assembly';
export { assemblyPerimeter, joinedSides } from './perimeter';
export type { Perimeter, PerimeterVertex } from './perimeter';
export { compileProject } from './compile';
export { describeJoin, pieceHeader, pieceSummary, sameAsOf, roundProgressLabel } from './describe';
export type { PieceSummary } from './describe';
