import { useMemo } from 'react';
import { declaredCounts, textSummary } from '@/store/text';
import type { Pattern } from './coreApi';

/** One piece to draw: its stitch counts, and whether it is worked in rows (with a border in rounds). */
export type GlyphPiece = { counts: number[]; rows: boolean; border: boolean };

const fill = (raw: (number | null)[]) => { let last = 6; return raw.map((n) => (last = n ?? last)); };
const kindOf = (rows: number, rounds: number) => ({ rows: rows > 0 && rows >= rounds, border: rows > 0 && rounds > 0 && rows >= rounds });

/**
 * What the thumbnail draws, at most three pieces (pure, for tests). A piece worked in rows is drawn
 * as rows, a piece in rounds as a rosette; a multi-piece pattern (spec/project.md) shows up to three
 * of its pieces, each in its own way (issue A4).
 */
export function glyphPieces(text: string, pattern?: Pattern): GlyphPiece[] {
  const graph = pattern?.graph;
  if (graph?.pieces?.length) {
    return graph.pieces.slice(0, 3).map((p) => {
      return fromRounds(graph.rounds.slice(p.firstRound, p.lastRound + 1));
    });
  }
  const sum = textSummary(text);
  if (sum.pieces?.length) {
    const out: GlyphPiece[] = [];
    for (const p of sum.pieces) {
      for (let i = 0; i < p.count && out.length < 3; i++) out.push(fromText(p.text, p.rows, p.rounds));
    }
    return out.length ? out : [fromText(sum.pieces[0].text, sum.pieces[0].rows, sum.pieces[0].rounds)];
  }
  if (graph?.rounds.length) return [fromRounds(graph.rounds)];
  return [fromText(text, sum.rows, sum.rounds)];
}

/** From compiled rounds: a rows piece draws its rows only (its border rounds become a frame). */
function fromRounds(rs: { kind: string; stitchCount: number }[]): GlyphPiece {
  const k = kindOf(rs.filter((r) => r.kind === 'row').length, rs.filter((r) => r.kind === 'round').length);
  const use = k.rows ? rs.filter((r) => r.kind === 'row') : rs;
  return { counts: fill(use.map((r) => r.stitchCount)), ...k };
}

/** From declared counts: rows come first in a rows piece with a border, so its last `rounds` are cut. */
function fromText(text: string, rows: number, rounds: number): GlyphPiece {
  const k = kindOf(rows, rounds);
  const raw = declaredCounts(text);
  const use = k.border ? raw.slice(Math.max(0, raw.length - rounds - rows), raw.length - rounds) : raw;
  return { counts: fill(use.length ? use : raw), ...k };
}

/**
 * Decorative thumbnail: a rosette for a piece in rounds (one ring of dots per round, dot count =
 * stitch count), rows of dots for a piece in rows, from the compiled graph if given, else the
 * declared `(N)` annotations. Not a chart — just a recognisable mark.
 */
export function PatternGlyph({ text, pattern, size = 96, className }: { text: string; pattern?: Pattern; size?: number; className?: string }) {
  const pieces = useMemo(() => glyphPieces(text, pattern), [text, pattern]);
  const n = pieces.length;
  // where the pieces sit (centre and scale), in the 100 × 100 box
  const spots = n === 1 ? [{ x: 50, y: 50, k: 1 }]
    : n === 2 ? [{ x: 29, y: 50, k: 0.5 }, { x: 71, y: 50, k: 0.5 }]
      : [{ x: 50, y: 28, k: 0.46 }, { x: 29, y: 65, k: 0.46 }, { x: 71, y: 65, k: 0.46 }];
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {pieces.map((p, i) => (
        <g key={i} transform={`translate(${spots[i].x - 50 * spots[i].k} ${spots[i].y - 50 * spots[i].k}) scale(${spots[i].k})`} data-glyph={p.rows ? 'rows' : 'rounds'}>
          {p.rows ? <Rows counts={p.counts} border={p.border} /> : <Rosette counts={p.counts} />}
        </g>
      ))}
    </svg>
  );
}

/** Rows of dots, first row at the bottom; each row as wide as its stitch count against the widest. */
function Rows({ counts, border }: { counts: number[]; border: boolean }) {
  const max = Math.max(1, ...counts);
  const rows = Math.max(1, counts.length);
  const shown = Math.min(rows, 18); // a long throw: sample the rows evenly
  const pick = Array.from({ length: shown }, (_, i) => counts[Math.round((i * (rows - 1)) / Math.max(1, shown - 1))] ?? max);
  const box = { x0: 12, x1: 88, y0: 14, y1: 86 };
  const pitch = (box.y1 - box.y0) / shown;
  return (
    <>
      {border && <rect x={box.x0 - 6} y={box.y0 - 6} width={box.x1 - box.x0 + 12} height={box.y1 - box.y0 + 12} rx="3" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2" />}
      {pick.map((n, i) => {
        const y = box.y1 - pitch * (i + 0.5);
        const w = ((box.x1 - box.x0) * n) / max;
        const k = Math.max(1, Math.min(n, 24));
        const dot = Math.max(0.8, Math.min(2.6, Math.min(pitch * 0.38, (w / k) * 0.4)));
        const x0 = 50 - w / 2;
        return (
          <g key={i} opacity={0.45 + 0.55 * ((i + 1) / shown)}>
            {Array.from({ length: k }, (_, j) => (
              <circle key={j} cx={k === 1 ? 50 : x0 + (w * j) / (k - 1)} cy={y} r={dot} fill="currentColor" />
            ))}
          </g>
        );
      })}
    </>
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
