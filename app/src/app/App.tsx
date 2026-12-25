import { Component, Fragment, Suspense, lazy, useEffect, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Button, EmptyState, buttonClass } from '@/ui';
import { useLibrary } from '@/store/library';
import { startSync } from '@/store/tabs';
import { useSettings } from '@/store/settings';
import { deletePersistent } from '@/store/persistentState';
import { designerStateKeys } from './designerReset';
import { Layout } from './Layout';
import { isMissingCode, reloadNow } from './update';
import { ROUTE_TABLE, type PageKey, type RouteDef } from './routes';

// Each feature is a lazily loaded page: src/features/<name>/index.tsx, default export.
const page = (load: () => Promise<{ default: ComponentType }>) => lazy(load);
const Gallery = page(() => import('@/features/gallery/index.tsx'));
const Library = page(() => import('@/features/library/index.tsx'));
const Paste = page(() => import('@/features/paste/index.tsx'));
const Editor = page(() => import('@/features/editor/index.tsx'));
const Chart = page(() => import('@/features/chart/index.tsx'));
const Sim = page(() => import('@/features/sim/index.tsx'));
const Designer = page(() => import('@/features/designer/index.tsx'));
const Counter = page(() => import('@/features/counter/index.tsx'));
const Amigurumi = page(() => import('@/features/amigurumi/index.tsx'));
const Settings = page(() => import('@/features/about/index.tsx'));
const NotationGuide = page(() => import('@/features/about/NotationGuide.tsx'));
const DesignHub = page(() => import('@/features/gallery/DesignHub.tsx'));
const Blanket = page(() => import('@/features/blanket/index.tsx'));
const Motifs = page(() => import('@/features/motif/index.tsx'));
const Edging = page(() => import('@/features/edging/index.tsx'));
const Village = page(() => import('@/features/village/index.tsx'));
const Animals = page(() => import('@/features/animals/index.tsx'));
const Breed = page(() => import('@/features/breed/index.tsx'));
const Anything = page(() => import('@/features/anything/index.tsx'));
const Hats = page(() => import('@/features/hats/index.tsx'));
const Balls = page(() => import('@/features/balls/index.tsx'));
const Ornaments = page(() => import('@/features/ornaments/index.tsx'));
const Shawls = page(() => import('@/features/shawls/index.tsx'));
const Names = page(() => import('@/features/names/index.tsx'));
const Maths = page(() => import('@/features/maths/index.tsx'));
const Pixel = page(() => import('@/features/pixel/index.tsx'));
const Vintage = page(() => import('@/features/gallery/vintage/VintagePage.tsx'));
const Techniques = page(() => import('@/features/gallery/vintage/TechniquesPage.tsx'));
const Shared = page(() => import('@/features/shared/index.tsx'));

class RouteErrorBoundary extends Component<{ children: ReactNode; resetKey: string; pathname: string; search: string }, { error?: Error; epoch: number; resetting?: boolean }> {
  state: { error?: Error; epoch: number; resetting?: boolean } = { epoch: 0 };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[route] crashed', error); }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  /** Clear the designer's saved working state (it may be what crashes the page), then draw it afresh. */
  resetDesigner = async (keys: string[]) => {
    this.setState({ resetting: true });
    try { await Promise.all(keys.map((k) => deletePersistent(k))); } catch (e) { console.warn('[route] reset failed', e); }
    this.setState((s) => ({ error: undefined, resetting: false, epoch: s.epoch + 1 }));
  };
  render() {
    // a new epoch remounts the page, so its saved state is read again from storage
    if (!this.state.error) return <Fragment key={this.state.epoch}>{this.props.children}</Fragment>;
    if (isMissingCode(this.state.error)) {
      return (
        <EmptyState title="Reload to open this page" actions={<><Button variant="primary" onClick={() => void reloadNow()}>Reload</Button><Link className={buttonClass()} to="/">Go home</Link></>}>
          This page could not be loaded: the app may have been updated while it was open, or the connection dropped. Your work is saved before the page reloads.
        </EmptyState>
      );
    }
    const keys = designerStateKeys(this.props.pathname, this.props.search);
    return (
      <EmptyState
        title="This page hit a snag"
        actions={<>
          {keys.length > 0 && <Button variant="primary" disabled={this.state.resetting} onClick={() => void this.resetDesigner(keys)}>Reset this designer</Button>}
          <Button onClick={() => this.setState({ error: undefined })}>Try again</Button>
          <Link className={buttonClass(keys.length ? 'default' : 'primary')} to="/">Go home</Link>
        </>}
      >
        {/* plain words first; the error's own text (often a programmer's message) after, as a detail */}
        Something went wrong while drawing this page. Your patterns are safe — they are stored separately.
        {keys.length > 0 && ' Reset this designer clears only the design you were working on here, so it opens with its starting design.'}
        {this.state.error.message && <><br /><span className="small muted route-error__detail">Details: {this.state.error.message}</span></>}
      </EmptyState>
    );
  }
}

function PageLoading() {
  return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
}

function NotFound() {
  return <EmptyState title="Nothing on this page" actions={<Link className={buttonClass('primary')} to="/">Go home</Link>}>That link doesn't lead anywhere in Crochet Tools.</EmptyState>;
}

const PAGES: Record<PageKey, ComponentType> = {
  home: Gallery, library: Library, paste: Paste, vintage: Vintage, techniques: Techniques, help: NotationGuide,
  design: DesignHub, lace: Designer, motifs: Motifs, blanket: Blanket, edging: Edging, amigurumi: Amigurumi, animals: Animals, village: Village, breed: Breed, anything: Anything, hats: Hats, balls: Balls, ornaments: Ornaments, shawls: Shawls, names: Names, maths: Maths, pixel: Pixel,
  editor: Editor, chart: Chart, sim: Sim, counter: Counter, settings: Settings, shared: Shared, notfound: NotFound,
};

/** A route that moved: replace the URL with its new address (old links and bookmarks keep working). */
function Redirect({ to }: { to: Extract<RouteDef, { redirect: unknown }>['redirect'] }) {
  const params = useParams();
  const { search } = useLocation();
  return <Navigate to={to(params, search)} replace />;
}

function useThemeEffect() {
  const theme = useSettings((s) => s.theme), textSize = useSettings((s) => s.textSize);
  useEffect(() => {
    const root = document.documentElement;
    if (textSize && textSize !== 'normal') root.dataset.text = textSize; else delete root.dataset.text;
  }, [textSize]);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    const syncMeta = () => {
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    };
    syncMeta();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener('change', syncMeta);
    return () => mq?.removeEventListener('change', syncMeta);
  }, [theme]);
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function RoutedApp() {
  const { pathname, search } = useLocation();
  return (
    <Layout>
      <ScrollToTop />
      {/* a crashed page recovers when you go anywhere else, including another pattern (:id) or
          another mode of the same page (?kind=…) */}
      <RouteErrorBoundary resetKey={pathname + search} pathname={pathname} search={search}>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            {ROUTE_TABLE.map((r) => {
              if ('redirect' in r) return <Route key={r.path} path={r.path} element={<Redirect to={r.redirect} />} />;
              const Page = PAGES[r.page];
              return <Route key={r.path} path={r.path} element={<Page />} />;
            })}
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </Layout>
  );
}

export function App() {
  useThemeEffect();
  useEffect(() => {
    void useLibrary.getState().hydrate();
    return startSync(); // other tabs, and writing what is unsaved when the page is hidden or left
  }, []);
  return (
    <HashRouter>
      <RoutedApp />
    </HashRouter>
  );
}
