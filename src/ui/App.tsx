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
import { useUiBox } from './hooks';
import { settings } from '../core/Settings';
import { ErrorBoundary } from './ErrorBoundary';

export function App() {
  const viewport = useRef<HTMLDivElement>(null);
  const rp = useStore(replayUi);
  const st = useStore(app);
  useEffect(() => {
    if (viewport.current) director.boot(viewport.current);
  }, []);
  const inGame = st.phase === 'playing' || st.phase === 'paused' || st.phase === 'deploying' || st.phase === 'ended';
  const box = useUiBox();
  const { teamColors } = useStore(settings);
  useEffect(() => {
    document.documentElement.classList.toggle('contrast', teamColors === 'contrast');
  }, [teamColors]);
  const editing = useStore(layoutEditor).open;
  return (
    <>
      <div ref={viewport} className="viewport" style={{ left: box.frame, right: box.frame }} />
      {box.frame > 0 && (
        <>
          <div className="edge-frame left" style={{ width: box.frame }} />
          <div className="edge-frame right" style={{ width: box.frame }} />
        </>
      )}
      <div className="ui" style={box.ui}>
      <ErrorBoundary label="SOMETHING WENT WRONG ON THIS SCREEN" action="BACK TO MENU" onAction={() => (inGame ? director.quitToMenu() : app.set({ page: 'home' }))}>
      {(st.phase === 'loading' || st.phase === 'ready') && <LoadingScreen />}
      {st.phase === 'menu' && <MainMenu />}
      {inGame && !rp.open && <HUD />}
      {st.phase === 'deploying' && <DeployOverlay map={st.mapName} />}
      {st.phase === 'paused' && <PauseMenu />}
      {st.phase === 'ended' && st.end && !rp.open && <EndScreen stats={st.end} />}
      {rp.open && <ReplayOverlay />}
      {IS_TOUCH && st.phase === 'playing' && !editing && <TouchControls />}
      {editing && <TouchLayoutEditor />}
      </ErrorBoundary>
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
