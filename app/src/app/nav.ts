// Navigation model: five main destinations (the phone's bottom tabs, the desktop rail) and the
// pages inside each. Every route of the app belongs to exactly one page here, so the shell can show
// the right tab as active and the right title, including pages told apart by their query string
// (#/designer?kind=snowflake is the snowflake designer, inside Design).
import type { IconName } from '@/ui';
import { ANIMALS_IS_NEW, BALLS_IS_NEW, HATS_IS_NEW, ORNAMENTS_ARE_NEW, PASTE_IS_NEW, PIXEL_IS_NEW, SHAWLS_ARE_NEW } from './newFeatures';

export type TabKey = 'home' | 'design' | 'pattern' | 'counter' | 'settings';

export type MainTab = {
  key: TabKey;
  label: string;
  icon: IconName;
  /** where the tab goes (the Pattern tab goes back to the last pattern page instead, see Layout) */
  path: string;
};

export const TABS: MainTab[] = [
  { key: 'home', label: 'Home', icon: 'home', path: '/' },
  { key: 'design', label: 'Design', icon: 'sparkle', path: '/design' },
  { key: 'pattern', label: 'Pattern', icon: 'pattern', path: '/editor' },
  { key: 'counter', label: 'Counter', icon: 'counter', path: '/counter' },
  { key: 'settings', label: 'Settings', icon: 'gear', path: '/settings' },
];

export type NavItem = {
  /** stable key (not a route segment) */
  key: string;
  /** main tab this page belongs to */
  tab: TabKey;
  /** link target */
  path: string;
  label: string;
  /** short label for the phone top bar */
  short?: string;
  icon: IconName;
  blurb: string;
  /** takes an optional :id (pattern) param */
  takesPattern?: boolean;
  /** shown as an entry under its tab in the desktop rail */
  sub?: boolean;
  /** just added: navigation shows a small "New" badge after the label (see newFeatures.tsx) */
  isNew?: boolean;
  /** true when this page is showing for the given location */
  match: (pathname: string, search: URLSearchParams) => boolean;
};

const seg = (pathname: string) => pathname.split('/')[1] ?? '';
const is = (...names: string[]) => (pathname: string) => names.includes(seg(pathname));

/** The round-lace designer's three kinds, told apart by ?kind= (the stored choice when absent). */
export const LACE_KINDS = [
  { kind: 'doily', label: 'Doily', blurb: 'Lace rounds from the centre out, every round sized to lie flat.' },
  { kind: 'snowflake', label: 'Snowflake', blurb: 'Pointed thread snowflakes, with a template to pin them out on.' },
  { kind: 'mandala', label: 'Mandala', blurb: 'Textured rounds in a colour per round, in cotton DK or worsted.' },
] as const;
export type LaceKind = (typeof LACE_KINDS)[number]['kind'];

