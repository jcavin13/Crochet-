/** The generator call of a lace ball design: what a frozen preset is found by (app/frozen). Light, for the preset catalogue. */
import type { GeneratorCall } from '@/app/frozen/key';
import type { BallDesign } from '@/core/ball/types';

export const ballCall = (design: BallDesign): GeneratorCall => ({ generator: 'ball', input: { design } });
