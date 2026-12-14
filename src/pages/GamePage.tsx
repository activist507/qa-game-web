import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Backdrop } from '../components/Backdrop';
import { RoundView } from '../components/RoundView';
import { useGame } from '../store/game';

export default function GamePage() {
  const nav = useNavigate();

  const session = useGame((s) => s.session);
  const receivedAt = useGame((s) => s.receivedAt);
  const lastResult = useGame((s) => s.lastResult);
  const busy = useGame((s) => s.busy);
  const pendingOptionId = useGame((s) => s.pendingOptionId);
  const burstSeq = useGame((s) => s.burstSeq);
  const error = useGame((s) => s.error);
  const { resume, answer, quit } = useGame.getState();

  const syncing = useRef(false);

  // Opened /play directly (a refresh, say): pick the round back up, or go home.
  useEffect(() => {
    if (!session) resume().then((s) => !s && nav('/lobby', { replace: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Round over: show the results.
  useEffect(() => {
    if (session?.status === 'finished') nav('/results', { replace: true });
  }, [session?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function expire() {
    if (syncing.current) return;
    syncing.current = true;
    resume().finally(() => {
      syncing.current = false;
    });
  }

  if (!session) return <Backdrop />;

  return (
    <RoundView
      session={session}
      receivedAt={receivedAt}
      lastResult={lastResult}
      busy={busy}
      pendingOptionId={pendingOptionId}
      burstSeq={burstSeq}
      error={error}
      onAnswer={answer}
      onExpire={expire}
      onEnd={quit}
      endLabel="End round"
    />
  );
}
