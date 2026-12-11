import type { CSSProperties } from 'react';
import { splitHeader } from './PatternAbout';
import { headerDetails } from './patternDetails';

/**
 * A pattern's text on a designer page (wording sweep, 2026-12-11): the header lines ("params:",
 * "source:", "license:", "notation: 2") behind a "Pattern details" disclosure in plain words, with
 * the lines as written inside it, and the rounds below. Copy and Save still take the whole text.
 */
export function WrittenText({ text, className, ariaLabel, style, headerOnly }: {
  text: string; className: string; ariaLabel: string; style?: CSSProperties;
  /** `text` is a header block alone (the blanket's first section): all of it goes in the disclosure */
  headerOnly?: boolean;
}) {
  const { header, body } = headerOnly ? { header: text.replace(/\n+$/, ''), body: '' } : splitHeader(text);
  if (!header) return <pre className={className} style={style} tabIndex={0} aria-label={ariaLabel}>{text}</pre>;
  const rows = headerDetails(header);
  return (
    <>
      <details className="written-details">
        <summary>Pattern details</summary>
        {rows.length > 0 && (
          <dl className="kv written-details__list">
            {rows.map((r, i) => <div key={i} className="written-details__row"><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
          </dl>
        )}
        <pre className={className} tabIndex={0} aria-label={`${ariaLabel}: the lines above the rounds, as written`}>{header}</pre>
      </details>
      {body && <pre className={className} style={style} tabIndex={0} aria-label={ariaLabel}>{body}</pre>}
    </>
  );
}
