import { Badge, Icon } from '@/ui';
import type { Diagnostic, Pattern } from '@/app/coreApi';
import { colorRuns } from '@/core/graph';

const sevIcon = { error: 'error', warning: 'alert', info: 'info' } as const;
const sevOrder = { error: 0, warning: 1, info: 2 } as const;

/** A non-compiler hint with a position (e.g. a symmetry defect), shown apart from diagnostics. */
export interface Hint { message: string; line: number; col: number; endLine: number; endCol: number; kind: string }

function HintsList({ hints, onJump }: { hints: Hint[]; onJump: (h: Hint) => void }) {
  if (!hints.length) return null;
  return (
    <ul className="ed-diags ed-hints" aria-label="Hints">
      {hints.map((h, i) => (
        <li key={i}>
          <button type="button" className="ed-diag" data-sev="hint" onClick={() => onJump(h)}>
            <Icon name="sparkle" size={18} />
            <span className="ed-diag__body">
              <span className="ed-diag__msg">{h.message}</span>
              <span className="ed-diag__meta">
                line {h.line}, col {h.col}
                <span aria-hidden="true"> · </span>
                <span className="ed-hint-tag">{h.kind} hint · not an error</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DiagnosticsList({ diagnostics, onJump, compilerReady, hints = [] }: { diagnostics: Diagnostic[]; onJump: (d: Diagnostic) => void; compilerReady: boolean; hints?: Hint[] }) {
  if (!compilerReady) {
    return (
      <div className="ed-note">
        <Icon name="info" />
        <span>The notation checker is still being built. Your text is saved; stitch counts and problems will appear here once it lands.</span>
      </div>
    );
  }
  const jumpHint = (h: Hint) => onJump({ severity: 'info', code: 'I_COUNT_UNVERIFIED', ...h });
  if (diagnostics.length === 0) {
    return (
      <>
        <div className="ed-note ed-note--ok">
          <Icon name="check" />
          <span>No problems. Every round checks out.</span>
        </div>
        <HintsList hints={hints} onJump={jumpHint} />
      </>
    );
  }
  const sorted = [...diagnostics].sort((a, b) => a.line - b.line || a.col - b.col || sevOrder[a.severity] - sevOrder[b.severity]);
  return (
    <>
    <ul className="ed-diags">
      {sorted.map((d, i) => (
        <li key={i}>
          <button type="button" className="ed-diag" data-sev={d.severity} onClick={() => onJump(d)}>
            <Icon name={sevIcon[d.severity]} size={18} />
            <span className="ed-diag__body">
              <span className="ed-diag__msg">{d.message}</span>
              <span className="ed-diag__meta">
                line {d.line}, col {d.col}
                <span aria-hidden="true"> · </span>
                <code>{d.code}</code>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
    <HintsList hints={hints} onJump={jumpHint} />
    </>
  );
}

export function RoundsTable({ pattern, onJump }: { pattern: Pattern; onJump: (line: number) => void }) {
  const { rounds, spaces, nodes } = pattern.graph;
  // the colours each round is worked in (notation.md 3.10), as chips
  const pal = pattern.meta.palette ?? [];
  const colorsOf = (r: (typeof rounds)[number]): string[] => {
    if (r.first < 0) return [];
    const out: string[] = [];
    for (const run of colorRuns(pattern.graph)) {
      if (run.last < r.first || run.first > r.last || run.color === undefined) continue;
      if (!out.includes(run.color)) out.push(run.color);
    }
    return out;
  };
  const anyColor = nodes.some((n) => n.color !== undefined);
  const spacesByRound = new Map<number, number>();
  for (const s of spaces) if (s.kind === 'chsp') spacesByRound.set(s.round, (spacesByRound.get(s.round) ?? 0) + 1);
  return (
    <div className="ed-tablewrap">
      <table className="ed-table">
        <thead>
          <tr>
            <th scope="col">Round</th>
            <th scope="col" className="num">Stitches</th>
            <th scope="col" className="num col-change">Change</th>
            <th scope="col" className="num">Ch-sps</th>
            <th scope="col" className="num" title="Declared count annotation">Pattern says</th>
          </tr>
        </thead>
        <tbody>
          {rounds.map((r, i) => {
            const prev = i > 0 ? rounds[i - 1].stitchCount : undefined;
            const delta = prev === undefined ? undefined : r.stitchCount - prev;
            const ok = r.declaredCount === undefined || r.declaredCount === r.stitchCount;
            return (
              <tr key={r.index} onClick={() => r.src && onJump(r.src.line)} className={r.src ? 'clickable' : undefined}>
                <th scope="row">
                  {r.src ? <button type="button" className="ed-linkbtn" onClick={(e) => { e.stopPropagation(); onJump(r.src!.line); }}>{r.label}</button> : r.label}
                  {r.joined === false && r.kind === 'round' && <span className="muted small"> spiral</span>}
                  {anyColor && (
                    <span className="ed-colors">
                      {colorsOf(r).map((k) => { const e = pal.find((x) => x.key === k); return <i key={k} style={{ background: e?.hex ?? '#b9b2a6' }} title={`colour ${k}${e && e.name !== k ? ` (${e.name})` : ''}`} />; })}
                    </span>
                  )}
                </th>
                <td className="num"><strong>{r.stitchCount}</strong></td>
                <td className="num muted col-change">{delta === undefined ? '' : delta > 0 ? `+${delta}` : delta === 0 ? '±0' : `−${-delta}`}</td>
                <td className="num">{spacesByRound.get(r.index) ?? ''}</td>
                <td className="num">
                  {r.declaredCount === undefined ? <span className="muted">—</span>
                    : ok ? <Badge tone="ok"><Icon name="check" size={12} /> {r.declaredCount}</Badge>
                    : <Badge tone="error">{r.declaredCount}</Badge>}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className="num" colSpan={4}>
              <span className="muted">{nodes.length} nodes · {spaces.filter((s) => s.kind === 'chsp').length} chain spaces</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
