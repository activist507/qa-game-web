import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Backdrop } from './components/Backdrop';
import AboutPage from './pages/AboutPage';
import AdminMessagesPage from './pages/AdminMessagesPage';
import AdminPage from './pages/AdminPage';
import ContactPage from './pages/ContactPage';
import HomePage from './pages/HomePage';
import DuelPage from './pages/DuelPage';
import AdminSettingsPage from './pages/AdminSettingsPage';
import { captureRef } from './lib/referral';
import AdminStakesPage from './pages/AdminStakesPage';
import AdminEarningsPage from './pages/AdminEarningsPage';
import ReferralsPage from './pages/ReferralsPage';
import RoomsPage from './pages/RoomsPage';
import TournamentPage from './pages/TournamentPage';
import TournamentsPage from './pages/TournamentsPage';
import AuthPage from './pages/AuthPage';
import GamePage from './pages/GamePage';
import AchievementsPage from './pages/AchievementsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import LobbyPage from './pages/LobbyPage';
import PlayerPage from './pages/PlayerPage';
import ResultsPage from './pages/ResultsPage';
import { useAuth } from './store/auth';
import { useSettings } from './store/settings';

/** Shown when the server is unreachable. The saved sign-in is kept and retried, never thrown away. */
captureRef();

function Offline() {
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    useAuth.setState({ status: 'loading' });
    await useAuth.getState().init();
    setBusy(false);
  }
  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Can&apos;t reach the server</h1>
        <p className="mt-2 text-mute">You are still signed in. Check your connection, then try again. It also retries by itself when you are back online.</p>
        <button onClick={retry} disabled={busy} className="btn btn-primary mt-6 min-h-12 px-6">
          {busy ? 'Trying…' : 'Try again'}
        </button>
      </main>
    </>
  );
}

function RequireAuth() {
  const status = useAuth((s) => s.status);
  if (status === 'loading') return <Backdrop />;
  if (status === 'offline') return <Offline />;
  // Everyone is at least a guest, so "out" only means the API could not be reached.
  if (status === 'out') return <Navigate to="/home" replace />;
  return <Outlet />;
}

/** Visitors land on the home page; players with a connected wallet go straight to the lobby. */
function Root() {
  const status = useAuth((s) => s.status);
  const wallet = useAuth((s) => !!s.user && !s.user.is_guest);
  if (status === 'loading') return <Backdrop />;
  if (status === 'offline') return <Offline />;
  return wallet ? <LobbyPage /> : <HomePage />;
}

export default function App() {
  const authStatus = useAuth((s) => s.status);
  // The settings need a session, so they load as soon as one exists. Every page and the footer follow the wallet switch.
  useEffect(() => {
    if (authStatus === 'in') useSettings.getState().load();
  }, [authStatus]);

  useEffect(() => {
    useAuth.getState().init();
    // Coming back online, or back to this tab, retries a sign-in that could not reach the server.
    const retry = () => {
      if (useAuth.getState().status === 'offline') {
        useAuth.setState({ status: 'loading' });
        useAuth.getState().init();
      }
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      retry();
      // The admin may have flipped the wallet switch while this tab was in the background.
      if (useAuth.getState().status === 'in') useSettings.getState().load();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Root />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/play" element={<GamePage />} />
          <Route path="/duel" element={<DuelPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournaments/:id" element={<TournamentPage />} />
          <Route path="/referrals" element={<ReferralsPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/players/:username" element={<PlayerPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/admin" element={<AdminPage />} />
 <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/stakes" element={<AdminStakesPage />} />
          <Route path="/admin/earnings" element={<AdminEarningsPage />} />
          <Route path="/admin/messages" element={<AdminMessagesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
