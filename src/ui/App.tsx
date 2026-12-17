import { useEffect, useRef } from 'react';
import { app, director } from '../core/Director';
import { useStore } from './hooks';
import { LoadingScreen } from './LoadingScreen';
import { MainMenu } from './MainMenu';
import { HUD } from './HUD';
import { PauseMenu } from './PauseMenu';
import { EndScreen } from './EndScreen';
import { ReplayOverlay } from './ReplayOverlay';
import { replayUi } from '../systems/Replay';
import { TouchControls, RotateHint, TouchLayoutEditor, layoutEditor } from './TouchControls';
import { IS_TOUCH } from '../core/Device';
import { useUiScale } from './hooks';

export function App() {
  const viewport = useRef<HTMLDivElement>(null);
  const rp = useStore(replayUi);
  const st = useStore(app);
  useEffect(() => {
    if (viewport.current) director.boot(viewport.current);
  }, []);
  const inGame = st.phase === 'playing' || st.phase === 'paused' || st.phase === 'deploying' || st.phase === 'ended';
  const scale = useUiScale();
  const editing = useStore(layoutEditor).open;
  return (
    <>
      <div ref={viewport} className="viewport" />
      <div className="ui" style={scale}>
      {(st.phase === 'loading' || st.phase === 'ready') && <LoadingScreen />}
      {st.phase === 'menu' && <MainMenu />}
      {inGame && !rp.open && <HUD />}
      {st.phase === 'deploying' && <DeployOverlay map={st.mapName} />}
      {st.phase === 'paused' && <PauseMenu />}
      {st.phase === 'ended' && st.end && !rp.open && <EndScreen stats={st.end} />}
      {rp.open && <ReplayOverlay />}
      {IS_TOUCH && st.phase === 'playing' && !editing && <TouchControls />}
      {editing && <TouchLayoutEditor />}
      </div>
      {IS_TOUCH && <RotateHint />}
    </>
  );
}

function DeployOverlay({ map }: { map: string }) {
  return (
    <div className="deploy">
      <div className="deploy-inner">
        <div className="deploy-kicker">OPERATION</div>
        <div className="deploy-title">{map}</div>
        <div className="deploy-sub">LOADING AREA · STAND BY</div>
        <div className="deploy-hint">DEPLOYING</div>
      </div>
    </div>
  );
}
