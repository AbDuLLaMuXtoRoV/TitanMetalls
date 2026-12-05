import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, Link, RouterProvider, useRouteError } from 'react-router';
import type { Permission } from '../../shared/types';
import { useAuth } from './auth';
import { LiveProvider } from './live';
import Login from './Login';
import { Shell } from './Shell';
import { Empty, Skeleton } from './ui';

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load);
  return (
    <Suspense fallback={<div className="a-page"><Skeleton rows={8} /></div>}>
      <C />
    </Suspense>
  );
};

function Root() {
  const { user, checking } = useAuth();
  if (checking) return <div className="a-splash" aria-busy="true" />;
  if (!user) return <Login />;
  return (
    <LiveProvider>
      <Shell />
    </LiveProvider>
  );
}

/** Hides a section the role cannot use. The server enforces the same rule on every request. */
function Guard({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useAuth();
  if (can(permission)) return <>{children}</>;
  return (
    <div className="a-page">
      <Empty icon="lock" title="No access" text="Your role does not include this section. Ask a Super Admin if you need it." />
    </div>
  );
}

function RouteError() {
  const error = useRouteError() as { status?: number; message?: string } | undefined;
  return (
    <div className="a-page">
      <Empty
        icon="alert"
        title={error?.status === 404 ? 'Page not found' : 'Something went wrong'}
        text={error?.status === 404 ? 'This admin address does not exist.' : (error?.message ?? 'Reload the page to try again.')}
        action={
          <Link className="a-btn a-btn--secondary a-btn--md" to="/">
            <span>Back to overview</span>
          </Link>
        }
      />
    </div>
  );
}

const router = createBrowserRouter(
  [
    {
      element: <Root />,
      errorElement: <RouteError />,
      children: [
        { index: true, element: page(() => import('./pages/Overview')) },
        { path: 'products', element: page(() => import('./pages/Products')) },
        { path: 'products/:id', element: page(() => import('./pages/ProductEdit')) },
        { path: 'categories', element: page(() => import('./pages/Categories')) },
        { path: 'categories/:id', element: page(() => import('./pages/CategoryEdit')) },
        { path: 'industries', element: page(() => import('./pages/Industries')) },
        { path: 'industries/:id', element: page(() => import('./pages/IndustryEdit')) },
        { path: 'news', element: page(() => import('./pages/News')) },
        { path: 'news/:id', element: page(() => import('./pages/NewsEdit')) },
        { path: 'pages', element: page(() => import('./pages/Pages')) },
        { path: 'pages/:id', element: page(() => import('./pages/PageEdit')) },
        { path: 'media', element: page(() => import('./pages/Media')) },
        { path: 'inquiries', element: <Guard permission="inquiries.read">{page(() => import('./pages/Inquiries'))}</Guard> },
        { path: 'inquiries/:id', element: <Guard permission="inquiries.read">{page(() => import('./pages/Inquiries'))}</Guard> },
        { path: 'navigation', element: page(() => import('./pages/Navigation')) },
        { path: 'translations', element: page(() => import('./pages/Translations')) },
        { path: 'seo', element: page(() => import('./pages/Seo')) },
        { path: 'settings', element: page(() => import('./pages/Settings')) },
        { path: 'users', element: <Guard permission="users.manage">{page(() => import('./pages/Users'))}</Guard> },
        { path: 'account', element: page(() => import('./pages/Account')) },
        { path: 'activity', element: page(() => import('./pages/Activity')) },
        { path: '*', element: <RouteError /> },
      ],
    },
  ],
  { basename: '/admin' },
);

export default function App() {
  return <RouterProvider router={router} />;
}
