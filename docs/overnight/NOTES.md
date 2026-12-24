# Notes for the owner: decisions of taste made overnight

Each line: what was decided, why, and what the other choice would have been.

## Animals

Pictures: `docs/audit/2026-12-24-animals/animals.jpg` (all sixteen) and `choices.jpg` (the same animals with other choices).

| Decided | Why | The other choice |
|---|---|---|
| Sixteen animals: bear, bunny, cat, dog, fox, pig, mouse, elephant, sheep, frog, dragon, turtle, penguin, duck, octopus, whale | Each can be told from the others at a glance, from the front and from the side | Fewer, with more choices each; or lion, owl, bee, giraffe next |
| Head nearly half of the height, small eyes at or just above its middle, short arms and legs | The look of most stuffed animals people make today | Smaller head, longer legs: more like a real animal, less like a toy. Every proportion can be changed |
| Most of them sit | They stand by themselves whatever the stuffing does. The pig and the sheep stand on four legs, the penguin and the duck on their seat | All standing. The posture can be changed for all but the turtle, the whale and the octopus |
| A part taken from another animal brings its own size and place along: long ears on a bear are a bunny's | Otherwise "long" ears would be as short as the bear's | Scale the bear's own ears |
| Parts that cannot be together are left out and the page can say why: horns with eye bumps, spikes on wool, tusks beside a muzzle | Nothing overlaps, whatever "Surprise me" picks | Allow them and warn |
| "20 cm" is up to the top of the head. Ears, horns and a raised tail come on top | A bunny would otherwise be half ears | Count everything |
| Arms: the last round is sewn shut and the arm hangs from that edge on a slant | Sewn on as an open ring, an arm sticks out like a peg and then bends | Open ring for arms that reach out |
| Muzzle, belly, cheeks and eye patches are pieces sewn on; colours only change from round to round | Easy to work and to correct. Nobody has to carry two colours in a round | Patches worked in with two yarns: neater, much harder |
| Round pink cheeks on the frog, the duck, the octopus and the whale | Without a muzzle the face looked empty | Leave them out (one choice), or give them to everyone |
| Ears are pressed flat, two layers, and curve a little to the front | They stand by themselves; one layer flops | One layer, worked in rows |
| Counts go up and down by six, with the increases of one round between those of the last | No corners. Reads a little less easily than "3 sc, inc" in every round | Always the same line: easier to read, the head gets six faint edges |
| Safety eyes, and every pattern says they are not for children under 3. "Stitched" is the other choice | Most people use them, and the 3D view shows them best | Stitched as the default |
| In 3D the gaps between the stitches are drawn in the yarn's own colour, not as white stuffing | The stitch sizes of the app are for ordinary fabric; a toy is worked tighter, and the pattern says so. With white gaps every animal looked badly made | Show the stuffing, as for the other shapes |
| "Left" and "right" are the animal's own | That is how garment patterns do it, and the pattern says so | As seen from the front |
| The words above a sewing line give rounds and distances ("13 stitches lie between the arms at the front"); the line itself gives exact stitches for the 3D view | In life the start of a spiral wanders, so a stitch number alone would turn the arms round the body. The pattern says to lay a thread up the front first | Only one of the two |
| DK yarn, 20 cm (turtle 9, whale 10, octopus 12, pig and sheep 18 cm) | About 1500 to 4300 stitches; enough rounds for a face | Worsted: half the stitches, coarser faces |

**The four you were asked about, each now a choice on the page** (pictures of both: `docs/audit/2026-12-24-animals/compare.jpg`)

| Question | How it opens | Why | The other choice |
|---|---|---|---|
| Feet of the duck and the penguin | Flat, pressed and lying on the table | They look like a bird's feet, and the bird stands on its seat between them. The round ones looked like orange balls | Round and stuffed (Limbs, Feet) |
| Wings of the dragon | Large: a third longer and wider, narrow where they are sewn on | They show from the front, and still weigh little, for they are not stuffed | Small (Extras, Wings on the back) |
| Water spout on the whale | On: a short stem and two jets | It says "whale" at once, and it is quick to make. Take it off for a small child: thin parts are easy to pull | Without (Extras) |
| Face of the sheep | Brown, as before; cream, black and grey wool with a black face are colour sets | Brown shows the black eyes and nose best. On the black face nose and mouth are stitched in cream | Any of the four, or your own colours |

