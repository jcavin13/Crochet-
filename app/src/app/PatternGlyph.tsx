import { useMemo } from 'react';
import { declaredCounts, textSummary } from '@/store/text';
import type { Pattern } from './coreApi';

/**
 * Decorative rosette thumbnail: one ring of dots per round, dot count = stitch count (from the
 * compiled graph if given, else the declared `(N)` annotations). Not a chart — just a recognisable mark.
 * A multi-piece pattern (spec/project.md) shows its first piece up to three times, small, so a
 * trivet of three circles or a throw of squares is not an empty ring (issue A4).
 */
export function PatternGlyph({ text, pattern, size = 96, className }: { text: string; pattern?: Pattern; size?: number; className?: string }) {
  const { counts, copies } = useMemo(() => {
    const graph = pattern?.graph;
    const pieces = graph?.pieces?.length ? undefined : textSummary(text).pieces;
    let raw: (number | null)[];
    let copies = 1;
    if (graph?.pieces?.length) {
      const first = graph.pieces[0];
      raw = graph.rounds.slice(first.firstRound, first.lastRound + 1).map((r) => r.stitchCount);
      copies = graph.pieces.length;
    } else if (pieces?.length) {
      raw = declaredCounts(pieces[0].text);
      copies = pieces.reduce((a, p) => a + p.count, 0);
    } else {
      const fromGraph = graph?.rounds.map((r) => r.stitchCount);
      raw = fromGraph?.length ? fromGraph : declaredCounts(text);
    }
    let last = 6;
    return { counts: raw.map((n) => (last = n ?? last)), copies: Math.min(3, Math.max(1, copies)) };
  }, [text, pattern]);

  // where the copies sit (centre and scale), in the 100 × 100 box
  const spots = copies === 1 ? [{ x: 50, y: 50, k: 1 }]
    : copies === 2 ? [{ x: 29, y: 50, k: 0.5 }, { x: 71, y: 50, k: 0.5 }]
      : [{ x: 50, y: 28, k: 0.46 }, { x: 29, y: 65, k: 0.46 }, { x: 71, y: 65, k: 0.46 }];
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {spots.map((s, i) => (
        <g key={i} transform={`translate(${s.x - 50 * s.k} ${s.y - 50 * s.k}) scale(${s.k})`}>
          <Rosette counts={counts} />
        </g>
      ))}
    </svg>
  );
}

function Rosette({ counts }: { counts: number[] }) {
  const c = 50;
  const rounds = counts.length || 1;
  const rMax = 44;
  const step = rMax / (rounds + 0.6);
  const growth = counts.length > 1 ? counts[counts.length - 1] / (counts[0] || 1) / counts.length : 1;
  return (
    <>
      <circle cx={c} cy={c} r={step * 0.55} fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.2" />
      {counts.map((n, i) => {
        const r = step * (i + 1.2);
        const k = Math.min(n, 96);
        const dot = Math.max(0.7, Math.min(2.6, (Math.PI * r) / k * 0.55));
        // waviness hints at ruffling when stitch counts outgrow the circumference
        const wav = growth > 2.2 ? 0.08 * (i / rounds) : 0;
        return (
          <g key={i} opacity={0.45 + 0.55 * ((i + 1) / rounds)}>
            {Array.from({ length: k }, (_, j) => {
              const a = (j / k) * Math.PI * 2 - Math.PI / 2;
              const rr = r * (1 + wav * Math.sin(a * 8));
              return <circle key={j} cx={c + rr * Math.cos(a)} cy={c + rr * Math.sin(a)} r={dot} fill="currentColor" />;
            })}
          </g>
        );
      })}
    </>
  );
}
