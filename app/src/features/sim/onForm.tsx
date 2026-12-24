// The "On a form" view's words and controls (core/sim/onForm.ts; physics.md §7.8): which form fits, how the lace lies on it, and why a pattern is not shown this way.
import type { Graph, Pattern } from '@/core/graph';
import { parseForms, type FormSpec } from '@/core/form/shape';
import type { ParamSet } from '@/core/params';
import type { FormFit, FormOptions, FormReport, NoForm } from '@/core/sim';
import { categoryKey, diameterFor } from '@/core/yarn';
import { Card } from '@/ui';
import { roundNames } from './onBall';

/** A form whose colour nobody chose: pale card where all the thread is dark or blue, else a quiet blue-grey, on which light thread shows. */
export function formColor(pattern: Pattern): string {
  const used = pattern.meta.palette ?? [], dark = (hex: string) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); return 0.3 * r + 0.59 * g + 0.11 * b < 130 || b > r + 25; };
  return used.length && used.every((c) => dark(c.hex ?? '#ffffff')) ? '#d9cdb6' : '#7f93a3';
}
/** The forms a pattern names in its header, or null. */
export function formOptions(pattern: Pattern, params: ParamSet): FormOptions | null {
  const said = (pattern.meta.extra as Record<string, string> | undefined)?.form, forms = said ? parseForms(said) : undefined;
  return forms ? { forms, thread: diameterFor(categoryKey(params.yarn_weight)) } : null;
}
export const formLabel = (jar?: boolean): string => `Shown on its ${jar ? 'jar' : 'form'}. Estimated: how your thread stretches is not measured.`;

/** Why a pattern is not shown on a form, in one plain sentence. */
export function noFormText(reason: NoForm): string {
  switch (reason) {
    case 'none': return 'This pattern does not name a form. A line such as "form: cone, 80 mm wide, 125 mm high" above the first round does.';
    case 'names': return 'The line "form:" has to name every piece of this pattern, each by its name.';
    case 'rows': return 'A piece worked in rows does not go round a form.';
    case 'start': return 'Lace for a form begins with a magic ring at its tip; for a jar, with a ring of chains that goes round it.';
    case 'round': return 'The line "form:" names a last round that this pattern does not have.';
  }
}
export const NotOnAForm = ({ reason }: { reason: NoForm }) => <div className="sim-large" role="note" data-testid="sim-no-form"><p>{noFormText(reason)}</p></div>;

const cm = (mm: number) => (mm / 10).toFixed(1).replace(/\.0$/, ''), pct = (v: number) => `${Math.round(100 * v)} %`;
const SIZE = (f: FormSpec): string => {
  switch (f.kind) {
    case 'cone': return `a cone ${cm(f.wide!)} cm wide and ${cm(f.high!)} cm high`;
    case 'bell': return `a ball of ${cm(f.ball!)} cm in a cone, together ${cm(f.high!)} cm high and ${cm(f.wide!)} cm wide at the foot`;
    case 'egg': return `the ${f.end} end of an egg ${cm(f.wide!)} cm across and ${cm(f.high!)} cm long`;
    case 'jar': return `a straight jar ${cm(f.around!)} cm round`;
    case 'doll': return `a ball of ${cm(f.ball!)} cm on a cone, together ${cm(f.high!)} cm high and ${cm(f.wide!)} cm wide at the foot`;
    case 'flat': return 'the table';
  }
};
const round = (r: FormReport) => r.parts.filter((p) => p.named.kind !== 'flat');
/** "It fits a cone 8 cm wide and 12.5 cm high." */
export function formSize(r: FormReport): string {
  const ps = round(r), [a, b] = ps;
  if (ps.length === 2 && a.named.kind === 'egg' && b.named.kind === 'egg') { const size = (k: (f: FormSpec) => number) => (k(a.fits) + k(b.fits)) / 2; return `It fits an egg ${cm(size((f) => f.wide!))} cm across and ${cm(size((f) => f.high!))} cm long.`; }
  return `It fits ${ps.map((p) => `${SIZE(p.fits)}${p.tall ? ` and covers ${cm(p.tall)} cm of its height` : ''}`).join(', and ')}.`;
}
/** What else there is to say about the lace on its form. */
export function formNotes(r: FormReport, g: Pick<Graph, 'rounds' | 'pieces'>): string[] {
  const out: string[] = [];
  for (const p of round(r)) {
    const off = 100 * (p.size - 1), at = (k: number) => p.rounds.find((x) => x.round === k)!, most = Math.max(0, ...p.narrow.map((k) => Math.max(at(k).stretch, at(k).along ?? 0)));
    if (Math.abs(off) >= 3) out.push(`That is ${Math.abs(off).toFixed(1)} % ${off > 0 ? 'larger' : 'smaller'} than the form the pattern names.`);
    if (p.narrow.length) out.push(`${roundNames(g, p.narrow)} ${p.narrow.length === 1 ? 'pulls' : 'pull'} tight (up to ${pct(most)}) while the rest is only just taut: too narrow for ${p.narrow.length === 1 ? 'its' : 'their'} place on the form.`);
    if (p.full.length) out.push(`${roundNames(g, p.full)} ${p.full.length === 1 ? 'is' : 'are'} squeezed: too full for ${p.full.length === 1 ? 'its' : 'their'} place on the form.`);
  }
  if (!out.length) out.push(range(round(r)));
  if (round(r).some((p) => p.flare !== undefined && p.named.kind !== 'jar')) out.push('The edge past the foot is drawn as it would be pinned out: as far as its stitches reach without waves, at most 50 degrees from upright.');
  return out;
}
const range = (ps: FormFit[]): string => { const lo = Math.max(...ps.map((p) => p.from / p.size)), hi = Math.min(...ps.map((p) => (p.to === null ? 1 : p.to / p.size))); return `A form ${Math.max(1, Math.round(100 * (1 - lo)))} % smaller leaves it hanging loose; one more than ${Math.max(1, Math.round(100 * (hi - 1)))} % larger stretches some round by more than 10 %.`; };

export function FormToggle({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  return <label className="sim-check small"><input type="checkbox" checked={shown} onChange={(e) => onChange(e.target.checked)} /> Show the form</label>;
}

/** The 3D page's card for "On a form", in place of the Shape card. */
export function FormCard({ report, graph, shown, onShown }: { report?: FormReport; graph: Pick<Graph, 'rounds' | 'pieces'>; shown: boolean; onShown: (shown: boolean) => void }) {
  return (
    <Card>
      <h2 className="ui-card__title">On a form</h2>
      <FormToggle shown={shown} onChange={onShown} />
      {report && <p className="small" data-testid="sim-form-size"><strong>{formSize(report)}</strong> Estimated: how your thread stretches is not measured.</p>}
      {report && formNotes(report, graph).map((n) => <p key={n} className="small">{n}</p>)}
      <p className="small muted">
        That is the size at which the stitches are stretched by about 2 % on average{report?.parts.some((p) => p.named.kind === 'jar') ? '' : ', with the last round on the form held at its foot'}. Whether the lace
        keeps its shape without the form depends on the stiffener, which is not part of this.
      </p>
    </Card>
  );
}
