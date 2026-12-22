// Browsers may clear a site's storage when the device runs short of space, unless the site has asked
// for it to be kept. Asked once there is something worth keeping, and not again for two weeks
// (some browsers put a question to the person each time).
const ASKED = 'ct:keep-asked';
const AGAIN_MS = 14 * 86_400_000;
let done = false;

export function askToKeep() {
  if (done || typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  done = true;
  try {
    if (Date.now() - Number(localStorage.getItem(ASKED) ?? 0) < AGAIN_MS) return;
    localStorage.setItem(ASKED, String(Date.now()));
  } catch { /* storage blocked: ask anyway */ }
  void navigator.storage.persisted().then((kept) => kept || navigator.storage.persist()).catch(() => {});
}

/** Whether the browser has agreed to keep this app's storage; undefined when it cannot say. */
export async function isKept(): Promise<boolean | undefined> {
  try { return await navigator.storage?.persisted?.(); } catch { return undefined; }
}
