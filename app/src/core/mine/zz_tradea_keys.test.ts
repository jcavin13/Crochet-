import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { paramSetById } from '../params';
import { designerKeys } from './coverage';
it('keys', () => {
  const k = designerKeys(paramSetById('thread-10_1.5mm')!);
  writeFileSync('/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/trade-a/int/keys.txt', JSON.stringify(k, null, 1));
}, 300000);
