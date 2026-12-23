/** The side drawing of a hat (drawing.ts), coloured by its yarns. */
import { useId, useMemo } from 'react';
import type { HatPlan } from '@/core/hat';
import { drawHat } from './drawing';

export function HatPicture({ plan, label, className }: { plan: HatPlan; label?: string; className?: string }) {
  const id = useId().replace(/[^\w-]/g, ''), D = useMemo(() => drawHat(plan), [plan]);
  const hex = new Map(plan.design.colors.map((c) => [c.key, c.hex])), first = plan.design.colors[0]?.hex ?? '#b9ac98';
  const paint = (k?: string) => (k && hex.get(k)) || first;
  return (
    <svg className={className} viewBox={D.box.map((n) => n.toFixed(0)).join(' ')} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id={`${id}s`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#1a1410" stopOpacity="0.34" /><stop offset="0.2" stopColor="#1a1410" stopOpacity="0.08" /><stop offset="0.42" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="0.7" stopColor="#1a1410" stopOpacity="0.05" /><stop offset="1" stopColor="#1a1410" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      {D.layers.map((L, k) => (
        <g key={k}>
          <clipPath id={`${id}-${k}`}><path d={L.part} /></clipPath>
          {L.areas.map((a, i) => <path key={i} d={a.d} fill={paint(a.color)} />)}
          <g clipPath={`url(#${id}-${k})`} fill="none" stroke="#1a1410">
            <path d={L.rounds} strokeOpacity="0.16" strokeWidth="0.9" />
            <path d={L.lines} strokeOpacity="0.3" strokeWidth="1.6" strokeLinecap="round" />
            <path d={L.hollows} strokeOpacity="0.24" strokeWidth="1.7" strokeLinecap="round" />
            <path d={L.ridges} strokeOpacity="0.34" strokeWidth="1.6" transform="translate(2 0)" />
            <path d={L.ridges} stroke="#fff" strokeOpacity="0.26" strokeWidth="2.8" />
          </g>
          {L.dots.map((o, i) => (
            <g key={i}>
              <ellipse cx={o.x + 0.6} cy={o.y + 1.2} rx={o.rx + 0.5} ry={o.ry + 0.4} fill="#1a1410" fillOpacity="0.34" />
              <ellipse cx={o.x} cy={o.y} rx={o.rx} ry={o.ry} fill={paint(o.color)} />
              <ellipse cx={o.x - o.rx * 0.2} cy={o.y - o.ry * 0.3} rx={o.rx * 0.45} ry={o.ry * 0.38} fill="#fff" fillOpacity="0.32" />
            </g>
          ))}
          <path d={L.part} fill={`url(#${id}s)`} stroke="#1a1410" strokeOpacity="0.35" strokeWidth="0.8" />
        </g>
      ))}
    </svg>
  );
}
