// The saved things that belong to the person rather than to one page (progress, the Continue list,
// yarns, motifs, tallies, layout projects): how each is checked when it is read, and how two
// versions of it are put together without losing either. Everything else kept with
// usePersistentState (a designer's working design, view settings) belongs to the page: each tab
// has its own and the last one written is what a new page opens.
import { json, sumOf } from './sum';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const optNum = (x: unknown) => x === undefined || x === null || isNum(x);

const YARNS = 'yarn:mine', MOTIFS = 'motif:mine', PROJECTS = 'motif:layout-planner', INDEX = 'counter:index', TALLY = 'counter:tally', PREFS = 'counter:prefs';
const CHECKPOINT = 'counter:checkpoint:';

export type Kind = 'yarns' | 'motifs' | 'projects' | 'index' | 'tally' | 'progress' | 'other';
export function kindOf(key: string): Kind {
  if (key === YARNS) return 'yarns';
  if (key === MOTIFS) return 'motifs';
  if (key === PROJECTS) return 'projects';
  if (key === INDEX) return 'index';
  if (key === TALLY) return 'tally';
  if (key.startsWith('counter:') && key !== PREFS && !key.startsWith(CHECKPOINT)) return 'progress';
  return 'other';
}

/**
 * How a change is written.
 * 'change': the change itself is made again on what is stored now, so another tab's is kept.
 * 'merge': the two versions are compared with the last one both saw (layout projects, whose
 *   changes mean "the project open in this tab").
 * 'own': written as it is.
 */
export function strategyOf(key: string): 'change' | 'merge' | 'own' {
  if (key === PROJECTS) return 'merge';
  return key.startsWith('counter:') || key.startsWith('yarn:') || key === MOTIFS ? 'change' : 'own';
}

/** What a damaged item is called on screen. */
export function itemName(key: string): string {
  const names: Record<Kind, string> = { yarns: 'My yarns', motifs: 'My motifs', projects: 'Motif layout projects', index: 'The “Continue where you left off” list', tally: 'Tally counters', progress: 'Counter progress', other: 'Saved setting' };
  return names[kindOf(key)];
}

/* ------------------------------------------------------------------ reading */

const goodCalibration = (c: unknown) => c === undefined || c === null
  || (isObj(c) && isNum(c.factor) && isStr(c.category) && (c.kind === 'single' || (c.kind === 'split' && isNum(c.width) && isNum(c.height))));
const goodYarn = (y: unknown): y is Obj => isObj(y) && isStr(y.id) && isStr(y.label) && optNum(y.metersPer100g) && optNum(y.ballGrams);
const goodMotif = (m: unknown): m is Obj => isObj(m) && isStr(m.id) && isStr(m.text) && isStr(m.shape) && isObj(m.edge);
const goodEntry = (e: unknown, id: string): e is Obj => isObj(e) && e.id === id && isStr(e.title) && isStr(e.where) && isNum(e.fraction) && isNum(e.updatedAt);
const goodCounter = (c: unknown): c is Obj => isObj(c) && isStr(c.id) && isStr(c.name) && isNum(c.value);
const goodProgress = (p: unknown): p is Obj => isObj(p) && (p.v === 1 || p.v === 2) && isNum(p.nodeIndex) && isNum(p.nodeCount) && Array.isArray(p.history) && isObj(p.roundTimes) && isObj(p.notes) && isObj(p.anchor);

/**
 * A stored value as the pages can use it. `damaged`: something in it could not be read; `value` is
 * then the part that can be (undefined when there is none).
 */
