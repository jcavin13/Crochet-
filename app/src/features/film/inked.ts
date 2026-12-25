import type { Pattern } from '@/core/graph';

/** The pattern in the colours a page has now, by their letters. The stitches are the same object: nothing is worked out again for another colour. */
export const inked = (p: Pattern, inks: readonly { mark: string; color: { name?: string; hex: string } }[]): Pattern =>
  ({ ...p, meta: { ...p.meta, palette: (p.meta.palette ?? []).map((e) => ({ ...e, ...inks.find((i) => i.mark === e.key)?.color })) } });
