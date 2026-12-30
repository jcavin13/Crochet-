/** Small icons for the painting tools and the part and stamp buttons (24 × 24, drawn for this app like `ui/icons.tsx`). */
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
  paint: 'M20 4L10.5 13.5M20 4l-7 11.5-2.5-2M10.5 13.5c-2.6-.6-4.3.8-4.6 3-.2 1.5-.9 2.5-2.4 3 3.5 1.2 8 .5 8.5-3.5z',
  erase: 'M8.5 19.5L3.8 14.8a1.4 1.4 0 0 1 0-2l8.5-8.5a1.4 1.4 0 0 1 2 0l5.4 5.4a1.4 1.4 0 0 1 0 2L12 19.5zM8 8.5l7.4 7.4M8.5 19.5H20',
  fill: 'M10.5 3.5l8 8-6.5 6.5a1.5 1.5 0 0 1-2.1 0L4 12.1a1.5 1.5 0 0 1 0-2.1L10.5 3.5M3.6 11.5h14.9M20.5 15.5c1 1.5 1.5 2.3 1.5 3.1a1.5 1.5 0 0 1-3 0c0-.8.5-1.6 1.5-3.1z',
  select: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M11 4h2M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 11v2M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M13 20h-2M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 13v-2',
  stamp: 'M9 14c.9-2.3-1-3.8-1-6a4 4 0 0 1 8 0c0 2.2-1.9 3.7-1 6h2.5A1.5 1.5 0 0 1 19 15.5V18H5v-2.5A1.5 1.5 0 0 1 6.5 14zM5 21h14',
  pan: 'M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5',
  symmetry: 'M12 3v2.5M12 8.5v2M12 13.5v2M12 18.5V21M9 7L3 17h6zM15 7l6 10h-6z',
} as const;

export type PartIconName = keyof typeof PATHS;

export function PartIcon({ name }: { name: PartIconName }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
