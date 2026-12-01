import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { VeraMark } from '@/components/shared/VeraMark';
import { frontendEnv } from '@/lib/env';

const LandingPage = lazy(() => import('@/pages/landing/LandingPage'));
const HomeAppPage = lazy(() => import('@/pages/home/HomeAppPage'));
const BusinessAppPage = lazy(() => import('@/pages/business/BusinessAppPage'));

const ROUTE_TITLES: Readonly<Record<string, string>> = {
  '/home': 'VERA Home',
  '/business': 'VERA Business',
};

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const prefix = ROUTE_TITLES[pathname];
    document.title = prefix ? `${prefix} · ${frontendEnv.appTitle}` : frontendEnv.appTitle;
    if (!hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

function RouteFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-bg text-fg">
      <VeraMark className="h-10 w-10 animate-pulse text-mute" />
    </div>
  );
}

export function App() {
  return (
    <>
      <RouteEffects />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/home" element={<HomeAppPage />} />
          <Route path="/business" element={<BusinessAppPage />} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default App;
