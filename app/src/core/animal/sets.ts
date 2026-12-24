/** Yarn colours that go together, a few for each animal. The first of each is the animal as it comes. */
import { colour as c, coloursOf } from './looks';
import type { Colour, Role, Species } from './types';

export interface ColourSet { id: string; label: string; colours: Partial<Record<Role, Colour>> }

const WHITE = c('White', '#fffaf0'), ROSE = c('Rose', '#dc8f92'), LIGHT_THREAD = c('Cream', '#f3e7d0'), ORANGE = c('Orange', '#ef9d42');
const MORE: Record<Species, ColourSet[]> = {
  bear: [
    { id: 'chocolate', label: 'Chocolate', colours: { main: c('Chocolate', '#8b644a'), light: c('Sand', '#ecd6b2') } },
    { id: 'grey', label: 'Soft grey', colours: { main: c('Pearl grey', '#b7b3ad'), light: WHITE } },
    { id: 'rose', label: 'Old rose', colours: { main: c('Old rose', '#d99a9f'), light: c('Shell', '#fbe8df') } },
  ],
  bunny: [
    { id: 'grey', label: 'Grey', colours: { main: c('Dove grey', '#b3b1b0'), light: WHITE, accent: ROSE } },
    { id: 'white', label: 'White', colours: { main: c('White', '#fbf6ea'), light: c('Blush pink', '#f4cfcb'), accent: ROSE } },
    { id: 'lavender', label: 'Lavender', colours: { main: c('Lavender', '#c1b1d8'), light: WHITE, accent: c('Mauve', '#a77fb0') } },
  ],
  cat: [
    { id: 'ginger', label: 'Ginger', colours: { main: c('Ginger', '#e39a55'), light: c('Cream', '#fdf0da'), accent: ROSE } },
    { id: 'cream', label: 'Cream', colours: { main: c('Cream', '#efdfc2'), light: c('Fawn', '#cba883'), accent: c('Cocoa', '#8a6148') } },
    { id: 'brown', label: 'Brown', colours: { main: c('Hazel', '#a98a6b'), light: c('Cream', '#f8ebd2'), accent: ROSE } },
  ],
  dog: [
    { id: 'white', label: 'White and brown', colours: { main: c('Ivory', '#f6eddb'), light: c('Sand', '#e8cfa6'), dark: c('Hazel', '#9b6b48') } },
    { id: 'chocolate', label: 'Chocolate', colours: { main: c('Milk chocolate', '#a0775a'), light: c('Cream', '#f2e2c6'), dark: c('Dark chocolate', '#5f4333') } },
    { id: 'grey', label: 'Grey', colours: { main: c('Silver grey', '#b0aca8'), light: WHITE, dark: c('Slate', '#66666c') } },
  ],
  fox: [
    { id: 'arctic', label: 'White', colours: { main: c('Snow', '#f1f0ea'), light: c('Ice', '#dbe4e8'), dark: c('Mist grey', '#9aa5ab') } },
    { id: 'autumn', label: 'Brown', colours: { main: c('Chestnut', '#a5623f'), light: c('Cream', '#fbf0da'), dark: c('Espresso', '#4d3a30') } },
    { id: 'plum', label: 'Plum', colours: { main: c('Plum', '#9d6283'), light: c('Shell', '#fbe8df'), dark: c('Aubergine', '#553349') } },
  ],
  pig: [
    { id: 'peach', label: 'Peach', colours: { main: c('Peach', '#f4c6a6'), accent: c('Apricot', '#e39a78') } },
    { id: 'grey', label: 'Grey', colours: { main: c('Warm grey', '#b9afae'), accent: c('Dusty pink', '#d9a0a2') } },
    { id: 'cocoa', label: 'Cocoa', colours: { main: c('Cocoa', '#a87c63'), accent: c('Dusty pink', '#dda99c') } },
  ],
  mouse: [
    { id: 'white', label: 'White', colours: { main: c('White', '#f8f3e8'), light: c('Shell pink', '#f3c9c4'), accent: ROSE } },
    { id: 'brown', label: 'Brown', colours: { main: c('Hazel', '#ab8568'), light: c('Apricot', '#f1cdb4'), accent: ROSE } },
    { id: 'blue', label: 'Blue', colours: { main: c('Powder blue', '#a9bfd1'), light: c('Shell pink', '#f3cdc2'), accent: ROSE } },
  ],
  elephant: [
    { id: 'grey', label: 'Grey', colours: { main: c('Elephant grey', '#a7a4a3') } },
    { id: 'lilac', label: 'Lilac', colours: { main: c('Lilac', '#bba9d0') } },
    { id: 'mint', label: 'Mint', colours: { main: c('Mint', '#9ecbb7') } },
  ],
  sheep: [
    { id: 'cream-face', label: 'Cream face', colours: { main: c('Wool white', '#fbf6ea'), dark: c('Cream', '#ecd9b8') } },
    { id: 'black-face', label: 'Black face', colours: { main: c('Wool white', '#f8f0e0'), dark: c('Charcoal', '#6e6765'), thread: LIGHT_THREAD } },
    { id: 'grey', label: 'Grey wool', colours: { main: c('Fleece grey', '#c5c1ba'), dark: c('Charcoal', '#6e6765'), thread: LIGHT_THREAD } },
  ],
  frog: [
    { id: 'mint', label: 'Mint', colours: { main: c('Mint', '#8dcbb0'), light: c('Cream', '#f7f2dc') } },
    { id: 'olive', label: 'Olive', colours: { main: c('Olive', '#a3a45c'), light: c('Straw', '#f0e6bd') } },
    { id: 'blue', label: 'Tropical blue', colours: { main: c('Tropical blue', '#64a3cc'), light: c('Butter', '#f7e3a0') } },
  ],
  dragon: [
    { id: 'red', label: 'Red', colours: { main: c('Brick red', '#bd5a50'), light: c('Straw', '#f3dfa6'), accent: c('Marigold', '#e9a640') } },
    { id: 'violet', label: 'Violet', colours: { main: c('Violet', '#9280bd'), light: c('Pale lilac', '#eadff3'), accent: c('Teal', '#5aaea6') } },
    { id: 'night', label: 'Night blue', colours: { main: c('Night blue', '#5a6a93'), light: c('Ice', '#d6e2ef'), accent: c('Gold', '#e0b252') } },
  ],
  turtle: [
    { id: 'sea', label: 'Sea', colours: { main: c('Aqua', '#8cc4b4'), dark: c('Petrol', '#41808a'), light: c('Sand', '#efe2ba') } },
    { id: 'olive', label: 'Olive', colours: { main: c('Olive', '#aaa766'), dark: c('Forest', '#54744f'), light: c('Straw', '#ecd9a4') } },
    { id: 'berry', label: 'Berry', colours: { main: c('Peach', '#f0c0a0'), dark: c('Raspberry', '#b95f75'), light: c('Cream', '#fbf0da') } },
  ],
  penguin: [
    { id: 'black', label: 'Black', colours: { main: c('Soft black', '#55545a'), light: WHITE, accent: ORANGE } },
    { id: 'grey', label: 'Grey chick', colours: { main: c('Dove grey', '#b0afb1'), light: WHITE, accent: c('Slate', '#6b6b73') } },
    { id: 'teal', label: 'Teal', colours: { main: c('Teal', '#4f8f92'), light: WHITE, accent: c('Marigold', '#eeb04c') } },
  ],
  duck: [
    { id: 'white', label: 'White', colours: { main: c('White', '#fbf6ea'), accent: c('Orange', '#ec9544') } },
    { id: 'brown', label: 'Brown', colours: { main: c('Fawn', '#b99371'), accent: c('Amber', '#e2a23f') } },
    { id: 'blue', label: 'Pale blue', colours: { main: c('Pale blue', '#b3cfe0'), accent: c('Orange', '#ec9544') } },
  ],
  octopus: [
    { id: 'coral', label: 'Coral', colours: { main: c('Coral', '#ea8f79'), blush: c('Deep coral', '#cf6759') } },
    { id: 'teal', label: 'Teal', colours: { main: c('Teal', '#66aaa8') } },
    { id: 'mustard', label: 'Mustard', colours: { main: c('Mustard', '#dfb14f'), blush: c('Terracotta', '#d98a66') } },
  ],
  whale: [
    { id: 'grey', label: 'Grey', colours: { main: c('Whale grey', '#8e9aa4'), light: WHITE, accent: c('Pale aqua', '#c4e4e8') } },
    { id: 'black', label: 'Black and white', colours: { main: c('Soft black', '#50545c'), light: WHITE, accent: c('Pale aqua', '#c4e4e8') } },
    { id: 'mint', label: 'Mint', colours: { main: c('Mint', '#8fc6b6'), light: c('Cream', '#fbf0da'), accent: c('Pale blue', '#c9e0ee') } },
  ],
};
const FIRST: Partial<Record<Species, string>> = { bear: 'Honey', bunny: 'Oatmeal', cat: 'Slate grey', dog: 'Caramel', fox: 'Rust', sheep: 'Brown face' };

/** The sets of an animal, every colour filled in. */
export const setsOf = (s: Species): (ColourSet & { colours: Record<Role, Colour> })[] => {
  const own = coloursOf(s);
  return [{ id: 'own', label: FIRST[s] ?? own.main.name, colours: own }, ...MORE[s].map((x) => ({ ...x, colours: { ...own, ...x.colours } }))];
};
