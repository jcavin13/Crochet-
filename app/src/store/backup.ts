// "Back up everything": one file with all the person's own data on this device, and the matching
// restore. Restoring only ever adds: what is on the device stays as it is, and a pattern, yarn or
// motif that is there in another version is added beside it as a copy.
import { defaultSettings, useSettings, type Settings } from './settings';
import { BACKUP_FORMAT } from './backupFormat';
import type { ExportFile } from './io';
import { kv } from './kv';
import { newId, retitled, useLibrary } from './library';
import { ASIDE, changeStored, unsavedState } from './persistentState';
import { KEY, readRecord, recordSum } from './records';
import { addState, kindOf, readState, strategyOf } from './shared';
import type { PatternRecord } from './types';

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: 1;
  /** when it was made, ms since epoch */
  madeAt: number;
  patterns: unknown[];
  /** everything the pages keep: counters, yarns, motifs, tallies, designs in progress… */
  state: Record<string, unknown>;
  settings: Partial<Settings>;
  /** items that could not be read, exactly as they were found; restoring leaves them in the file */
  damaged?: Record<string, unknown>;
};

/** Everything on this device, including changes that are not stored yet. */
export async function makeBackup(now = Date.now()): Promise<Backup> {
  const lib = useLibrary.getState();
  const patterns = new Map<string, unknown>(), state: Record<string, unknown> = {}, damaged: Record<string, unknown> = {};
  for (const [k, raw] of await kv.patterns.entries<unknown>().catch(() => [] as [string, unknown][])) {
    if (!k.startsWith(KEY(''))) continue;
    if (readRecord(k, raw)) patterns.set(k, raw); else damaged[k] = raw;
  }
  // what is on screen is newer than what is stored while a write is outstanding
  for (const rec of Object.values(lib.records)) if (lib.saving[rec.id] || !patterns.has(KEY(rec.id))) patterns.set(KEY(rec.id), rec);
  for (const [k, v] of await kv.state.entries<unknown>().catch(() => [] as [string, unknown][])) (k.startsWith(ASIDE) ? damaged : state)[k] = v;
  for (const [k, v] of unsavedState()) state[k] = v;
  const { set: _s, reset: _r, ...settings } = useSettings.getState();
  return { format: BACKUP_FORMAT, version: 1, madeAt: now, patterns: [...patterns.values()], state, settings, ...(Object.keys(damaged).length ? { damaged } : {}) };
}

