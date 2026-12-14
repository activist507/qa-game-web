import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { ApiError, api } from '../lib/api';
import type { EarningRow, EarningSource, Earnings } from '../lib/types';
import { useAuth } from '../store/auth';

const SOURCES: Array<{ value: EarningSource | ''; label: string }> = [
  { value: '', label: 'All games' },
  { value: 'duel', label: 'Duels' },
  { value: 'room', label: 'Rooms' },
  { value: 'tournament', label: 'Tournaments' },
];

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What the house has earned: the fee taken from every game that was played out. */
export default function AdminEarningsPage() {
  const user = useAuth((s) => s.user);
  const [source, setSource] = useState<EarningSource | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<Earnings | null>(null);
  const [rows, setRows] = useState<EarningRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(
    async (page: number) => {
      setBusy(true);
      setError(null);
      try {
        const { data: d } = await api.adminEarnings({ source, from, to, page });
        setData(d);
        setRows((cur) => (page === 1 ? d.entries : [...cur, ...d.entries]));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      } finally {
        setBusy(false);
      }
    },
    [source, from, to],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function exportCsv() {
    setExporting(true);
    setError(null);
    try {
      await api.adminEarningsCsv({ source, from, to });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not export. Try again.');
    } finally {
      setExporting(false);
    }
  }

  if (!user?.is_admin) return <Navigate to="/lobby" replace />;

  const sym = data?.symbol ?? 'coins';
  const max = Math.max(1, ...(data?.daily.map((d) => d.total) ?? [1]));
  const fmt = (n: number) => n.toLocaleString();

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <Link to="/admin" className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Admin
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Earnings</h1>
        <p className="mt-1 text-mute">The fee taken from every duel, room and tournament that was played out. Games that were cancelled or refunded earn nothing.</p>

        {error && (
          <p role="alert" className="mt-5 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            {error}
          </p>
        )}

        {!data ? (
          <div className="glass mt-6 h-40 animate-pulse" />
        ) : (
          <>
            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Today', data.totals.today],
                ['Last 7 days', data.totals.last_7_days],
                ['Last 30 days', data.totals.last_30_days],
                ['All time', data.totals.all_time],
              ].map(([label, value]) => (
                <div key={label as string} className="glass p-4">
                  <dt className="text-sm text-mute">{label}</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{fmt(value as number)}</dd>
                  <dd className="text-xs text-mute">{sym}</dd>
                </div>
              ))}
            </dl>

            <p className="glass mt-4 p-4 text-sm text-mute">
              Paid to referrers: <span className="font-mono text-ink">{fmt(data.totals.referrals_all_time)} {sym}</span> in all, {fmt(data.totals.referrals_last_30_days)} in the last 30 days. This comes out of the fees above, so what the house keeps is{' '}
              <span className="font-mono text-ink">{fmt(data.totals.all_time - data.totals.referrals_all_time)} {sym}</span> all time.
            </p>

            <section className="glass mt-4 p-5" aria-label="Earnings per day, last 30 days">
              <h2 className="text-lg font-semibold">Last 30 days</h2>
              <div className="mt-4 flex h-28 items-end gap-[2px]" role="img" aria-label={`Daily earnings, ${fmt(data.totals.last_30_days)} ${sym} in total`}>
                {data.daily.map((d) => (
                  <div key={d.date} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${d.date}: ${fmt(d.total)} ${sym}`}>
                    <div className="w-full rounded-sm bg-cyan/70" style={{ height: `${d.total > 0 ? Math.max(4, (d.total / max) * 100) : 0}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-mute">
                <span>{data.daily[0]?.date.slice(5)}</span>
                <span>{data.daily[data.daily.length - 1]?.date.slice(5)}</span>
              </div>
            </section>

            <section className="mt-4 grid grid-cols-3 gap-3" aria-label="Earnings split by game">
              {(['duel', 'room', 'tournament'] as const).map((s) => (
                <div key={s} className="glass p-4">
                  <p className="truncate text-xs text-mute sm:text-sm">{s === 'duel' ? 'Duels' : s === 'room' ? 'Rooms' : 'Tournaments'}</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{fmt(data.by_source[s].total)}</p>
                  <p className="text-xs text-mute">{fmt(data.by_source[s].games)} games</p>
                </div>
              ))}
            </section>
          </>
        )}

        <section className="mt-8" aria-label="Every fee">
          <h2 className="text-lg font-semibold">Every fee</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="col-span-2 block text-sm text-mute sm:col-span-1">
              Game type
              <select value={source} onChange={(e) => setSource(e.target.value as EarningSource | '')} className="input mt-1 w-full">
                {SOURCES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-mute">
              From
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="input mt-1 w-full" />
            </label>
            <label className="block text-sm text-mute">
              To
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="input mt-1 w-full" />
            </label>
            <button onClick={exportCsv} disabled={exporting || !data} className="btn btn-ghost col-span-2 min-h-11 self-end sm:col-span-1">
              <Download size={16} aria-hidden="true" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>

          {data && (
            <p className="mt-3 text-sm text-mute" role="status">
              {fmt(data.meta.total)} fees{source || from || to ? ` in this view, ${fmt(data.totals.filtered)} ${sym} in total` : ''}.
            </p>
          )}

          {data && rows.length === 0 && !busy ? (
            <p className="glass mt-4 p-5 text-sm text-mute">No fees yet. They appear here as soon as a duel, room or tournament is played out.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {rows.map((r) => (
                <li key={r.id} className="glass flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{r.label}</p>
                    <p className="text-xs text-mute">
                      {when(r.created_at)}
                      {r.game_id ? `, #${r.game_id}` : ''}
                    </p>
                  </div>
                  <p className="shrink-0 font-mono tabular-nums text-mint">+{fmt(r.amount)}</p>
                </li>
              ))}
            </ul>
          )}

          {data && data.meta.page < data.meta.last_page && (
            <button onClick={() => load(data.meta.page + 1)} disabled={busy} className="btn btn-ghost mt-4 min-h-11 w-full">
              {busy ? 'Loading…' : 'Show more'}
            </button>
          )}
        </section>
      </main>
    </>
  );
}
