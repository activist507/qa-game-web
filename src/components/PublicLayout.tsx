import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Backdrop } from './Backdrop';
import { SiteFooter } from './SiteFooter';
import { Wordmark } from './Wordmark';
import { useAuth } from '../store/auth';

const linkClass = ({ isActive }: { isActive: boolean }) => `rounded-lg px-2 py-2 text-sm font-medium sm:px-3 transition-colors hover:text-ink ${isActive ? 'text-ink' : 'text-mute'}`;

/** Header and footer for pages anyone can open: home, about and contact. */
export function PublicLayout({ children }: { children: ReactNode }) {
  const signedIn = useAuth((s) => s.status === 'in');

  return (
    <>
      <Backdrop />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-6">
        <Link to="/home" aria-label="Home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/about" className={linkClass}>
            About
          </NavLink>
          <NavLink to="/contact" className={linkClass}>
            Contact
          </NavLink>
          {signedIn ? (
            <Link to="/" className="btn btn-primary ml-1 min-h-10 px-4 text-sm">
              <span className="sm:hidden">Lobby</span>
              <span className="hidden sm:inline">Open lobby</span>
            </Link>
          ) : (
            <>
              <Link to="/login?mode=login" className="btn btn-ghost ml-1 hidden min-h-10 px-4 text-sm sm:inline-flex">
                Sign in
              </Link>
              <Link to="/login" className="btn btn-primary min-h-10 px-4 text-sm">
                Play free
              </Link>
            </>
          )}
        </nav>
      </header>
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
