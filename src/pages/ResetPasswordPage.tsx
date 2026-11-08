import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Backdrop } from '../components/Backdrop';
import { Field } from '../components/Field';
import { Wordmark } from '../components/Wordmark';
import { ApiError, api } from '../lib/api';

export default function ResetPasswordPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const email = params.get('email') ?? '';

  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string[]>>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api.resetPassword({ token, email, password: data.password, password_confirmation: data.password_confirmation });
      setDone(true);
      window.setTimeout(() => nav('/login', { replace: true }), 2500);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setFields(err.fieldErrors);
      else setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const linkBroken = !token || !email;

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
        <Link to="/home" aria-label="Back to the home page" className="inline-block mb-8">
            <Wordmark />
          </Link>
        <section className="glass p-6 sm:p-8" aria-labelledby="reset-title">
          <h1 id="reset-title" className="text-2xl font-bold tracking-tight">
            Choose a new password
          </h1>

          {linkBroken ? (
            <div role="alert" className="mt-4">
              <p>This reset link is incomplete.</p>
              <p className="mt-2 text-sm text-mute">Open the link from your email again, or ask for a new one.</p>
              <Link to="/forgot-password" className="btn btn-primary mt-5 w-full">
                Get a new link
              </Link>
            </div>
          ) : done ? (
            <p role="status" className="mt-4">
              Password changed. Taking you to sign in…
            </p>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <p className="text-sm text-mute">
                For <span className="font-medium text-ink">{email}</span>
              </p>
              <Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." error={fields.password?.[0]} />
              <Field name="password_confirmation" label="Confirm new password" type="password" autoComplete="new-password" error={fields.password_confirmation?.[0]} />

              {(error || fields.email) && (
                <div role="alert" className="rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
                  <p>{error ?? fields.email[0]}</p>
                  {fields.email && (
                    <Link to="/forgot-password" className="mt-1 inline-block underline">
                      Get a new link
                    </Link>
                  )}
                </div>
              )}

              <button type="submit" className="btn btn-primary w-full" disabled={busy}>
                {busy ? 'Saving…' : 'Change password'}
              </button>
            </form>
          )}
        </section>
      </main>
    </>
  );
}
