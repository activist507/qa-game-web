import { useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Backdrop } from './components/Backdrop';
import AboutPage from './pages/AboutPage';
import AdminMessagesPage from './pages/AdminMessagesPage';
import AdminPage from './pages/AdminPage';
import ContactPage from './pages/ContactPage';
import HomePage from './pages/HomePage';
import DuelPage from './pages/DuelPage';
import AdminSettingsPage from './pages/AdminSettingsPage';
import AdminStakesPage from './pages/AdminStakesPage';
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

function RequireAuth() {
  const status = useAuth((s) => s.status);
  if (status === 'loading') return <Backdrop />;
  // Everyone is at least a guest, so "out" only means the API could not be reached.
  if (status === 'out') return <Navigate to="/home" replace />;
  return <Outlet />;
}

/** Visitors land on the home page; players with a connected wallet go straight to the lobby. */
function Root() {
  const status = useAuth((s) => s.status);
  const wallet = useAuth((s) => !!s.user && !s.user.is_guest);
  if (status === 'loading') return <Backdrop />;
  return wallet ? <LobbyPage /> : <HomePage />;
}

export default function App() {
  useEffect(() => {
    useAuth.getState().init();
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
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/players/:username" element={<PlayerPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/admin" element={<AdminPage />} />
 <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/stakes" element={<AdminStakesPage />} />
          <Route path="/admin/messages" element={<AdminMessagesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
