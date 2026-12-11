// The small "New" badge shown after a navigation or menu label (switched by the flags in newFeatures.ts).
import { Badge } from '@/ui';

/** The small "New" badge put after a navigation or menu label. */
export function NewBadge() {
  return (
    <Badge tone="accent" className="new-badge">
      New
    </Badge>
  );
}

/** A label followed by the "New" badge when `isNew` is set. */
export function LabelWithNew({ label, isNew }: { label: string; isNew?: boolean }) {
  return (
    <>
      {label}
      {isNew && (
        <>
          {' '}
          <NewBadge />
        </>
      )}
    </>
  );
}