export function readState(key: string, stored: unknown): { value: unknown; damaged: boolean } {
  const sound = { value: stored, damaged: false };
  if (stored === undefined || strategyOf(key) === 'own') return sound;
  // an empty value stands for "nothing yet"
  if (stored === null) return { value: kindOf(key) === 'progress' || kindOf(key) === 'other' ? null : undefined, damaged: false };
  const list = (good: (x: unknown) => boolean, mend: (x: unknown) => unknown = (x) => x) => {
    if (!Array.isArray(stored)) return { value: undefined, damaged: true };
    let damaged = false;
    const value = stored.filter((x) => good(x) || void (damaged = true)).map((x) => { const y = mend(x); if (y !== x) damaged = true; return y; });
    return damaged ? { value, damaged } : sound;
  };
  switch (kindOf(key)) {
    case 'yarns': return list(goodYarn, (y) => (goodCalibration((y as Obj).calibration) ? y : { ...(y as Obj), calibration: undefined }));
    case 'motifs': return list(goodMotif);
    case 'projects': return isObj(stored) && stored.v === 1 && Array.isArray(stored.projects) && stored.projects.every((p) => isObj(p) && isStr(p.id)) ? sound : { value: undefined, damaged: true };
    case 'index': {
      if (!isObj(stored)) return { value: undefined, damaged: true };
      const good = Object.entries(stored).filter(([id, e]) => goodEntry(e, id));
      return good.length === Object.keys(stored).length ? sound : { value: Object.fromEntries(good), damaged: true };
    }
    case 'tally': {
      if (!isObj(stored) || !Array.isArray(stored.counters)) return { value: undefined, damaged: true };
      const counters = stored.counters.filter(goodCounter);
      const history = Array.isArray(stored.history) ? stored.history.filter((h) => isObj(h) && isStr(h.id) && isNum(h.value)) : [];
      if (counters.length && counters.length === stored.counters.length && Array.isArray(stored.history) && history.length === stored.history.length && isStr(stored.active)) return sound;
      return { value: counters.length ? { v: 1, counters, active: isStr(stored.active) ? stored.active : counters[0].id, history } : undefined, damaged: true };
    }
    // something that was never a counter position holds nothing to keep: the counter starts afresh over it
    case 'progress': return goodProgress(stored) || (isObj(stored) && !('nodeIndex' in stored)) ? sound : { value: undefined, damaged: true };
    default: return isObj(stored) ? sound : { value: undefined, damaged: true };
  }
}

/* ------------------------------------------------------------------ putting two versions together */

const same = (a: unknown, b: unknown) => json(a) === json(b);
const plain = (x: Obj): Obj => { const { updatedAt: _u, savedAt: _s, updated: _p, ...rest } = x; return rest; };
const arr = (x: unknown): Obj[] => (Array.isArray(x) ? (x as Obj[]) : []);

function copyOf(kind: Kind, item: Obj, suffix: string): Obj {
  const name = kind === 'yarns' ? 'label' : kind === 'motifs' ? 'title' : 'name';
  const renamed = `${isStr(item[name]) ? item[name] : 'Untitled'} ${suffix}`;
  // the id says what is in the copy, so that adding the same thing twice makes one copy
  return { ...item, id: `${item.id as string}-${sumOf(plain(item))}`, [name]: renamed, ...(kind === 'projects' && isObj(item.spec) ? { spec: { ...item.spec, name: renamed } } : {}) };
}

/** `have` with everything of `add` it lacks; an item both have in different versions is added as a copy. */
function addItems(kind: Kind, have: Obj[], add: Obj[], suffix: string): Obj[] {
  const out = [...have];
  for (const x of add) {
    const h = out.find((y) => y.id === x.id);
    if (!h) { out.push(x); continue; }
    if (same(plain(h), plain(x))) continue;
    const c = copyOf(kind, x, suffix);
    if (!out.some((y) => y.id === c.id)) out.push(c);
  }
  return out;
}

const newer = (a: unknown, b: unknown) => (isObj(a) && isObj(b) ? (((b.updatedAt as number) ?? 0) > ((a.updatedAt as number) ?? 0) ? b : a) : a ?? b);

