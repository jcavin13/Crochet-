/** What a hat is not for, only where it is true of the hat on the page: in one line under the picture, whole on request, above the pattern and on paper. */
import { headSize, tiesAllowed, type HatPlan } from '@/core/hat';
import { Icon } from '@/ui';

export interface Care { key: string; short: string; whole: string }

/** A baby's hat, a child's hat with flaps, and ties; every other hat has nothing to be warned of. The words are those at the end of the pattern (core/hat/plan.ts). */
export function careOf(p: HatPlan): Care | undefined {
  const d = p.design;
  if ((d.headCm === undefined && headSize(d.size).baby) || p.headCm < 46.5) return {
    key: 'baby', short: 'Baby: no ties or loose parts, off for sleep.',
    whole: `For a baby: no ties, cords, buttons or pompoms that can come off, and take the hat off for sleep.${p.flaps ? ' A cord at the neck can strangle.' : ''}`,
  };
  if (!p.flaps) return undefined;
  if (!tiesAllowed(d)) return { key: 'child', short: 'For a child: no ties. A cord can strangle.', whole: 'For a child: no ties or cords on the flaps. A cord at the neck can strangle.' };
  if (p.flaps.ties) return { key: 'ties', short: 'Ties can strangle a child: 14 and over only.', whole: 'Ties are for people of 14 and over only: a cord at the neck can strangle a child.' };
  return undefined;
}

export const CareBox = ({ care }: { care: Care }) => <p className="ht-care"><Icon name="alert" size={18} /> <span>{care.whole}</span></p>;
