# Breeding: notes and matters of taste

Page `/breed` (menu: Design, Breeding). Code: `app/src/core/breed`, `app/src/features/breed`, and the field `cross` of an animal's design in
`app/src/core/animal`.

**How it works**
* An id is a whole ancestry: `bunny.dragon.3-1` is the first baby of litter 3 of the bunny and the dragon, `bear.octopus.1-1.bunny.dragon.3-1.1-2` a
  grandchild. The order of the parents makes no difference. So links are short and the family tree needs no store of its own. Up to 8 generations.
* Animals: `cross.parts` says whose each part is. A part brings its measures and markings along (a fox's dark paws, a mouse's nose). `lookOf`,
  `settled` and `offersOf` have a branch for `cross`; a design without it goes the old way, so the sixteen and every "Surprise me" are as before.
* What the builder tied to one kind and babies may now have anywhere: eight long arms under a body that sits, a tail fin, a water spout, a shell on the back,
  ears, noses, horns, wool, wings and tails on an octopus, a whale or a turtle, legs under a whale, any head on a turtle's shell.
* For each baby 36 draws are ranked (both parents to be seen, unlike its brothers and sisters, no bald head) and the best that passes is taken: planned,
  as tall as asked, and compiled without a word from the checks of sewing.
* Doilies: six ways of putting layers together, all six in each litter. The rounds are solved again by the designer; only sound ones are shown.

**Decided by taste**
* "Breeding" as the name, "litter" for doilies too.
* Eight arms are arms enough: an octopus gets no wings or flippers. A shell takes the place of tail, wings and spikes. A body on four legs has no shell.
* A trunk on a whale or an octopus points straight out: hanging, it reached below the table.
* Patchwork: in about two of five babies the other parent's parts are in the other parent's yarn. It is the quickest way to see who gave what.
* A colour "between" two is the nearest yarn of the app's own list, never a grey unless both parents are greyish.
* Names: `core/breed/names.ts`, all read through. Pet names are things (Pickle, Biscuit), never people's names.
* Doilies are drawn as thread on dark cloth, cream and coral for the parents, green for what is new. Only the pictures: the pattern is in one yarn.

**Left out**
* Mandalas and snowflakes: they have specs of their own (colours; arms and valleys), so they do not come for free.
* A size or yarn choice on the page: both are one tap away in the designer a baby opens in.