export async function backupFile(now = Date.now()): Promise<ExportFile> {
  const d = new Date(now), two = (n: number) => String(n).padStart(2, '0');
  return {
    name: `crochet-tools-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`,
    mime: 'application/json', content: JSON.stringify(await makeBackup(now)) + '\n',
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Read a backup file. Throws a message in plain words. */
export function parseBackup(fileName: string, content: string): Backup {
  let data: unknown;
  try { data = JSON.parse(content); } catch { throw new Error(`${fileName} cannot be read. It may be incomplete, or not a backup made here.`); }
  if (isObj(data) && data.format === 'crochet-pattern') throw new Error(`${fileName} is a single pattern, not a backup. Add it with Import in the Library.`);
  if (!isObj(data) || data.format !== BACKUP_FORMAT || !Array.isArray(data.patterns) || !isObj(data.state)) throw new Error(`${fileName} is not a backup made by this app.`);
  if (data.version !== 1) throw new Error(`${fileName} was made by a newer version of this app. Reload the app to get the newest version, then try again.`);
  return { ...data, settings: isObj(data.settings) ? data.settings : {} } as Backup;
}

export type Restored = {
  /** patterns that were not on this device */
  added: number;
  /** patterns here in another version: the backup's was added as a copy */
  copies: number;
  /** patterns that were already here */
  same: number;
  /** other things that were added or brought up to date, as words for the screen */
  others: string[];
  /** things in the file that could not be read */
  unreadable: number;
  /** false when the browser refused to store some of it */
  stored: boolean;
};

const ALLOWED: Record<string, string[] | undefined> = { theme: ['system', 'light', 'dark'], terms: ['US', 'UK'], yarnUnits: ['metric', 'imperial'] };
const SUFFIX = '(from backup)';

/** Add everything in the backup to this device. */
export async function restoreBackup(b: Backup): Promise<Restored> {
  const lib = useLibrary.getState();
  if (!lib.hydrated) await lib.hydrate();
  const out: Restored = { added: 0, copies: 0, same: 0, others: [], unreadable: 0, stored: true };
  const writes: Promise<boolean>[] = [];
  /** patterns restored as a copy: old id to the copy's */
  const copied = new Map<string, PatternRecord>();

  for (const raw of b.patterns) {
    const id = isObj(raw) && typeof raw.id === 'string' && raw.id && !/^(fixture|corpus):/.test(raw.id) ? raw.id : newId();
    const rec = readRecord(KEY(id), raw);
    if (!rec) { out.unreadable++; continue; }
    const here = useLibrary.getState().records[id];
    const { damaged } = useLibrary.getState();
    if (!here && !(KEY(id) in damaged)) { out.added++; writes.push(lib.add(rec)); continue; }
    if (here && recordSum(here) === recordSum(rec)) { out.same++; continue; }
    // the copy's id says what is in it, so that restoring the same file twice adds one copy
    const copy: PatternRecord = { ...rec, ...retitled(rec, `${rec.title} ${SUFFIX}`), id: `${id}-${recordSum(rec)}` };
    copied.set(id, copy);
    if (useLibrary.getState().records[copy.id]) { out.same++; continue; }
    out.copies++;
    writes.push(lib.add(copy));
  }

  const words: Partial<Record<ReturnType<typeof kindOf>, string>> = { yarns: 'yarns', motifs: 'motifs', projects: 'layout projects', tally: 'tally counters', progress: 'counter progress' };
  const changed = new Set<string>();
  const put = async (key: string, value: unknown) => {
    const r = readState(key, value);
    if (r.damaged) out.unreadable++;
    if (r.value === undefined || r.value === null) return;
    const ok = await changeStored(key, (have) => {
      const next = strategyOf(key) === 'own' ? have ?? r.value : addState(key, have, r.value, SUFFIX);
      if (JSON.stringify(next) === JSON.stringify(have)) return have;
      const w = words[kindOf(key)];
      if (w) changed.add(w);
      return next;
    });
    if (!ok) out.stored = false;
  };
  for (const [key, value] of Object.entries(b.state)) {
    if (!/^[a-z]+:/.test(key) || key.startsWith(ASIDE)) continue;
    const kind = kindOf(key);
    // progress on a pattern that became a copy belongs to the copy; the one here keeps its own
    const at = /^counter:(?:checkpoint:)?/.exec(key)?.[0] ?? '';
    const copy = kind === 'progress' || at === 'counter:checkpoint:' ? copied.get(key.slice(at.length)) : undefined;
    if (copy) await put(at + copy.id, kind === 'progress' && isObj(value) ? { ...value, patternId: copy.id } : value);
    else if (kind === 'index' && isObj(value)) {
      await put(key, Object.fromEntries(Object.entries(value).map(([id, e]) => {
        const c = copied.get(id);
        return c && isObj(e) ? [c.id, { ...e, id: c.id, title: c.title }] : [id, e];
      })));
    } else await put(key, value);
  }
  out.others = [...changed];

  // settings still as they came are taken from the backup; ones chosen here stay
  const now = useSettings.getState();
  const patch = Object.fromEntries((['theme', 'terms', 'paramsSet', 'yarnUnits'] as const)
    .filter((k) => typeof b.settings[k] === 'string' && (!ALLOWED[k] || ALLOWED[k].includes(b.settings[k])) && now[k] === (defaultSettings as Partial<Settings>)[k] && b.settings[k] !== now[k])
    .map((k) => [k, b.settings[k]]));
  if (Object.keys(patch).length) { useSettings.getState().set(patch); out.others.push('settings'); }

  if (!(await Promise.all(writes)).every(Boolean)) out.stored = false;
  return out;
}
