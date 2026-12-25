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

## Stiffened lace in other shapes
Pictures: `docs/lace-forms/designs.jpg`.
- **The pattern names its form** in a header line (`form: cone, 80 mm wide, ...`), because it cannot be seen from the stitches what they are meant to go on. Other choice: guess it, and be wrong now and then.
- **Eggs are two halves tied together with a ribbon.** In one piece the lace could not come off the egg. Tied, it opens for a small present. Other choice: join the halves for good after drying, or leave a plastic egg inside.
- **A bell is dried on a ball in a paper cone**, both of which one has at home. A cup turned upside down is easier, but every cup is different and has a flat top. Other choice: measure a cup of your own, on the page later.
- **An angel's head and skirt are one piece**, with a ball of cotton wool that stays in the head. Other choice: a head made apart and sewn on; more ends, and it wobbles.
- **Angels have no arms and no face.** Plain and quick. Other choice: sleeves or a book sewn on in front.
- **Lantern covers are open sleeves**, no bottom: they come off, the jar can be washed, and an LED light goes in from above. Other choice: a closed bottom, which hides the light less from below but is locked to one jar.
- **Edges are drawn turned out** as far as their counts reach, 50 degrees at most, as one would pin them. Bells get a round of wider loops first, so that they have a lip. Other choice: straight edges on all but the bells.
- **The form is shown in a quiet blue-grey**, under dark or blue thread in the colour of card. It is there to show the lace, not to look like the real thing. Other choice: white card and clear glass, on which white lace cannot be seen.
- **Colours:** trees in green or white, icicles white and ice blue, eggs in pastels, bells white, gold and ice blue, lanterns white and ecru, because light shines through them best. Every colour can be changed.
- **Snowy fir** has snow on every third row. In plain green the rows of fans ran together. Other choice: one colour.
- **Little town** has a house and a fir by turns, three of each round a jar. A belt of stars and one of tulips can be made as well and are not among the designs: at this size one has to be told what they are. Other choice: a larger jar with room for larger pictures.
- **Nothing here is dried on a balloon**, so no pattern has the balloon warning. If you want eggs on a balloon, it comes back.

The page (Design, Lace ornaments):
- **One page with the lace balls.** The choice of shape stands at the top of both; the balls keep their address, state, links and "Surprise me". Other choice: a page of its own, and two entries in the menu that look alike.
- **The form in the picture has a colour** that goes with the thread, one of its own for each design, and it can be changed or taken away. The quiet blue-grey of the first pictures is still one of the choices. Other choice: always blue-grey, which is calmer and duller.
- **A slim icicle, "Needle icicle", stands first**, 14 mm at the top with a plain end; the wide ones with their edges stay beside it (`docs/lace-forms/icicles.jpg`). Other choice: only slim ones. Points at the top of a slim one were tried: a round is pulled tight under them, and it looks like a small crown.
- **No sleeves for the angel.** Each sleeve is a small cone with a card, a drying and a sewing of its own, so three forms in place of one. It is not a small thing. Other choice: flat sleeves made and sewn on like the wings (not tried).
- **A card larger than a sheet is made of alike pieces**, each cut out whole with its own flap, not of tiles that have to be taped together first. Other choice: tiles with marks, as sewing patterns have them; more cutting and a less exact edge.
- **One layout for A4 and Letter**, inside what both can print. Other choice: ask which paper; one more question that is easily answered wrong.
- **Sizes start from what is there**: the ball for a bell, the length of the egg, the measure round the jar. The rest follows and is said. Other choice: every measure free, and most combinations impossible.
- **"Surprise me" stays on the shape that is open.** Other choice: any shape; one asks for a bell and gets an egg.
- **Icicles stay the colour of ice**, white and ice blue, also when they are drawn. Other choice: any two colours; a red one came up and looked like a sweet.
- **"Surprise me" beside the picture** is there only when the bar at the top has been scrolled away. Both at once were one too many. Other choice: only the bar, and scroll up for every press.
- **Drawn ones are named after their look**, "Harbour petal bell". Other choice: names with more poetry, which come up twice in a row.
- **The two halves of an egg meet in a band of open loops**, point to point, 4 to 9 mm wide. Other choice: a close edge on both, which looks calmer but leaves no holes for the ribbon.
- **A hat opens in 3D filled out**, wherever its pattern is opened, and the view is called "Filled out" there, not "Stuffed". Free, On a table and Blocked are one tap away. Other choice: the same name for all pieces.
- **The number of a surprise is not yet a promise** (version 0). It becomes one at the release, when the designs are frozen too.

