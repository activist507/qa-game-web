import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { ApiError, api } from '../lib/api';
import type { AdminSettings, CompetitionMode, TournamentEntrySettings, TournamentEntryType } from '../lib/types';
import { useAuth } from '../store/auth';
import { useSettings } from '../store/settings';

const MODES: Array<{ value: CompetitionMode; label: string; hint: string }> = [
  { value: 'rooms', label: 'Prize rooms', hint: 'Staked rooms of players. Tournaments are hidden.' },
  { value: 'tournaments', label: 'Tournaments', hint: 'Daily, weekly and monthly events. Rooms are hidden.' },
  { value: 'both', label: 'Both', hint: 'Show rooms and tournaments.' },
];

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div>
      <p id={`s-${label}`} className="mb-1.5 text-sm font-medium text-mute">
        {label}
      </p>
      <div className="inline-flex items-center gap-3" role="group" aria-labelledby={`s-${label}`}>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} className="btn btn-ghost size-11 min-h-0 p-0" aria-label={`Decrease ${label}`}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <output className="w-10 text-center font-mono text-2xl font-semibold tabular-nums">{value}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} className="btn btn-ghost size-11 min-h-0 p-0" aria-label={`Increase ${label}`}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const TYPES: Array<{ value: TournamentEntryType; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

/** Admins set how many players a prize room takes. New rooms use the new numbers; open rooms keep theirs. */
export default function AdminSettingsPage() {
  const user = useAuth((s) => s.user);
  const [data, setData] = useState<AdminSettings | null>(null);
  const [min, setMin] = useState(5);
  const [max, setMax] = useState(10);
  const [entry, setEntry] = useState<TournamentEntrySettings | null>(null);
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryMsg, setEntryMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [refPct, setRefPct] = useState(20);
  const [refBusy, setRefBusy] = useState(false);
  const [refMsg, setRefMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modeBusy, setModeBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api
      .adminSettings()
      .then(({ data: d }) => {
        setData(d);
        setMin(d.rooms.min_players);
        setMax(d.rooms.max_players);
        setEntry(d.tournament_entry);
        setRefPct(d.referral.percent);
      })
      .catch(() => setMsg({ ok: false, text: "Couldn't load settings. Refresh to try again." }));
  }, []);

  if (!user?.is_admin) return <Navigate to="/lobby" replace />;

  async function setWallet(live: boolean) {
    setWalletBusy(true);
    setMsg(null);
    try {
      const { data: d } = await api.adminSetWallet(live);
      setData(d);
      useSettings.getState().load();
      setMsg({ ok: true, text: live ? 'Wallet mode is live. Players need a wallet and stakes use coins.' : 'Practice mode is on. Every new game is free and no wallet is needed.' });
    } catch {
      setMsg({ ok: false, text: "Couldn't change the setting. Try again." });
    } finally {
      setWalletBusy(false);
    }
  }

  async function setMode(mode: CompetitionMode) {
    setModeBusy(true);
    setMsg(null);
    try {
      const { data: d } = await api.adminSetMode(mode);
      setData(d);
      setMsg({ ok: true, text: mode === 'rooms' ? 'Players now see prize rooms only.' : mode === 'tournaments' ? 'Players now see tournaments only.' : 'Players now see rooms and tournaments.' });
    } catch {
      setMsg({ ok: false, text: "Couldn't change the setting. Try again." });
    } finally {
      setModeBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { data: d } = await api.adminSetRoomLimits(min, max);
      setData(d);
      setMsg({ ok: true, text: `Saved. New rooms take ${d.rooms.min_players} to ${d.rooms.max_players} players.` });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? Object.values(err.fieldErrors)[0]?.[0] ?? err.message : 'Something went wrong. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function saveEntry(e: FormEvent) {
    e.preventDefault();
    if (!entry) return;
    setEntryBusy(true);
    setEntryMsg(null);
    try {
      const { data: d } = await api.adminSetTournamentEntry(entry);
      setData(d);
      setEntry(d.tournament_entry);
      setEntryMsg({ ok: true, text: 'Saved. Tournaments that nobody has joined yet use the new numbers.' });
    } catch (err) {
      setEntryMsg({ ok: false, text: err instanceof ApiError ? Object.values(err.fieldErrors)[0]?.[0] ?? err.message : 'Something went wrong. Try again.' });
    } finally {
      setEntryBusy(false);
    }
  }

  function setField(t: TournamentEntryType, k: 'stake' | 'min_players' | 'max_players', v: string) {
    const n = Math.max(0, Math.floor(Number(v) || 0));
    setEntry((cur) => (cur ? { ...cur, [t]: { ...cur[t], [k]: n } } : cur));
  }

  async function saveReferral(e: FormEvent) {
    e.preventDefault();
    setRefBusy(true);
    setRefMsg(null);
    try {
      const { data: d } = await api.adminSetReferral(refPct);
      setData(d);
      setRefMsg({ ok: true, text: d.referral.percent === 0 ? 'Saved. Referral rewards are off.' : `Saved. Referrers now earn ${d.referral.percent}% of the fee.` });
    } catch (err) {
      setRefMsg({ ok: false, text: err instanceof ApiError ? Object.values(err.fieldErrors)[0]?.[0] ?? err.message : 'Something went wrong. Try again.' });
    } finally {
      setRefBusy(false);
    }
  }

  const entryBad = !!entry && TYPES.some(({ value }) => entry[value].max_players > 0 && entry[value].max_players < entry[value].min_players);
  const bad = min > max;

  return (
    <>
      <Backdrop />
      <div className="mx-auto w-full max-w-2xl px-4 pb-16 pt-5 sm:px-6">
        <header className="flex items-center justify-between gap-4">
          <Link to="/admin" className="btn btn-ghost min-h-10 px-3 text-sm">
            <ArrowLeft size={16} aria-hidden="true" /> Admin
          </Link>
          <h1 className="text-xl font-bold tracking-tight">Competition settings</h1>
          <span className="w-20" aria-hidden="true" />
        </header>

        <section className="glass mt-6 p-5 sm:p-6" aria-labelledby="wallet-title">
          <h2 id="wallet-title" className="text-lg font-semibold">Wallet mode</h2>
          <p className="mt-1 text-sm text-mute">Live means players connect a wallet and play for coins. Practice means no wallet and no earnings: duels, rooms and tournaments all run, but every new game is free.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-labelledby="wallet-title">
            {[
              { live: true, label: 'Live', hint: 'Wallets required. Stakes, prizes, fees and referral rewards apply.' },
              { live: false, label: 'Practice', hint: 'No wallet needed. Free games only, no coins won or lost.' },
            ].map((m) => (
              <button key={m.label} role="radio" aria-checked={data?.wallet_live === m.live} disabled={!data || walletBusy} onClick={() => data?.wallet_live !== m.live && setWallet(m.live)} className={`rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${data?.wallet_live === m.live ? (m.live ? 'border-mint bg-mint/15' : 'border-cyan bg-cyan/15') : 'border-white/10 hover:border-white/25'}`}>
                <span className="block font-semibold">{m.label}</span>
                <span className="mt-0.5 block text-sm text-mute">{m.hint}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-mute">Games that already hold stakes still finish and pay out as they were started. Referral rewards pause in practice mode.</p>
        </section>

        <section className="glass mt-6 p-5 sm:p-6" aria-labelledby="mode-title">
          <h2 id="mode-title" className="text-lg font-semibold">What players can enter</h2>
          <p className="mt-1 text-sm text-mute">Switch the lobby between staked prize rooms and daily, weekly and monthly tournaments. Rooms that are already running finish and pay out either way.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="mode-title">
            {MODES.map((m) => (
              <button key={m.value} role="radio" aria-checked={data?.competition_mode === m.value} disabled={!data || modeBusy} onClick={() => setMode(m.value)} className={`rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${data?.competition_mode === m.value ? 'border-violet bg-violet/15' : 'border-white/10 hover:border-white/25'}`}>
                <span className="block font-semibold">{m.label}</span>
                <span className="mt-0.5 block text-sm text-mute">{m.hint}</span>
              </button>
            ))}
          </div>
        </section>

        <form onSubmit={save} className="glass mt-5 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Players per prize room</h2>
          <p className="mt-1 text-sm text-mute">A room starts when it has the maximum, or when its timer ends with at least the minimum. With fewer, everyone is refunded. Rooms that are already open keep the numbers they started with.</p>

          <div className="mt-5 flex flex-wrap gap-10">
            <Stepper label="Minimum players" value={min} min={data?.rooms.hard_min ?? 2} max={data?.rooms.hard_max ?? 50} onChange={setMin} />
            <Stepper label="Maximum players" value={max} min={data?.rooms.hard_min ?? 2} max={data?.rooms.hard_max ?? 50} onChange={setMax} />
          </div>

          {bad && (
            <p role="alert" className="mt-4 text-sm text-hot">
              The minimum cannot be higher than the maximum.
            </p>
          )}
          {msg && (
            <p role="status" className={`mt-4 rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-mint/40 bg-mint/10 text-mint' : 'border-hot/40 bg-hot/10 text-hot'}`}>
              {msg.text}
            </p>
          )}

          <button type="submit" disabled={busy || bad || !data} className="btn btn-primary mt-5">
            {busy ? 'Saving…' : 'Save limits'}
          </button>
        </form>

        {entry && (
          <form onSubmit={saveEntry} className="glass mt-5 p-5 sm:p-6" aria-labelledby="entry-title">
            <h2 id="entry-title" className="text-lg font-semibold">Tournament entry</h2>
            <p className="mt-1 text-sm text-mute">
              Set what players stake to enter each tournament, and how many must join before anyone can play. A stake of 0 keeps it free. The {data?.tournament_fee_percent}% fee is taken on entry and is not returned. The rest pays the top three 50%, 30% and 20%. With too few players, everyone is refunded minus the fee.
            </p>
            <div className="mt-4 space-y-4">
              {TYPES.map(({ value, label }) => (
                <fieldset key={value} className="rounded-xl border border-white/10 p-4">
                  <legend className="px-1 text-sm font-semibold">{label}</legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      ['stake', 'Stake (coins)'],
                      ['min_players', 'Players needed'],
                      ['max_players', 'Player limit (0 = none)'],
                    ] as const).map(([k, text]) => (
                      <label key={k} className="block text-sm text-mute">
                        {text}
                        <input type="number" inputMode="numeric" min={0} value={entry[value][k]} onChange={(e) => setField(value, k, e.target.value)} className="input mt-1 w-full font-mono tabular-nums" aria-label={`${label} ${text}`} />
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            {entryBad && (
              <p role="alert" className="mt-4 text-sm text-hot">
                A player limit cannot be lower than the players needed.
              </p>
            )}
            {entryMsg && (
              <p role="status" className={`mt-4 rounded-lg border px-3 py-2 text-sm ${entryMsg.ok ? 'border-mint/40 bg-mint/10 text-mint' : 'border-hot/40 bg-hot/10 text-hot'}`}>
                {entryMsg.text}
              </p>
            )}
            <button type="submit" disabled={entryBusy || entryBad} className="btn btn-primary mt-5">
              {entryBusy ? 'Saving…' : 'Save tournament entry'}
            </button>
          </form>
        )}

        {data && (
          <section className="glass mt-5 p-5 sm:p-6" aria-labelledby="ref-title">
            <h2 id="ref-title" className="text-lg font-semibold">Referral reward</h2>
            <p className="mt-1 text-sm text-mute">Referrers earn this share of the fee from their friends' staked games. It comes out of the house fee, so friends pay nothing extra. Set 0 to turn referrals off.</p>
            <form onSubmit={saveReferral} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-mute">Share of the fee (%)</span>
                <input type="number" inputMode="numeric" min={0} max={data.referral.max_percent} value={refPct} onChange={(e) => setRefPct(Math.floor(Number(e.target.value) || 0))} className="w-28 rounded-lg border border-white/10 bg-black/30 px-3 py-3 font-mono" />
              </label>
              <button type="submit" disabled={refBusy || refPct < 0 || refPct > data.referral.max_percent} className="btn btn-primary min-h-11">
                {refBusy ? 'Saving…' : 'Save'}
              </button>
            </form>
            <p className="mt-2 text-xs text-mute">Highest allowed: {data.referral.max_percent}%.</p>
            {refMsg && (
              <p role={refMsg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${refMsg.ok ? 'text-mint' : 'text-hot'}`}>
                {refMsg.text}
              </p>
            )}
          </section>
        )}

        {data && (
          <section className="glass mt-5 p-5 sm:p-6" aria-label="Fees and totals">
            <h2 className="text-lg font-semibold">Fees and totals</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-mute">1v1 duel fee</dt>
                <dd className="font-mono text-lg tabular-nums">{data.fees.duel_percent}% of both stakes</dd>
              </div>
              <div>
                <dt className="text-mute">Prize room fee</dt>
                <dd className="font-mono text-lg tabular-nums">{data.fees.room_percent}% of all stakes</dd>
              </div>
              <div>
                <dt className="text-mute">Fees collected so far</dt>
                <dd className="font-mono text-lg tabular-nums">
                  {data.house_fees_total.toLocaleString()} {data.symbol}
                </dd>
                <Link to="/admin/earnings" className="text-sm text-cyan underline-offset-4 hover:underline">
                  See every fee
                </Link>
              </div>
              <div>
                <dt className="text-mute">Rooms open or running</dt>
                <dd className="font-mono text-lg tabular-nums">{data.rooms_open}</dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-mute">Fee percentages and the 50/30/20 split are set in the server settings (config/game.php).</p>
          </section>
        )}
      </div>
    </>
  );
}
