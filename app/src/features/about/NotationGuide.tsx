// "How to write a pattern" (#/help/notation): the notation explained for crocheters, with examples.
// A short, plain version of the full grammar (spec/notation.md in the source repository). ?at=<id> opens it at a heading or a word.
import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { navByKey } from '@/app/nav';
import { Page, PageHeader, buttonClass } from '@/ui';
import './about.css';

const TOC: [string, string][] = [
  ['words', 'Words and where things are'], ['start', 'How to write a pattern'], ['top', 'The lines at the top'], ['rounds', 'Rounds and rows'], ['stitches', 'Stitch names'],
  ['places', 'Where a stitch goes'], ['repeats', 'Repeats'], ['spaces', 'Chain spaces and rings'], ['counts', 'Stitch counts'],
  ['colours', 'Colours'], ['sewing', 'Sewing parts on'], ['lace', 'Knots, cords and joins'], ['checks', 'What the checks mean'],
];

/** Words of crochet and of this app that people ask about, and where a few buttons are. */
const WORDS: [string, string, ReactNode][] = [
  ['blocked', 'Blocked, blocking', <>The finished piece is wetted, pinned out to its shape and left to dry. Lace opens up, and edges that curled lie flat. In 3D, “Blocked” shows the piece pinned out like that; “On a table” shows it as it comes off the hook. Things that have to stand by themselves are stiffened as well: wetted with starch or fabric stiffener in place of water.</>],
  ['gauge', 'Gauge (tension)', <>How many stitches and rows of yours make 10 cm. It decides the size of everything. The app uses usual stitch sizes until you enter your own from a swatch.</>],
  ['flat', 'Flat, cups, ruffles', <>A round with too few stitches for its size draws the piece into a cup; one with too many makes it wave.</>],
  ['fold', '8-fold, 16-fold', <>How often the pattern repeats round the centre. An 8-fold doily is the same eight times.</>],
  ['motif', 'Motif', <>One small piece, such as a granny square or a hexagon, of which many are joined.</>],
  ['filet', 'Filet', <>A net of open and filled squares; the filled ones make the picture.</>],
  ['ways', 'Two halves, end to end, one spiral', <>Three ways to make a lace ball. Two halves: two equal bowls, joined round the middle in the last round. End to end: one piece, begun at one end and closed at the other. One spiral: the same, but round and round without a join.</>],
  ['terms', 'US and UK stitch names', <>The same word means two stitches: a UK double crochet (dc) is a US single crochet (sc). The US / UK switch at the top of the <Link to="/editor">Editor</Link> rewrites a pattern; <Link to="/settings">Settings</Link> decides which names the app itself uses, and which the designers write.</>],
  ['print', 'Printing', <>Open the pattern. In the Editor, “Print the pattern” is in the menu with the three dots; in the Chart, “Print the chart” is at the top. Most designers have a Print button beside their pattern too.</>],
  ['3d', '3D', <>Open the pattern and choose 3D at the top, beside Editor and Chart.</>],
  ['new', 'New', <>A part of the app that has been checked by the app itself but not yet tried in yarn. Sizes there are estimates.</>],
];

