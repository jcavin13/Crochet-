// What the person has to know about their saved work: writes the browser refused (kept on screen
// and tried again until they succeed), and things that happened to a pattern in another tab. Shown
// by app/Notices.tsx.
import { create } from 'zustand';

export type Note =
  | { kind: 'two-versions'; id: string; title: string; copyId: string; copyTitle: string }
  | { kind: 'deleted-elsewhere'; id: string; title: string }
  | { kind: 'set-aside' };

type StatusState = {
  /** what could not be written: `pattern:<id>` and `state:<key>` */
  failed: Record<string, true>;
  /** saved work could not be read from the device */
  unreadable: boolean;
  notes: (Note & { n: number })[];
  dismiss: (n: number) => void;
};

export const useStatus = create<StatusState>((set, get) => ({
  failed: {},
  unreadable: false,
  notes: [],
  dismiss: (n) => set({ notes: get().notes.filter((x) => x.n !== n) }),
}));

let seq = 0;
export function note(x: Note) {
  const { notes } = useStatus.getState();
  if (x.kind === 'set-aside' && notes.some((y) => y.kind === 'set-aside')) return;
  useStatus.setState({ notes: [...notes, { ...x, n: ++seq }] });
}

/* ------------------------------------------------------------------ trying again */

const FIRST_MS = 2000, MOST_MS = 30_000;
const retryers = new Set<() => Promise<unknown>>();
let wait = FIRST_MS;
let timer: ReturnType<typeof setTimeout> | undefined;

/** `fn` writes (or reads) again whatever failed. */
export function onRetry(fn: () => Promise<unknown>) { retryers.add(fn); }

function later() {
  if (timer !== undefined) return;
  timer = setTimeout(() => { timer = undefined; retrySaving(); }, wait);
  wait = Math.min(MOST_MS, wait * 2);
}

const pending = () => { const s = useStatus.getState(); return s.unreadable || Object.keys(s.failed).length > 0; };

/** Try everything that failed again now. Resolves true when nothing is left. */
export async function retrySaving(): Promise<boolean> {
  if (!pending()) return true;
  clearTimeout(timer);
  timer = undefined;
  await Promise.all([...retryers].map((f) => f().catch(() => {})));
  if (pending()) { later(); return false; }
  return true;
}

export function markFailed(key: string, err: unknown) {
  console.warn('[saving] a write failed; it will be tried again', key, err);
  if (!useStatus.getState().failed[key]) useStatus.setState((s) => ({ failed: { ...s.failed, [key]: true } }));
  later();
}

export function markSaved(key: string) {
  if (!useStatus.getState().failed[key]) return;
  useStatus.setState((s) => { const { [key]: _, ...failed } = s.failed; return { failed }; });
  if (!pending()) { clearTimeout(timer); timer = undefined; wait = FIRST_MS; }
}

export function markUnreadable(bad: boolean) {
  if (useStatus.getState().unreadable !== bad) useStatus.setState({ unreadable: bad });
  if (bad) later();
}
