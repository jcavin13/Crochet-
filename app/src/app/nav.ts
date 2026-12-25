// Navigation model: five main destinations (the phone's bottom tabs, the desktop rail) and the
// pages inside each. Home starts things, Design makes them, Patterns keeps them (one's own, the vintage ones, and the open one in
// its three views), the Counter follows them. Every route of the app belongs to exactly one page here, so the shell can show
// the right tab as active and the right title, including pages told apart by their query string
// (#/designer?kind=snowflake is the snowflake designer, inside Design).
import type { IconName } from '@/ui';
import { ANIMALS_IS_NEW, MATHS_IS_NEW, ANYTHING_IS_NEW, BALLS_IS_NEW, BREED_IS_NEW, HATS_IS_NEW, NAMES_ARE_NEW, ORNAMENTS_ARE_NEW, PASTE_IS_NEW, PIXEL_IS_NEW, SHAWLS_ARE_NEW, VILLAGE_IS_NEW } from './newFeatures';

export type TabKey = 'home' | 'design' | 'pattern' | 'counter' | 'settings';

export type MainTab = {
  key: TabKey;
  label: string;
  icon: IconName;
  /** where the tab goes */
  path: string;
};

export const TABS: MainTab[] = [
  { key: 'home', label: 'Home', icon: 'home', path: '/' },
  { key: 'design', label: 'Design', icon: 'sparkle', path: '/design' },
  { key: 'pattern', label: 'Patterns', icon: 'pattern', path: '/library' },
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
/** One kind of round lace; a bare /designer counts as doilies until the page has named the kind used last. */
const lace = (kind: LaceKind) => (pathname: string, q: URLSearchParams) => seg(pathname) === 'designer' && (laceKind(q) ?? 'doily') === kind;

/** The round-lace designer's three kinds, told apart by ?kind= (the stored choice when absent). */
export const LACE_KINDS = [
  { kind: 'doily', label: 'Doily', blurb: 'Lace rounds from the centre out, every round sized to lie flat.' },
  { kind: 'snowflake', label: 'Snowflake', blurb: 'Pointed thread snowflakes, with a template to pin them out on.' },
  { kind: 'mandala', label: 'Mandala', blurb: 'Textured rounds in a colour per round, in cotton DK or worsted.' },
] as const;
export type LaceKind = (typeof LACE_KINDS)[number]['kind'];

/**
 * What the page of the amigurumi shapes (/amigurumi) is called in the menu, on its page, on the Design page and in the search. To call it
 * "Amigurumi" again, write that here; the words beside the name follow by themselves.
 */
export const SHAPES_NAME: string = 'Amigurumi';
/** What it makes, with the word "amigurumi" where the name does not say it. */
export const SHAPES_SAY = /amigurumi/i.test(SHAPES_NAME) ? 'Balls, eggs, cones and bodies' : 'Amigurumi balls, eggs, cones and bodies';

export const NAV: NavItem[] = [
  // Home
  { key: 'home', tab: 'home', path: '/', label: 'Home', icon: 'home', blurb: 'Your patterns, examples and the vintage collection', match: (p) => seg(p) === '' },
  // Design
  { key: 'design', tab: 'design', path: '/design', label: 'Design', icon: 'sparkle', blurb: 'Make a new pattern from a few choices', match: is('design') },
  // (the order here is the order of the menu, of Home and of the Design page: by what people make, see makes.ts)
  // Lace for the home
// (doilies, mandalas and snowflakes are one page with a choice of kind; each is a place of its own here, under its own name)
  { key: 'lace', tab: 'design', path: '/designer?kind=doily', label: 'Doilies', icon: 'doily', sub: true, blurb: 'Lace rounds from the centre out, every round sized to lie flat.', match: lace('doily') },
  { key: 'mandala', tab: 'design', path: '/designer?kind=mandala', label: 'Mandalas', icon: 'mandala', sub: true, blurb: 'Textured rounds in a colour per round, in cotton DK or worsted.', match: lace('mandala') },
  { key: 'edging', tab: 'design', path: '/edging', label: 'Edgings', icon: 'edging', sub: true, blurb: 'Lace edgings and insertions to sew on, in the length you need.', match: is('edging') },
  // Blankets and squares
  { key: 'motifs', tab: 'design', path: '/motifs', label: 'Granny squares', icon: 'grid', sub: true, blurb: 'And hexagons, triangles, octagons and circles, to join into a blanket, scarf or bunting.', match: is('motifs') },
  { key: 'blanket', tab: 'design', path: '/blanket', label: 'Blankets', icon: 'blanket', sub: true, blurb: 'In rows with a border, in the round, or from granny squares, in the size you need.', match: is('blanket') },
  // Ornaments
  // (the lace balls and the other shapes are one page with a choice of shape; the balls keep the address they had)
  { key: 'balls', tab: 'design', path: '/ornaments', label: 'Lace ornaments', icon: 'ball', sub: true, isNew: BALLS_IS_NEW || ORNAMENTS_ARE_NEW, blurb: 'Balls, trees, bells, eggs, icicles, angels and lantern covers in stiffened lace.', match: is('balls', 'ornaments') },
  { key: 'snowflake', tab: 'design', path: '/designer?kind=snowflake', label: 'Snowflakes', icon: 'flake', sub: true, blurb: 'Pointed thread snowflakes, with a template to pin them out on.', match: lace('snowflake') },
  { key: 'names', tab: 'design', path: '/names', label: 'Name snowflakes', short: 'Name snowflakes', icon: 'snowflake', sub: true, isNew: NAMES_ARE_NEW, blurb: 'Type a name and get the snowflake that spells it. One for everyone in the family.', match: is('names') },
  { key: 'village', tab: 'design', path: '/village', label: 'Tiny village', short: 'Village', icon: 'village', sub: true, isNew: VILLAGE_IS_NEW, blurb: 'Little houses with lit windows, trees and a snowman on the snow, with a pattern for every piece.', match: is('village') },
  // To wear
  { key: 'hats', tab: 'design', path: '/hats', label: 'Hats', icon: 'hat', sub: true, isNew: HATS_IS_NEW, blurb: 'Beanies, caps, bucket and sun hats for any head, from the crown down.', match: is('hats') },
  { key: 'shawls', tab: 'design', path: '/shawls', label: 'Lace shawls', icon: 'shawl', sub: true, isNew: SHAWLS_ARE_NEW, blurb: 'Triangles, half circles and crescents to wrap in, with a plan for pinning them out.', match: is('shawls') },
  // Toys
  { key: 'animals', tab: 'design', path: '/animals', label: 'Stuffed animals', short: 'Animals', icon: 'paw', sub: true, isNew: ANIMALS_IS_NEW, blurb: 'Bear, bunny, cat and thirteen more. Change ears, tail, size and colours.', match: is('animals') },
  { key: 'breed', tab: 'design', path: '/breed', label: 'Breed two animals', short: 'Breeding', icon: 'breed', sub: true, isNew: BREED_IS_NEW, blurb: 'Pick two animals, or two doilies, and get a litter of six, each with something from both.', match: is('breed') },
  { key: 'amigurumi', tab: 'design', path: '/amigurumi', label: SHAPES_NAME, short: SHAPES_NAME.replace(/^Stuffed s/, 'S'), icon: 'ami', sub: true, blurb: `${SHAPES_SAY}: draw the outline, get the count of every round.`, match: is('amigurumi') },
  { key: 'anything', tab: 'design', path: '/anything', label: 'From a drawing', short: 'Drawing', icon: 'pen', sub: true, isNew: ANYTHING_IS_NEW, blurb: 'Draw a shape, or open a 3D model, and get a pattern for it, stuffed and in rounds.', match: is('anything') },
  // Mathematics
  { key: 'maths', tab: 'design', path: '/maths', label: 'Maths in yarn', short: 'Maths', icon: 'knot', sub: true, isNew: MATHS_IS_NEW, blurb: 'Coral, Möbius bands, a Klein bottle, knots and links, each with its numbers.', match: is('maths') },
  // Pictures
  { key: 'pixel', tab: 'design', path: '/pixel', label: 'Pixel pictures', short: 'Pixels', icon: 'pixel', sub: true, isNew: PIXEL_IS_NEW, blurb: 'Pictures square by square, flat or round: tapestry, corner-to-corner, mosaic, filet.', match: is('pixel') },
  // Patterns: my own with the examples, the vintage collection, ways to bring one in
  { key: 'library', tab: 'pattern', path: '/library', label: 'My patterns', icon: 'library', sub: true, blurb: 'What you have saved, and every example, with search', match: is('library') },
  { key: 'vintage', tab: 'pattern', path: '/vintage', label: 'Vintage patterns', short: 'Vintage', icon: 'vintage', sub: true, blurb: 'Doilies, rosettes and stars from old pattern books, with their original text', match: is('vintage') },
  // (not in the menu: the techniques belong to the vintage patterns and are reached from there; pasting is one of the ways of "New pattern")
  { key: 'techniques', tab: 'pattern', path: '/techniques', label: 'Techniques', icon: 'hook', blurb: 'The techniques found in the vintage patterns, and where each comes from', match: is('techniques') },
  { key: 'paste', tab: 'pattern', path: '/paste', label: 'Paste in', short: 'Paste in', icon: 'paste', isNew: PASTE_IS_NEW, blurb: 'Read a pattern the way it was written, from a web page, a PDF or your notes, then count, chart and see it in 3D', match: is('paste') },
  // a shared pattern (a link that carries the text), until it is saved
  { key: 'shared', tab: 'pattern', path: '/shared', label: 'Shared pattern', short: 'Shared', icon: 'download', blurb: 'A pattern someone shared as a link', match: is('shared') },
  // Pattern workspace: one place, three views of the current pattern
  { key: 'editor', tab: 'pattern', path: '/editor', label: 'Editor', icon: 'edit', takesPattern: true, sub: true, blurb: 'The written pattern, checked round by round as you type', match: is('editor', 'pattern') },
  { key: 'chart', tab: 'pattern', path: '/chart', label: 'Chart', icon: 'chart', takesPattern: true, sub: true, blurb: 'The pattern drawn as a round symbol chart', match: is('chart') },
  { key: 'sim', tab: 'pattern', path: '/sim', label: '3D', icon: 'cube', takesPattern: true, sub: true, blurb: 'A 3D preview of how the piece tends to settle: flat, cupped or ruffled', match: is('sim') },
  // Counter
  { key: 'counter', tab: 'counter', path: '/counter', label: 'Counter', icon: 'counter', takesPattern: true, blurb: 'A big-button counter that follows the pattern', match: is('counter') },
  // Settings, and help beside it
  { key: 'settings', tab: 'settings', path: '/settings', label: 'Settings', icon: 'gear', blurb: 'Appearance, stitch terms, your yarns and gauge, and about this app', match: is('settings', 'about') },
  { key: 'help', tab: 'settings', path: '/help/notation', label: 'Help and words', short: 'Help', icon: 'help', blurb: 'How patterns are written in this app, what the words mean and where things are', match: is('help') },
];

/** Every designer, in the order of the menu. */
export const DESIGNERS: readonly NavItem[] = NAV.filter((n) => n.tab === 'design' && n.sub);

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

/** Title for the phone top bar. */
export function pageTitle(pathname: string, search: string | URLSearchParams = ''): string {
  const page = activePage(pathname, search);
  if (!page) return '';
  if (page.key === 'home') return '';
  return page.short ?? page.label;
}
