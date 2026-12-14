import type { Question } from './types';

/**
 * Works out which option is correct from the hashed key the server sends with each question,
 * so a pick can be marked right or wrong the instant it is tapped. The server still checks and
 * scores every answer; this only makes the feedback immediate.
 *
 * The key is sha256("salt:questionId:correctOptionId"). Hashing all the options takes well under
 * a millisecond and is done as soon as the question arrives, so the tap itself is a plain lookup.
 */
const known = new Map<string, number | null>();

const cacheKey = (q: Question) => `${q.answer_salt}:${q.id}:${q.answer_key}`;

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Starts working out the correct option for this question. Safe to call more than once. */
export async function prepareAnswer(q: Question | null | undefined): Promise<void> {
  if (!q?.answer_key || !q.answer_salt || known.has(cacheKey(q))) return;
  // crypto.subtle only exists on https (and localhost). Without it, answers wait for the server as before.
  if (typeof crypto === 'undefined' || !crypto.subtle) return;
  const key = cacheKey(q);
  try {
    const hashes = await Promise.all(q.options.map((o) => sha256Hex(`${q.answer_salt}:${q.id}:${o.id}`)));
    const i = hashes.indexOf(q.answer_key);
    known.set(key, i >= 0 ? q.options[i].id : null);
  } catch {
    known.set(key, null);
  }
  if (known.size > 200) known.delete(known.keys().next().value!); // keep the cache small
}

/** The correct option's id, or null when it is not known (yet): then the server's reply decides. */
export function correctOptionFor(q: Question | null | undefined): number | null {
  if (!q?.answer_key || !q.answer_salt) return null;
  return known.get(cacheKey(q)) ?? null;
}
