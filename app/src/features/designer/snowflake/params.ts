// The snowflake designer's stitch sizes (a module of its own so the frozen-preset catalogue uses the
// same lookup as the page).
import { paramSetById, paramsFile } from '@/core/params';

export const THREAD = 'thread-10_1.5mm';
export const snowParams = (id: string) => paramSetById(id) ?? paramSetById(THREAD) ?? paramsFile.sets[0];
