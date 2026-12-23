/** Small icons for the part and stamp buttons (24 × 24, drawn for this app like `ui/icons.tsx`). */
const PATHS = {
  copy: 'M9 9h10v11H9zM5 15V4h10',
  cut: 'M7 20a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM17 20a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM8.4 15.4L16 4M15.6 15.4L8 4',
  paste: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM12 11v6M9.5 14.5L12 17l2.5-2.5',
  duplicate: 'M3 7h8v10H3zM13 7h8v10h-8M17 10v4M15 12h4',
  'flip-x': 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z',
  'flip-y': 'M3 12h18M7 9L17 3v6zM7 15l10 6v-6z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  close: 'M6 6l12 12M18 6L6 18',
  all: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h8v8H8z',
} as const;

export type PartIconName = keyof typeof PATHS;

export function PartIcon({ name }: { name: PartIconName }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
