import { API_BASE, getToken } from './api';

/**
 * Optional live updates over Laravel Reverb. The game works without them (the
 * duel screen polls), so everything here quietly does nothing unless the
 * VITE_REVERB_* variables are set. The socket only says "something changed";
 * the real state always comes from the API.
 */
const env = import.meta.env as Record<string, string | undefined>;

export const realtimeConfigured = Boolean(env.VITE_REVERB_APP_KEY);

let echoPromise: Promise<any> | null = null;

function echo(): Promise<any> {
  echoPromise ??= Promise.all([import('laravel-echo'), import('pusher-js')]).then(([{ default: Echo }, { default: Pusher }]) => {
    (window as any).Pusher = Pusher;
    const scheme = env.VITE_REVERB_SCHEME ?? 'https';
    return new Echo({
      broadcaster: 'reverb',
      key: env.VITE_REVERB_APP_KEY,
      wsHost: env.VITE_REVERB_HOST ?? window.location.hostname,
      wsPort: Number(env.VITE_REVERB_PORT ?? 80),
      wssPort: Number(env.VITE_REVERB_PORT ?? 443),
      forceTLS: scheme === 'https',
      enabledTransports: ['ws', 'wss'],
      authEndpoint: `${API_BASE}/broadcasting/auth`,
      auth: { headers: { Authorization: `Bearer ${getToken() ?? ''}`, Accept: 'application/json' } },
    });
  });
  return echoPromise;
}

/**
 * Calls onUpdate whenever the duel changes. Returns a function that stops listening.
 * onLive(true) tells the caller the socket is up, so it can poll less often.
 */
export function watchDuel(id: number, onUpdate: () => void, onLive: (live: boolean) => void): () => void {
  if (!realtimeConfigured) return () => {};

  let stopped = false;
  let channelName = `duel.${id}`;
  let instance: any = null;

  echo()
    .then((e) => {
      if (stopped) return;
      instance = e;
      e.private(channelName)
        .listen('.duel.updated', onUpdate)
        .subscribed(() => !stopped && onLive(true))
        .error(() => !stopped && onLive(false));
    })
    .catch(() => onLive(false));

  return () => {
    stopped = true;
    onLive(false);
    instance?.leave(channelName);
  };
}
