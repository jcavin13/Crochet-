// Settings (#/settings; the old #/about redirects here): appearance and stitch terms, yarn and
// gauge (default stitch sizes, units, My yarns), your data, help, and about this app.
import { Link } from 'react-router-dom';
import { Card, Icon, Page, PageHeader, Section, SegmentedControl, Select, ShapeBadge } from '@/ui';
import { compilerAvailable } from '@/app/coreApi';
import { useAllPatterns, useStitchParams } from '@/app/hooks';
import { useSettings, type ThemePref, type Terms, type TextSize } from '@/store/settings';
import { MyYarnsManager } from '@/features/yarn/MyYarns';
import type { ParamSet } from '@/core/params';
import { DamagedItems } from '@/app/DamagedItems';
import { BackupCard } from './BackupCard';
import './about.css';

export default function SettingsPage() {
  const s = useSettings();
  const params = useStitchParams();
  const { mine } = useAllPatterns();
  const offline = typeof document !== 'undefined' && document.documentElement.dataset.offline === 'ready';
  const defaultLabel = params.sets.find((x) => x.id === params.defaultSetId)?.label;
  return (
    <Page>
      <PageHeader title="Settings" />

      <div className="about-grid">
        <Card className="about-settings">
          <h2>Appearance and terms</h2>
          <div className="about-setting">
            <span className="about-setting__label">Appearance</span>
            <SegmentedControl<ThemePref>
              label="Appearance"
              value={s.theme}
              onChange={(theme) => s.set({ theme })}
              options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
            />
          </div>
          <div className="about-setting">
            <span className="about-setting__label">Text size</span>
            <SegmentedControl<TextSize>
              label="Text size"
              value={s.textSize ?? 'normal'}
              onChange={(textSize) => s.set({ textSize })}
              options={[{ value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }, { value: 'larger', label: 'Larger' }]}
            />
            <span className="muted small">On top of the size your browser is set to. The counter has a text size of its own beside the steps.</span>
          </div>
          <div className="about-setting">
            <span className="about-setting__label">Stitch terms</span>
            <SegmentedControl<Terms>
              label="Stitch terms"
              value={s.terms}
              onChange={(terms) => s.set({ terms })}
              options={[{ value: 'US', label: 'US' }, { value: 'UK', label: 'UK' }]}
            />
            <span className="muted small">Every new pattern a designer makes is written in these terms, and the app’s own words use them. A switch beside the pattern changes that for one designer. Patterns you already have stay as they were written, with a label when that differs; the counter shows them in these terms beside the steps, and the Editor can rewrite one.</span>
          </div>
        </Card>

        <div className="about-prose">
          <Section title="Yarn and gauge" id="yarns">
            <div className="about-setting">
              <Select
                label="Yarn and hook for the shape checks"
                value={params.setting}
                onChange={(e) => params.setSelectedId(e.target.value)}
                hint="The stitch sizes the flatness check and the 3D preview use. These are typical sizes, estimated, not measured on your yarn."
              >
                <option value="auto">Automatic: the yarn the pattern names, else {defaultLabel}</option>
                {params.sets.map((set) => <option key={set.id} value={set.id}>{set.label}</option>)}
              </Select>
            </div>
            <div className="about-setting">
              <span className="about-setting__label">Yarn units</span>
              <SegmentedControl<'metric' | 'imperial'>
                label="Yarn units"
                value={s.yarnUnits ?? 'metric'}
                onChange={(yarnUnits) => s.set({ yarnUnits })}
                options={[{ value: 'metric', label: 'Metres · grams' }, { value: 'imperial', label: 'Yards · ounces' }]}
              />
            </div>
            <h3 className="about-h3">My yarns</h3>
            <p className="muted small">
              Yarn amounts in the Editor, Counter and designers use these: your ball band's metres per 100 g and ball
              size, and, once you weigh a swatch, your own measurement. Without a swatch an amount is estimated, not measured, and may be about 20 % out either way.
            </p>
            <MyYarnsManager appParams={params.selected as unknown as ParamSet} />
          </Section>

          <Section title="Your patterns stay on this device" id="backup">
            <p>
              There is no account and nothing is uploaded. Your patterns, counters and settings are saved in this
              browser on this device, and there are no analytics. If you clear this site's data in your browser,
              your patterns go with it. A backup keeps a copy, and moves everything to another device.
            </p>
            <BackupCard />
            <DamagedItems everything />
            <p className="muted small">
              {mine.length} pattern{mine.length === 1 ? '' : 's'} of your own on this device.
              {offline ? ' Everything is ready to use offline.' : ' Added to your home screen, the app works offline.'}
            </p>
          </Section>

          <Section title="Help">
            <Link to="/help/notation" className="about-link">
              <Icon name="help" size={20} />
              <span><strong>Help and words</strong><span className="muted small">What “blocked” and other words mean, where things are, and how a pattern is written.</span></span>
              <Icon name="chevron-right" />
            </Link>
          </Section>

          <Section title="About Crochet Tools">
            <p>
              Small, careful tools for crocheters, lace and doilies first. Write a pattern the way patterns are
              written, <code>Rnd 3: *sc, inc* x6. (18)</code>, and the app works out every stitch: what each one is
              worked into, and every chain space. Each tool is a different view of that same pattern.
            </p>
            <ul>
              <li><strong>Editor</strong>: checks the stitch counts as you type and points at the exact place a round goes wrong.</li>
              <li><strong>Chart</strong>: a round symbol chart, with a round-by-round check of whether each round should lie flat.</li>
              <li><strong>3D</strong>: a preview of the way the piece tends to settle, <ShapeBadge shape="flat" qualifier="tendency" />, <ShapeBadge shape="cup" qualifier="tendency" /> or <ShapeBadge shape="ruffle" qualifier="tendency" />. It is a second opinion from a simple spring model, not a verdict: when it and the stitch-count check disagree, trust your swatch.</li>
              <li><strong>Design</strong>: doilies, snowflakes, mandalas, lace balls, motifs, blankets, edgings, amigurumi, stuffed animals, hats and pixel grids from a few choices.</li>
              <li><strong>Counter</strong>: follow along round by round at the sofa.</li>
            </ul>
            <p className="muted small">
              Sizes and yarn amounts come from typical stitch sizes, not from your swatch, so they are estimates.
              {' '}Pattern checker: {compilerAvailable ? 'ready' : 'not available'}.
            </p>
          </Section>
        </div>
      </div>
    </Page>
  );
}
