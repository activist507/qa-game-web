import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { Backdrop } from '../components/Backdrop';
import { TimerRing } from '../components/TimerRing';
import { Wordmark } from '../components/Wordmark';
import { ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

/** A looping demo of the time bank: it drains, then a right answer adds two seconds. */
function DemoRing() {
  const reduce = useReducedMotion();
  const [ms, setMs] = useState(42_000);
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      setMs((current) => {
        let next = current - 100;
        if (tick % 22 === 0) {
          next += 2_000;
          setFlash((f) => f + 1);
        }
        return next < 12_000 ? 42_000 : next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [reduce]);

  return <TimerRing ms={ms} flashSeq={flash} flashKind="gain" className="w-[230px] sm:w-[300px] lg:w-[380px]" />;
}

interface FieldProps {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  error?: string;
}

// Defined at module level so typing never remounts the input.
function Field({ name, label, type = 'text', autoComplete, hint, error }: FieldProps) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-mute">
        {label}
      </label>
      <input id={name} name={name} type={type} required autoComplete={autoComplete} className="input" aria-invalid={!!error} aria-describedby={error ? `${name}-err` : undefined} />
      {error ? (
        <p id={`${name}-err`} className="mt-1.5 text-sm text-hot">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-sm text-mute/80">{hint}</p>
      ) : null}
    </div>
  );
}

type Mode = 'login' | 'register';

export default function AuthPage() {
  const status = useAuth((s) => s.status);
  const { login, register } = useAuth.getState();
  const [mode, setMode] = useState<Mode>('register');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string[]>>({});

  if (status === 'in') return <Navigate to="/" replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      if (mode === 'login') await login(data.email, data.password);
      else
        await register({
          name: data.name,
          username: data.username,
          email: data.email,
          password: data.password,
          password_confirmation: data.password_confirmation,
        });
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fieldErrors);
        setError(Object.keys(err.fieldErrors).length ? null : err.message);
      } else setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Backdrop />
      <main className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_460px] lg:gap-16">
        <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <Wordmark className="mb-8 lg:mb-14" />
          <DemoRing />
          <h1 className="mt-8 max-w-md text-balance text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-[2.75rem]">Every right answer buys you time.</h1>
          <p className="mt-4 max-w-md text-pretty text-mute">Start each round with 60 seconds. Answer fast, build combos, and climb from Bronze to Diamond.</p>
        </section>

        <section className="glass p-6 sm:p-8" aria-labelledby="auth-title">
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-white/5 p-1" role="tablist" aria-label="Account">
            {(['register', 'login'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                  setFields({});
                }}
                className={`min-h-10 rounded-lg text-sm font-semibold transition-colors ${mode === m ? 'bg-white/12 text-ink' : 'text-mute hover:text-ink'}`}
              >
                {m === 'register' ? 'Create account' : 'Sign in'}
              </button>
            ))}
          </div>

          <h2 id="auth-title" className="sr-only">
            {mode === 'register' ? 'Create account' : 'Sign in'}
          </h2>

          <form key={mode} onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <>
                <Field name="name" label="Name" autoComplete="name" error={fields.name?.[0]} />
                <Field name="username" label="Username" autoComplete="username" hint="3 to 20 letters, numbers, dashes or underscores." error={fields.username?.[0]} />
              </>
            )}
            <Field name="email" label="Email" type="email" autoComplete="email" error={fields.email?.[0]} />
            <Field name="password" label="Password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} hint={mode === 'register' ? 'At least 8 characters.' : undefined} error={fields.password?.[0]} />
            {mode === 'register' && <Field name="password_confirmation" label="Confirm password" type="password" autoComplete="new-password" error={fields.password_confirmation?.[0]} />}

            {error && (
              <p role="alert" className="rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? 'One moment…' : mode === 'register' ? 'Create account' : 'Sign in'}
            </button>
          </form>
        </section>
      </main>
    </>
  );
}
