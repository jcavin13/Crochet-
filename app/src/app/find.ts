// "What do you want to make?": from the words people use to the page that makes it or explains it. A short list, searched on the
// page itself; nothing leaves the device. The words are what a crocheter might type, not what the app calls things.
import type { IconName } from '@/ui';
import { SHAPES_NAME } from './nav';

export interface Goal {
  /** what it is called in the list */
  label: string;
  to: string;
  icon: IconName;
  /** where that is, or what it means, in a few words */
  say: string;
  /** other words for it */
  words: string;
}

const animal = (id: string, label: string, words = ''): Goal => ({ label, to: `/animals?animal=${id}`, icon: 'paw', say: 'Stuffed animals', words: `${words} toy stuffed animal plush softie amigurumi` });
const piece = (id: string, label: string, words = ''): Goal => ({ label, to: `/maths?piece=${id}`, icon: 'knot', say: 'Maths in yarn', words: `${words} math maths mathematical mathematics topology knot surface science` });
const hat = (id: string, label: string, words = ''): Goal => ({ label, to: `/hats?style=${id}`, icon: 'hat', say: 'Hats', words: `${words} hat cap wear head` });
const shawl = (id: string, label: string, words = ''): Goal => ({ label, to: `/shawls?design=${id}`, icon: 'shawl', say: 'Lace shawls', words: `${words} shawl shawls wrap shoulders lace stole prayer shawlette wear` });
const ornament = (shape: string, label: string, words = ''): Goal => ({ label, to: `/ornaments/${shape}`, icon: 'ball', say: 'Lace ornaments, stiffened', words: `${words} ornament decoration lace stiffened starched` });

