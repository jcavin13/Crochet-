// The Stuffed view's words and controls (core/sim/stuff.ts; physics.md §7.5): how firm, what the
// estimate rests on, and why a piece that does not close is not shown stuffed.
import { GATHER_MAX, STUFFED_STRETCH, type Firmness, type OpenReason, type StuffOptions, type StuffReport } from '@/core/sim';
import { Button, Card, SegmentedControl } from '@/ui';

/** What the person chose for the Stuffed view. */
export interface StuffChoice { firm: Firmness; /** show an open piece as if its last round were sewn onto something flat */ sewn: boolean }
export const STUFF0: StuffChoice = { firm: 'firm', sewn: false };
export const stuffOptions = (c: StuffChoice, source?: string): StuffOptions => ({ stretch: STUFFED_STRETCH[c.firm], sewn: c.sewn, ...(source && FROM_A_WISH.test(source) ? { asWorked: true } : {}) });
/** The `source:` line of patterns whose uneven rounds are there to bend a part (core/anything). */
const FROM_A_WISH = /^generated \(from a (drawing|3D model)\)/;

const pct = (f: Firmness) => `${Math.round(100 * STUFFED_STRETCH[f])} %`;
/** The label in the view. */
export const STUFFED_LABEL = 'Estimated stuffed shape. How much your fabric stretches has not been measured.';
export const FIRM_OPTIONS = (['light', 'firm'] as const).map((value) => ({
  value, label: value === 'light' ? 'Light' : 'Firm', title: `Filled until the stitches are ${pct(value)} longer on average (assumed, not measured)`,
}));

/** Why a piece has no stuffed shape, in one plain sentence. */
export function openReasonText(reason: OpenReason, stitches?: number): string {
  switch (reason) {
    case 'rows': return 'This piece is worked in rows, so it has no inside to stuff.';
    case 'start': return stitches ? `This piece starts round a ring of ${stitches} chains, which leaves a hole in the middle, so it would not hold stuffing.`
      : 'The stuffed shape is only worked out for pieces that start from a magic ring, a small ring of chains, or round both sides of a chain, and this one does not.';
    case 'lace': return 'This piece has chain loops, so stuffing would come out through the holes.';
    case 'open': return `This piece is open at the end (${stitches ?? 'many'} stitches; up to ${GATHER_MAX} can be drawn shut with the yarn end), so it does not hold stuffing by itself.`;
    case 'order': return 'The stuffed shape needs rounds worked one into the next; here some stitches are worked elsewhere, so it is not shown.';
  }
}

/** In place of the 3D stage when the piece does not close. */
export function NotStuffable({ reason, stitches, onSewn }: { reason: OpenReason; stitches?: number; onSewn?: () => void }) {
  return (
    <div className="sim-large" role="note" data-testid="sim-not-stuffable">
      <p>{openReasonText(reason, stitches)}</p>
      {reason === 'open' && onSewn && <Button variant="primary" onClick={onSewn}>Show it sewn onto something flat</Button>}
    </div>
  );
}

const cm = (mm: number) => (mm / 10).toFixed(1);
/** "about 6.8 cm across, 6.9 cm tall" */
export const stuffedSize = (r: StuffReport) => (r.toy ? `about ${cm(r.height)} cm tall, ${cm(r.width)} cm wide and ${cm(r.toy.depth)} cm deep, everything counted` : `about ${cm(r.width)} cm across, ${cm(r.height)} cm tall${r.bodies > 1 ? ` (the ${r.bodies} pieces side by side)` : ''}`);
/** What else there is to say about this stuffed shape. */
export function stuffedNotes(r: StuffReport): string[] {
  const out: string[] = [];
  if (r.toy) {
    out.push('Every part is shaped by itself and then set where its sewing line says. How it bends at the seam is assumed: sewn on by hand, a part leans a little more or less.');
    out.push('Drawn as if worked tightly: no stuffing shows between the stitches.');
    if (r.leftOut.length) out.push(`Not shown: ${r.leftOut.map((n) => n.toLowerCase()).join(', ')}. Only parts worked in rounds without chain loops are placed.`);
    return out;
  }
  if (r.sewn) out.push('The open end is drawn as if it were sewn onto something flat.');
  if (r.leftOut.length) out.push(`Not shown: ${r.leftOut.map((n) => n.toLowerCase()).join(', ')}. It does not close by itself, and only parts worked in plain rounds all round a stuffed body, or in plain rows on its open edge, are placed on it.`);
  if (r.packed) out.push('Packed filling holds a wide flat underside nearly flat. How firmly it does so is assumed, not measured.');
  const hangs = r.hung.filter((n) => !r.bunched.includes(n)), names = (v: string[]) => v.map((n) => n.toLowerCase()).join(' and ');
  if (hangs.length) out.push(`The ${names(hangs)} ${hangs.length === 1 ? 'hangs' : 'hang'} as the stitch counts ask, outside the body. The weight of the fabric is not counted, so in life the edge sits a little lower.`);
  if (r.flaps.length) out.push(`The ${names(r.flaps)} ${r.flaps.length === 1 ? 'goes' : 'go'} straight on from the edge, with its curve. Weight, what is inside, and the curl of the fabric are not counted, so in life the sides may curl in or out.`);
  if (r.bunched.length) out.push(`The ${names(r.bunched)} ${r.bunched.length === 1 ? 'is' : 'are'} too narrow to pass over the body below, so the fabric bunches up at the join.`);
  if (r.crossings) out.push(`The fabric passes through itself in ${r.crossings} ${r.crossings === 1 ? 'place' : 'places'} here; in life it would press against itself instead.`);
  return out;
}

export function FirmnessControl({ choice, onChange }: { choice: StuffChoice; onChange: (c: StuffChoice) => void }) {
  return <SegmentedControl<Firmness> label="Stuffing" value={choice.firm} onChange={(firm) => onChange({ ...choice, firm })} options={FIRM_OPTIONS} />;
}

/** The 3D page's card for the Stuffed view, in place of the Shape card. */
export function StuffedCard({ choice, onChange, report }: { choice: StuffChoice; onChange: (c: StuffChoice) => void; report?: StuffReport }) {
  return (
    <Card>
      <h2 className="ui-card__title">Stuffed shape</h2>
      <FirmnessControl choice={choice} onChange={onChange} />
      {report && <p className="small" data-testid="sim-stuffed-size">{`${stuffedSize(report).replace(/^a/, 'A')}.`}</p>}
      {report && stuffedNotes(report).map((n) => <p key={n} className="small">{n}</p>)}
      <p className="small muted">
        The filling pushes evenly from inside until the stitches are {pct(choice.firm)} longer on average. Light ({pct('light')}) and firm ({pct('firm')})
        are assumed until stuffed swatches are measured. The rounded shape depends little on the yarn&rsquo;s stiffness; whether a ball comes out a
        little squat or a little tall depends on how much more easily your fabric stretches along the rounds than up them.
      </p>
    </Card>
  );
}
