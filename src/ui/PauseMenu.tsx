import { KEY_GROUPS, keyName } from '../core/Keys';
import { VoicePanel } from './VoiceUI';
import { useState } from 'react';
import { app, director } from '../core/Director';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { SettingsPanel } from './SettingsPanel';
import { net } from '../net/Net';
import { startOnline } from '../net/Lobby';

export function PauseMenu() {
  const st = useStore(app);
  const [view, setView] = useState<'main' | 'settings' | 'confirm-restart' | 'confirm-quit'>('main');
  const click = (f: () => void) => () => {
    audio.ui('click');
    f();
  };
  return (
    <div className={'pause' + (view === 'settings' ? ' in-settings' : '')}>
      <div className="pause-panel">
        <div className="pause-kicker">{director.online ? 'ONLINE MATCH · STILL RUNNING' : director.training ? 'TRAINING PAUSED' : director.mission ? 'MISSION PAUSED' : 'MATCH PAUSED'}</div>
        {view === 'main' && (
          <nav className="pause-nav">
            <button className="menu-item primary" onMouseEnter={() => audio.ui('hover')} onClick={click(() => director.resume())}>
              <span className="mi-label">{st.locking ? 'RESUMING…' : 'RESUME'}</span>
            </button>
            <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => setView('settings'))}>
              <span className="mi-label">SETTINGS</span>
            </button>
            {(!director.online || net.isHost) && (
              <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => setView('confirm-restart'))}>
                <span className="mi-label">{director.online ? 'RESTART FOR EVERYONE' : director.training ? 'START OVER' : director.mission ? 'RESTART MISSION' : 'RESTART MATCH'}</span>
              </button>
            )}
            {director.training === 'tutorial' && (
              <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => director.deploy(null, 'range'))}>
                <span className="mi-label">SKIP TO THE RANGE</span>
              </button>
            )}
            <button className="menu-item" onMouseEnter={() => audio.ui('hover')} onClick={click(() => (director.training ? director.quitToMenu() : setView('confirm-quit')))}>
              <span className="mi-label">QUIT TO MENU</span>
            </button>
          </nav>
        )}
        {view === 'main' && director.online && <VoicePanel />}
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
            <p>{view === 'confirm-restart' ? director.training ? 'Start again from the beginning?' : 'Restart the match? Current progress will be lost.' : director.online ? (net.isHost ? 'Leave? You are the host: the room closes for everyone.' : 'Leave the online match and the room?') : 'Leave the match and return to the main menu?'}</p>
            <div className="modal-actions">
              <button className="btn" onClick={click(() => setView('main'))}>
                CANCEL
              </button>
              <button className="btn danger" onClick={click(() => (view === 'confirm-restart' ? (director.online ? startOnline() : director.restart()) : director.quitToMenu()))}>
                {view === 'confirm-restart' ? 'RESTART' : 'QUIT'}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="pause-controls">
        <h4>CONTROLS</h4>
        <ul>
          <li><kbd>{['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyName).join(' ')}</kbd> Move</li>
          {KEY_GROUPS.flatMap((g) => g.actions)
            .slice(4)
            .map((a) => (
              <li key={a.code}>
                <kbd>{keyName(a.code)}</kbd> {a.name[0] + a.name.slice(1).toLowerCase()}
              </li>
            ))}
          <li><kbd>ENTER</kbd> Chat (online)</li>
          <li><kbd>ESC</kbd> Pause</li>
        </ul>
      </div>
    </div>
  );
}