## Lace shawls
- **Three shapes, all from the middle of the long edge:** triangle, half circle, crescent. All begin with a handful of stitches at the neck and grow until the yarn or the patience ends, so nobody has to count a long foundation chain. Other choice: a sideways triangle, made from one tip until the yarn runs out. Left out for now: its increases sit on one edge only, so neither the figures nor the borders could be shared.
- **Triangles are a right angle at the point, half as deep as wide.** The classic shape, and it folds into a double triangle. Other choice: a flatter, wider point (more increases at the edges); it wears well, but the rows are no longer the same for every figure.
- **Everything sits on one lattice:** each row works one group, post or loop into each space of the row below. So all ideas can go in all shapes, the borders always fit, and one rule tells how new groups start (one at each end, one on either side of the spine). The price: no sloping fans, no spider webs, no true shells over several rows. Other choice: fewer shapes, each with its own lace.
- **Figures only as strong shapes.** A leaf and a star in thin lines were lost in the mesh; they are now drawn as full shapes (a star with eight arms; slim leaves that meet at their tips in a trellis).
- **Pineapples of clusters**, not of sc and ch-3 loops as in old patterns. Those are half as high as the shells beside them, so the pineapple hung on long threads. Other choice: the old way, with a longer fan.
- **Pineapples only in half circles.** In a crescent the rows grow too little for them. Other choice: small ones in a crescent.
- **Stripes only for clusters and bands**; figures have one colour. Changing colour within a row is not lace work. The border may have the second colour.
- **Long edge of tr in a triangle, dtr in a crescent, dc in a half circle:** as long as the edge needs to be for every row (a triangle's rows meet it at a slant, a crescent's reach out), so it does not pull in. Other choice: dc everywhere, as many patterns have it, and hope for the blocking.
- **Four borders:** shells with a picot, open fans, leaf points, picot loops. The leaf points are the showiest and pull the hardest (firm pinning, 10 to 17 %, with ten of the 23 fillings); picot loops need about a hundred pins, or a wire.
- **Large hooks:** lace 3.5 mm, fingering 4 mm. The stitch sizes for these two are an estimate; they are kept apart from the app's list of yarns, so that no other page offers them. Other choice: the usual smaller hooks; then the lace is closed.
- **Sizes:** small, medium, large are 115, 150, 180 cm from tip to tip (half circles 100, 130, 155; crescents 120, 155, 185).
- **Names** are weather, places and small everyday things: Bramble, Twigs, Low tide, Market day, Rosettes, Pineapple moon, Tree rings, Lantern row, Fishing boats, Dune grass, Thin moon, Night train.
- **Every crescent bends alike:** the tips about 15 % of the width higher than the neck (small ones with figures 7 to 19 %), and a neck that stands 2 to 4 cm above the edge on either side of it (the first rows; blocking takes it out only in part). Other choice: a flatter one, more like a scarf, or a deeper one that closes round the shoulders.
- **A crescent's increases stand the same number of groups apart in a row**, so that each row has one repeat to remember. They sit a little nearer the middle than if they were spread evenly. Its wings are drawn out by two groups in the first space of four rows in six; that is even enough to look right, though every row would be simpler.
- **On the page the shape comes first**, as three outlines, before "Surprise me". Other choice: one row of designs with the shape as a filter.
- **The quick drawing is the first thing seen**, not the shawl before with a spinner: it is the right shape at once, only not pinned out yet. The lace ornaments keep the last 3D picture instead.
- **The pattern can be saved, printed and crocheted before the 3D picture is there.** Its rows do not change any more, only its measures by a few per cent. Other choice: wait, as the ornaments page does, where the stitches themselves may still change.
- **Sizes by what they are for:** "Small, for the shoulders", "Medium", "Large, to wrap in", each with its width. The slider goes in the widths a design can really be made in, where border and figures come out whole; a crescent goes by fives.
- **The width asked for is the width pinned out.** Lace gives when it is pinned; how much was read off 104 trials, so the number at once and the number after the trial differ by 1 % on average, 4 % at most (the very largest in lace weight: 5 %).
- **Fillings a shape does not have are shown crossed out with the reason.** Other choice: leave them out; then nobody learns that pineapples need a half circle.
- **A second colour is offered for every filling**: stripes for groups and bands, the border alone for figures.
- **Names of surprises:** a word from the number, then the look ("Harbour diamond crescent"), as for the ornaments. The poetic names ("Hoar frost") are gone.
- **Wire and pins are shown in the 3D picture** and can be switched off. The wire is a thin line, not a pin at every row end.
- **The rows on the page are set like a leaflet**, one paragraph for each, the row number in bold, notes first. The other designers show the plain text in a box. Other choice: the same box here.
- **On paper the chart only comes where a row is at least 2.6 mm high** on a sheet laid sideways; larger shawls say that it is in the app.
- **Yarn colours for surprises** stand out from the page in light and dark mode: no white, no cream, no black. Other choice: allow them and darken the page behind.


## For the design audit
- 2026-12-24: the owner asked what "Two halves" and "End to end" mean on the lace ball page. The words alone do not say it: explain the ways of making a ball where they are chosen (a small drawing of each, or a line that is always in view).

