import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Backdrop } from './Backdrop';
import { SiteFooter } from './SiteFooter';
import { Wordmark } from './Wordmark';
import { useAuth } from '../store/auth';
import { useWalletUi } from '../store/settings';

const linkClass = ({ isActive }: { isActive: boolean }) => `hidden min-h-10 items-center rounded-lg px-2 py-2 min-[420px]:inline-flex text-sm font-medium sm:px-3 transition-colors hover:text-ink ${isActive ? 'text-ink' : 'text-mute'}`;

/** Header and footer for pages anyone can open: home, about and contact. */
export function PublicLayout({ children }: { children: ReactNode }) {
  const wallet = useAuth((s) => !!s.user && !s.user.is_guest);
  // Wallet mode off (practice): no wallet button at all, just a way into the game.
  const walletUi = useWalletUi();

  return (
    <>
      <Backdrop />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-6">
        <Link to="/home" aria-label="Home" className="inline-flex min-h-11 items-center">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/about" className={linkClass}>
            About
          </NavLink>
          <NavLink to="/contact" className={linkClass}>
            Contact
          </NavLink>
          {walletUi && !wallet && (
            <Link to="/lobby" className="btn btn-ghost ml-1 hidden min-h-10 px-4 text-sm sm:inline-flex">
              Play solo
            </Link>
          )}
          {wallet || !walletUi ? (
            <Link to="/lobby" className="btn btn-primary min-h-10 px-4 text-sm">
              <span className="sm:hidden">{wallet ? 'Lobby' : 'Play'}</span>
              <span className="hidden sm:inline">{wallet ? 'Open lobby' : 'Play now'}</span>
            </Link>
          ) : (
            <Link to="/login" className="btn btn-primary min-h-10 px-3 text-sm sm:px-4">
              <span className="min-[420px]:hidden">Connect</span>
              <span className="hidden min-[420px]:inline">Connect wallet</span>
            </Link>
          )}
        </nav>
      </header>
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