export default function NotationGuide() {
  const [params] = useSearchParams(), at = params.get('at');
  useEffect(() => { if (at) document.getElementById(at)?.scrollIntoView({ block: 'start' }); }, [at]);
  return (
    <Page>
      <PageHeader
        title="Help and words"
        description="What the words mean, where things are, and how patterns are written in this app."
        actions={<Link className={buttonClass('primary')} to="/editor">Open the Editor</Link>}
      />
      <div className="guide">
        <ul className="guide-toc">{TOC.map(([id, t]) => <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); }}>{t}</a></li>)}</ul>

        <h2 id="words">Words and where things are</h2>
        <dl className="guide-words">
          {WORDS.map(([id, word, what]) => <div key={id} id={id} data-asked={at === id || undefined}><dt>{word}</dt><dd>{what}</dd></div>)}
        </dl>
        <h2 id="start">How to write a pattern</h2>
        <p>Patterns here are written the way printed patterns are, one round per line. The app reads every stitch, checks the counts, and draws the chart and the 3D preview from the same text.</p>
        <pre>{`title: My flat circle
terms: US
yarn: worsted
hook: 5.0mm

Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)`}</pre>
        <p>Each round starts with its label (<code>Rnd 3:</code>), lists what to work, and may end with the stitch count in brackets. When the count you wrote and the count the round really makes disagree, the Editor says so on that round.</p>

        <h2 id="top">The lines at the top</h2>
        <p>Lines of the form <code>name: value</code> before the first round describe the pattern. None is required.</p>
        <table>
          <tbody>
            <tr><td>title:</td><td>The pattern's name.</td></tr>
            <tr><td>terms: US</td><td>US or UK stitch names (UK: <code>dc</code> means US <code>sc</code>, <code>tr</code> means US <code>dc</code>, and so on). The Editor's US / UK switch rewrites the whole pattern for you.</td></tr>
            <tr><td>yarn:, hook:</td><td>What you work it in, as you would write it on a pattern.</td></tr>
            <tr><td>colors:</td><td>The colours, each with a letter: <code>colors: A Cream; B Sage; C Clay</code>.</td></tr>
            <tr><td>notation: 2</td><td>New patterns carry this line. It means that after you join a round with a slip stitch, the hook is on that join stitch, so “sc in next st” goes into the stitch after it, as most crocheters read it. Older patterns without the line still open exactly as before; the Editor offers to update them.</td></tr>
            <tr><td>params:</td><td>Which typical stitch sizes the shape checks use (for example <code>params: thread-10_1.5mm</code> for crochet cotton no. 10). Without it, the yarn chosen in Settings is used.</td></tr>
          </tbody>
        </table>
        <p>A line starting with <code>#</code> is a note to yourself and is ignored.</p>

        <h2 id="rounds">Rounds and rows</h2>
        <ul>
          <li><code>Rnd 4:</code> (also <code>Round 4:</code>) is worked in the round without turning. Rounds are numbered 1, 2, 3… with no gaps.</li>
          <li><code>Row 2:</code> is worked flat; the work is turned between rows for you.</li>
          <li><code>Rnds 6-10:</code> repeats the same instruction for each round of the range.</li>
          <li><code>Foundation: ch 20.</code> is a starting chain before row or round 1.</li>
          <li>A round may run over several lines; it ends where the next label starts.</li>
          <li><code>join</code> means “sl st in first st”. A round without a join is a spiral.</li>
        </ul>

        <h2 id="stitches">Stitch names</h2>
        <table>
          <tbody>
            <tr><td>ch 5</td><td>five chains</td></tr>
            <tr><td>sl st</td><td>slip stitch</td></tr>
            <tr><td>sc, hdc, dc, tr, dtr</td><td>the usual stitches (US names)</td></tr>
            <tr><td>inc, dec</td><td>two sc in one stitch; sc two together</td></tr>
            <tr><td>dc3tog</td><td>three dc worked together (any stitch and number)</td></tr>
            <tr><td>3-dc cl, bobble, puff, popcorn</td><td>clusters and bobbles</td></tr>
            <tr><td>picot, ch-4 picot</td><td>a picot on the stitch just made</td></tr>
            <tr><td>shell, v-st</td><td>5 dc in one place; (dc, ch 1, dc) in one place</td></tr>
            <tr><td>fpdc, bpdc, sc blo, sc flo</td><td>post stitches; back or front loop only</td></tr>
          </tbody>
        </table>

        <h2 id="places">Where a stitch goes</h2>
        <ul>
          <li><code>5 sc</code> means one sc in each of the next 5 stitches.</li>
          <li><code>3 dc in next st</code> puts all three into one stitch; <code>15 dc in ring</code> into the ring.</li>
          <li><code>sc in next ch-3 sp</code> goes into the next space made of 3 chains; <code>sk 2</code> skips two stitches.</li>
          <li><code>(3 dc, ch 2, 3 dc) in next ch-2 sp</code>: everything in the brackets goes into that one place.</li>
          <li><code>same st</code>, <code>same sp</code>: the place you just used.</li>
          <li><code>dc in next st of Rnd 2</code> works down into an earlier round (spike stitches, overlays).</li>
        </ul>

        <h2 id="repeats">Repeats</h2>
        <ul>
          <li><code>*sc, inc* x6</code> works the part between the stars six times in all.</li>
          <li><code>*sc, ch 3, sk 1; rep from * 7 more times</code> works it eight times in all.</li>
          <li><code>*…* around</code> repeats until the round is used up.</li>
        </ul>

        <h2 id="spaces">Chain spaces and rings</h2>
        <ul>
          <li>Chains made inside a round become a chain space that the next round can work into (<code>ch-3 sp</code>).</li>
          <li><code>ch 3 (counts as dc)</code> at the start of a round is a turning chain that counts as a stitch.</li>
          <li><code>mr</code> is a magic ring; <code>ch 6, join to form ring</code> a chain ring.</li>
        </ul>

        <h2 id="counts">Stitch counts</h2>
        <p>The count at the end of a round is checked: <code>(18)</code> counts stitches, <code>(16 dc, 16 ch-1 sps)</code> counts dc and spaces of one chain. Chains and slip stitches are not stitches in a count, unless a turning chain counts as one.</p>

        <h2 id="colours">Colours</h2>
        <p>Name the colours at the top (<code>colors: A Cream; B Sage</code>), then write <code>Rnd 3 (B):</code> for a round worked in B, or <code>change to B</code> in the middle of a round. The chart, the counter and the yarn amounts follow the changes.</p>

        <h2 id="sewing">Sewing parts on: stuffed animals</h2>
        <p>A stuffed animal is several pieces worked in rounds and sewn together. After the pieces, one line for each part says where it goes, by the stitches of the piece it is sewn to. The 3D view puts the animal together from these lines, and the checks tell you when an edge does not fit its place or two parts meet. A line makes no stitch, so the counts stay as they are. The <Link to={navByKey.animals.path}>{navByKey.animals.label}</Link> page writes all of this for you.</p>
        <ul>
          <li><strong>Hold it.</strong> <code>hold Body: Rnd 1 at the bottom, st 19 of Rnd 9 at the front.</code> says how the piece stands that the others are sewn to.</li>
          <li><strong>An open edge, stuffed.</strong> <code>sew Snout to Body: over Rnds 8-10, centred on st 19 of Rnd 9.</code></li>
          <li><strong>Pressed flat, its edge sewn shut</strong> (ears, wings): <code>sew Left ear to Body: flat, from st 9 of Rnd 16 to st 22 of Rnd 13, pointing up.</code> For a stuffed part whose edge is sewn shut write <code>edge shut</code> in place of <code>flat</code>.</li>
          <li><strong>Edge to edge</strong> (a head on a neck): <code>sew Head to Body: edge to edge.</code> <strong>Laid on flat</strong> (a patch): <code>sew Belly to Body: laid flat, centred on st 19 of Rnd 6.</code></li>
          <li><strong>Which way it points:</strong> <code>pointing up</code>, <code>down</code>, <code>forwards</code>, <code>backwards</code> or <code>out</code>, or two of them with <code>and</code>.</li>
          <li><strong>The face.</strong> <code>eyes on Body: 7 mm, between Rnds 11 and 12, either side of sts 16-22.</code> and <code>mouth on Snout: in K, from st 4 of Rnd 2 to st 6 of Rnd 2.</code> A colour letter names the thread; write <code>stitched in K</code> for eyes that are embroidered.</li>
        </ul>
        <pre>{`notation: 2
colors: A Pink #f0b5b0; B Rose #df8b8a; K Black #2a2624
piece Body:
Rnd 1 (A): mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
Rnd 4: *2 sc, inc* x6. (24)
Rnd 5: *3 sc, inc* x6. (30)
Rnd 6: *4 sc, inc* x6. (36)
Rnds 7-12: sc in each st around. (36)
Rnd 13: *4 sc, dec* x6. (30)
Rnd 14: *3 sc, dec* x6. (24)
Rnd 15: *2 sc, dec* x6. (18)
Rnd 16: *sc, dec* x6. (12)
Rnd 17: dec x6, fasten off. (6)
piece Snout:
Rnd 1 (B): mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: sc in each st around, fasten off. (12)
piece Ear:
Rnd 1 (A): mr, 4 sc in ring. (4)
Rnd 2: *sc, inc* x2. (6)
Rnd 3: *2 sc, inc* x2, fasten off. (8)
make Body: Body.
make Snout: Snout.
make Left ear: Ear.
make Right ear: Ear.
hold Body: Rnd 1 at the bottom, st 19 of Rnd 9 at the front.
sew Snout to Body: over Rnds 8-10, centred on st 19 of Rnd 9.
eyes on Body: 7 mm, between Rnds 11 and 12, either side of sts 16-22.
sew Left ear to Body: flat, from st 9 of Rnd 16 to st 22 of Rnd 13, pointing up.
sew Right ear to Body: flat, from st 5 of Rnd 16 to st 10 of Rnd 13, pointing up.`}</pre>

        <h2 id="lace">Knots, cords and joins</h2>
        <p>A few things from Irish crochet and lace, each with an example you can paste into the Editor.</p>
        <ul>
          <li><strong>Clones knot.</strong> <code>ch 5, clones knot (10 wraps)</code>: draw the last chain out long, wrap the yarn round it 10 times, draw through all the wraps, and catch the knot down with a slip stitch in that chain. Write the chains right before each knot. The number of wraps may be left out.</li>
        </ul>
        <pre>{`Rnd 1: ch 8, join to form ring.
Rnd 2: ch 1, 16 sc in ring, join. (16)
Rnd 3: *ch 5, clones knot (10 wraps), ch 2, sk next st, sc in next st* x8, join.`}</pre>
        <ul>
          <li><strong>Working over another piece's chain.</strong> <code>5 sc working over next ch-7 sp of Rnd 2 of Wheel 1</code> encloses a chain loop of another piece in the stitches: the two pieces are joined by it. It works with any chain space (<code>working over next ch-5 sp</code>, <code>working over each ch-3 sp around</code>).</li>
        </ul>
        <pre>{`notation: 2
piece Wheel:
Rnd 1: mr, ch 1, 6 sc in ring, join. (6)
Rnd 2: *sc in next st, ch 7* x6, join. (6 sc, 6 ch-7 sps) Fasten off.
piece Bar:
Rnd 1: ch 3, 5 sc working over next ch-7 sp of Rnd 2 of Wheel 1, ch 3.
make Wheel 1: Wheel.
make Bar 1: Bar.`}</pre>
        <ul>
          <li><strong>Over a cord or a ring.</strong> <code>Rnd 5 (over cord):</code> works every stitch of the round over a padding cord as well; <code>Rnd 5 (over ring):</code> over a ring or hoop. In the middle of a round, <code>working over cord</code> takes the cord up and <code>drop cord</code> puts it down; it stays in the stitches from round to round until you drop it. The stitches are marked in the pattern; the shape checks and the 3D view do not yet allow for the cord.</li>
        </ul>
        <pre>{`Rnd 1: mr, 6 sc in ring, join. (6)
Rnd 2 (over ring): ch 1, 2 sc in each st around, join. (12)
Rnd 3: ch 1, working over cord, sc in each st around, drop cord, join. (12)`}</pre>

        <h2 id="checks">What the checks mean</h2>
        <ul>
          <li><strong>Errors</strong> stop the pattern being drawn: a count that does not match, a stitch with nowhere to go, a repeat that does not fit.</li>
          <li><strong>Warnings</strong> are things worth a look, such as stitches left unworked at the end of a round.</li>
          <li><strong>Flat, cups, ruffles</strong> come from comparing each round's length with the room it has, using typical stitch sizes. They are estimates, not measurements: lace in particular often lies flat only after blocking. A swatch in your own yarn is the real test.</li>
        </ul>
        <p className="muted small">This guide covers the everyday parts. The full rules, including joined motifs and borders, are in the notation specification in the app's source code.</p>
      </div>
    </Page>
  );
}
