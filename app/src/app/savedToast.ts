// "Saved" is only said once it is true (issue C3): these wait for the write, and say plainly when
// the browser refused it. The change stays on screen and is tried again (store/status.ts).
import type { ReactNode } from 'react';
import { toast } from '@/ui';
import { useLibrary } from '@/store/library';
import { whenStateSaved } from '@/store/persistentState';

type Options = Parameters<typeof toast>[1];
export const NOT_SAVED = 'Not saved yet: this device refused to store it. It stays open here, and the app keeps trying.';

async function say(saved: Promise<boolean>, message: ReactNode, opts?: Options): Promise<boolean> {
  const ok = await saved;
  if (ok) toast(message, opts); else toast(NOT_SAVED, { tone: 'error', ms: 8000 });
  return ok;
}

/** Show `message` once the pattern is stored. */
export const toastWhenSaved = (id: string, message: ReactNode, opts?: Options) => say(useLibrary.getState().whenSaved(id), message, opts);
/** Show `message` once what was set under this key is stored. */
export const toastWhenStateSaved = (key: string, message: ReactNode, opts?: Options) => say(whenStateSaved(key), message, opts);

/** Delete a pattern and say so; if the browser refuses, the pattern is still there. */
export async function deletePattern(id: string): Promise<boolean> {
  const ok = await useLibrary.getState().remove(id);
  if (ok) toast('Pattern deleted'); else toast('The pattern could not be deleted. It is still here; try again.', { tone: 'error', ms: 6000 });
  return ok;
}
