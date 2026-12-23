// The designs as states of the Hats page, for page.cjs. tsx designs.ts <file.json>
import { writeFileSync } from 'node:fs';
import { initialHatsState } from '../../../app/src/features/hats/state';
import { grid, surprises } from './lib';
import { HAT_STYLES } from '../../../app/src/core/hat';
const S0 = initialHatsState(), all = [...grid(), ...surprises(), ...HAT_STYLES.filter((s) => s.id !== 'bucket' && s.id !== 'sun').map((s) => [s.id, s.design] as const)];
writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(all.map(([n, design]) => [n.replace(/ \(.*/, ''), { ...S0, design, mine: { size: true, yarn: true } }]))));
