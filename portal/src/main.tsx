import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { injectTheme, applyThemeChoice, readThemeChoice } from './theme';
import { AuthGate } from './auth';
import { ImportRunnerProvider } from './importRunner';
import { Layout } from './Layout';
import { SourcesPage } from './pages/Sources';
import { RunPage } from './pages/Run';
import { CategoriesPage } from './pages/Categories';
import { NotFound } from './pages/NotFound';
import { PurchasesPage } from './pages/Purchases';
import { PurchasePage } from './pages/Purchase';
import { ReportsPage, ReportPage } from './pages/Reports';
import './styles.css';

injectTheme();
applyThemeChoice(readThemeChoice());

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } } });

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <SourcesPage /> },
      { path: '/korning/:id', element: <RunPage /> },
      { path: '/kategorier', element: <CategoriesPage /> },
      { path: '/kop', element: <PurchasesPage /> },
      { path: '/kop/:id', element: <PurchasePage /> },
      { path: '/rapporter', element: <ReportsPage /> },
      { path: '/rapporter/:type/:id', element: <ReportPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthGate>
        <ImportRunnerProvider>
          <RouterProvider router={router} />
        </ImportRunnerProvider>
      </AuthGate>
    </QueryClientProvider>
  </StrictMode>,
);
