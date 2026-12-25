/**
 * The snowflake of a name. Its first letter chooses the heart (centre and the rounds around it), every letter stands on the arm as a pair of
 * side branches, from the middle outwards, and the last letter chooses the tip. Nothing is drawn by lot.
 */
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { generateSnowflake, type ArmSpec, type SnowBodyMotif, type SnowCentreStyle, type SnowflakeResult, type SnowflakeSpec, type TipStyle } from '../generate/snowflake';
import { divide, NAME_VERSION, twigOf } from './letters';
import { keyOf, readName, type Letter, type Reading } from './read';
import { armSteps, remarksOf, type ArmSteps } from './tell';

type Body = SnowflakeSpec['body'];
const corners = (side: 'chain' | 'shell' | 'solid') => ({ motif: 'corners' as SnowBodyMotif, params: { side } });
const CENTRES: readonly SnowCentreStyle[] = ['petal', 'double-spoked', 'cluster', 'ring', 'spoked'];
const BODIES: readonly { body: Body; say: string }[] = [
  { body: [corners('shell')], say: 'shells between open corners' },
  { body: [corners('solid')], say: 'a solid hexagon' },
  { body: [{ motif: 'major-minor' }], say: 'big and small corners' },
  { body: [corners('solid'), { motif: 'hexagon' }], say: 'a solid hexagon in a ring of loops' },
  { body: [corners('chain')], say: 'open corners and chains' },
  { body: [{ motif: 'hexagon' }, corners('shell')], say: 'loops, then shells' },
];
const CENTRE_SAY: Record<SnowCentreStyle, string> = {
  petal: 'little petals', 'double-spoked': 'a wheel of twelve spokes', cluster: 'six clusters', ring: 'a solid ring', spoked: 'a wheel of six spokes',
};
/** 26 hearts, one for each letter: five centres and six ways round them, turn about (5 and 6 share no divisor, so none comes twice). */
export function heartOf(ch: string): { centre: SnowCentreStyle; body: Body; say: string } {
  const i = ch.charCodeAt(0) - 97, c = CENTRES[i % 5], b = BODIES[i % 6];
  return { centre: c, body: b.body, say: `${CENTRE_SAY[c]}, then ${b.say}` };
}

const TIPS: readonly { ends: string; tip: TipStyle; picot: number; say: string }[] = [
  { ends: 'a', tip: 'trefoil', picot: 4, say: 'a clover of three picots' },
  { ends: 'e', tip: 'crown', picot: 4, say: 'a crown of three picots' },
  { ends: 'ou', tip: 'picot', picot: 6, say: 'a round loop' },
  { ends: 'nlrm', tip: 'spike', picot: 3, say: 'a fine point' },
  { ends: 'iybcdfghjkpqstvwxz', tip: 'picot', picot: 4, say: 'a picot' },
];
export const tipOf = (ch: string) => TIPS.find((t) => t.ends.includes(ch))!;

export interface NamePlan {
  /** what was typed, without stray spaces */
  name: string;
  /** names with the same key are the same name, and have the same snowflake */
  key: string;
  reading: Reading;
  /** the letters of the first arm, and of the second kind where the name is divided */
  arms: Letter[][];
  spec: SnowflakeSpec;
}
export type NameTrouble = 'empty' | 'long';

/** Letters a snowflake holds at most. */
export const NAME_HOLDS = 24;

export const tidy = (typed: string) => typed.normalize('NFC').replace(/\s+/gu, ' ').trim();

export function planName(typed: string): NamePlan | { trouble: NameTrouble } {
  const reading = readName(typed), l = reading.letters;
  if (!l.length) return { trouble: 'empty' };
  const arms = l.length > NAME_HOLDS ? undefined : divide(l);
  if (!arms) return { trouble: 'long' };
  const heart = heartOf(l[0].ch), end = tipOf(l[l.length - 1].ch);
  const arm = (letters: Letter[]): ArmSpec => ({ length: 3, branches: 0, picot: end.picot, tip: end.tip, back: 'slst', twigs: letters.map(twigOf) });
  return {
    name: tidy(typed), key: keyOf(l), reading, arms,
    spec: {
      points: 6, network: 2, centre: { style: heart.centre }, body: heart.body, arm: arm(arms[0]), ...(arms[1] ? { arm2: arm(arms[1]) } : {}),
      minor: { style: 'none', length: 3, picot: 3 }, valley: { depth: 'medium', anchor: false }, by: `the name snowflakes, version ${NAME_VERSION}`,
    },
  };
}

export interface NameSnowflake extends NamePlan { result: SnowflakeResult; steps: ArmSteps[] }
export interface NameOptions {
  terms?: 'US' | 'UK';
  /** Without the name in the pattern: neither in its title nor beside the letters. (The stitches spell it all the same.) */
  nameless?: boolean;
}

export const NAME_TITLE = 'Name snowflake';
/** A title is one line, and # begins a comment. */
const titled = (name: string) => `${NAME_TITLE}: ${name.replace(/[#\r\n]+/g, ' ').trim()}`;

/** The snowflake with its written pattern. */
export function nameSnowflake(typed: string, params: ParamSet, o: NameOptions = {}): NameSnowflake | { trouble: NameTrouble } {
  const p = planName(typed);
  if ('trouble' in p) return p;
  const spec: SnowflakeSpec = { ...p.spec, terms: o.terms, title: o.nameless ? NAME_TITLE : titled(p.name), notes: 'A small ornament with thin loops: not for children under 3.' };
  const first = generateSnowflake(spec, params), steps = armSteps(first.text, p.arms);
  return { ...p, steps, result: generateSnowflake({ ...spec, remarks: remarksOf(steps, !!o.nameless) }, params) };
}

/** One yarn for all: the fine cotton snowflakes are made of. In another yarn the heart would need other counts to lie flat. */
export const NAME_THREAD: ParamSet = paramSetById('thread-10_1.5mm') ?? paramsFile.sets[0];
/** The written pattern alone (what a saved one is made again from). */
export function nameText(name: string, o: NameOptions = {}): string {
  const r = nameSnowflake(name, NAME_THREAD, o);
  if ('trouble' in r) throw new Error('No snowflake for this name.');
  return r.result.text;
}
