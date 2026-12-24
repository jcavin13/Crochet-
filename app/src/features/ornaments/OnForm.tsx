/** The lace on its form in the app's own "On a form" view, in place of a picture (loaded when it is needed). */
import { Layers, type Laid } from '@/features/balls/OnBall';

export default function OnForm({ laid, paint, bare, inks, onSettled }: { laid: Laid; /** the form's colour */ paint: string; /** the lace alone */ bare: boolean; inks: { mark: string; color: { name: string; hex: string } }[]; onSettled?: (key: string) => void }) {
  return <Layers laid={laid} on={{ view: { form: true, formQuick: true, formColor: bare ? false : paint }, settled: (s) => !!s.form }} inks={inks} onSettled={onSettled} />;
}
