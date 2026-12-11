import { Icon } from '@/ui';
import { headerDetails } from './headerFold';

/**
 * The header lines of a pattern as a tidy, collapsible block above the text (app pass E5). The
 * lines themselves stay in the stored text; "Edit these lines" shows them in the editor again.
 */
export function PatternDetails({ header, onEdit }: { header: string; onEdit: () => void }) {
  const rows = headerDetails(header);
  const lines = header.split('\n').filter((l) => l.trim()).length;
  return (
    <details className="ed-details" data-details>
      <summary>
        <Icon name="info" size={16} />
        <span className="ed-details__title">Pattern details</span>
        <span className="ed-details__count muted small">{lines} line{lines === 1 ? '' : 's'} above the rounds</span>
      </summary>
      {rows.length > 0 && (
        <dl className="ed-details__list">
          {rows.map((r, i) => (
            <div key={i} className="ed-details__row">
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" className="ed-details__edit" onClick={onEdit}>
        <Icon name="edit" size={16} />Edit these lines
      </button>
    </details>
  );
}

/** Shown while the header lines are in the editor: fold them away again. */
export function DetailsUnfolded({ onFold }: { onFold: () => void }) {
  return (
    <div className="ed-details ed-details--open">
      <span className="muted small">The pattern details are shown as text below.</span>
      <button type="button" className="ed-details__edit" onClick={onFold}>Tidy them away</button>
    </div>
  );
}
