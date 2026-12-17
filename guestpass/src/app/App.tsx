import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './AuthProvider';
import { Splash } from '../features/onboarding/Splash';
import { Tutorial } from '../features/onboarding/Tutorial';
import { ForgotPassword, SignIn, SignUp } from '../features/auth/AuthScreens';
import { Home } from '../features/explore/Home';
import { Search } from '../features/explore/Search';
import { EventDetail } from '../features/events/EventDetail';
import { Passes } from '../features/tickets/Passes';
import { TicketView } from '../features/tickets/TicketView';
import { Loading, TabBar } from '../components/ui';

const EventForm = lazy(() => import('../features/events/EventForm').then((m) => ({ default: m.EventForm })));
const CheckIn = lazy(() => import('../features/tickets/CheckIn').then((m) => ({ default: m.CheckIn })));
const Profile = lazy(() => import('../features/profile/Profile').then((m) => ({ default: m.Profile })));
const EditProfile = lazy(() => import('../features/profile/Profile').then((m) => ({ default: m.EditProfile })));
const DevComponents = lazy(() => import('../features/dev/DevComponents').then((m) => ({ default: m.DevComponents })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

function Gate({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return null;
  if (!session) return <Navigate to="/signin" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  if (!ready) return null;
  if (session) return <Navigate to="/home" replace />;
  return <>{children}</>;
}

function WithTabs() {
  return (
    <>
      <Outlet />
      <TabBar />
    </>
  );
}

function Fallback() {
  return (
    <div style={{ padding: 20 }}>
      <Loading />
    </div>
  );
}

// A preview host owns the page URL, so routes live in memory there.
const Router = import.meta.env.MODE === 'preview-page' ? MemoryRouter : BrowserRouter;

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <Suspense fallback={<Fallback />}>
            <Routes>
              <Route path="/" element={<GuestOnly><Splash /></GuestOnly>} />
              <Route path="/welcome" element={<GuestOnly><Tutorial /></GuestOnly>} />
              <Route path="/signin" element={<GuestOnly><SignIn /></GuestOnly>} />
              <Route path="/signup" element={<GuestOnly><SignUp /></GuestOnly>} />
              <Route path="/forgot" element={<ForgotPassword />} />

              <Route element={<WithTabs />}>
                <Route path="/home" element={<Gate><Home /></Gate>} />
                <Route path="/search" element={<Gate><Search /></Gate>} />
                <Route path="/passes" element={<Gate><Passes /></Gate>} />
                <Route path="/profile" element={<Gate><Profile /></Gate>} />
              </Route>

              {/* Event pages are shareable links: readable without an account. */}
              <Route path="/e/:id" element={<EventDetail />} />
              <Route path="/e/:id/edit" element={<Gate><EventForm /></Gate>} />
              <Route path="/e/:id/checkin" element={<Gate><CheckIn /></Gate>} />
              <Route path="/create" element={<Gate><EventForm /></Gate>} />
              <Route path="/t/:id" element={<Gate><TicketView /></Gate>} />
              <Route path="/profile/edit" element={<Gate><EditProfile /></Gate>} />
              <Route path="/dev/components" element={<DevComponents />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}
