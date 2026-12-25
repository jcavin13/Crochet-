// UI-level pattern actions shared by Editor and Library (file export/import with toasts).
import { toast } from '@/ui';
import { isNameSnowflake, nameIn } from '@/core/name/tell';
import { isPasted } from '@/core/paste/source';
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

/**
 * Copy a link that carries the pattern text itself. A pattern that was pasted in may be one somebody
 * bought, and a name snowflake carries a name: before its text goes into a link, that is said, and the link is made only on a second tap.
 */
export function copyShareLink(text: string) {
  if (isPasted(text)) {
    toast('This pattern was pasted in. If you bought it, it is for your own use, so please do not pass it on. Is it yours to share?', { ms: 15000, action: { label: 'Yes, copy the link', onClick: () => copyLink(text) } });
    return;
  }
  // a name goes into a link only when the person has seen it there
  if (isNameSnowflake(text)) {
    const name = nameIn(text);
    toast(name ? `The link will carry the name “${name}”, for whoever opens it. Is that all right?` : 'This snowflake spells a name, and whoever opens the link can read it from the stitches. Is that all right?', { ms: 15000, action: { label: 'Yes, copy the link', onClick: () => copyLink(text) } });
    return;
  }
  copyLink(text);
}

function copyLink(text: string) {
  shareLink(text)
    .then((link) => navigator.clipboard.writeText(link).then(() => link))
    .then((link) => toast(`Link copied (${link.length.toLocaleString()} characters). It carries the pattern itself, so it opens the same pattern in any version of the app.`, { ms: 6000 }),
      () => toast('Could not copy the link — save the pattern and share its text instead.', { tone: 'error' }));
}
