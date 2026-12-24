import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandMark, Icon, IconButton, Toaster } from '@/ui';
import { useSettings, type ThemePref } from '@/store/settings';
import { LabelWithNew } from './NewBadge';
import { Notices } from './Notices';
import { NAV, PATTERN_VIEWS, TABS, activePage, pageTitle, type MainTab } from './nav';
import { patternHref, safeDecode, usePatternRecord } from './hooks';

const nextTheme: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
const themeIcon = { system: 'auto', light: 'sun', dark: 'moon' } as const;
const themeLabel = { system: 'Theme: follow system', light: 'Theme: light', dark: 'Theme: dark' };

export function ThemeButton() {
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  return <IconButton icon={themeIcon[theme]} label={`${themeLabel[theme]} (tap to change)`} onClick={() => set({ theme: nextTheme[theme] })} />;
}

function Brand() {
  return (
    <Link to="/" className="shell-brand" aria-label="Crochet Tools — home">
      <span className="shell-brand__mark"><BrandMark size={30} /></span>
      <span className="shell-brand__name">Crochet Tools</span>
    </Link>
  );
}

/** The pattern id a pattern page is about: its :id segment, else the last pattern opened. */
function useWorkspaceId(pathname: string): string | undefined {
  const lastId = useSettings((s) => s.lastPatternId);
  const raw = pathname.split('/')[2];
  return raw ? safeDecode(raw) : lastId;
}

/** The pattern the Counter tab carries to the counter's landing page (K1), as router state. */
export interface CounterTabState { fromPattern: string }
export function counterTabState(tab: string, onPattern: boolean, id: string | undefined): CounterTabState | undefined {
  return tab === 'counter' && onPattern && id ? { fromPattern: id } : undefined;
}

/**
 * Editor | Chart | 3D: the three views of the current pattern, as one workspace. Links (not tabs
 * in the ARIA sense): each view has its own address, so old links such as #/chart/<id> still work.
 */
function PatternViews({ pathname, className }: { pathname: string; className: string }) {
  const id = useWorkspaceId(pathname);
  const here = pathname.split('/')[1];
  return (
    <nav className={className} aria-label="Pattern views">
      {PATTERN_VIEWS.map((v) => (
        <Link key={v.key} to={id ? patternHref(v.path.slice(1), id) : v.path} className="shell-views__tab" aria-current={here === v.path.slice(1) ? 'page' : undefined}>
          <Icon name={v.icon} size={18} />
          <span>{v.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Whether the page's own title is in sight below the phone's top bar: then the bar need not say it as well. */
function useTitleInSight(where: string): boolean {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    let frame = 0, wait: ReturnType<typeof setTimeout> | undefined;
    // (a page that is still loading has no title yet: the bar waits a moment before it speaks for it)
    const look = () => { frame = 0; clearTimeout(wait); const h = document.querySelector('#main h1'); if (h) setSeen(h.getBoundingClientRect().bottom > 56); else wait = setTimeout(() => setSeen(false), 900); };
    const soon = () => { frame ||= requestAnimationFrame(look); };
    // (pages load one after another and change under the same address)
    const seenBy = new MutationObserver(soon), main = document.getElementById('main');
    if (main) seenBy.observe(main, { childList: true, subtree: true });
    window.addEventListener('scroll', soon, { passive: true }); window.addEventListener('resize', soon); soon();
    return () => { cancelAnimationFrame(frame); clearTimeout(wait); seenBy.disconnect(); window.removeEventListener('scroll', soon); window.removeEventListener('resize', soon); };
  }, [where]);
  return seen;
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const page = activePage(pathname, search);
  const tab = page?.tab;
  // a pattern that is open, in one of its three views (the Patterns tab itself always leads to the list)
  const onPattern = !!page && PATTERN_VIEWS.includes(page);
  // (K1) the Counter tab, tapped on a pattern, offers that pattern on the counter's landing page
  const workspaceId = useWorkspaceId(pathname), openPattern = usePatternRecord(workspaceId);
  const tabState = (t: MainTab) => counterTabState(t.key, onPattern, workspaceId);
  const title = pageTitle(pathname, search), titleSeen = useTitleInSight(pathname);

  return (
    <div className="shell" data-tab={tab ?? 'none'}>
      <a className="shell-skip" href="#main">Skip to content</a>

      {/* desktop rail: the five destinations, with the pages of the open one beneath it */}
      <aside className="shell-side">
        <Brand />
        <nav className="shell-side__nav" aria-label="Main">
          {TABS.map((t) => (
            <div key={t.key} className="shell-side__group">
              <Link to={t.path} state={tabState(t)} className="shell-side__link" aria-current={tab === t.key ? (page?.path === t.path && !page.sub ? 'page' : 'true') : undefined}>
                <Icon name={t.icon} size={20} />
                <span>{t.label}</span>
              </Link>
              {tab === t.key && NAV.some((n) => n.tab === t.key && n.sub) && (
                <div className="shell-side__sub">
                  {NAV.filter((n) => n.tab === t.key && n.sub && !PATTERN_VIEWS.includes(n)).map((n) => (
                    <Link key={n.key} to={n.path} className="shell-side__sublink" aria-current={page?.key === n.key ? 'page' : undefined}><LabelWithNew label={n.label} isNew={n.isNew} /></Link>
                  ))}
                  {/* the pattern that is open, by its name */}
                  {t.key === 'pattern' && openPattern && <Link to={patternHref('editor', openPattern.id)} className="shell-side__sublink shell-side__open" title={openPattern.title} aria-current={onPattern ? 'page' : undefined}><Icon name="pattern" size={15} /><span>{openPattern.title}</span></Link>}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="shell-side__foot"><ThemeButton /></div>
      </aside>

      {/* phone top bar: on a pattern page it carries the Editor | Chart | 3D switch */}
      <header className="shell-top">
        {onPattern ? <Link to="/library" className="ui-iconbtn shell-top__back" aria-label="Back to my patterns" title="Back to my patterns"><Icon name="chevron-left" size={22} /></Link> : <Brand />}
        {onPattern
          ? <PatternViews pathname={pathname} className="shell-views shell-views--top" />
          : <span className="shell-top__title" data-seen={titleSeen || undefined} aria-hidden="true">{title}</span>}
        <ThemeButton />
      </header>

      <main id="main" className="shell-main" tabIndex={-1}>
        <Notices />
        {onPattern && <PatternViews pathname={pathname} className="shell-views shell-views--desk" />}
        {children}
      </main>

      {/* phone tab bar */}
      <nav className="shell-tabs" aria-label="Main">
        {TABS.map((t) => (
          <Link key={t.key} to={t.path} state={tabState(t)} className="shell-tabs__tab" aria-current={tab === t.key ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
          </Link>
        ))}
      </nav>

      <Toaster />
    </div>
  );
}
