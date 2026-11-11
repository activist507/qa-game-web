import { getWallets } from '@wallet-standard/app';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import { api } from './api';

/** Wallets installed in this browser that can connect and sign a message (Phantom, Solflare, Backpack...). */
export function listWallets(): Wallet[] {
  return getWallets()
    .get()
    .filter((w) => 'standard:connect' in w.features && 'solana:signMessage' in w.features);
}

/** Calls back whenever a wallet registers itself, which can happen after the page loads. */
export function onWalletsChange(cb: () => void): () => void {
  const registry = getWallets();
  const off1 = registry.on('register', cb);
  const off2 = registry.on('unregister', cb);
  return () => {
    off1();
    off2();
  };
}

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
};

export interface WalletProof {
  address: string;
  nonce: string;
  signature: string;
}

/**
 * Connects to the wallet and has it sign the server's one-time message.
 * Signing costs nothing and moves no funds; it only proves the person owns the address.
 */
export async function proveOwnership(wallet: Wallet): Promise<WalletProof> {
  const connect = (wallet.features['standard:connect'] as any).connect as () => Promise<{ accounts: readonly WalletAccount[] }>;
  const { accounts } = await connect();
  const account = accounts.find((a) => a.chains.some((c) => c.startsWith('solana:'))) ?? accounts[0];
  if (!account) throw new Error('No account was shared by the wallet.');

  const { nonce, message } = await api.walletNonce(account.address);
  const sign = (wallet.features['solana:signMessage'] as any).signMessage as (...input: { account: WalletAccount; message: Uint8Array }[]) => Promise<{ signature: Uint8Array }[]>;
  const [out] = await sign({ account, message: new TextEncoder().encode(message) });

  return { address: account.address, nonce, signature: toBase64(out.signature) };
}

/** On a phone there is no extension: offer to reopen this page inside the Phantom app's browser. */
export const phantomLink = () => `https://phantom.app/ul/browse/${encodeURIComponent(window.location.origin + '/login')}?ref=${encodeURIComponent(window.location.origin)}`;
export const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
