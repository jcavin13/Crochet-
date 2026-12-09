import { useNavigate } from 'react-router-dom';
import { Select } from '@/ui';
import { useAllPatterns, useFeatureBase, patternHref } from './hooks';
import { isVintage, vintageSpan } from './builtins';

/**
 * Dropdown of all patterns (mine + built-ins). Choosing one navigates the current feature route
 * (`/<feature>/<id>`), or calls `onSelect` if given.
 */
export function PatternPicker({ value, onSelect, label = 'Pattern', feature }: { value?: string; onSelect?: (id: string) => void; label?: string; feature?: string }) {
  const { mine, builtins } = useAllPatterns();
  const navigate = useNavigate();
  const base = useFeatureBase();
  // examples: the teaching pieces and the original patterns written for the app; then the vintage ones
  const examples = builtins.filter((b) => !isVintage(b));
  const old = builtins.filter((b) => isVintage(b));
  const choose = (id: string) => (onSelect ? onSelect(id) : navigate(patternHref(feature ?? base, id)));
  return (
    <div className="pattern-picker">
      <span className="pattern-picker__label">{label}</span>
      <Select aria-label={label} value={value ?? ''} onChange={(e) => choose(e.target.value)}>
        {!value && <option value="" disabled>Choose a pattern…</option>}
        {mine.length > 0 && (
          <optgroup label="My patterns">
            {mine.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </optgroup>
        )}
        <optgroup label="Example patterns">
          {examples.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
        </optgroup>
        {old.length > 0 && (
          <optgroup label={`Vintage patterns (${vintageSpan})`}>
            {old.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </optgroup>
        )}
      </Select>
    </div>
  );
}
