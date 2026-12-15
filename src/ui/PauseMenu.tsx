import { useState } from 'react';
import { app, director } from '../core/Director';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { SettingsPanel } from './SettingsPanel';

export function PauseMenu() {
  const st = useStore(app);
  const [view, setView] = useState<'main' | 'settings' | 'confirm-restart' | 'confirm-quit'>('main');
  const click = (f: () => void) => () => {
    audio.ui('click');
    f();
  };
  return (
    <div className="pause">
      <div className="pause-panel">
        <div className="pause-kicker">MATCH PAUSED</div>
        {view === 'main' && (
          <nav className="pause-nav">
            <button className="menu-item primary" onMouseEnter={() => audio.ui('hover')} onClick={click(() => director.resume())}>
              <span className="mi-label">{st.locking ? 'RESUMING…' : 'RESUME'}</span>
            </button>
            <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => setView('settings'))}>
              <span className="mi-label">SETTINGS</span>
            </button>
            <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => setView('confirm-restart'))}>
              <span className="mi-label">RESTART MATCH</span>
            </button>
            <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => setView('confirm-quit'))}>
              <span className="mi-label">QUIT TO MENU</span>
            </button>
          </nav>
        )}
        {view === 'settings' && (
          <>
            <SettingsPanel />
            <button className="btn" onClick={click(() => setView('main'))}>
              ‹ BACK
            </button>
          </>
        )}
        {(view === 'confirm-restart' || view === 'confirm-quit') && (
          <div className="confirm">
            <p>{view === 'confirm-restart' ? 'Restart the match? Current progress will be lost.' : 'Leave the match and return to the main menu?'}</p>
            <div className="modal-actions">
              <button className="btn" onClick={click(() => setView('main'))}>
                CANCEL
              </button>
              <button className="btn danger" onClick={click(() => (view === 'confirm-restart' ? director.deploy() : director.quitToMenu()))}>
                {view === 'confirm-restart' ? 'RESTART' : 'QUIT'}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="pause-controls">
        <h4>CONTROLS</h4>
        <ul>
          <li><kbd>W A S D</kbd> Move</li>
          <li><kbd>SHIFT</kbd> Sprint</li>
          <li><kbd>CTRL</kbd> / <kbd>C</kbd> Crouch</li>
          <li><kbd>SPACE</kbd> Jump</li>
          <li><kbd>RMB</kbd> Aim down sights</li>
          <li><kbd>LMB</kbd> Fire</li>
          <li><kbd>R</kbd> Reload</li>
          <li><kbd>1</kbd> <kbd>2</kbd> Primary / Secondary</li>
          <li><kbd>3</kbd> / <kbd>G</kbd> Frag grenade</li>
          <li><kbd>Q</kbd> Last weapon</li>
          <li><kbd>TAB</kbd> Scoreboard</li>
          <li><kbd>ESC</kbd> Pause</li>
        </ul>
      </div>
    </div>
  );
}
