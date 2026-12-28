import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_NAME } from '../config';

/** Filled in at build time by vite.config.ts; empty when the site's address is not known. */
declare const __SITE_URL__: string;

// Only pages that make sense to a stranger arriving from a search belong here. index.html holds the same
// home page text for link previews, which do not run JavaScript.
const PUBLIC: Record<string, { title: string; description: string }> = {
  '/': {
    title: `${APP_NAME}: the quiz game where right answers buy time`,
    description: 'Play a free quiz against the clock. Every right answer adds time. General knowledge, football, history and crypto. No sign-up needed.',
  },
  '/about': {
    title: `How ${APP_NAME} works`,
    description: `How the time bank, scoring, duels and tournaments work in ${APP_NAME}, the quiz game where right answers add time.`,
  },
  '/contact': {
    title: `Contact ${APP_NAME}`,
    description: `Send the ${APP_NAME} team a question, a bug report or an idea.`,
  },
};

const TITLES: Record<string, string> = {
  '/lobby': 'Lobby',
  '/login': 'Connect wallet',
  '/leaderboard': 'Leaderboard',
  '/duel': '1v1 duels',
  '/rooms': 'Prize rooms',
  '/tournaments': 'Tournaments',
  '/achievements': 'Badges',
  '/referrals': 'Invite friends',
  '/results': 'Results',
};

function tag(selector: string, create: () => HTMLElement): HTMLElement {
  return document.head.querySelector<HTMLElement>(selector) ?? document.head.appendChild(create());
}

function meta(name: string, content: string) {
  tag(`meta[name="${name}"]`, () => Object.assign(document.createElement('meta'), { name })).setAttribute('content', content);
}

/** Keeps the tab title, description and search-engine hints right for each page. */
export function PageMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname === '/home' ? '/' : pathname.replace(/(.)\/$/, '$1');
    const page = PUBLIC[path];

    document.title = page?.title ?? (TITLES[path] ? `${TITLES[path]} | ${APP_NAME}` : APP_NAME);
    meta('description', page?.description ?? PUBLIC['/'].description);
    // Everything else needs a session, so a search result for it would lead nowhere useful.
    meta('robots', page ? 'index, follow' : 'noindex');

    const link = tag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }));
    link.setAttribute('href', `${__SITE_URL__ || window.location.origin}${path}`);
  }, [pathname]);

  return null;
}
