/** The quick drawing of a ball (drawing.ts) in its thread, on its balloon. */
import { useId, useMemo } from 'react';
import type { BallPlan } from '@/core/ball';
import { drawBall } from './drawing';

export function BallPicture({ plan, balloon, label, className }: { plan: BallPlan; balloon: string; label?: string; className?: string }) {
  // (the colours do not change the lines)
  const id = useId().replace(/[^\w-]/g, ''), D = useMemo(() => drawBall(plan), [plan.rounds, plan.finishedCm]), thread = plan.design.color.hex; // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg className={className} viewBox="-54 -54 108 108" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id={`${id}b`} cx="36%" cy="30%" r="78%"><stop offset="0" stopColor="#fff" stopOpacity="0.42" /><stop offset="0.28" stopColor="#fff" stopOpacity="0.08" /><stop offset="0.7" stopColor="#000" stopOpacity="0.08" /><stop offset="1" stopColor="#000" stopOpacity="0.46" /></radialGradient>
      </defs>
      <circle r={D.r - 0.8} fill={balloon} /><circle r={D.r - 0.8} fill={`url(#${id}b)`} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={D.rim + D.near + D.thick + D.thickRim} stroke="#14100c" strokeOpacity="0.4" strokeWidth={D.w * 1.25} transform="translate(0.35 0.5)" />
        <path d={D.rim} stroke={thread} strokeOpacity="0.72" strokeWidth={D.w} /><path d={D.thickRim} stroke={thread} strokeOpacity="0.72" strokeWidth={2.6 * D.w} />
        <path d={D.near} stroke={thread} strokeWidth={D.w} /><path d={D.thick} stroke={thread} strokeWidth={2.6 * D.w} />
      </g>
    </svg>
  );
}
