// DEV-ONLY: mounts LayoutTab outside the motif page shell (see harness.html).
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@/ui/theme.css';
import '@/ui/components.css';
import '@/app/shell.css';
import { Page, PageHeader, Toaster } from '@/ui';
import { LayoutTab } from './LayoutTab';

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Page wide>
      <PageHeader kicker="Motif designer" title="Layout" description="Harness: the layout planner tab on its own." />
      <LayoutTab onEditMotif={(d, r) => console.log('edit', d.title, r)} />
    </Page>
    <Toaster />
  </HashRouter>,
);
