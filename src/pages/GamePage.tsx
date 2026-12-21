import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Backdrop } from '../components/Backdrop';
import { RoundView } from '../components/RoundView';
import { useGame } from '../store/game';

export default function GamePage() {
  const nav = useNavigate();

  const session = useGame((s) => s.session);
  const play = useGame((s) => s.play);
  const error = useGame((s) => s.error);
  const { resume, answer, expire, quit } = useGame.getState();

  const syncing = useRef(false);

  // Opened /play directly (a refresh, say): pick the round back up, or go home.
  useEffect(() => {
    if (!session) resume().then((s) => !s && nav('/lobby', { replace: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Round over: show the results.
  useEffect(() => {
    if (session?.status === 'finished') nav('/results', { replace: true });
  }, [session?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function onExpire() {
    if (syncing.current) return;
    syncing.current = true;
    expire().finally(() => {
      syncing.current = false;
    });
  }

  if (!session || !play.view) return <Backdrop />;

  return (
    <RoundView
      session={play.view}
      clock={play.clock}
      waiting={play.waiting}
      lastResult={play.lastResult}
      burstSeq={play.burstSeq}
      error={error}
      onAnswer={answer}
      onExpire={onExpire}
      onEnd={quit}
      endLabel="End round"
    />
  );
}
