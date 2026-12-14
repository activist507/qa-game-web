import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { Backdrop } from '../components/Backdrop';
import { ConnectWallet } from '../components/ConnectWallet';
import { TimerRing } from '../components/TimerRing';
import { Wordmark } from '../components/Wordmark';
import { useSettings } from '../store/settings';

/** A looping demo of the time bank: it drains, then a right answer adds two seconds. */
function DemoRing() {
  const reduce = useReducedMotion();
  const [ms, setMs] = useState(42_000);
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      setMs((current) => {
        let next = current - 100;
        if (tick % 22 === 0) {
          next += 2_000;
          setFlash((f) => f + 1);
        }
        return next < 12_000 ? 42_000 : next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [reduce]);

  return <TimerRing ms={ms} flashSeq={flash} flashKind="gain" className="w-[230px] sm:w-[300px] lg:w-[380px]" />;
}

/** Connecting a wallet is the only way to sign in. It unlocks 1v1 duels and tournaments. */
export default function AuthPage() {
  const nav = useNavigate();
  const walletOff = useSettings((s) => s.walletKnown && !s.walletLive);
  // A phone wallet returning here mid sign-in carries ?wl=: let that finish even if the switch just changed.
  const returning = new URLSearchParams(window.location.search).has('wl');

  useEffect(() => {
    useSettings.getState().load();
  }, []);

  // Wallet mode is off: there is nothing to connect, so go straight to the game.
  if (walletOff && !returning) return <Navigate to="/lobby" replace />;

  return (
    <>
      <Backdrop />
      <main className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_460px] lg:gap-16">
        <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <Link to="/home" aria-label="Back to the home page" className="mb-6 inline-flex min-h-11 items-center lg:mb-12">
            <Wordmark />
          </Link>
          <DemoRing />
          <h1 className="mt-8 max-w-md text-balance text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-[2.75rem]">Every right answer buys you time.</h1>
          <p className="mt-4 max-w-md text-pretty text-mute">Start each round with 60 seconds. Answer fast, build combos, and climb from Bronze to Diamond.</p>
        </section>

        <section className="glass p-6 sm:p-8" aria-labelledby="auth-title">
          <h2 id="auth-title" className="text-xl font-semibold">
            Connect your wallet
          </h2>
          <p className="mb-5 mt-2 text-sm text-mute">Your wallet is your account. Connect it to play 1v1 duels and tournaments. No email or password needed.</p>
          <ConnectWallet onConnected={() => nav('/lobby')} />
          <Link to="/lobby" className="btn btn-ghost mt-5 w-full">
            Play solo without a wallet
          </Link>
        </section>
      </main>
    </>
  );
}