### The page

| Decided | Why | The other choice |
|---|---|---|
| Name "Stuffed animals", in Design right after Amigurumi | Says what it is to someone who does not know the word amigurumi | "Animals", "Animal builder" (one line in `app/src/app/nav.ts`) |
| It opens with one question, "Which animal?", and sixteen pictures. The choices come after the first pick | A newcomer has one thing to do | All in one page, with the animals in a row on top |
| Choices in six tabs (Body, Face, Limbs, Extras, Colours, Size) | The picture and the choices fit on one screen, on a phone too | One long column |
| Picking another animal starts from that animal as it comes. Yarn and kind of eyes stay; size and colours stay once you have chosen them yourself, and show as "kept" | You see each animal at its best first | Carry every change over |
| "Surprise me" draws one of the sixteen in one of its four colour sets, now and then with other ears or another tail that suits it: hanging ears for bunny, pig and sheep, pointed ones for a dog. Wings and horns only for the dragon, tusks only for the elephant, bobbles only for the sheep, whiskers for cat, mouse and bunny | Every draw should be something one would make, and be known at a glance. Taken out after looking at the sheets: wings and horns on furry animals; a bear with bobbles and bare arms; a bear with pointed ears (reads as a fox), a cat, a dog or a fox with round ones (read as bears), a dragon with ears beside its horns; a fox, an elephant or a dragon with a cat's tail; a dragon or a frog on four legs. All of it can still be chosen by hand | Mix everything |
| The view never jumps: another animal stands in the place of the last one, seen from the same side. It starts a little from the side, not straight from the front | Ears, tail and belly show at once | Straight from the front |
| The pattern on the page is set out for reading (parts side by side, colours by name, short words explained). The exact sewing lines stand small under the sentence that says the same | The sentence is for people, the line is what the 3D view reads | Show the text as it is saved |
| Yarn from fingering to super bulky; thread is not offered | Plush-like thick yarn is popular for toys. In thread the counts run into the ten thousands | More |
| Ears that hang down are in the animal's own colour; only a dog's own and a sheep's are in the darker one | A lavender bunny with a dog's brown ears looked like a mistake | Brown for everyone; every yarn can be changed by hand |
| Horns on a sheep are in the colour of its face, and "Surprise me" never gives it any | Cream horns on cream wool looked like stubs | Curled horns: a part that is not there yet |
| Nothing on a face lies in anything else. What is put on last goes to the nearest place with room, up rather than out (eyes far apart look startled), then a round smaller, and is left out with a reason if there is none | Cheeks ran into a sheep's eyes, eyes into a dragon's muzzle. A safety eye cannot sit under a seam, and two patches on top of each other make a lump | Refuse the size, or let things overlap |
| Cheeks are one round on a small head (under about 85 mm in DK), two on a larger one, about 3 mm clear of the eyes | Two rounds are a quarter of a small sheep's face | Always two rounds |
| The penguin's beak sits just below its eye patches, no longer on them, and the patches are a round smaller | Three layers in one place are hard to sew. The face is a little more open than before | The beak over the patches, as in the first pictures |
| The dragon's eyes sit two rounds higher | They touched the muzzle | Smaller eyes |
| A choice too small to change a stitch is said to be one | A turtle's tail has three rounds; a slider that does nothing looks broken | Fewer steps on the slider |
| Stuffing in grams assumes 0.04 g in a cubic centimetre, firmly filled | A plain guess for polyester fibre, said to be an estimate | Leave it out until one has been weighed |

**Worth your eye:** the names of the choices ("Hanging" for a dog's ears, "Very big" for an elephant's, "Only feet"); whether the animals should also be shown
on Home, next to the lace balls; which animals to add next (lion, owl, bee and giraffe would need a mane, stripes and a long neck).

## Lace balls (new designs)
- **Icicles is not among the premade designs.** It reads as ribs with drops more than as icicles. The idea stays as a choice on the page. Other choice: keep it as a card.
- **Snowball stays** although it is close to Mistletoe: denser, and the puffs cover the whole ball. Other choice: only one of the two.
- **Sampler:** the hearts read well close up; from a distance one sees a red belt. Kept for the belt.
- **One-colour designs with large solid parts** (Harlequin, Water lilies, Chessboard) lose much without the balloon, because the far side shows through. Kept: at the tree one sees them against the dark. Other choice: offer them in two colours only.