## Crochet along
- **The picture stands above the words from the start.** The counter opens with the chart; 3D and words only are one tap away and the choice is kept. Other choice: open as before, words only.
- **The work is at the top of the picture, what is made on the right** (left for left-handed people), as in the hand. After a turn the picture shows the back. Other choice: the chart as it is printed, with only a mark moving.
- **Blue yarn when a pattern names no colour**, the same as in the 3D view. Other choice: the colour of the yarn chosen in the yarn panel.
- **Red for now, blue for where the hook goes in.** The group now also has an outline and a ground of its own, the place a ring and a small hook, so nobody needs the colours.
- **Long runs count down one by one**, and "All 24 done" takes the rest. It was one tap for the whole run. One tap too few does little harm; a tap that jumps 24 stitches does. Other choice: the big button takes all.
- **From 8 stitches on** a run counts down (20 for chains). Fewer are easily counted in the head.
- **The words follow the pattern's terms**, US or UK, so that they match the paper beside them. Someone who set the app to UK reads UK; the counter's menu changes it. Before, they always followed Settings.
- **"Double crochet", not "double crochets"**: "3 double crochet in the next chain-2 space", as patterns write it.
- **After tapping a stitch in the chart the app asks "I made this one last" or "This one is next".** That is the 14-or-15 question, so it is asked and not guessed.
- **The end of a round stays a stop of its own**, with the count large. A second quick tap does not wipe it away.
- **The screen stays on by itself** while counting; the button in the bar turns that off. Before, it was off.
- **The ring with the count and the "yarn left" line are gone from the picture views** to make room; the yarn line is in "Words", and at the end of a round when a ball runs low.
- **"Undo" moved into the menu**, "Back" now undoes the last tap. Other choice: keep both buttons.
- **The hints of "my count is different" are likely places, not findings.** At most four, the likeliest first.

## Paste in a pattern
- **What is open is read in the usual way and asked, not left blank.** One sees the piece at once and corrects it. Other choice: nothing is shown until every question is answered.
- **What the pattern's own counts settle is not asked,** only listed ("Settled by the numbers"; what was taken because it is plainly usual stands under "Taken without asking", with the reason). Asking everything would be twenty questions for a granny square. Other choice: ask those too.
- **"sc 2, inc around" is the whole list, over and over, only where that is plain:** it comes out even and grows by as much as the round before. Otherwise it is asked. Other choice: always ask, which would be a question in every second round of a ball without numbers; or always the list, which is wrong now and then without a word.
- **Lines without round numbers are rounds if each uses up exactly the round before.** "MR 6 sc" and "6 sc" below it could also be twelve stitches in the ring; that is asked. Other choice: refuse a list without numbers.
- **Which numbers are confirmed is shown quietly:** a tick where the pattern gives the same number, a dashed edge where only the app says so, one line at the top. Only a pattern without a single number gets a coloured notice. Other choice: mark the unconfirmed ones in colour; then half the page would look like a mistake.
- **"Close." at the end of a ball is closing the hole, not a slip stitch,** if the rounds were never joined. It stays as a note.
- **"Slip stitch over to the corner space" is one slip stitch into the space.** One could also slip over the stitches on the way; the pattern does not say how many.
- **"Repeat from * twice" means twice more where that closes a round of four or six,** else the number in all; asked once for the whole pattern. Writers use both. Other choice: always the number in all.
- **Chain 3 before double crochets counts as a stitch, chain 2 before half doubles does not** (asked when nothing settles it).
- **A "shell" the pattern never explains is five double crochets,** asked. Other choice: refuse the round.
- **A round that is not understood stops its part.** The rounds behind it are kept as notes and wait. Other choice: guess on; everything behind it would then be guesswork too.
- **"Until it is 60 cm long": a number of rows is proposed** from the gauge, or from the usual height of the stitch, and asked. Other choice: only the rows that are written out.
- **"Chain a multiple of 6 + 1": enough for four repeats or 24 chains is proposed,** asked. Other choice: the smallest number that works.
- **Of a pattern in sizes the first is shown;** the others are one tap away.
- **"Evenly around the edge" is one stitch in every stitch and in every row end,** with a note. A crocheter would leave out some along the rows; the pattern does not say how many.
- **Parts are not sewn together.** They lie side by side, and the sewing instructions stay as notes. In 3D a closed body is shown stuffed, and open parts beside it are named as not shown.
- **The picture beside the reading is the chart, but for a stuffed piece the 3D view.** A chart of a ball says little. Other choice: always the chart.
- **Sharing asks first.** The app cannot know whether a pattern was bought, so every pasted pattern gets the question "Is it yours to share?". Other choice: no share button for pasted patterns.
- **The words one pasted are kept with the pattern,** so that one can look at the reading again. They are never in a share link. Other choice: forget them once the pattern is open.
- **"Paste in" stands under Home, above the vintage patterns,** and first in "New pattern", because I think most people have a pattern before they have an idea. Other choice: last in the list, after the templates.
