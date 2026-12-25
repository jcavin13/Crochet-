// Small stroke icon set (24×24 grid, currentColor). Hand-drawn for this app; no icon dependency.
import type { SVGProps } from 'react';

export type IconName =
  | 'home' | 'library' | 'edit' | 'chart' | 'cube' | 'sparkle' | 'counter' | 'ami' | 'info'
  | 'sun' | 'moon' | 'auto' | 'plus' | 'search' | 'upload' | 'download' | 'trash' | 'copy'
  | 'more' | 'close' | 'check' | 'alert' | 'error' | 'chevron-right' | 'chevron-left' | 'grid' | 'hook'
  | 'pattern' | 'gear' | 'vintage' | 'help' | 'doily' | 'blanket' | 'edging' | 'pixel' | 'chevron-down'
  | 'hat' | 'ball' | 'paw' | 'village' | 'undo' | 'redo' | 'zoom-in' | 'zoom-out' | 'move' | 'turn-left' | 'turn-right' | 'paste' | 'shawl' | 'knot' | 'snowflake' | 'mandala' | 'flake' | 'breed' | 'pen'
  | 'play' | 'pause' | 'film';

const paths: Record<IconName, string> = {
  home: 'M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z',
  pen: 'M4 20c5 .5 3-4 7-4s2.5 4.5 7 3.500M9 13l9.500-9.500 2.500 2.500L11.500 15.500 8.500 16z',
  library: 'M5 4h3v16H5zM10 4h3v16h-3zM15.2 4.6l2.9-.8 3.9 15.4-2.9.8z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  chart: 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  counter: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h6M12 9v7M9 16h6',
  ami: 'M12 21c-4.4 0-7-3-7-7 0-4.6 3.2-9 7-9s7 4.4 7 9c0 4-2.6 7-7 7zM8 5.5L6.5 3M16 5.5L17.5 3M9.5 11h.01M14.5 11h.01',
  info: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 11v5M12 8h.01',
  sun: 'M12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  auto: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 3v18',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM16 16l4.5 4.5',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  error: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM9 9l6 6M15 9l-6 6',
  'chevron-right': 'M9 5l7 7-7 7',
  'chevron-left': 'M15 5l-7 7 7 7',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  hook: 'M16 3v11a4 4 0 0 1-8 0v-1.5M8 12.5L10.5 15',
  // a page of written pattern with a small rosette
  paste: 'M9 3.5h6v4H9zM15 5.5h3a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1h3M8.5 12h7M8.5 16h5',
  pattern: 'M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM15 3v4h4M8.5 11h7M8.5 14.5h7M8.5 18h4',
  gear: 'M12 15a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.4 7.4 0 0 1-2.1 1.2L14.7 21h-4l-.3-2.4a7.4 7.4 0 0 1-2.1-1.2l-1.9.7-2-3.4 1.6-1.2a7.6 7.6 0 0 1 0-2.6L4.4 9.7l2-3.4 1.9.7a7.4 7.4 0 0 1 2.1-1.2L10.7 3h4l.3 2.4a7.4 7.4 0 0 1 2.1 1.2l1.9-.7 2 3.4-1.6 1.2a7.6 7.6 0 0 1 0 2.6z',
  // an open book
  vintage: 'M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13',
  help: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17h.01',
  // a six-loop rosette
  doily: 'M12 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM12 10c-2-2.5-2-5 0-7 2 2 2 4.5 0 7zM12 14c2 2.5 2 5 0 7-2-2-2-4.5 0-7zM10.3 11c-3.1-.5-5.2-1.7-5.9-4.5 2.8-.7 4.9.6 5.9 4.5zM13.7 13c3.1.5 5.2 1.7 5.9 4.5-2.8.7-4.9-.6-5.9-4.5zM13.7 11c1-3.9 3.1-5.2 5.9-4.5-.7 2.8-2.8 4-5.9 4.5zM10.3 13c-1 3.9-3.1 5.2-5.9 4.5.7-2.8 2.8-4 5.9-4.5z',
  // a striped blanket with a fringe
  blanket: 'M4 5h16v12H4zM4 9h16M4 13h16M6 17v3M10 17v3M14 17v3M18 17v3',
  // a straight edge with scallops below
  edging: 'M3 7h18M3 7v3a3 3 0 0 0 6 0V7M9 10a3 3 0 0 0 6 0M15 10a3 3 0 0 0 6 0V7M6 16.5h.01M12 16.5h.01M18 16.5h.01',
  // a 3x3 pixel grid with staggered squares
  pixel: 'M4 4h4v4H4zM10 10h4v4h-4zM16 4h4v4h-4zM4 16h4v4H4zM16 16h4v4h-4z',
  // a cap with a folded rib
  hat: 'M5 14.5C5 8.5 8 5 12 5s7 3.5 7 9.5M12 5V3M3.5 14.5h17V20h-17zM8 14.5V20M12 14.5V20M16 14.5V20',
  // a paw print
  village: 'M3 20.5h18M5 20.5v-7.5l4-4 4 4v7.5M4 14l5-5 5 5M8 20.5V16h2v4.5M17.5 20.5v-2.5M14.8 18l2.7-3.4 2.7 3.4zM15.5 14.9l2-2.9 2 2.9',
  paw: 'M12 11.5c-2.6 0-5 2.3-5 4.7 0 1.8 1.2 2.8 2.7 2.8.9 0 1.4-.5 2.3-.5s1.4.5 2.3.5c1.5 0 2.7-1 2.7-2.8 0-2.4-2.4-4.7-5-4.7zM5.2 13.2a1.6 2 0 1 0 0-4 1.6 2 0 0 0 0 4zM9.2 9a1.6 2.1 0 1 0 0-4.2 1.6 2.1 0 0 0 0 4.2zM14.8 9a1.6 2.1 0 1 0 0-4.2 1.6 2.1 0 0 0 0 4.2zM18.8 13.2a1.6 2 0 1 0 0-4 1.6 2 0 0 0 0 4z',
  // a lace ball on its loop, a net round it
  ball: 'M12 21a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zM12 6V4.5M12 4.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM5.2 10.5c4 2.6 9.6 2.6 13.6 0M5.2 16.5c4-2.6 9.6-2.6 13.6 0M12 6c-3.4 4-3.4 11 0 15M12 6c3.4 4 3.4 11 0 15',
  // two, and one that comes of them
  breed: 'M6 2.8a2.7 2.7 0 1 0 .01 0zM18 2.8a2.7 2.7 0 1 0 .01 0zM6 8.2v2.6h12V8.2M12 10.8v3.6M12 14.4a3.4 3.4 0 1 0 .01 0z',
  // a triangular shawl with points along its lower edges
  shawl: 'M3 5h18l-2 3.4.4 1.6-2.2.9-.2 2-2.3.7-.3 2-2.2.6L12 19l-1.7-2.8-2.2-.6-.3-2-2.3-.7-.2-2-2.2-.9.4-1.6zM12 5v13.5M8 5v5.5M16 5v5.5',
  // six arms, each with a pair of branches
  mandala: 'M12 14.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM12 17.6a5.6 5.6 0 1 0 0-11.2 5.6 5.6 0 0 0 0 11.2zM12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v3.4M12 17.6V21M3 12h3.4M17.6 12H21',
  flake: 'M12 8.6l2.9 1.7v3.4L12 15.4l-2.9-1.7v-3.4zM12 3v5.6M12 15.4V21M4.2 7.5l4.9 2.8M14.9 13.7l4.9 2.8M19.8 7.5l-4.9 2.8M9.1 13.7l-4.9 2.8M10.3 4.6h3.4M10.3 19.4h3.4',
  snowflake: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.8 4.4L12 6.6l2.2-2.2M9.8 19.6l2.2-2.2 2.2 2.2M4.4 11l3-.8-.8-3M19.6 13l-3 .8.8 3M6.6 16.8l.8-3-3-.8M17.4 7.2l-.8 3 3 .8',
  // a trefoil knot, open where it passes below
  knot: 'M13.6 10.2C12.9 6 10.7 3 8.4 4.2 5.6 5.8 7.6 11 12 13.6c3 1.8 6.6 2.4 8 .5M17.6 11.2c2.6 2 3.7 4.8 2 6.4-2.3 2.1-7.4-.6-9.4-5.2-.4-1-.7-2-.8-3M10.6 16.6C7.4 19.4 3.8 20 2.9 17.7c-1.1-3 3.3-6.400 8.300-6.300 1.200 0 2.300.2 3.300.5',
  'chevron-down': 'M5 9l7 7 7-7',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  'zoom-in': 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM16 16l4.5 4.5M11 8v6M8 11h6',
  'zoom-out': 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM16 16l4.5 4.5M8 11h6',
  // a turntable, its front going to one side
  'turn-left': 'M6.5 7.5C8 6.9 9.9 6.5 12 6.5c4.7 0 8.5 2 8.5 4.5s-3.8 4.5-8.5 4.5H8.5M11.5 12.5l-3 3 3 3',
  'turn-right': 'M17.5 7.5C16 6.9 14.1 6.5 12 6.5c-4.7 0-8.5 2-8.5 4.5s3.8 4.5 8.5 4.5h3.5M12.5 12.5l3 3-3 3',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8.5 5v14M15.5 5v14',
  film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4',
  move: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20',
};

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  const sw = name === 'more' ? 3.2 : 1.7;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  );
}