export const NAV: NavItem[] = [
  // Home
  { key: 'home', tab: 'home', path: '/', label: 'Home', icon: 'home', blurb: 'Your patterns, examples and the vintage collection', match: (p) => seg(p) === '' },
  { key: 'library', tab: 'home', path: '/library', label: 'Library', icon: 'library', sub: true, blurb: 'All your patterns and every built-in pattern, with search', match: is('library') },
  { key: 'paste', tab: 'home', path: '/paste', label: 'Paste in', short: 'Paste in', icon: 'paste', sub: true, isNew: PASTE_IS_NEW, blurb: 'Read a pattern the way it was written, from a web page, a PDF or your notes, then count, chart and see it in 3D', match: is('paste') },
  { key: 'vintage', tab: 'home', path: '/vintage', label: 'Vintage patterns', short: 'Vintage', icon: 'vintage', sub: true, blurb: 'Doilies, rosettes and stars from old pattern books, with their original text', match: is('vintage') },
  { key: 'techniques', tab: 'home', path: '/techniques', label: 'Techniques', icon: 'hook', sub: true, blurb: 'The techniques found in the vintage patterns, and where each comes from', match: is('techniques') },
  { key: 'help', tab: 'home', path: '/help/notation', label: 'How to write a pattern', short: 'Notation guide', icon: 'help', blurb: 'The way patterns are written in this app, with examples', match: is('help') },
  // a shared pattern (a link that carries the text), under Home until it is saved
  { key: 'shared', tab: 'home', path: '/shared', label: 'Shared pattern', short: 'Shared', icon: 'download', blurb: 'A pattern someone shared as a link', match: is('shared') },
  // Design
  { key: 'design', tab: 'design', path: '/design', label: 'Design', icon: 'sparkle', blurb: 'Make a new pattern from a few choices', match: is('design') },
  { key: 'lace', tab: 'design', path: '/designer', label: 'Round lace', icon: 'doily', sub: true, blurb: 'Doilies, snowflakes and mandalas, worked in the round from the centre', match: is('designer') },
  // (the lace balls and the other shapes are one page with a choice of shape; the balls keep the address they had)
  { key: 'balls', tab: 'design', path: '/ornaments', label: 'Lace ornaments', icon: 'ball', sub: true, isNew: BALLS_IS_NEW || ORNAMENTS_ARE_NEW, blurb: 'Balls, trees, bells, eggs, icicles, angels and lantern covers in fine cotton, stiffened on a form of the size you have', match: is('balls', 'ornaments') },
  { key: 'shawls', tab: 'design', path: '/shawls', label: 'Lace shawls', icon: 'shawl', sub: true, isNew: SHAWLS_ARE_NEW, blurb: 'Triangles, half circles and crescents to wrap in: lace worked down from the neck, shown pinned out, with a pinning plan', match: is('shawls') },
  { key: 'motifs', tab: 'design', path: '/motifs', label: 'Motifs', icon: 'grid', sub: true, blurb: 'Granny squares, hexagons and other motifs, then laid out into a blanket, scarf or bunting', match: is('motifs') },
  { key: 'blanket', tab: 'design', path: '/blanket', label: 'Blankets', icon: 'blanket', sub: true, blurb: 'Blankets sized from your gauge: in rows with a border, in the round, or from motifs', match: is('blanket') },
  { key: 'edging', tab: 'design', path: '/edging', label: 'Edgings', icon: 'edging', sub: true, blurb: 'Lace edgings and insertions worked lengthwise, with repeats that fit your length', match: is('edging') },
  { key: 'amigurumi', tab: 'design', path: '/amigurumi', label: 'Amigurumi', icon: 'ami', sub: true, blurb: 'Draw a rounded shape — ball, egg, cone, body — and get its counts round by round', match: is('amigurumi') },
  { key: 'animals', tab: 'design', path: '/animals', label: 'Stuffed animals', short: 'Animals', icon: 'paw', sub: true, isNew: ANIMALS_IS_NEW, blurb: 'Pick an animal, change its ears, tail, size and colours, and get a pattern for every part and where to sew it on', match: is('animals') },
  { key: 'hats', tab: 'design', path: '/hats', label: 'Hats', icon: 'hat', sub: true, isNew: HATS_IS_NEW, blurb: 'Hats worked from the crown down for any head: beanies, caps with a rib, bucket and sun hats', match: is('hats') },
  { key: 'pixel', tab: 'design', path: '/pixel', label: 'Pixel grid', icon: 'pixel', sub: true, isNew: PIXEL_IS_NEW, blurb: 'Tapestry, corner-to-corner, filet lace and relief stitch pictures on rectangular or round grids', match: is('pixel') },
  // Pattern workspace: one place, three views of the current pattern
  { key: 'editor', tab: 'pattern', path: '/editor', label: 'Editor', icon: 'edit', takesPattern: true, sub: true, blurb: 'The written pattern, checked round by round as you type', match: is('editor', 'pattern') },
  { key: 'chart', tab: 'pattern', path: '/chart', label: 'Chart', icon: 'chart', takesPattern: true, sub: true, blurb: 'The pattern drawn as a round symbol chart', match: is('chart') },
  { key: 'sim', tab: 'pattern', path: '/sim', label: '3D', icon: 'cube', takesPattern: true, sub: true, blurb: 'A 3D preview of how the piece tends to settle: flat, cupped or ruffled', match: is('sim') },
  // Counter
  { key: 'counter', tab: 'counter', path: '/counter', label: 'Counter', icon: 'counter', takesPattern: true, blurb: 'A big-button counter that follows the pattern', match: is('counter') },
  // Settings
  { key: 'settings', tab: 'settings', path: '/settings', label: 'Settings', icon: 'gear', blurb: 'Appearance, stitch terms, your yarns and gauge, and about this app', match: is('settings', 'about') },
];

export const navByKey = Object.fromEntries(NAV.map((n) => [n.key, n])) as Record<string, NavItem>;

/** The three views of the Pattern workspace, in tab order. */
export const PATTERN_VIEWS = ['editor', 'chart', 'sim'].map((k) => navByKey[k]);

/** The page showing for a location, or undefined for an unknown route. */
export function activePage(pathname: string, search: string | URLSearchParams = ''): NavItem | undefined {
  const q = typeof search === 'string' ? new URLSearchParams(search) : search;
  return NAV.find((n) => n.match(pathname, q));
}

/** The main tab to show as active for a location (undefined: none, e.g. an unknown route). */
export function activeTab(pathname: string, search: string | URLSearchParams = ''): TabKey | undefined {
  return activePage(pathname, search)?.tab;
}

/** The round-lace kind named in the query string, if any. */
export function laceKind(search: string | URLSearchParams): LaceKind | undefined {
  const q = typeof search === 'string' ? new URLSearchParams(search) : search;
  const k = q.get('kind');
  return LACE_KINDS.some((x) => x.kind === k) ? (k as LaceKind) : undefined;
}

/** Title for the phone top bar: the page, refined by the query string where it names a mode. */
export function pageTitle(pathname: string, search: string | URLSearchParams = ''): string {
  const page = activePage(pathname, search);
  if (!page) return '';
  if (page.key === 'lace') {
    const k = laceKind(search);
    return k ? `${LACE_KINDS.find((x) => x.kind === k)!.label} designer` : 'Round lace';
  }
  if (page.key === 'home') return '';
  return page.short ?? page.label;
}
