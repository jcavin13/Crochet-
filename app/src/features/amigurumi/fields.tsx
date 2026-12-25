// Small form fields shared by the Shape and Gauge tabs.
import { useId, type ReactNode } from 'react';
import { NumberField } from '@/ui';

export function Num({ label, value, onChange, unit, step = 1, min, hint }: { label: ReactNode; value: number; onChange: (v: number) => void; unit?: string; step?: number; min?: number; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="ui-field ami-num">
      <label className="ui-field__label" htmlFor={id}>{label}</label>
      <div className="ami-num__box">
        <NumberField id={id} type="number" live digits={4} step={step} min={min} value={value} onChange={(v) => v !== undefined && onChange(v)} />
        {unit && <span className="ami-num__unit">{unit}</span>}
      </div>
      {hint && <span className="ui-field__hint">{hint}</span>}
    </div>
  );
}
