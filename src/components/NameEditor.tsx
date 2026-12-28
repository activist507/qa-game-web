import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

/** The player's name in the lobby, with a way to change it. Works for guests and wallet players. */
export function NameEditor() {
  const user = useAuth((s) => s.user)!;
  const [value, setValue] = useState<string | null>(null); // null: not editing
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const generated = user.username.startsWith('guest_');

  function close() {
    setValue(null);
    setError(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await useAuth.getState().rename((value ?? '').trim());
      close();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fieldErrors.username?.[0] ?? err.message) : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (value === null) {
    return (
      <div className="flex items-center gap-1">
        <p className="min-w-0 truncate text-xl font-semibold">
          <Link to={`/players/${user.username}`} className="hover:underline">
            {user.username}
          </Link>
        </p>
        <button type="button" onClick={() => setValue(generated ? '' : user.username)} aria-label="Change your name" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-cyan hover:bg-white/8">
          <Pencil size={15} aria-hidden="true" />
          {generated && 'Set name'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} onKeyDown={(e) => e.key === 'Escape' && close()} noValidate>
      <label htmlFor="player-name" className="text-sm text-mute">
        Your name
      </label>
      <input id="player-name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={20} autoFocus autoComplete="nickname" autoCapitalize="none" spellCheck={false} className="input mt-1" aria-invalid={error !== null} aria-describedby="player-name-help" />
      <p id="player-name-help" role={error ? 'alert' : undefined} className={`mt-1 text-xs ${error ? 'text-hot' : 'text-mute'}`}>
        {error ?? '3 to 20 letters, numbers, - or _. Other players see it.'}
      </p>
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={busy || !value.trim()} className="btn btn-primary min-h-11 px-4 text-sm">
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={close} disabled={busy} className="btn btn-ghost min-h-11 px-4 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