export const GOALS: readonly Goal[] = [
  { label: 'Doily', to: '/designer?kind=doily', icon: 'doily', say: 'Doilies', words: 'round lace doilies doiley coaster mat tablemat placemat centrepiece centerpiece tablecloth table round circle lace pineapple oval rosette' },
  { label: 'Snowflake', to: '/designer?kind=snowflake', icon: 'flake', say: 'Snowflakes, pinned out on a template', words: 'round lace snowflakes star stars christmas xmas winter window tree ornament decoration' },
  { label: 'Name snowflake', to: '/names', icon: 'snowflake', say: 'Name snowflakes: a snowflake that spells a name', words: 'small quick name names snowflakes personal personalised personalized family letters initials spell gift present card tag christmas xmas ornament' },
  { label: 'Mandala', to: '/designer?kind=mandala', icon: 'mandala', say: 'Mandalas, a colour per round', words: 'round lace mandalas colourful colorful circle round wall hanging rug cushion table' },
  { label: 'Lace ball', to: '/balls', icon: 'ball', say: 'Lace ornaments, dried on a balloon', words: 'small quick gift present christmas xmas ornament bauble ball balls tree decoration sphere balloon stiffened starched' },
  ornament('tree', 'Lace tree', 'christmas xmas fir table standing'),
  { label: 'Tiny village', to: '/village', icon: 'village', say: 'Houses, trees and a snowman on the snow', words: 'christmas xmas winter village town house houses cottage church shop snowman tree trees fir lamp fence snow scene decoration ornament advent light led putz miniature' },
  ornament('bell', 'Lace bell', 'christmas xmas'),
  ornament('angel', 'Lace angel', 'christmas xmas tree'),
  ornament('icicle', 'Icicle', 'christmas xmas winter tree'),
  ornament('egg', 'Lace egg', 'easter gift'),
  ornament('lantern', 'Lantern cover', 'jar jam light candle table cosy'),
  { label: 'Lace edging', to: '/edging', icon: 'edging', say: 'Edgings', words: 'edge edgings border trim trimming insertion pillowcase handkerchief hanky towel napkin frame lace' },
  { label: 'Granny square', to: '/motifs', icon: 'grid', say: 'Granny squares', words: 'first easy beginner quick small granny squares grannies motif motifs patch hexagon triangle octagon pentagon circle coaster african flower' },
  { label: 'Granny square blanket', to: '/blanket?made=motif', icon: 'blanket', say: 'Blankets, from squares', words: 'granny squares grannies motif patchwork throw afghan hexagon baby' },
  { label: 'Blanket in rows', to: '/blanket?made=rect', icon: 'blanket', say: 'Blankets', words: 'first easy beginner simple throw afghan baby cot pram bedspread cover stripes striped corner to corner c2c moss ripple scarf rectangle' },
  { label: 'Blanket in the round', to: '/blanket?made=round', icon: 'blanket', say: 'Blankets, from the centre', words: 'throw afghan baby round circle circular hexagon giant granny square' },
  hat('beanie', 'Beanie', 'adult plain winter first easy beginner simple quick gift present'),
  hat('baby', 'Baby hat', 'newborn child baby cap bonnet small quick gift present'),
  hat('watch-cap', 'Cap with a folded rib', 'beanie watch ribbed winter'),
  hat('slouchy', 'Slouchy hat', 'beanie beret'),
  hat('bucket', 'Bucket hat', 'summer brim'),
  hat('sun', 'Sun hat', 'summer brim wide garden'),
  hat('winter', 'Textured winter hat', 'bobble bobbles cable warm'),
  { label: 'Lace shawl', to: '/shawls', icon: 'shawl', say: 'Lace shawls: triangle, half circle, crescent', words: 'shawls wrap wraps shawlette stole scarf scarves prayer shoulders lace wedding evening triangle crescent semicircle half circle wear neck' },
  shawl('bramble', 'Triangle shawl', 'triangular three cornered kerchief diamonds'),
  shawl('tree-rings', 'Half circle shawl', 'semicircle semi circular round'),
  shawl('dune-grass', 'Crescent shawl', 'moon curved neck scarf'),
  animal('bear', 'Teddy bear', 'bears'), animal('bunny', 'Bunny', 'rabbit hare easter gift present'), animal('cat', 'Cat', 'kitten kitty'), animal('dog', 'Dog', 'puppy'),
  animal('fox', 'Fox'), animal('pig', 'Pig', 'piglet'), animal('mouse', 'Mouse', 'mice rat'), animal('elephant', 'Elephant'),
  animal('sheep', 'Sheep', 'lamb'), animal('frog', 'Frog'), animal('dragon', 'Dragon', 'dinosaur dino'), animal('turtle', 'Turtle', 'tortoise'),
  animal('penguin', 'Penguin'), animal('duck', 'Duck', 'duckling bird chick'), animal('octopus', 'Octopus'), animal('whale', 'Whale', 'fish'),
  { label: 'Breed two animals', to: '/breed?of=animals', icon: 'breed', say: 'A dragon with long ears, a bear on eight arms', words: 'breed breeding cross mix hybrid litter baby babies parents family funny odd strange creature monster toy animal' },
  { label: 'Breed two doilies', to: '/breed?of=doilies', icon: 'breed', say: 'Six new ones from any two', words: 'breed breeding cross mix hybrid litter parents family doily doilies lace' },
  piece('reef', 'Little reef', 'coral reef sea ocean hyperbolic freeform'), piece('coral', 'Coral', 'corals ruffle ruffles frill reef sea hyperbolic'), piece('hyperbolic', 'Hyperbolic plane', 'saddle geometry curvature ruffle ruffled'), piece('trumpet', 'Trumpet', 'pseudosphere horn curvature'),
  piece('mobius', 'Möbius band', 'moebius strip cowl scarf infinity twist twisted bracelet headband'), piece('klein', 'Klein bottle', 'topology bottle'), piece('kleinhat', 'Klein bottle hat', 'topology hat funny'), piece('torus', 'Ring', 'torus doughnut donut genus cushion teether'),
  piece('mug', 'Mug that is a doughnut', 'cup donut torus coffee tea genus'), piece('trefoil', 'Trefoil knot', 'overhand'), piece('eight', 'Figure-of-eight knot', 'figure eight'), piece('hopf', 'Hopf link', 'rings linked chain friendship'),
  piece('borromean', 'Borromean rings', 'three rings linked'), piece('seifert', 'Surface on a trefoil', 'seifert'),
  { label: SHAPES_NAME, to: '/amigurumi', icon: 'ami', say: 'A shape of your own: ball, egg, cone, body', words: 'amigurumi first easy beginner own shape sphere ball egg cone cylinder bowl basket bead pear mushroom round stuffed toy doll body increases decreases' },
  { label: 'From a drawing', to: '/anything', icon: 'pen', say: 'Draw an outline, get a stuffed shape', words: 'draw drawing drawn sketch outline doodle own idea anything star hand gingerbread man fish toy stuffed amigurumi shape finger kid child picture into' },
  { label: 'A picture in squares', to: '/pixel?shape=flat', icon: 'pixel', say: 'Pixel pictures, flat', words: 'pixel pixels art grid graph graphgan picture image photo chart tapestry corner to corner c2c mosaic filet cross stitch logo letters wall hanging flat' },
  { label: 'A round picture in squares', to: '/pixel?shape=round', icon: 'pixel', say: 'Pixel pictures, round', words: 'pixel pixels art circular circle round grid graph picture tapestry mosaic filet rug mandala' },
  // a pattern one has
  { label: 'Paste in a pattern', to: '/paste', icon: 'paste', say: 'From a web page, a PDF or your notes', words: 'pdf website web site text copy paste import own have bought etsy ravelry notes read' },
  { label: 'My patterns', to: '/library', icon: 'library', say: 'What you have saved, and the examples', words: 'saved save library find yesterday mine own open file import download backup example examples' },
  { label: 'Vintage patterns', to: '/vintage', icon: 'vintage', say: 'From books of 1846 to 1920', words: 'old antique victorian edwardian book books doily traditional' },
  { label: 'Techniques', to: '/techniques', icon: 'hook', say: 'How the rounds of the vintage patterns are made', words: 'technique stitch stitches mesh shells picots' },
  { label: 'Counter', to: '/counter', icon: 'counter', say: 'Go on where you stopped, or start', words: 'count counting row round rows rounds stitch tally along continue stopped follow' },
  // words and how-to
  { label: 'What “blocked” means', to: '/help/notation?at=blocked', icon: 'help', say: 'Wetted, pinned out and dried', words: 'block blocked blocking wet pin pins pinned stiffen flat starch' },
  { label: 'US and UK stitch names', to: '/help/notation?at=terms', icon: 'help', say: 'How to change them', words: 'us uk terms american british english double single treble crochet convert change translate' },
  { label: 'Print a pattern', to: '/help/notation?at=print', icon: 'help', say: 'Where the button is', words: 'print printing printer paper pdf sheet' },
  { label: 'See a pattern in 3D', to: '/help/notation?at=3d', icon: 'help', say: 'Where the button is', words: '3d three dimensional preview model view shape look' },
  { label: 'Gauge calculator', to: '/amigurumi?tab=gauge', icon: 'ami', say: SHAPES_NAME, words: 'gauge tension swatch size measure calculate stitches rows' },
  { label: 'How to write a pattern', to: '/help/notation?at=start', icon: 'help', say: 'Rounds, stitches, repeats', words: 'write writing notation abbreviations symbols help guide learn' },
  // (last: "3D" by itself asks for the view)
  { label: 'From a 3D model', to: '/anything?model=cat', icon: 'pen', say: 'STL, OBJ or GLB, read on your device', words: '3d model models stl obj glb mesh file print printing printer blender sculpture scan convert import' },
];

