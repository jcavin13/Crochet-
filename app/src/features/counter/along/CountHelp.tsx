// "My count is different": how many the person counts, and where to look (core/along different.ts).
import { useEffect, useMemo, useState } from 'react';
import { Button, Dialog, Icon } from '@/ui';
import type { Graph } from '@/core/graph';
import { roundName, startingChainSaid, whereToLook, type Hint } from '@/core/along';
import type { Terms } from '@/store';
import { CtrIcon } from '../icons';

export function CountHelp({ open, onClose, graph, round, terms, onShow, canShow }: {
  open: boolean; onClose: () => void; graph: Graph; round: number; terms: Terms; onShow: (h: Hint) => void; canShow: boolean;
}) {
  const R = graph.rounds[round], total = R?.stitchCount ?? 0;
  const [got, setGot] = useState(total);
  useEffect(() => { if (open) setGot(total); }, [open, total]);
  const hints = useMemo(() => (open && R ? whereToLook(graph, round, got, terms) : []), [open, graph, round, got, terms, R]);
  const off = got - total, tch = open && R ? startingChainSaid(graph, round, terms) : undefined;
  if (!R) return null;
  return (
    <Dialog open={open} onClose={onClose} title="My count is different" sheet className="al-count">
      <p className="al-count__must">{roundName(graph, round)} must have <b>{total}</b>. How many do you count?</p>
      <div className="al-stepper" role="group" aria-label="My count">
        <button type="button" onClick={() => setGot((n) => Math.max(0, n - 1))} aria-label="One less"><CtrIcon name="minus" size={26} /></button>
        <input
          inputMode="numeric" aria-label="Stitches I count" value={got}
          onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); setGot(Number.isFinite(n) ? Math.min(9999, n) : 0); }}
        />
        <button type="button" onClick={() => setGot((n) => n + 1)} aria-label="One more"><CtrIcon name="plus" size={26} /></button>
      </div>
      <p className="al-count__off" role="status">{off === 0 ? 'That is right.' : off < 0 ? `${-off} too few` : `${off} too many`}</p>
      {off === 0 ? <p className="al-count__tip">{tch ?? 'Chains and the slip stitch that joins are not counted.'}</p> : (
        <ol className="al-hints">
          {hints.map((h, i) => (
            <li key={`${got}-${i}`}>
              <span>{h.text}</span>
              {canShow && h.nodes.length > 0 && <Button size="sm" onClick={() => onShow(h)}><Icon name="chart" size={16} /> Show me</Button>}
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
