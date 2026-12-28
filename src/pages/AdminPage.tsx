import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Pencil, RotateCcw, Search, X } from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { COLORS, DIFFICULTY_LABEL } from '../config';
import { ApiError, api } from '../lib/api';
import type { AdminList, AdminQuestion, AdminStat, AdminStatus } from '../lib/types';
import { useAuth } from '../store/auth';

const TABS: Array<{ key: AdminStatus; label: string; color: string }> = [
  { key: 'draft', label: 'Drafts', color: COLORS.violet },
  { key: 'published', label: 'Live', color: COLORS.mint },
  { key: 'retired', label: 'Rejected', color: COLORS.hot },
];

const CATEGORY_NAMES: Record<string, string> = { 'general-knowledge': 'General Knowledge', crypto: 'Crypto', football: 'Football', history: 'History' };

function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Edits one question in place: text, difficulty, explanation, option text and which option is correct. */
function Editor({ q, onSave, onCancel }: { q: AdminQuestion; onSave: (q: AdminQuestion) => void; onCancel: () => void }) {
  const [body, setBody] = useState(q.body);
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(q.difficulty);
  const [explanation, setExplanation] = useState(q.explanation ?? '');
  const [options, setOptions] = useState(q.options.map((o) => ({ id: o.id, body: o.body, is_correct: o.is_correct })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.adminUpdate(q.id, { body, difficulty, explanation: explanation.trim() || null, options });
      onSave(data);
    } catch (err) {
      if (err instanceof ApiError) setError(Object.values(err.fieldErrors)[0]?.[0] ?? err.message);
      else setError('Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-4 border-t border-white/10 pt-4">
      <div>
        <label htmlFor={`body-${q.id}`} className="mb-1.5 block text-sm font-medium text-mute">
          Question
        </label>
        <textarea id={`body-${q.id}`} value={body} onChange={(e) => setBody(e.target.value)} rows={2} required className="input min-h-20 py-2.5" />
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-mute">Answers (select the correct one)</legend>
        <div className="space-y-2">
          {options.map((o, i) => (
            <div key={o.id} className="flex items-center gap-3">
              <input type="radio" name={`correct-${q.id}`} checked={o.is_correct} onChange={() => setOptions(options.map((x) => ({ ...x, is_correct: x.id === o.id })))} className="size-4 accent-mint" aria-label={`Option ${i + 1} is correct`} />
              <input value={o.body} onChange={(e) => setOptions(options.map((x) => (x.id === o.id ? { ...x, body: e.target.value } : x)))} required className="input" aria-label={`Option ${i + 1}`} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <div>
          <label htmlFor={`diff-${q.id}`} className="mb-1.5 block text-sm font-medium text-mute">
            Difficulty
          </label>
          <select id={`diff-${q.id}`} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as 1 | 2 | 3)} className="input">
            <option value={1}>Easy</option>
            <option value={2}>Medium</option>
            <option value={3}>Hard</option>
          </select>
        </div>
        <div>
          <label htmlFor={`exp-${q.id}`} className="mb-1.5 block text-sm font-medium text-mute">
            Explanation shown after answering
          </label>
          <input id={`exp-${q.id}`} value={explanation} onChange={(e) => setExplanation(e.target.value)} className="input" />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-ghost min-h-10 text-sm">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="btn btn-primary min-h-10 text-sm">
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}

function QuestionCard(props: {
  q: AdminQuestion;
  selected: boolean;
  editing: boolean;
  busy: boolean;
  onSelect: (on: boolean) => void;
  onStatus: (status: AdminStatus) => void;
  onEdit: () => void;
  onSaved: (q: AdminQuestion) => void;
  onCancel: () => void;
}) {
  const { q, selected, editing, busy } = props;

  return (
    <article className="glass p-4 sm:p-5" style={selected ? { borderColor: `${COLORS.violet}99` } : undefined}>
      <div className="flex items-start gap-3">
        <input type="checkbox" checked={selected} onChange={(e) => props.onSelect(e.target.checked)} className="mt-1.5 size-5 accent-violet" aria-label={`Select question ${q.id}`} />

        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
            <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-ink/80">{q.category.name}</span>
            <span>{DIFFICULTY_LABEL[q.difficulty]}</span>
            <span className="font-mono text-xs">#{q.id}</span>
            {q.source === 'import' && <span className="text-amber">Imported</span>}
          </div>

          <h3 className="text-lg font-semibold leading-snug">{q.body}</h3>

          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {q.options.map((o) => (
              <li key={o.id} className="flex items-start gap-2 rounded-lg px-3 py-2 text-sm" style={o.is_correct ? { background: `${COLORS.mint}1f`, color: COLORS.mint } : { background: 'rgb(255 255 255 / 0.04)', color: 'var(--color-mute)' }}>
                {o.is_correct && <Check size={15} strokeWidth={3} className="mt-0.5 shrink-0" aria-label="Correct answer" />}
                <span>{o.body}</span>
              </li>
            ))}
          </ul>

          {q.explanation && <p className="mt-3 text-sm text-mute">{q.explanation}</p>}
        </div>
      </div>

      {editing ? (
        <Editor q={q} onSave={props.onSaved} onCancel={props.onCancel} />
      ) : (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={props.onEdit} className="btn btn-ghost min-h-11 px-3 text-sm">
            <Pencil size={14} aria-hidden="true" /> Edit
          </button>
          {q.status === 'draft' && (
            <button onClick={() => props.onStatus('retired')} disabled={busy} className="btn btn-ghost min-h-11 px-3 text-sm hover:!border-hot/60 hover:!text-hot">
              <X size={15} aria-hidden="true" /> Reject
            </button>
          )}
          {q.status !== 'draft' && (
            <button onClick={() => props.onStatus('draft')} disabled={busy} className="btn btn-ghost min-h-11 px-3 text-sm">
              <RotateCcw size={14} aria-hidden="true" /> {q.status === 'published' ? 'Unpublish' : 'Back to drafts'}
            </button>
          )}
          {q.status !== 'published' && (
            <button onClick={() => props.onStatus('published')} disabled={busy} className="btn btn-primary min-h-11 px-3.5 text-sm">
              <Check size={15} strokeWidth={3} aria-hidden="true" /> Approve
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function Review() {
  const [status, setStatus] = useState<AdminStatus>('draft');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [reloadKey, setReloadKey] = useState(0);

  const [list, setList] = useState<AdminList | null>(null);
  const [stats, setStats] = useState<AdminStat[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Any filter change goes back to page 1.
  useEffect(() => setPage(1), [status, category, debouncedSearch, perPage]);

  useEffect(() => {
    let current = true;
    setError(null);
    api
      .adminQuestions({ status, category: category || undefined, search: debouncedSearch || undefined, page, per_page: perPage })
      .then((res) => {
        if (!current) return;
        setList(res);
        setSelected(new Set());
        setEditingId(null);
      })
      .catch((e) => current && setError(e instanceof ApiError ? e.message : 'Could not load questions.'));
    return () => {
      current = false;
    };
  }, [status, category, debouncedSearch, page, perPage, reloadKey]);

  const loadStats = useCallback(() => {
    api.adminStats().then((r) => setStats(r.data)).catch(() => undefined);
  }, []);
  useEffect(loadStats, [loadStats, reloadKey]);

  const total = (cat: string, st: AdminStatus) => stats.filter((s) => s.category === cat && s.status === st).reduce((n, s) => n + Number(s.total), 0);
  // These categories always show; any new category appears once it has questions.
  const categories = Array.from(new Set([...Object.keys(CATEGORY_NAMES), ...stats.map((s) => s.category)]));

  async function move(ids: number[], to: AdminStatus) {
    setBusy(true);
    setError(null);
    try {
      await api.adminBulkStatus(ids, to);
      // If this empties the page, step back so we never sit on a page that no longer exists.
      const emptied = list && ids.length >= list.data.length && page > 1;
      if (emptied) setPage(page - 1);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: number, on: boolean) {
    const next = new Set(selected);
    on ? next.add(id) : next.delete(id);
    setSelected(next);
  }

  const items = list?.data ?? [];
  const allSelected = items.length > 0 && items.every((q) => selected.has(q.id));
  const tab = TABS.find((t) => t.key === status)!;

  return (
    <>
      <Backdrop />
      <div className="mx-auto w-full max-w-4xl px-4 pb-32 pt-5 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/lobby" className="btn btn-ghost min-h-10 px-3 text-sm">
            <ArrowLeft size={16} aria-hidden="true" /> Lobby
          </Link>
          <h1 className="text-xl font-bold tracking-tight">Question review</h1>
          <Link to="/admin/settings" className="btn btn-ghost min-h-10 px-3 text-sm">
            Competitions
          </Link>
          <Link to="/admin/stakes" className="btn btn-ghost min-h-10 px-3 text-sm">
            Stakes
          </Link>
          <Link to="/admin/earnings" className="btn btn-ghost min-h-10 px-3 text-sm">
            Earnings
          </Link>
          <Link to="/admin/messages" className="btn btn-ghost min-h-10 px-3 text-sm">
            Messages
          </Link>
        </header>

        {/* Counts per category */}
        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Question counts">
          {categories.map((c) => (
            <button key={c} onClick={() => setCategory(category === c ? '' : c)} aria-pressed={category === c} className="glass p-4 text-left transition-colors" style={category === c ? { borderColor: `${COLORS.cyan}99` } : undefined}>
              <p className="font-semibold">{CATEGORY_NAMES[c] ?? c}</p>
              <p className="mt-2 flex gap-4 font-mono text-sm tabular-nums">
                <span style={{ color: COLORS.violet }}>{total(c, 'draft')} drafts</span>
                <span style={{ color: COLORS.mint }}>{total(c, 'published')} live</span>
              </p>
            </button>
          ))}
        </section>

        {/* Filters */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="grid grid-cols-3 rounded-xl bg-white/5 p-1 sm:w-80" role="tablist" aria-label="Status">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={status === t.key} onClick={() => setStatus(t.key)} className={`min-h-10 rounded-lg text-sm font-semibold transition-colors ${status === t.key ? 'bg-white/12 text-ink' : 'text-mute hover:text-ink'}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search question text" className="input pl-10" aria-label="Search question text" />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
            {error}
          </p>
        )}

        {/* List */}
        <div className="mt-5 flex items-center justify-between text-sm text-mute">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? new Set(items.map((q) => q.id)) : new Set())} disabled={!items.length} className="size-5 accent-violet" />
            Select all on this page
          </label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2">
              Per page
              <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))} className="input !min-h-11 !w-auto !py-0 !pl-3 !pr-8 text-sm" aria-label="Questions per page">
                {[20, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {list && (
              <span className="font-mono tabular-nums">
                {list.meta.total} {tab.label.toLowerCase()}
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 space-y-3">
          {list === null && !error && [0, 1, 2].map((i) => <div key={i} className="glass h-40 animate-pulse" />)}

          {list && items.length === 0 && (
            <div className="glass p-8 text-center">
              <p className="font-semibold">{status === 'draft' ? 'No drafts to review' : `Nothing in ${tab.label.toLowerCase()}`}</p>
              <p className="mt-1 text-sm text-mute">{status === 'draft' ? 'Import a question file with the --draft option and it will appear here.' : 'Try another category or search.'}</p>
            </div>
          )}

          {items.map((q) => (
            <QuestionCard
              key={q.id}
              q={q}
              selected={selected.has(q.id)}
              editing={editingId === q.id}
              busy={busy}
              onSelect={(on) => toggle(q.id, on)}
              onStatus={(to) => move([q.id], to)}
              onEdit={() => setEditingId(q.id)}
              onCancel={() => setEditingId(null)}
              onSaved={(saved) => {
                setList((l) => (l ? { ...l, data: l.data.map((x) => (x.id === saved.id ? saved : x)) } : l));
                setEditingId(null);
              }}
            />
          ))}
        </div>

        {list && list.meta.last_page > 1 && (
          <nav className="mt-6 flex items-center justify-between" aria-label="Pages">
            <button onClick={() => setPage(page - 1)} disabled={page <= 1} className="btn btn-ghost min-h-10 px-3 text-sm">
              <ChevronLeft size={16} aria-hidden="true" /> Previous
            </button>
            <span className="font-mono text-sm tabular-nums text-mute">
              Page {list.meta.current_page} of {list.meta.last_page}
            </span>
            <button onClick={() => setPage(page + 1)} disabled={page >= list.meta.last_page} className="btn btn-ghost min-h-10 px-3 text-sm">
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-void/90 px-4 py-3 backdrop-blur" role="region" aria-label="Bulk actions">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-sm tabular-nums">{selected.size} selected</span>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setSelected(new Set())} className="btn btn-ghost min-h-10 px-3 text-sm">
                Clear
              </button>
              {status !== 'retired' && (
                <button onClick={() => move([...selected], 'retired')} disabled={busy} className="btn btn-ghost min-h-10 px-3 text-sm hover:!border-hot/60 hover:!text-hot">
                  Reject selected
                </button>
              )}
              {status !== 'published' && (
                <button onClick={() => move([...selected], 'published')} disabled={busy} className="btn btn-primary min-h-10 px-4 text-sm">
                  Approve selected
                </button>
              )}
              {status === 'published' && (
                <button onClick={() => move([...selected], 'draft')} disabled={busy} className="btn btn-ghost min-h-10 px-3 text-sm">
                  Unpublish selected
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminPage() {
  const user = useAuth((s) => s.user);
  if (!user?.is_admin) return <Navigate to="/lobby" replace />;
  return <Review />;
}
