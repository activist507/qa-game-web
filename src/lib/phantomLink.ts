import nacl from 'tweetnacl';
import { api } from './api';
import { b58decode, b58encode } from './base58';

/**
 * Phantom's deeplink flow for phones, where no wallet extension exists in the browser.
 * Phantom opens for a moment and sends the player back to this same page in their own browser, so they stay here.
 * It takes two short trips: one to share the address, one to sign the free sign-in message.
 * Docs: https://docs.phantom.com/phantom-deeplinks
 */
const UL = 'https://phantom.com/ul/v1';
const KEY = 'qa_phantom';
const TTL_MS = 15 * 60 * 1000;

interface Pending {
  sec: string; // our one-off encryption key for this sign-in, base58
  pub: string;
  phantomPub?: string;
  session?: string;
  address?: string;
  nonce?: string;
  at: number;
}

export type PhantomReturn =
  | { kind: 'sign'; address: string; signUrl: string }
  | { kind: 'done'; address: string; nonce: string; signature: string }
  | { kind: 'error'; message: string };

const origin = () => window.location.origin;
const redirect = (step: 'connect' | 'sign') => `${origin()}/login?phantom=${step}`;

function load(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pending | null;
    if (p && Date.now() - p.at < TTL_MS) return p;
  } catch {
    /* fall through */
  }
  return null;
}
const save = (p: Pending) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage is blocked: the return trip will fail with a clear message */
  }
};
const forget = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to do */
  }
};

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
};

/** Step 1: where to send the player so Phantom can share their address. Call it from a tap. */
export function connectUrl(): string {
  const kp = nacl.box.keyPair();
  save({ sec: b58encode(kp.secretKey), pub: b58encode(kp.publicKey), at: Date.now() });
  const q = new URLSearchParams({ app_url: origin(), dapp_encryption_public_key: b58encode(kp.publicKey), redirect_link: redirect('connect'), cluster: 'mainnet-beta' });
  return `${UL}/connect?${q}`;
}

function decrypt(p: Pending, params: URLSearchParams): any {
  const theirs = params.get('phantom_encryption_public_key') ?? p.phantomPub;
  const nonce = params.get('nonce');
  const data = params.get('data');
  if (!theirs || !nonce || !data) throw new Error('missing');
  const shared = nacl.box.before(b58decode(theirs), b58decode(p.sec));
  const plain = nacl.box.open.after(b58decode(data), b58decode(nonce), shared);
  if (!plain) throw new Error('decrypt');
  return JSON.parse(new TextDecoder().decode(plain));
}

const failed = (message: string): PhantomReturn => {
  forget();
  return { kind: 'error', message };
};

const cancelled = 'Sign-in was cancelled in Phantom. Tap connect to try again.';
const lost = 'We lost track of this sign-in. This happens when Phantom returns to a different browser than the one you started in. Tap connect to start again.';

async function process(params: URLSearchParams): Promise<PhantomReturn> {
  if (params.get('errorCode')) return failed(params.get('errorCode') === '4001' ? cancelled : params.get('errorMessage') || cancelled);

  const p = load();
  if (!p) return failed(lost);
  const step = params.get('phantom');

  try {
    if (step === 'connect') {
      const out = decrypt(p, params);
      const next: Pending = { ...p, phantomPub: params.get('phantom_encryption_public_key')!, session: out.session, address: out.public_key, at: Date.now() };

      // Ask the server for the message now, so the next tap is a plain link and the browser lets it open Phantom.
      const { nonce, message } = await api.walletNonce(next.address!);
      next.nonce = nonce;
      save(next);

      const shared = nacl.box.before(b58decode(next.phantomPub!), b58decode(next.sec));
      const iv = nacl.randomBytes(24);
      const payload = JSON.stringify({ message: b58encode(new TextEncoder().encode(message)), session: next.session, display: 'utf8' });
      const sealed = nacl.box.after(new TextEncoder().encode(payload), iv, shared);
      const q = new URLSearchParams({ dapp_encryption_public_key: next.pub, nonce: b58encode(iv), redirect_link: redirect('sign'), payload: b58encode(sealed) });
      return { kind: 'sign', address: next.address!, signUrl: `${UL}/signMessage?${q}` };
    }

    if (step === 'sign' && p.address && p.nonce) {
      const out = decrypt(p, params);
      forget();
      return { kind: 'done', address: p.address, nonce: p.nonce, signature: toBase64(b58decode(out.signature)) };
    }
  } catch {
    return failed('Phantom sent back something we could not read. Tap connect to try again.');
  }
  return failed(lost);
}

// React runs effects twice in development; this makes sure a return trip is only processed once.
const seen = new Map<string, Promise<PhantomReturn>>();
export function handlePhantomReturn(search: string): Promise<PhantomReturn> | null {
  const params = new URLSearchParams(search);
  if (!params.get('phantom')) return null;
  if (!seen.has(search)) seen.set(search, process(params));
  return seen.get(search)!;
}
