import { useEffect, useState } from 'react';
import { Wallet as WalletIcon } from 'lucide-react';
import type { Wallet } from '@wallet-standard/base';
import { ApiError } from '../lib/api';
import { isMobile, listWallets, onWalletsChange, phantomLink } from '../lib/wallet';
import { useAuth } from '../store/auth';

/** Lists the wallets found in the browser. Picking one asks the wallet to sign a free message. */
export function ConnectWallet({ onConnected }: { onConnected?: () => void }) {
  const [wallets, setWallets] = useState<Wallet[]>(() => listWallets());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div>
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
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-mute">
          <p className="font-semibold text-ink">No Solana wallet found in this browser.</p>
          {isMobile() ? (
            <p className="mt-2">
              Open this page inside the Phantom app to connect.{' '}
              <a href={phantomLink()} className="text-cyan underline-offset-4 hover:underline">
                Open in Phantom
              </a>
            </p>
          ) : (
            <p className="mt-2">
              Install{' '}
              <a href="https://phantom.app/download" target="_blank" rel="noreferrer" className="text-cyan underline-offset-4 hover:underline">
                Phantom
              </a>{' '}
              or another Solana wallet, then reload this page.
            </p>
          )}
        </div>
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
