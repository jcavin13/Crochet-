/** The work of the page, in a Web Worker: a name made into a snowflake with its pattern, and its picture in yarn. */
import { snowflakePins, type BlockedShape, type SnowCheck, type SnowflakeSpec, type SnowPin, type SnowStats } from '@/core/generate/snowflake';
import type { Pattern } from '@/core/graph';
import { nameSnowflake, partsOf, type ArmSteps, type Letter, type NameSnowflake, type NameTrouble, type Reading } from '@/core/name';
import { paramSetById, paramsFile, type ParamSet } from '@/core/params';
import { roomOf, type RoomOf } from '@/features/ornaments/room';
import type { Terms } from './state';
import { yarnPicture, type YarnPicture } from './yarn2d';

/** One yarn for all: the fine cotton snowflakes are made of. In another yarn the heart would need other counts to lie flat. */
export const THREAD: ParamSet = paramSetById('thread-10_1.5mm') ?? paramsFile.sets[0];

export interface Ask { kind: 'design' | 'picture'; name: string; terms: Terms; nameless: boolean }
/** What the page needs of a snowflake: plain data. */
export interface Made {
  name: string; key: string; reading: Reading; arms: Letter[][]; steps: ArmSteps[];
  text: string; pattern: Pattern; shape: BlockedShape; spec: SnowflakeSpec; stats: SnowStats; check: SnowCheck; pins: SnowPin[];
  picture?: YarnPicture;
}
export type Answer = { ok: true; made: Made } | { ok: false; trouble?: NameTrouble; message: string };

const madeOf = (r: NameSnowflake): Made => ({
  name: r.name, key: r.key, reading: r.reading, arms: r.arms, steps: r.steps, text: r.result.text, pattern: r.result.pattern!, shape: r.result.shape, spec: r.result.spec, stats: r.result.stats, check: r.result.check, pins: snowflakePins(r.result),
});
const pictures = new Map<string, YarnPicture>();

export function answer(a: Ask): Answer {
  try {
    const r = nameSnowflake(a.name, THREAD, { terms: a.terms, nameless: a.nameless });
    if ('trouble' in r) return { ok: false, trouble: r.trouble, message: '' };
    if (!r.result.pattern) throw new Error(r.result.warnings[0] ?? 'no pattern');
    const made = madeOf(r);
    if (a.kind === 'design') return { ok: true, made };
    // (the picture is the same whatever the terms are)
    const picture = pictures.get(made.key) ?? yarnPicture(made.pattern.graph, THREAD, made.pins, partsOf(made.pattern.graph, made.arms), made.shape.tipR);
    if (pictures.size > 60) pictures.clear();
    pictures.set(made.key, picture);
    return { ok: true, made: { ...made, picture } };
  } catch (e) { return { ok: false, message: `This snowflake could not be worked out: ${e instanceof Error ? e.message : String(e)}` }; }
}

export type Room = RoomOf<Ask, Answer>;
export const room = (make: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./names.worker.ts', import.meta.url), { type: 'module', name: 'name-snowflakes' }))): Room =>
  roomOf<Ask, Answer>(make, answer, { ok: false, message: 'This could not be worked out in this browser. Reload the page and try again.' });
