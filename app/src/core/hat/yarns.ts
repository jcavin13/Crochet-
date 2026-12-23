/** Yarns offered for hats: those of the app that are thick enough, and two thicker ones worked out from worsted. */
import { paramsFromGauge } from '../amigurumi';
import { paramSetById, paramsFile, type ParamSet } from '../params';

/** Typical sc in 10 cm of the thicker yarns: the same estimates as the blanket designer's. */
const THICK: readonly [id: string, label: string, weight: string, hook: number, sts: number][] = [
  ['bulky-5_6.5mm', 'Bulky (CYC 5), 6.5 mm hook', 'bulky-5', 6.5, 11],
  ['superbulky-6_9mm', 'Super bulky (CYC 6), 9 mm hook', 'superbulky-6', 9, 7.5],
];

let sets: ParamSet[] | undefined;
export function hatYarns(): readonly ParamSet[] {
  if (sets) return sets;
  const base = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0], sc = base.stitches.sc;
  return sets = [
    ...paramsFile.sets.filter((s) => !/thread/.test(s.yarn_weight)),
    ...THICK.map(([id, label, yarn_weight, hook, sts]): ParamSet => ({
      ...paramsFromGauge({ stitches: sts, rows: (sts * sc.width) / sc.height }, 'sc', base, hook), id, label, yarn_weight,
      provenance: `Scaled from ${base.label} to a typical ${sts} sc in 10 cm (an estimate: check your gauge).`,
    })),
  ];
}

/** A yarn of the hat designer, or any other of the app. */
export const hatYarn = (id: string): ParamSet | undefined => hatYarns().find((s) => s.id === id) ?? paramSetById(id);
