import { useEffect, useRef, useState } from 'react';
import { Wallet as WalletIcon } from 'lucide-react';
import type { Wallet } from '@wallet-standard/base';
import { ApiError } from '../lib/api';
import { LINK_WALLETS, connectUrl, handleWalletReturn } from '../lib/walletLink';
import { isMobile, listWallets, onWalletsChange } from '../lib/wallet';
import { useAuth } from '../store/auth';

/** Lists the wallets found in the browser. Picking one asks the wallet to sign a free message. */
export function ConnectWallet({ onConnected }: { onConnected?: () => void }) {
  const [wallets, setWallets] = useState<Wallet[]>(() => listWallets());
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Phone flow: the wallet sends the player back here after each of its two short trips.
  const [phone, setPhone] = useState<{ kind: 'working' } | { kind: 'sign'; address: string; signUrl: string; wallet: string } | null>(() => (new URLSearchParams(window.location.search).get('wl') ? { kind: 'working' } : null));

  const box = useRef<HTMLDivElement>(null);
  // On a phone the card sits below the hero, so bring it into view when the wallet sends the player back.
  useEffect(() => {
    if (phone || error) box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [phone, error]);

  useEffect(() => {
    const returning = handleWalletReturn(window.location.search);
    if (!returning) return;
    let live = true;
    returning.then(async (r) => {
      if (!live) return;
      window.history.replaceState(null, '', '/login');
      if (r.kind === 'sign') return setPhone(r);
      if (r.kind === 'error') {
        setPhone(null);
        return setError(r.message);
      }
      try {
        await useAuth.getState().connectWithProof({ address: r.address, nonce: r.nonce, signature: r.signature });
        onConnected?.();
      } catch (e) {
        setPhone(null);
        setError(e instanceof ApiError ? e.fieldErrors.signature?.[0] ?? e.fieldErrors.nonce?.[0] ?? e.message : 'Could not finish signing in. Try again.');
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sync = () => setWallets(listWallets());
    sync();
    return onWalletsChange(sync);
  }, []);

  async function pick(wallet: Wallet) {
    setBusy(wallet.name);
    setError(null);
    try {
      await useAuth.getState().connectWallet(wallet);
      onConnected?.();
    } catch (e) {
      if (e instanceof ApiError) setError(e.fieldErrors.signature?.[0] ?? e.fieldErrors.nonce?.[0] ?? e.fieldErrors.address?.[0] ?? e.message);
      else setError('The wallet did not finish signing. Approve the request in your wallet and try again.');
    } finally {
      setBusy(null);
    }
  }

  if (phone?.kind === 'working') {
    return (
      <p ref={box as never} role="status" className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-mute">
        Finishing sign-in…
      </p>
    );
  }

  if (phone?.kind === 'sign') {
    return (
      <div ref={box}>
        <p className="rounded-xl border border-mint/40 bg-mint/10 p-4 text-sm text-mint" role="status">
          Wallet shared: {phone.address.slice(0, 4)}…{phone.address.slice(-4)}
        </p>
        <p className="mt-3 text-sm text-mute">One last step. {phone.wallet} opens to sign a free message that proves this wallet is yours, then brings you straight back here.</p>
        <a href={phone.signUrl} className="btn btn-primary mt-4 min-h-12 w-full">
          Confirm in {phone.wallet}
        </a>
        <p className="mt-4 text-xs text-mute">Signing a message is free and never moves funds.</p>
      </div>
    );
  }

  return (
    <div ref={box}>
      {wallets.length > 0 ? (
        <ul className="space-y-2" aria-label="Wallets">
          {wallets.map((w) => (
            <li key={w.name}>
              <button onClick={() => pick(w)} disabled={busy !== null} className="btn btn-ghost w-full justify-start gap-3">
                {w.icon ? <img src={w.icon} alt="" width={24} height={24} className="rounded" /> : <WalletIcon size={20} aria-hidden="true" />}
                <span className="flex-1 text-left">{w.name}</span>
                {busy === w.name && <span className="text-sm text-mute">Check your wallet…</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        isMobile() ? (
          <div>
            <div className="space-y-2">
              {LINK_WALLETS.map((w) => (
                <button key={w.id} onClick={() => (window.location.href = connectUrl(w))} className="btn btn-primary min-h-12 w-full gap-3">
                  <WalletIcon size={20} aria-hidden="true" />
                  Connect {w.name}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-mute">Your wallet opens for a moment to share your address, then sends you straight back here, in this browser.</p>
            <details className="mt-3 text-sm text-mute">
              <summary className="min-h-11 cursor-pointer py-2">Using a different wallet?</summary>
              <p className="mt-1">Copy this page&apos;s link and open it in your wallet app&apos;s built-in browser. Trust Wallet, Coinbase Wallet, OKX, Glow and most others have one. Your wallet is found automatically there.</p>
              <button type="button" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/login`).then(() => setCopied(true), () => undefined)} className="btn btn-ghost mt-2 min-h-11 w-full">
                {copied ? 'Link copied' : 'Copy link'}
              </button>
            </details>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-mute">
            <p className="font-semibold text-ink">No Solana wallet found in this browser.</p>
            <p className="mt-2">
              Install{' '}
              <a href="https://phantom.app/download" target="_blank" rel="noreferrer" className="text-cyan underline-offset-4 hover:underline">
                Phantom
              </a>{' '}
              or another Solana wallet, then reload this page.
            </p>
          </div>
        )
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm text-hot">
          {error}
        </p>
      )}
      <p className="mt-4 text-xs text-mute">Signing a message is free and never moves funds.</p>
    </div>
  );
}
