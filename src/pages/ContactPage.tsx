import { useState, type FormEvent } from 'react';
import { Mail } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../store/auth';

const CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || '';

export default function ContactPage() {
  const user = useAuth((s) => s.user);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setState('sending');
    setError(null);
    setFields({});
    try {
      await api.sendContact({ name: d.name.trim(), email: d.email.trim(), message: d.message.trim(), website: d.website ?? '' });
      setState('sent');
    } catch (err) {
      setState('idle');
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setFields(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])));
          return setError('Check the highlighted fields and try again.');
        }
        if (err.status === 429) return setError('You have sent a few messages already. Please wait a minute and try again.');
        return setError(err.message);
      }
      setError('Something went wrong. Try again.');
    }
  }

  return (
    <PublicLayout>
      <div className="mx-auto w-full max-w-2xl px-4 pb-4 pt-12 sm:px-6 lg:pt-16">
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Contact us</h1>
        <p className="mt-4 text-lg text-mute">Found a bug, have an idea, or need help with your account? Send us a message.</p>

        {state === 'sent' ? (
          <div className="glass mt-8 p-6 sm:p-8" role="status">
            <h2 className="text-xl font-bold">Message sent</h2>
            <p className="mt-2 text-mute">Thanks for writing. We will reply by email if your message needs an answer.</p>
            <button onClick={() => setState('idle')} className="btn btn-ghost mt-6">
              Send another
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="glass mt-8 space-y-4 p-6 sm:p-8" noValidate>
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-mute">
                Your name
              </label>
              <input id="name" name="name" required maxLength={100} autoComplete="name" defaultValue={user && !user.is_guest ? user.name : ''} className="input" aria-invalid={!!fields.name} aria-describedby={fields.name ? 'name-err' : undefined} />
              {fields.name && (
                <p id="name-err" className="mt-1.5 text-sm text-hot">
                  {fields.name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-mute">
                Email address
              </label>
              <input id="email" name="email" type="email" required maxLength={255} autoComplete="email" defaultValue={user?.email ?? ''} className="input" aria-invalid={!!fields.email} aria-describedby="email-note" />
              <p id="email-note" className={`mt-1.5 text-sm ${fields.email ? 'text-hot' : 'text-mute/80'}`}>
                {fields.email ?? 'We only use this to reply to you.'}
              </p>
            </div>
            <div>
              <label htmlFor="message" className="mb-1.5 block text-sm font-medium text-mute">
                Message
              </label>
              <textarea
                id="message"
                name="message"
                required
                minLength={10}
                maxLength={2000}
                rows={6}
                className="input min-h-36 resize-y py-3"
                aria-invalid={!!fields.message}
                aria-describedby={fields.message ? 'message-err' : undefined}
              />
              {fields.message && (
                <p id="message-err" className="mt-1.5 text-sm text-hot">
                  {fields.message}
                </p>
              )}
            </div>

            {/* Honeypot: hidden from people and screen readers, tempting to bots. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="website">Leave this empty</label>
              <input id="website" name="website" tabIndex={-1} autoComplete="off" />
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
                {error}
              </p>
            )}
            <button type="submit" disabled={state === 'sending'} className="btn btn-primary w-full sm:w-auto">
              {state === 'sending' ? 'Sending…' : 'Send message'}
            </button>
          </form>
        )}

        {CONTACT_EMAIL && (
          <p className="mt-6 flex items-center gap-2 text-mute">
            <Mail size={18} aria-hidden="true" /> Prefer email? Write to{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-ink underline decoration-white/30 underline-offset-4 hover:decoration-cyan">
              {CONTACT_EMAIL}
            </a>
          </p>
        )}
      </div>
    </PublicLayout>
  );
}
