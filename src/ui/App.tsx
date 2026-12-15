import { useEffect, useRef } from 'react';
import { app, director } from '../core/Director';
import { useStore } from './hooks';
import { LoadingScreen } from './LoadingScreen';
import { MainMenu } from './MainMenu';
import { HUD } from './HUD';
import { PauseMenu } from './PauseMenu';
import { EndScreen } from './EndScreen';

export function App() {
  const viewport = useRef<HTMLDivElement>(null);
  const st = useStore(app);
  useEffect(() => {
    if (viewport.current) director.boot(viewport.current);
  }, []);
  const inGame = st.phase === 'playing' || st.phase === 'paused' || st.phase === 'deploying' || st.phase === 'ended';
  return (
    <>
      <div ref={viewport} className="viewport" />
      {(st.phase === 'loading' || st.phase === 'ready') && <LoadingScreen />}
      {st.phase === 'menu' && <MainMenu />}
      {inGame && <HUD />}
      {st.phase === 'deploying' && <DeployOverlay />}
      {st.phase === 'paused' && <PauseMenu />}
      {st.phase === 'ended' && st.end && <EndScreen stats={st.end} />}
    </>
  );
}

function DeployOverlay() {
  return (
    <div className="deploy">
      <div className="deploy-inner">
        <div className="deploy-kicker">OPERATION</div>
        <div className="deploy-title">ABANDONED CITY</div>
        <div className="deploy-sub">TEAM DEATHMATCH · FIRST TO 30 · 10:00</div>
        <div className="deploy-hint">DEPLOYING</div>
      </div>
    </div>
  );
}
