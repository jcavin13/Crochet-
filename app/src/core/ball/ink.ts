/** A second colour inside a round: ops that say which thread they are worked with. (The ops of the doily designer have one colour.) */
import type { Op } from '../generate/types';
import type { Ink } from './types';

export const inkOf = (o: Op): Ink | undefined => (o as { ink?: Ink }).ink;
export const dyed = (o: Op, ink: Ink): Op => Object.assign({}, o, { ink });
