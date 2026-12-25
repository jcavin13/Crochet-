// "Lost?": tap a stitch in the chart, or say the round and how many stitches are made.
import { useEffect, useMemo, useState } from 'react';
import { Button, Dialog, Icon, Select } from '@/ui';
import type { Graph } from '@/core/graph';
import type { StepList } from '@/core/counter';
import { roundName } from '@/core/along';
import { CtrIcon } from '../icons';

/** The node that comes next when `made` stitches of round `r` are done: the chains and slip stitches right after a stitch are still to do. */
export function nodeAfter(graph: Graph, list: StepList, r: number, made: number): number {
  const R = graph.rounds[r], c = list.countPrefix;
  if (!R || R.first < 0) return 0;
  if (made <= 0) return R.first;
  for (let i = R.first; i <= R.last; i++) if (c[i + 1] - c[R.first] >= made) return i + 1;
  return R.last + 1;
}

export function LostDialog({ open, onClose, graph, list, round, made, canTap, onTap, onGo, onCount }: {
  open: boolean; onClose: () => void; graph: Graph; list: StepList; round: number; made: number;
  /** the chart can be shown, so a stitch can be tapped */
  canTap: boolean; onTap: () => void; onGo: (node: number) => void;
  /** "my count is different" */
  onCount: () => void;
}) {
  const [r, setR] = useState(round), [n, setN] = useState(made);
  useEffect(() => { if (open) { setR(round); setN(made); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const rounds = useMemo(() => graph.rounds.map((R, i) => ({ i, R })).filter((x) => x.R.first >= 0), [graph]);
  const total = graph.rounds[r]?.stitchCount ?? 0;
  return (
    <Dialog open={open} onClose={onClose} title="Lost?" sheet className="al-lost">
      {canTap && (
        <div className="al-lost__tap">
          <p><b>I have lost my place.</b> Find the stitch you made last on your piece, then tap the same one in the chart.</p>
          <Button variant="primary" onClick={onTap}><Icon name="chart" size={18} /> Tap it in the chart</Button>
        </div>
      )}
      <div className="al-lost__say">
        <p>{canTap ? 'Or say where you are:' : 'Say where you are:'}</p>
        <Select label="I am in" value={String(r)} onChange={(e) => { setR(Number(e.target.value)); setN(0); }}>
          {rounds.map(({ i }) => <option key={i} value={i}>{roundName(graph, i)}</option>)}
        </Select>
        {total > 0 && (
          <>
            <p className="al-lost__q">Stitches of it I have made (of {total}):</p>
            <div className="al-stepper" role="group" aria-label="Stitches made">
              <button type="button" onClick={() => setN((x) => Math.max(0, x - 1))} aria-label="One less"><CtrIcon name="minus" size={26} /></button>
              <input inputMode="numeric" aria-label="Stitches made" value={n} onChange={(e) => { const v = Number(e.target.value.replace(/\D/g, '')); setN(Math.min(total, Number.isFinite(v) ? v : 0)); }} />
              <button type="button" onClick={() => setN((x) => Math.min(total, x + 1))} aria-label="One more"><CtrIcon name="plus" size={26} /></button>
            </div>
          </>
        )}
        <Button variant={canTap ? 'default' : 'primary'} onClick={() => onGo(nodeAfter(graph, list, r, n))}>Go on from there</Button>
      </div>
      <div className="al-lost__count">
        <p><b>My count is different.</b> See where a stitch is easily lost or gained in this round.</p>
        <Button onClick={onCount}>Help me find it</Button>
      </div>
    </Dialog>
  );
}