/** Words that say nothing about the thing. */
const EMPTY = new Set('a an the for of in on at to my me i is it do does did what how where with and or from make making made crochet crocheted crocheting pattern patterns design something want need can you your mean means'.split(' '));
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[“”"'’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** "hats" finds "hat", "doilies" "doily". */
const root = (w: string) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);

// (the explanation counts by its whole words only: "star" is not the beginning of "Go on where you stopped, or start")
const INDEX = GOALS.map((g) => ({ g, label: plain(g.label).map(root), all: plain(`${g.label} ${g.words}`).map(root), told: plain(g.say).map(root) }));

/** What fits the words best, the best first; [] when nothing does. */
export function find(query: string, most = 6): Goal[] {
  const typed = plain(query), said = typed.filter((w) => !EMPTY.has(w)), words = (said.length ? said : typed).map(root);
  if (!words.length) return [];
  const scored = INDEX.map(({ g, label, all, told }, i) => {
    let hit = 0, score = 0;
    words.forEach((w) => {
      const whole = all.includes(w) || told.includes(w), start = whole || (w.length > 1 && all.some((x) => x.startsWith(w)));
      if (!start) return;
      hit++; score += (whole ? 3 : 1) + (label.includes(w) ? 4 : label.some((x) => x.startsWith(w)) ? 2 : 0);
    });
    // (a label that is all there and nothing else is what was meant)
    return { g, i, hit, score: score + (hit === words.length && label.length === words.length ? 3 : 0) };
  }).filter((x) => x.hit > 0);
  const best = Math.max(0, ...scored.map((x) => x.hit));
  return scored.filter((x) => x.hit === best).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, most).map((x) => x.g);
}

/** A pattern that is there already, by its title: one's own, an example, one from the old books. */
export interface Titled { id: string; title: string }
/** Those whose title has a word that begins with each word typed; whole words first. */
export function findTitles<T extends Titled>(query: string, list: readonly T[], most = 3): T[] {
  const typed = plain(query), said = typed.filter((w) => !EMPTY.has(w)), words = (said.length ? said : typed).map(root).filter((w) => w.length > 1);
  if (!words.length) return [];
  return list.map((r, i) => {
    const t = plain(r.title).map(root), hits = words.map((w) => (t.includes(w) ? 2 : t.some((x) => x.startsWith(w)) ? 1 : 0));
    return { r, i, all: hits.every(Boolean), score: hits.reduce<number>((a, b) => a + b, 0) - t.length / 100 };
  }).filter((x) => x.all).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, most).map((x) => x.r);
}
/** Whether the words typed are the whole name. */
export const isNamed = (query: string, title: string): boolean => plain(query).join(' ') === plain(title).join(' ');
