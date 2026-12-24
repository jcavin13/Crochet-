// UI-level pattern actions shared by Editor and Library (file export/import with toasts).
import { toast } from '@/ui';
import { downloadFile, exportCro, exportGraphJson, parseImport, pickFiles } from '@/store/io';
import { useLibrary } from '@/store/library';
import { shareLink } from '@/store/share';
import type { PatternRecord } from '@/store/types';
import { NOT_SAVED } from './savedToast';

export function exportPattern(rec: PatternRecord, kind: 'cro' | 'json') {
  try {
    const f = kind === 'cro' ? exportCro(rec) : exportGraphJson(rec);
    downloadFile(f);
    toast(`Downloaded ${f.name}`);
  } catch (e) {
    toast((e as Error).message, { tone: 'error', ms: 5000 });
  }
}

async function toastAfter(ids: string[], message: string) {
  const ok = await Promise.all(ids.map((id) => useLibrary.getState().whenSaved(id)));
  if (ok.every(Boolean)) toast(message); else toast(NOT_SAVED, { tone: 'error', ms: 8000 });
}

/** Ask for files, add them to My patterns. Resolves with the new ids. */
export async function importPatterns(): Promise<string[]> {
  const files = await pickFiles();
  const ids: string[] = [];
  for (const f of files) {
    try {
      const p = parseImport(f.name, f.content);
      ids.push(useLibrary.getState().create({ text: p.text, title: p.title, graph: p.graph, origin: 'user' }).id);
    } catch (e) {
      toast((e as Error).message, { tone: 'error', ms: 8000 });
    }
  }
  if (ids.length) void toastAfter(ids, ids.length === 1 ? 'Pattern imported' : `${ids.length} patterns imported`);
  return ids;
}

/** Copy a link that carries the pattern text itself. */
export function copyShareLink(text: string) {
  shareLink(text)
    .then((link) => navigator.clipboard.writeText(link).then(() => link))
    .then((link) => toast(`Link copied (${link.length.toLocaleString()} characters). It carries the pattern itself, so it opens the same pattern in any version of the app.`, { ms: 6000 }),
      () => toast('Could not copy the link — save the pattern and share its text instead.', { tone: 'error' }));
}
