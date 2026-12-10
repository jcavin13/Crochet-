// The 3D page's assembly card for a 3D form made of pieces (an amigurumi with a skirt or a brim).
import type { ProjectReport } from '@/core/sim';

/**
 * (A6, 2026-12-10) The assembly card of a 3D form (amigurumi with a skirt, a brim): its pieces and
 * joins, without the flat-lace verdicts ("0 lie flat", "puckers") — a 3D form is not meant to lie
 * flat, and how a skirt or brim folds off its front loops is not modelled.
 */
export function ClosedAssembly({ proj, focusJoin, setFocusJoin }: { proj: Pick<ProjectReport, 'pieces' | 'joins'>; focusJoin: number | null; setFocusJoin: (k: number | null) => void }) {
  const n = proj.pieces.filter((p) => p.role === 'piece').length;
  return (
    <>
      <p className="sim-explain" data-testid="sim-closed-assembly">
        {n} pieces · {proj.joins.length} {proj.joins.length === 1 ? 'join' : 'joins'}. A 3D form: shown as its pieces hang together; its pieces and joins are not judged here.
      </p>
      {proj.joins.length > 0 && <h3 className="sim-subtitle small">Joins — tap one to show it</h3>}
      <ul className="sim-joins">
        {proj.joins.map((j, k) => (
          <li key={k}>
            <button type="button" className="sim-join" aria-pressed={focusJoin === k} onClick={() => setFocusJoin(focusJoin === k ? null : k)}>
              <span>{j.message.split(':')[0]}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
