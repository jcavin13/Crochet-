// (H4, app pass 2026-12-10) Several of my patterns with the same title (an import of the same file
// twice, a .cro and its .crochet.json): the second, third… by when they were added are marked "(2)",
// "(3)" beside the title. Display only: the stored title and text are not changed.

const key = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();

export function sameTitleMarks(records: readonly { id: string; title: string; createdAt: number }[]): Map<string, string> {
  const groups = new Map<string, { id: string; createdAt: number }[]>();
  for (const r of records) {
    const k = key(r.title);
    const g = groups.get(k);
    if (g) g.push(r); else groups.set(k, [r]);
  }
  const out = new Map<string, string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    [...g].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).forEach((r, i) => { if (i > 0) out.set(r.id, `(${i + 1})`); });
  }
  return out;
}