/**
 * Add a saved value (from a backup, or left unsaved by a closed page) to the one on this device.
 * Nothing on the device is lost: items are added, never replaced or removed; a counter goes to the
 * later of its two positions and keeps the notes of both. `suffix` names the copies.
 */
export function addState(key: string, have: unknown, add: unknown, suffix: string): unknown {
  if (have === undefined || have === null) return add;
  if (add === undefined || add === null || same(have, add)) return have;
  const kind = kindOf(key);
  switch (kind) {
    case 'yarns': case 'motifs': return addItems(kind, arr(have), arr(add), suffix);
    case 'projects': {
      const h = have as Obj, untouched = (p: Obj) => p.id === 'lp-default' && !p.updated;
      const mine = arr(h.projects), theirs = arr((add as Obj).projects).filter((p) => !untouched(p));
      if (mine.every(untouched) && theirs.length) return add;
      return { ...h, projects: addItems(kind, mine, theirs, suffix) };
    }
    case 'index': {
      const out: Obj = { ...(have as Obj) };
      for (const [id, e] of Object.entries(add as Obj)) out[id] = newer(out[id], e);
      return out;
    }
    case 'progress': {
      const h = have as Obj, a = add as Obj;
      const later = newer(h, a) as Obj;
      return { ...later, notes: { ...((later === h ? a : h).notes as Obj), ...(later.notes as Obj) } };
    }
    case 'tally': {
      const h = have as Obj, mine = arr(h.counters), theirs = arr((add as Obj).counters);
      if (mine.every((c) => !c.value) && !arr(h.history).length) return add;
      const counters = [...mine];
      for (const c of theirs) {
        if (counters.some((x) => x.name === c.name && x.value === c.value) || !c.value) continue;
        const name = counters.some((x) => x.name === c.name) ? `${c.name as string} ${suffix}` : c.name;
        if (counters.some((x) => x.name === name && x.value === c.value)) continue;
        let n = counters.length + 1;
        while (counters.some((x) => x.id === `c${n}`)) n++;
        counters.push({ id: `c${n}`, name, value: c.value });
      }
      return { ...h, counters };
    }
    default: return have;
  }
}

/**
 * Layout projects: `mine` (this tab) was made from `base`, meanwhile another tab stored `stored`.
 * Each side's added, changed and deleted projects are kept; a project both changed is kept in both
 * versions, this tab's as a copy, which this tab then has open.
 */
export function mergeProjects(base: unknown, mine: unknown, stored: unknown): unknown {
  if (stored === undefined || !isObj(mine) || same(stored, base)) return mine;
  const at = (x: unknown) => new Map(arr(isObj(x) ? x.projects : undefined).map((p) => [p.id as string, p]));
  const b = at(base), m = at(mine), s = at(stored);
  let current = mine.current;
  const projects: Obj[] = [];
  for (const [id, sp] of s) {
    const mp = m.get(id), bp = b.get(id);
    if (!mp) { if (!bp || !same(bp, sp)) projects.push(sp); continue; } // deleted here, unless changed there
    if (same(mp, sp) || same(mp, bp)) { projects.push(sp); continue; }
    if (same(sp, bp)) { projects.push(mp); continue; }
    const c = copyOf('projects', mp, '(changed in a second tab)');
    projects.push(sp, c);
    if (current === id) current = c.id;
  }
  for (const [id, mp] of m) if (!s.has(id) && (!b.has(id) || !same(b.get(id), mp))) projects.push(mp);
  if (!projects.length) return mine;
  if (!projects.some((p) => p.id === current)) current = projects[0].id;
  return { ...mine, projects, current };
}

/** Another tab's projects, with this tab's own project and step still open. */
export function takeProjects(mine: unknown, stored: unknown): unknown {
  if (!isObj(mine) || !isObj(stored)) return stored;
  return { ...stored, current: arr(stored.projects).some((p) => p.id === mine.current) ? mine.current : stored.current, step: mine.step };
}
