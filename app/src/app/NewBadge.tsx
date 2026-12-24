// The "New" mark after a navigation or menu label (switched by the flags in newFeatures.ts). A small dot in lists, where five
// words "New" among ten said little; the word itself on the page it is about.
import { Badge } from '@/ui';

/** The small "New" badge put after a title or a label. */
export function NewBadge() {
  return (
    <Badge tone="accent" className="new-badge">
      New
    </Badge>
  );
}

/** The same as a dot, for lists. The word is still there for a screen reader, and on hover. */
export function NewDot() {
  return <span className="new-dot" title="New"><span className="visually-hidden">New</span></span>;
}

/** A label followed by the "New" mark when `isNew` is set; `dot`: the quiet form, for lists. */
export function LabelWithNew({ label, isNew, dot }: { label: string; isNew?: boolean; dot?: boolean }) {
  return (
    <>
      {label}
      {isNew && (
        <>
          {dot ? '\u00a0' : ' '}
          {dot ? <NewDot /> : <NewBadge />}
        </>
      )}
    </>
  );
}
