// Which saved working state belongs to the designer on a page, so the route error screen can offer
// "Reset this designer" when a saved design makes the page crash. Only the designer's working state
// is cleared: saved patterns, My motifs, My yarns and motif layout projects are never touched.
import { activePage, laceKind } from './nav';

const KEYS: Record<string, string[]> = {
  doily: ['designer:state'],
  snowflake: ['designer:snowflake'],
  mandala: ['designer:mandala'],
  motifs: ['motif:design'],
  blanket: ['blanket:state'],
  edging: ['edging:state'],
  amigurumi: ['amigurumi:shape', 'amigurumi:gauge'],
  animals: ['animals:state'],
  village: ['village:state'],
  breed: ['breed:state'],
  anything: ['anything:state'],
  hats: ['hats:state'],
  balls: ['balls:state'],
  ornaments: ['ornaments:state'],
  shawls: ['shawls:state'],
  names: ['names:state'],
  maths: ['maths:state'],
  pixel: ['pixel:state'],
};

/** The saved-state keys of the designer at this address, or [] when the page is not a designer. */
export function designerStateKeys(pathname: string, search = ''): string[] {
  const page = activePage(pathname, search)?.key;
  if (page === 'lace' || page === 'mandala' || page === 'snowflake') {
    const kind = laceKind(search);
    // without ?kind the page shows the kind saved in the doily state: reset all three
    return kind ? KEYS[kind] : [...KEYS.doily, ...KEYS.snowflake, ...KEYS.mandala];
  }
  // (one entry of the menu, two states: the balls have their own)
  if (page === 'balls' && pathname.startsWith('/ornaments')) return KEYS.ornaments;
  return (page && KEYS[page]) || [];
}
