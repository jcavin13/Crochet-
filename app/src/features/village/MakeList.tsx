/** Everything to make for this village: each piece with its pattern, how many, the yarn of all together, and the way to paper. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { textTermsOf } from '@/app/TermsNote';
import { TermsSwitch } from '@/app/pageTerms';
import { toastWhenSaved } from '@/app/savedToast';
import type { GeneratorCall } from '@/app/frozen/key';
import type { PieceDesign, Village } from '@/core/village';
import { copyText, saveDesignText } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { Badge, Button, Icon, Menu, toast } from '@/ui';
import { amount, Booklet, CutSheet } from './Booklet';
import { itemsOf, stitchesOf, yarnOfAll, type Item } from './needs';
import { Reading } from './Reading';
import { inTerms } from './terms';
import type { Workbench } from './useBuilt';
import { LED, PLACED, sizeWords, whatWords } from './words';

/** What a saved pattern keeps beside its text. An animal opens again on the animals' page; a pattern of one's own is left as it is. */
const callOf = (d: PieceDesign, terms: 'US' | 'UK'): GeneratorCall | undefined => (d.what === 'text' ? undefined : d.what === 'animal' ? { generator: 'animal', input: { design: d.animal, terms } } : { generator: 'village', input: { design: d, terms } });

export function MakeList({ village, bench, terms, onShow, picture }: { village: Village; bench: Workbench; terms: 'US' | 'UK'; onShow: (piece: number) => void; picture: () => HTMLCanvasElement | null }) {
  const navigate = useNavigate(), items = useMemo(() => itemsOf(village, bench.made), [village, bench.made, bench.waiting]), yarn = useMemo(() => yarnOfAll(items), [items]), [open, setOpen] = useState<number | null>(null), [paper, setPaper] = useState<string | null>(null); // eslint-disable-line react-hooks/exhaustive-deps
  const things = items.reduce((s, i) => s + i.count, 0), done = bench.waiting === 0;
  useEffect(() => { setOpen(null); }, [village.title]);
  const keep = (i: Item) => saveDesignText(inTerms(i.design, i.text, terms), { call: callOf(i.design, terms) }), go = (i: Item, feature: string) => navigate(patternHref(feature, keep(i)));
  const all = () => { const ids = items.map(keep); void toastWhenSaved(ids[ids.length - 1], `${items.length === 1 ? 'The pattern is' : `All ${items.length} patterns are`} in My patterns`, { action: { label: 'Look', onClick: () => navigate('/library') } }); };
  const print = () => { const c = picture(); if (!done) { toast('Some pieces are still being worked out. Try again in a moment.'); return; } let url = ''; if (c) { const k = Math.min(1, 1400 / Math.max(c.width, c.height)), s = document.createElement('canvas'); s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height); url = s.toDataURL('image/jpeg', 0.9); } setPaper(url); };
  return (
    <section className="ui-card vi-list" aria-label="Everything to make" aria-busy={!done || undefined}>
      <div className="vi-list__head"><h2 className="ht-h2">Everything to make</h2><TermsSwitch page="village" label="Patterns written in" value={terms} /></div>
      <p className="ht-note">{items.length} {items.length === 1 ? 'pattern' : 'patterns'} for {things} {things === 1 ? 'piece' : 'pieces'}{done && `, ${stitchesOf(items).toLocaleString('en')} stitches in all`}. You need not make them all at once.</p>
      <ul className="vi-items">{items.map((i) => { const on = open === i.piece, problems = i.built?.problems ?? []; return (
        <li key={i.piece} className="vi-item" data-what={i.design.what}>
          <div className="vi-item__row">
            <button type="button" className="vi-item__name" aria-expanded={on} onClick={() => setOpen(on ? null : i.piece)}><Icon name={on ? 'chevron-down' : 'chevron-right'} size={18} /><span><b>{i.count > 1 && `${i.count} x `}{i.design.title}</b>
              <span className="vi-item__say">{i.error ? i.error : i.built ? `${sizeWords(i.design, i.built.plan.size)}. ${whatWords(i.design)}, ${i.built.stitches.toLocaleString('en')} stitches${i.count > 1 ? ' each' : ''}` : 'Working it out…'}</span></span></button>
            <Menu label={`Open ${i.design.title} in…`} items={[
              { label: 'Editor', icon: 'edit', onSelect: () => go(i, 'editor') }, { label: 'Counter', icon: 'counter', onSelect: () => go(i, 'counter') }, { label: '3D view', icon: 'cube', onSelect: () => go(i, 'sim') }, { label: 'Chart', icon: 'chart', onSelect: () => go(i, 'chart') },
              'separator', { label: 'Look at it in the village', icon: 'search', onSelect: () => onShow(i.piece) }, { label: 'Copy the pattern', icon: 'copy', onSelect: () => copyText(inTerms(i.design, i.text, terms)) },
            ]} />
          </div>
          {on && <div className="vi-item__pattern">
            <div className="ht-btns"><Button size="sm" variant="primary" icon="counter" onClick={() => go(i, 'counter')}>Crochet it with the counter</Button><Button size="sm" icon="edit" onClick={() => go(i, 'editor')}>Editor</Button><Button size="sm" icon="cube" onClick={() => go(i, 'sim')}>3D</Button>
              {i.built && (problems.length ? <Badge tone="error" dot>{problems[0]}</Badge> : <Badge tone="ok" dot>Checked: the stitches count out</Badge>)}</div>
            {i.design.what === 'text' && textTermsOf(i.text) !== terms && <p className="ht-note" data-terms-note>Shown in {terms} terms, written in {textTermsOf(i.text)}.</p>}
            <Reading text={inTerms(i.design, i.text, terms)} />
            {!!i.built?.plan.cut?.length && <details className="vi-cuts"><summary>The card form to cut out</summary><p className="ht-note">Printed at true size with the booklet. Measure your finished walls first: if they came out larger or smaller, print the card in that proportion.</p><div className="vi-cuts__row">{i.built.plan.cut.map((c) => <CutSheet key={c.name} part={c} title={i.design.title} />)}</div></details>}
          </div>}
        </li>); })}</ul>
      <h3 className="ht-h2">Yarn for all of it</h3>
      {done ? <div className="vi-yarns">{[...new Set(yarn.map((y) => y.weight))].map((w) => { const of = yarn.filter((y) => y.weight === w); return <div key={w}><p><b>{of[0].label}</b>, {of[0].hook} mm hook</p><ul>{of.map((y) => <li key={y.hex}><span className="an-ink"><i style={{ background: y.hex }} aria-hidden="true" /></span><span>{y.name}</span><span className="vi-yarns__much">{amount(y)}</span></li>)}</ul></div>; })}</div> : <p className="ht-note">Added up when every piece is there.</p>}
      <p className="ht-note">Also: stuffing for whatever is stuffed, thin card, fabric stiffener or sugar water, tracing paper for the windows, LED tea lights. {PLACED}</p>
      <p className="an-warn"><Icon name="alert" size={18} /> <span>{LED} Not toys for children under 3: beads, bobbles and small parts can come off.</span></p>
      <div className="ht-btns"><Button variant="primary" icon="pattern" disabled={!done} onClick={print}>Print it as a booklet</Button><Button icon="library" disabled={!done} onClick={all}>Save all patterns to My patterns</Button></div>
      {paper !== null && <Paper mark="an-printing" onDone={() => setPaper(null)}><Booklet title={village.title} items={items} yarn={yarn} picture={paper} terms={terms} /></Paper>}
    </section>
  );
}
