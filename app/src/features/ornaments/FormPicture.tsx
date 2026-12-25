/** The quick drawing of lace on its form (drawing.ts), in its thread. */
import { useId, useMemo } from 'react';
import type { FormPlan } from '@/core/form';
import { drawForm } from './drawing';

export function FormPicture({ plan, paint, label, className }: { plan: FormPlan; paint: string; label?: string; className?: string }) {
  // (the colours do not change the lines)
  const id = useId().replace(/[^\w-]/g, ''), D = useMemo(() => drawForm(plan), [plan.pieces]), ink = (m: 'A' | 'B') => (m === 'B' ? plan.design.second?.hex : undefined) ?? plan.design.color.hex; // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg className={className} viewBox="-54 -54 108 108" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id={`${id}s`}><stop offset="0" stopColor="#000" stopOpacity="0.22" /><stop offset="0.35" stopColor="#fff" stopOpacity="0.14" /><stop offset="0.65" stopColor="#000" stopOpacity="0.04" /><stop offset="1" stopColor="#000" stopOpacity="0.42" /></linearGradient></defs>
      {D.form.map((d, k) => <g key={k}><path d={d} fill={paint} /><path d={d} fill={`url(#${id}s)`} /></g>)}
      {D.mouth && <path d={D.mouth} fill="#000" fillOpacity="0.35" />}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={D.threads.map(({ lines: l }) => l.near + l.thick).join('')} stroke="#14100c" strokeOpacity="0.35" strokeWidth={D.w * 1.25} transform="translate(0.35 0.5)" />
        {D.threads.map(({ mark, lines: l }) => (
          <g key={mark} stroke={ink(mark)}>
            <path d={l.rim} strokeOpacity="0.72" strokeWidth={D.w} /><path d={l.thickRim} strokeOpacity="0.72" strokeWidth={2.4 * D.w} />
            <path d={l.near} strokeWidth={D.w} /><path d={l.thick} strokeWidth={2.4 * D.w} />
          </g>))}
      </g>
    </svg>
  );
}
