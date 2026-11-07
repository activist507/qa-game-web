import { useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Backdrop } from './components/Backdrop';
import AdminPage from './pages/AdminPage';
import DuelPage from './pages/DuelPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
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
  if (status === 'out') return <Navigate to="/login" replace />;
  return <Outlet />;
}

export default function App() {
  useEffect(() => {
    useAuth.getState().init();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<LobbyPage />} />
          <Route path="/play" element={<GamePage />} />
          <Route path="/duel" element={<DuelPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournaments/:id" element={<TournamentPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/players/:username" element={<PlayerPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
