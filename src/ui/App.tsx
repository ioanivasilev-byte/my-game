import { useEffect, useRef, useState } from 'react';
import { dismissRecovered, recovered } from '../core/CrashGuard';
import { app, director } from '../core/Director';
import { useStore } from './hooks';
import { LoadingScreen } from './LoadingScreen';
import { MainMenu } from './MainMenu';
import { HUD } from './HUD';
import { Intro, Welcome } from './Intro';
import { PauseMenu } from './PauseMenu';
import { EndScreen } from './EndScreen';
import { ReplayOverlay } from './ReplayOverlay';
import { replayUi } from '../systems/Replay';
import { TouchControls, RotateHint, TouchLayoutEditor, layoutEditor } from './TouchControls';
import { IS_TOUCH } from '../core/Device';
import { useUiBox } from './hooks';
import { ResetOverlay } from './AccountForm';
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
      <div ref={viewport} className="viewport" style={{ left: box.frame, right: 'auto', bottom: 'auto', width: box.w - 2 * box.frame, height: box.h }} />
      {box.frame > 0 && (
        <>
          <div className="edge-frame left" style={{ width: box.frame, bottom: 'auto', height: box.h }} />
          <div className="edge-frame right" style={{ width: box.frame, left: box.w - box.frame, right: 'auto', bottom: 'auto', height: box.h }} />
        </>
      )}
      <div className="ui" style={box.ui}>
      <ErrorBoundary label="SOMETHING WENT WRONG ON THIS SCREEN" action="BACK TO MENU" onAction={() => (inGame ? director.quitToMenu() : app.set({ page: 'home' }))}>
      {(st.phase === 'loading' || st.phase === 'ready') && <LoadingScreen />}
      {st.phase === 'intro' && <Intro />}
      {st.phase === 'welcome' && <Welcome />}
      {st.phase === 'menu' && <MainMenu />}
      {st.phase === 'menu' && <RecoveredNote />}
      {inGame && !rp.open && !director.filming && <HUD />}
      {st.phase === 'deploying' && <DeployOverlay map={st.mapName} />}
      {st.phase === 'paused' && <PauseMenu />}
      {st.phase === 'ended' && st.end && !rp.open && <EndScreen stats={st.end} />}
      {rp.open && <ReplayOverlay />}
      {IS_TOUCH && st.phase === 'playing' && !editing && <TouchControls />}
      {editing && <TouchLayoutEditor />}
      <ResetOverlay />
      </ErrorBoundary>
      </div>
      {IS_TOUCH && <RotateHint />}
    </>
  );
}

/** The phone restarted the page during the last match: say what was changed. */
function RecoveredNote() {
  const [open, setOpen] = useState(recovered);
  if (!open) return null;
  return (
    <div className="recovered" role="status">
      <div>
        <b>YOUR PHONE RESTARTED THE GAME</b>
        <span>It most likely ran out of memory during the last match. MEMORY SAVER is now on; you can turn it off in SETTINGS.</span>
      </div>
      <button className="btn" onClick={() => (dismissRecovered(), setOpen(false))}>OK</button>
    </div>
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
