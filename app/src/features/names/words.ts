/** What the page says where there is no snowflake. */
import { NAME_HOLDS, type NameTrouble } from '@/core/name';

const LONG = `That is more than a snowflake can hold: ${NAME_HOLDS} letters at most. Try a shorter form of the name.`;
export const troubleWords = (t: NameTrouble) => (t === 'long' ? LONG : 'There is no letter in it yet.');
