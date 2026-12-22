// The line between tabs (BroadcastChannel): "I have just written this item". Silent until
// startSync (tabs.ts) opens it, and where the browser has no BroadcastChannel.
export type TabMessage = { store: 'patterns' | 'state'; key: string };

let channel: BroadcastChannel | null = null;

export function openChannel(onMessage: (m: TabMessage) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const c = new BroadcastChannel('crochet-tools:saved');
  c.onmessage = (e: MessageEvent) => {
    const m = e.data as Partial<TabMessage> | null;
    if (m && (m.store === 'patterns' || m.store === 'state') && typeof m.key === 'string') onMessage(m as TabMessage);
  };
  (c as unknown as { unref?: () => void }).unref?.(); // in Node (tests) it must not keep the process alive
  channel = c;
  return () => { c.close(); if (channel === c) channel = null; };
}

/** Tell the other tabs that an item was written or deleted. */
export function announce(store: TabMessage['store'], key: string) {
  try { channel?.postMessage({ store, key }); } catch { /* closed meanwhile */ }
}
