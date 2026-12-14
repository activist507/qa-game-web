import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { COLORS } from '../config';
import { api } from '../lib/api';
import type { AdminMessages } from '../lib/types';
import { useAuth } from '../store/auth';

export default function AdminMessagesPage() {
  const user = useAuth((s) => s.user);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminMessages | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    api
      .adminMessages(page)
      .then((r) => (setData(r), setFailed(false)))
      .catch(() => setFailed(true));
  }, [page]);
  useEffect(load, [load]);

  async function markRead(id: number) {
    try {
      await api.adminMessageRead(id);
      load();
    } catch {
      setFailed(true);
    }
  }

  if (!user?.is_admin) return <Navigate to="/lobby" replace />;

  return (
    <>
      <Backdrop />
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
        <header className="flex items-center justify-between gap-4">
          <Link to="/admin" className="btn btn-ghost min-h-10 px-3 text-sm">
            <ArrowLeft size={16} aria-hidden="true" /> Question review
          </Link>
          <h1 className="text-xl font-bold tracking-tight">Messages{data ? ` (${data.unread} unread)` : ''}</h1>
        </header>

        {failed && (
          <p role="alert" className="mt-6 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            Couldn't load messages. Refresh to try again.
          </p>
        )}
        {!data && !failed && <div className="glass mt-6 h-48 animate-pulse" aria-hidden="true" />}
        {data && data.data.length === 0 && <p className="mt-8 text-mute">No messages yet. They show up here when someone uses the contact page.</p>}

        <ul className="mt-6 space-y-3">
          {data?.data.map((m) => (
            <li key={m.id} className="glass p-4" style={m.read ? undefined : { borderColor: `${COLORS.cyan}66` }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{m.name}</p>
                  <a href={`mailto:${m.email}`} className="text-sm text-cyan hover:underline">
                    {m.email}
                  </a>
                  {m.created_at && <p className="text-sm text-mute">{new Date(m.created_at).toLocaleString()}</p>}
                </div>
                {m.read ? (
                  <span className="flex items-center gap-1.5 text-sm text-mute">
                    <Check size={16} aria-hidden="true" /> Read
                  </span>
                ) : (
                  <button onClick={() => markRead(m.id)} className="btn btn-ghost min-h-10 px-4 text-sm">
                    Mark as read
                  </button>
                )}
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words text-ink/90">{m.message}</p>
            </li>
          ))}
        </ul>

        {data && data.meta.last_page > 1 && (
          <div className="mt-6 flex items-center justify-between text-sm text-mute">
            <button onClick={() => setPage((p) => p - 1)} disabled={page <= 1} className="btn btn-ghost min-h-10 px-4 text-sm">
              Newer
            </button>
            <span>
              Page {data.meta.current_page} of {data.meta.last_page}
            </span>
            <button onClick={() => setPage((p) => p + 1)} disabled={page >= data.meta.last_page} className="btn btn-ghost min-h-10 px-4 text-sm">
              Older
            </button>
          </div>
        )}
      </div>
    </>
  );
}
