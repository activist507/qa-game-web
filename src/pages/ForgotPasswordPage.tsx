import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Backdrop } from '../components/Backdrop';
import { Field } from '../components/Field';
import { Wordmark } from '../components/Wordmark';
import { ApiError, api } from '../lib/api';

export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      await api.forgotPassword(email);
      setSentTo(email);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.email) setFieldError(err.fieldErrors.email[0]);
      else setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
        <Link to="/home" aria-label="Back to the home page" className="inline-block mb-8">
            <Wordmark />
          </Link>
        <section className="glass p-6 sm:p-8" aria-labelledby="forgot-title">
          <h1 id="forgot-title" className="text-2xl font-bold tracking-tight">
            Reset your password
          </h1>

          {sentTo ? (
            <div role="status" className="mt-4">
              <p>
                If <span className="font-semibold">{sentTo}</span> has an account, a reset link is on its way. It can take a minute to arrive, and it expires in an hour.
              </p>
              <p className="mt-3 text-sm text-mute">Nothing in your inbox? Check spam, or try again with the email you signed up with.</p>
            </div>
          ) : (
            <>
              <p className="mt-2 text-mute">Enter your email and we'll send you a link to choose a new password.</p>
              <form onSubmit={submit} className="mt-6 space-y-4">
                <Field name="email" label="Email" type="email" autoComplete="email" error={fieldError} />
                {error && (
                  <p role="alert" className="rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn btn-primary w-full" disabled={busy}>
                  {busy ? 'Sending…' : 'Send reset link'}
                </button>
              </form>
            </>
          )}

          <p className="mt-6 text-center text-sm">
            <Link to="/login" className="text-cyan underline-offset-4 hover:underline">
              Back to sign in
            </Link>
          </p>
        </section>
      </main>
    </>
  );
}
