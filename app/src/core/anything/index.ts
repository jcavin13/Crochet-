/**
 * Crochet anything: from a drawn outline or a 3D model to a pattern in rounds, and how near it comes.
 *
 *   planDrawing(line, making, build)   an outline → parts, rounds, sewing up, text
 *   readModel(name, bytes)             STL, OBJ, GLB → triangles
 *   planModel(triangles, making)       a model → the same
 *   shaping(pattern, params)           the text put together in 3D, stitch by stitch
 *   compareOutline, compareSurface     what came out against what was wished for
 */
export { evenly, ShapeError, type P2 } from './outline';
export { planDrawing, tallerBy, type Build, type DrawnPlan } from './drawing';
export { planModel, stoodUp, type ModelPlan, type Stood } from './model';
export { MAX_BYTES, MAX_TRIANGLES, readModel, type Soup } from './readmesh';
export { anyText, inksOf, inTerms, roleOf, type AnyPlan, type Making, type Part } from './plan';
export { SHAPES, shapeOf, type StartShape } from './shapes';
export { MODELS, modelOf, type TryModel } from './models';
export { layAsPlanned, readBack, shaping, skin, type Shape } from './solve';
export { compareOutline, compareSurface, shadow, type Likeness } from './compare';
export type { Skin } from './skinmesh';
