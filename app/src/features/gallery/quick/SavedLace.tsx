/** The quick drawing of a saved lace ball or ornament in its own colours, from the designers' own drawings. Loaded only when somebody has saved one. */
import { useMemo } from 'react';
import { sketchBall, type BallDesign } from '@/core/ball';
import { sketchForm, type FormDesign } from '@/core/form';
import { BallPicture } from '@/features/balls/BallPicture';
import { cleanDesign as cleanBall } from '@/features/balls/state';
import { balloonFor } from '@/features/balls/words';
import { FormPicture } from '@/features/ornaments/FormPicture';
import { cleanDesign as cleanForm } from '@/features/ornaments/state';
import type { SavedDesign } from '@/store/types';

export default function SavedLace({ saved }: { saved: SavedDesign }) {
  const input = saved.input as { design?: unknown; balloon?: string; paint?: string } | undefined, isBall = saved.generator === 'ball';
  const made = useMemo(() => {
    try {
      if (isBall) { const d: BallDesign | null = cleanBall(input?.design); return d && <BallPicture plan={sketchBall(d)} balloon={input?.balloon ?? balloonFor(d.color.hex, 0, d.second?.hex)} />; }
      const d: FormDesign | null = cleanForm(input?.design); return d && <FormPicture plan={sketchForm(d)} paint={input?.paint ?? '#7f93a3'} />;
    } catch { return null; }
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="pic-quick" data-kind="lace">{made}</span>;
}
