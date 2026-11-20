/** An invite link looks like https://site/?ref=CODE. The code is remembered until the friend connects a wallet. */
const KEY = 'qa_ref';

export function captureRef(): void {
  try {
    const code = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase();
    if (code && /^[A-Z0-9]{4,16}$/.test(code)) localStorage.setItem(KEY, code);
  } catch {
    /* storage can be blocked; the invite then simply does not count */
  }
}

export function getRef(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function clearRef(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to do */
  }
}

export const inviteLink = (code: string) => `${window.location.origin}/?ref=${code}`;
