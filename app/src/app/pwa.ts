/// <reference types="vite-plugin-pwa/client" />
// Service worker registration (vite-plugin-pwa, registerType 'prompt'). No-op in dev.
//
// A new version installs in the background and waits; "New version ready" (update.ts, Notices.tsx)
// offers the reload. It never takes over by itself while a page is open: pages of the version
// before this one reload themselves the moment that happens (they were built with 'autoUpdate'),
// so taking over at once would throw away what is being typed in them.
//
// "Ready to use offline" is shown only when it is true (review R13): every file of the build —
// including the lazily loaded 3D view chunk, its CSS and the sim worker — is precached
// (onOfflineReady fires after the service worker installed the precache), AND the service worker
// controls this page (on a first visit it takes control via clientsClaim; until then a lazy import
// would still go to the network). The state is mirrored in <html data-offline="ready"> for tests.
import { toast } from '@/ui';
import { setSwitchOver, updateReady, versionChanged } from './update';

const CHECK_MS = 3_600_000;

/** Look for a new version now and then: an installed app can stay open for weeks. */
function checkNowAndThen(reg: ServiceWorkerRegistration | undefined) {
  if (!reg) return;
  let last = Date.now();
  const check = () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < CHECK_MS) return;
    last = Date.now();
    void reg.update().catch(() => {}); // offline
  };
  setInterval(check, CHECK_MS);
  document.addEventListener('visibilitychange', check);
}

/** Notice when another version takes over this page (after a reload in another tab, say). */
function watchTakeover() {
  const sw = navigator.serviceWorker;
  let had = !!sw.controller; // on the very first visit the worker takes charge of a page that is already right
  sw.addEventListener('controllerchange', () => { if (had) versionChanged(); had = true; });
}

function whenControlled(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (sw.controller) return Promise.resolve();
  return new Promise((resolve) => {
    const on = () => { if (sw.controller) { sw.removeEventListener('controllerchange', on); resolve(); } };
    sw.addEventListener('controllerchange', on);
  });
}

export function registerPwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  watchTakeover();
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh: updateReady,
      onNeedReload() { /* watchTakeover decides; without this the plugin reloads the page itself */ },
      onRegisteredSW: (_url, reg) => checkNowAndThen(reg),
      onOfflineReady() {
        void whenControlled().then(() => {
          document.documentElement.dataset.offline = 'ready';
          // said once per device, briefly: on every visit it covered the first screen's content
          // (audit 3.1, problem 2); Settings shows the state from then on
          let told = false;
          try { told = localStorage.getItem('ct:offline-told') === '1'; localStorage.setItem('ct:offline-told', '1'); } catch { /* private mode */ }
          if (!told) toast('Ready to use offline', { ms: 2500 });
        });
      },
    });
    setSwitchOver(() => void update());
  });
}
