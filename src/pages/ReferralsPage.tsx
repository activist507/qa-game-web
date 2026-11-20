import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Share2 } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { COIN } from '../config';
import { api } from '../lib/api';
import { inviteLink } from '../lib/referral';
import type { Referrals } from '../lib/types';

const SOURCE = { duel: 'Duel', room: 'Prize room', tournament: 'Tournament' } as const;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

/** Your invite link, and what your friends' games have earned you. */
export default function ReferralsPage() {
  const [data, setData] = useState<Referrals | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.referrals().then(({ data: d }) => setData(d)).catch(() => setFailed(true));
  }, []);

  const link = data ? inviteLink(data.code) : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy your invite link', link);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'Play wikkiRush', text: 'Join me on wikkiRush.', url: link });
    } catch {
      /* closing the share sheet is not an error */
    }
  }

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-5 sm:px-6">
        <Link to="/lobby" className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Lobby
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Invite friends</h1>

        {failed && (
          <p role="alert" className="mt-5 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load your referrals. Refresh to try again.
          </p>
        )}

        {!data && !failed && <div className="glass mt-6 h-40 animate-pulse" />}

        {data && !data.enabled && (
          <p className="glass mt-6 p-5 text-mute">Referral rewards are switched off right now. Your link will work again when they are back on.</p>
        )}

        {data && data.enabled && (
          <>
            <p className="mt-1 text-mute">
              When a friend you invited plays a staked game, you earn {data.percent}% of the fee that game paid the house. Your friend pays nothing extra.
            </p>

            <section className="glass mt-6 p-5" aria-labelledby="link-title">
              <h2 id="link-title" className="text-lg font-semibold">Your invite link</h2>
              <input readOnly value={link} aria-label="Your invite link" onFocus={(e) => e.currentTarget.select()} className="mt-3 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-3 font-mono text-sm" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={copy} className="btn btn-primary min-h-11">
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
                {typeof navigator.share === 'function' && (
                  <button type="button" onClick={share} className="btn btn-ghost min-h-11">
                    <Share2 size={16} aria-hidden="true" /> Share
                  </button>
                )}
              </div>
              <p className="mt-3 text-sm text-mute">Counts when your friend connects a wallet for the first time using this link. It does not apply to accounts that already exist.</p>
            </section>

            <dl className="mt-4 grid grid-cols-3 gap-3">
              {[
                ['Friends', data.stats.friends.toLocaleString()],
                ['Paid games', data.stats.games.toLocaleString()],
                [`Earned (${COIN})`, data.stats.earned.toLocaleString()],
              ].map(([label, value]) => (
                <div key={label} className="glass p-4">
                  <dt className="truncate text-xs text-mute sm:text-sm">{label}</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            <section className="glass mt-4 p-5" aria-labelledby="friends-title">
              <h2 id="friends-title" className="text-lg font-semibold">Your friends</h2>
              {data.friends.length === 0 ? (
                <p className="mt-2 text-mute">No one yet. Send your link to a friend to get started.</p>
              ) : (
                <ul className="mt-3 divide-y divide-white/10">
                  {data.friends.map((f) => (
                    <li key={f.username} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{f.username}</p>
                        <p className="text-xs text-mute">Joined {when(f.joined_at)} · {f.games} paid {f.games === 1 ? 'game' : 'games'}</p>
                      </div>
                      <p className="font-mono tabular-nums">+{f.earned.toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {data.recent.length > 0 && (
              <section className="glass mt-4 p-5" aria-labelledby="recent-title">
                <h2 id="recent-title" className="text-lg font-semibold">Recent earnings</h2>
                <ul className="mt-3 divide-y divide-white/10">
                  {data.recent.map((r, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                      <p className="min-w-0 truncate">
                        {SOURCE[r.source]} <span className="text-mute">with {r.friend}</span>
                      </p>
                      <p className="font-mono tabular-nums text-mint">+{r.amount.toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
