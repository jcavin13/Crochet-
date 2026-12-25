// What one can make, as people name it, in the groups of the Design page. Home shows a choice of these, the menu the designers behind
// them (nav.ts), in the same order. A new designer: one line in NAV, its things here, and a picture for each (features/gallery/pictures.ts).
import { SHAPES_NAME, SHAPES_SAY } from './nav';

export interface Make {
  label: string;
  to: string;
  /** the page that makes it, by its key in nav.ts */
  designer: string;
  /** its picture: 'own:' from features/gallery/pictures, 'ball:', 'form:', 'animal:', 'maths:' and 'shawl:' from those designers */
  pic: string;
  /** a few words, shown where there is room */
  say: string;
}
export interface MakeGroup { title: string; /** its heading in the menu, where small groups share one */ menu?: string; items: readonly Make[] }

export const MAKES: readonly MakeGroup[] = [
  { title: 'Lace for the home', items: [
    { label: 'Doilies', to: '/designer?kind=doily', designer: 'lace', pic: 'own:doily', say: 'For the table, every round sized to lie flat' },
    { label: 'Mandalas', to: '/designer?kind=mandala', designer: 'mandala', pic: 'own:mandala', say: 'A colour for every round, in thicker yarn' },
    { label: 'Edgings', to: '/edging', designer: 'edging', pic: 'own:edging', say: 'Lace to sew on, or a frame in the size you need' },
  ] },
  { title: 'Blankets and squares', items: [
    { label: 'Granny squares', to: '/motifs', designer: 'motifs', pic: 'own:granny', say: 'And hexagons, triangles, octagons, circles' },
    { label: 'Blankets', to: '/blanket?made=rect', designer: 'blanket', pic: 'own:blanket', say: 'In rows, with a border, in your size' },
    { label: 'Blankets of squares', to: '/blanket?made=motif', designer: 'blanket', pic: 'own:squares', say: 'Granny squares or hexagons, joined' },
  ] },
  { title: 'Ornaments', items: [
    { label: 'Lace balls', to: '/balls', designer: 'balls', pic: 'ball:first-frost', say: 'Dried on a balloon' },
    { label: 'Snowflakes', to: '/designer?kind=snowflake', designer: 'snowflake', pic: 'own:snowflake', say: 'Pinned out on a template' },
    { label: 'Trees', to: '/ornaments/tree', designer: 'balls', pic: 'form:petticoat-tree', say: 'Dried on a paper cone' },
    { label: 'Angels', to: '/ornaments/angel', designer: 'balls', pic: 'form:feather-angel', say: 'With wings and a halo' },
    { label: 'Bells', to: '/ornaments/bell', designer: 'balls', pic: 'form:chapel-bell', say: 'Dried on a ball in a cone' },
    { label: 'Icicles', to: '/ornaments/icicle', designer: 'balls', pic: 'form:needle-icicle', say: 'Dried on a slim cone' },
    { label: 'Eggs', to: '/ornaments/egg', designer: 'balls', pic: 'form:petal-egg', say: 'Two halves, tied with a ribbon' },
    { label: 'Name snowflakes', to: '/names', designer: 'names', pic: 'own:names', say: 'Type a name, get its own snowflake' },
    { label: 'Lantern covers', to: '/ornaments/lantern', designer: 'balls', pic: 'form:little-town', say: 'For a jam jar with an LED light' },
    { label: 'A tiny village', to: '/village', designer: 'village', pic: 'village:church', say: 'Little houses with lit windows, trees, a snowman' },
  ] },
  { title: 'To wear', items: [
    { label: 'Hats', to: '/hats', designer: 'hats', pic: 'own:hat', say: 'Beanies, caps, bucket and sun hats' },
    { label: 'Baby hats', to: '/hats?style=baby', designer: 'hats', pic: 'own:hat-baby', say: 'From newborn up' },
    { label: 'Lace shawls', to: '/shawls', designer: 'shawls', pic: 'shawl:card', say: 'Triangles, half circles and crescents' },
  ] },
  { title: 'Toys', items: [
    { label: 'Stuffed animals', to: '/animals', designer: 'animals', pic: 'animal:bear', say: 'Bear, bunny, cat and thirteen more' },
    { label: 'Breed two animals', to: '/breed', designer: 'breed', pic: 'own:litter', say: 'A dragon with long ears, a bear on eight arms' },
    { label: SHAPES_NAME, to: '/amigurumi', designer: 'amigurumi', pic: 'own:shape', say: SHAPES_SAY },
    { label: 'From a drawing', to: '/anything', designer: 'anything', pic: 'own:drawing', say: 'Or from a 3D model: a star, a hand, a fish, a cat' },
  ] },
  { title: 'Maths in yarn', menu: 'Maths and pictures', items: [
    { label: 'Little reefs', to: '/maths?piece=reef', designer: 'maths', pic: 'maths:reef', say: 'Corals on a stuffed rock' },
    { label: 'Möbius bands', to: '/maths?piece=mobius', designer: 'maths', pic: 'maths:mobius', say: 'One side, one edge: a cowl with half a twist' },
    { label: 'Knots and links', to: '/maths?piece=borromean', designer: 'maths', pic: 'maths:borromean', say: 'Stuffed tubes that hold each other' },
    { label: 'Klein bottles', to: '/maths?piece=klein', designer: 'maths', pic: 'maths:klein', say: 'No inside. Also as a hat' },
  ] },
  { title: 'Pictures', menu: 'Maths and pictures', items: [
    { label: 'Flat pictures', to: '/pixel?shape=flat', designer: 'pixel', pic: 'own:pixel-flat', say: 'Tapestry, corner-to-corner, mosaic, filet' },
    { label: 'Round pictures', to: '/pixel?shape=round', designer: 'pixel', pic: 'own:pixel-round', say: 'Pixel art in a circle, from the centre' },
  ] },
];

const ALL = MAKES.flatMap((g) => g.items);
/** The few that Home shows first: one of each kind of thing. */
export const FIRST_MAKES: readonly Make[] = ['Doilies', 'Stuffed animals', 'Lace shawls', 'Hats', 'Granny squares', 'Blankets', 'Lace balls', 'Round pictures'].map((l) => ALL.find((m) => m.label === l)!);
/** The heading a designer stands under in the menu. */
export const groupOfDesigner = (key: string): string | undefined => { const g = MAKES.find((x) => x.items.some((m) => m.designer === key)); return g && (g.menu ?? g.title); };
