import { Link } from 'react-router-dom';
import { APP_NAME } from '../config';
import { useSettings } from '../store/settings';

/** Small footer shared by the public pages and the lobby. */
export function SiteFooter() {
  const walletLive = useSettings((s) => s.walletLive);
  return (
    <footer className="mx-auto mt-16 w-full max-w-6xl px-4 pb-10 sm:px-6">
      <div className="flex flex-col gap-3 border-t border-white/10 pt-6 text-sm text-mute sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {APP_NAME}. {walletLive ? 'Free games earn points, which have no cash value. Staked games use coins and you can lose your stake.' : 'Every game is free right now. Points have no cash value.'}
        </p>
        <nav aria-label="Footer" className="flex gap-2">
          <Link to="/about" className="inline-flex min-h-11 items-center px-2 hover:text-ink">
            About
          </Link>
          <Link to="/contact" className="inline-flex min-h-11 items-center px-2 hover:text-ink">
            Contact
          </Link>
          <Link to="/leaderboard" className="inline-flex min-h-11 items-center px-2 hover:text-ink">
            Leaderboard
          </Link>
        </nav>
      </div>
    </footer>
  );
}
