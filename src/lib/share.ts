export type ShareResult = 'shared' | 'copied' | 'cancelled';

/** Opens the phone's share sheet, or copies the text and link where there isn't one. */
export async function shareOrCopy(title: string, text: string, url: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'; // closed the sheet
      /* sharing is blocked here: copy instead */
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    window.prompt('Copy this to share', `${text} ${url}`);
    return 'cancelled';
  }
}
