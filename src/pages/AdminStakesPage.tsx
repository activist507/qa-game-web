import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { ApiError, api } from '../lib/api';
import type { StakeKind, StakeRow } from '../lib/types';
import { useAuth } from '../store/auth';

const KINDS: Array<{ kind: StakeKind; title: string; hint: string }> = [
  { kind: 'duel', title: 'Duel stakes', hint: 'Amounts players can stake in a 1v1 duel. A free duel is always available.' },
  { kind: 'room', title: 'Prize room stakes', hint: 'Amounts players can stake to join a prize room. At least one must stay on.' },
];

const same = (a: StakeRow[], b: StakeRow[]) => JSON.stringify(a) === JSON.stringify(b);

/** Admins decide which stake amounts players can pick, and switch amounts off or remove them. */
export default function AdminStakesPage() {
  const user = useAuth((s) => s.user);
  const [saved, setSaved] = useState<Record<StakeKind, StakeRow[]> | null>(null);
  const [draft, setDraft] = useState<Record<StakeKind, StakeRow[]> | null>(null);
  const [symbol, setSymbol] = useState('coins');
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    api
      .adminSettings()
      .then(({ data }) => {
        setSaved(data.stakes);
        setDraft(data.stakes);
        setSymbol(data.symbol);
      })
      .catch(() => setLoadError(true));
  }, []);

  if (!user?.is_admin) return <Navigate to="/lobby" replace />;

  return (
    <>
      <Backdrop />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <Link to="/admin" className="btn btn-ghost min-h-10 px-3 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> Admin
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Stake amounts</h1>
        <p className="mt-1 text-mute">Choose what players can stake. Changes apply to new joins. Players already in a room or queue keep their stake.</p>

        {loadError && (
          <p role="alert" className="mt-5 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn&apos;t load the stakes. Refresh to try again.
          </p>
        )}
        {!draft && !loadError && <div className="glass mt-6 h-48 animate-pulse" />}

        {draft &&
          saved &&
          KINDS.map(({ kind, title, hint }) => (
            <StakeEditor
              key={kind}
              title={title}
              hint={hint}
              symbol={symbol}
              kind={kind}
              rows={draft[kind]}
              dirty={!same(draft[kind], saved[kind])}
              onChange={(rows) => setDraft({ ...draft, [kind]: rows })}
              onSaved={(rows) => {
                setSaved({ ...saved, [kind]: rows });
                setDraft({ ...draft, [kind]: rows });
              }}
            />
          ))}
      </main>
    </>
  );
}

function StakeEditor({ title, hint, symbol, kind, rows, dirty, onChange, onSaved }: { title: string; hint: string; symbol: string; kind: StakeKind; rows: StakeRow[]; dirty: boolean; onChange: (r: StakeRow[]) => void; onSaved: (r: StakeRow[]) => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function add(e: FormEvent) {
    e.preventDefault();
    const amount = Math.floor(Number(value));
    setMsg(null);
    if (!Number.isFinite(amount) || amount < 1) return setMsg({ ok: false, text: 'Enter a whole amount of 1 or more.' });
    if (rows.some((r) => r.amount === amount)) return setMsg({ ok: false, text: `${amount.toLocaleString()} is already in the list.` });
    onChange([...rows, { amount, enabled: true }].sort((a, b) => a.amount - b.amount));
    setValue('');
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const { data } = await api.adminSetStakes(kind, rows);
      onSaved(data.stakes[kind]);
      setMsg({ ok: true, text: 'Saved. Players see the new amounts now.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? Object.values(err.fieldErrors)[0]?.[0] ?? err.message : 'Something went wrong. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  const id = `stakes-${kind}`;

  return (
    <section className="glass mt-6 p-5 sm:p-6" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="mt-1 text-sm text-mute">{hint}</p>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-mute">No amounts yet. Add one below.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10">
          {rows.map((r) => (
            <li key={r.amount} className="flex items-center gap-3 px-3 py-2.5">
              <span className={`min-w-0 flex-1 truncate font-mono tabular-nums ${r.enabled ? '' : 'text-mute line-through'}`}>
                {r.amount.toLocaleString()} <span className="font-sans text-sm text-mute">{symbol}</span>
              </span>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-mute">
                <input type="checkbox" checked={r.enabled} onChange={(e) => onChange(rows.map((x) => (x.amount === r.amount ? { ...x, enabled: e.target.checked } : x)))} className="size-5 accent-mint" aria-label={`${r.amount.toLocaleString()} switched on`} />
                {r.enabled ? 'On' : 'Off'}
              </label>
              <button type="button" onClick={() => onChange(rows.filter((x) => x.amount !== r.amount))} className="btn btn-ghost size-11 min-h-0 p-0" aria-label={`Remove ${r.amount.toLocaleString()}`}>
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-4 flex gap-2">
        <input type="number" inputMode="numeric" min={1} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Add an amount" aria-label={`Add a ${kind} stake amount`} className="input min-w-0 flex-1 font-mono tabular-nums" />
        <button type="submit" className="btn btn-ghost min-h-11 shrink-0">
          <Plus size={16} aria-hidden="true" /> Add
        </button>
      </form>

      {msg && (
        <p role="status" className={`mt-4 rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-mint/40 bg-mint/10 text-mint' : 'border-hot/40 bg-hot/10 text-hot'}`}>
          {msg.text}
        </p>
      )}

      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={save} disabled={busy || !dirty} className="btn btn-primary">
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        {dirty && <span className="text-sm text-mute">Unsaved changes</span>}
      </div>
    </section>
  );
}
