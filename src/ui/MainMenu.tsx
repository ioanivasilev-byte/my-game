import { MISSIONS } from '../systems/campaign/Missions';
import { keyName } from '../core/Keys';
import { IS_TOUCH } from '../core/Device';
import { useEffect, useState, type ReactNode } from 'react';
import { DailyPanel } from './DailyPanel';
import { director, app, type MenuPage } from '../core/Director';
import { settings } from '../core/Settings';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { ErrorBoundary } from './ErrorBoundary';
import { SettingsPanel } from './SettingsPanel';
import { OperatorsPage } from './OperatorsPage';
import { ArmoryPage } from './ArmoryPage';
import { PlayPage } from './PlayPage';
import { CampaignPage } from './CampaignPage';
import { TrainingPage } from './TrainingPage';
import { LobbyPage } from './LobbyPage';
import { LeaderboardPage } from './LeaderboardPage';
import { net } from '../net/Net';
import { profile, levelInfo } from '../systems/Progression';
import { MODES } from '../systems/modes/GameMode';
import { account, accountsAvailable } from '../net/Account';
import { operatorById } from '../systems/Operators';
import { WEAPONS } from '../weapons/WeaponData';

const ITEMS: { id: MenuPage; label: string; hint: string }[] = [
  { id: 'play', label: 'PLAY', hint: 'Modes, difficulty & online' },
  { id: 'campaign', label: 'CAMPAIGN', hint: `${MISSIONS.length} solo missions` },
  { id: 'training', label: 'TRAINING', hint: 'Basics & shooting range' },
  { id: 'operators', label: 'OPERATORS', hint: 'Choose your operator' },
  { id: 'armory', label: 'ARMORY', hint: 'Configure your loadout' },
  { id: 'leaderboard', label: 'LEADERBOARD', hint: 'Ranked players & friends' },
  { id: 'settings', label: 'SETTINGS', hint: 'Graphics, controls & audio' },
  { id: 'exit', label: 'EXIT', hint: 'Leave the game' },
];

export function MainMenu() {
  const st = useStore(app);
  const s = useStore(settings);
  const ns = useStore(net.state);
  const pr = useStore(profile);
  const acc = useStore(account);
  const li = levelInfo(pr.xp);
  const page = st.page;
  const go = (id: MenuPage) => {
    audio.ui('click');
    app.set({ page: id });
  };
  const back = () => {
    audio.ui('back');
    app.set({ page: 'home' });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && app.get().page !== 'home' && app.get().page !== 'closed') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (page === 'closed') {
    return (
      <div className="menu closed-screen">
        <div className="logo small">
          <span className="logo-main">BLACKOUT</span>
        </div>
        <p>Session terminated. You can now close this browser tab.</p>
        <button className="btn" onClick={back}>
          RETURN TO MENU
        </button>
      </div>
    );
  }

  const op = operatorById(s.operator);
  return (
    <div className="menu">
      <div className="menu-vignette" />
      <header className="menu-top">
        <div className="menu-status">
          {ns.code ? (
            <>
              <span className="dot" /> ONLINE · ROOM {ns.code} · {ns.players.length} PLAYER{ns.players.length === 1 ? '' : 'S'}
            </>
          ) : (
            <>
              <span className="dot off" /> OFFLINE · {MODES.find((m) => m.id === s.mode)?.name ?? ''} VS AI
            </>
          )}
        </div>
        <div className="menu-profile">
          {page === 'home' && accountsAvailable && !acc.token && (
            <button className="btn small signin" onClick={() => (audio.ui('click'), director.signIn())}>
              SIGN IN
            </button>
          )}
          <button className="op-chip rank-chip" onClick={() => { audio.ui('click'); app.set({ page: 'armory' }); }}>
            <span className="rank-badge">{li.level}</span>
            <span className="rank-text">
              <span className="op-chip-name">LEVEL {li.level}</span>
              <span className="xp-bar tiny">
                <span style={{ width: `${(li.into / li.need) * 100}%` }} />
              </span>
            </span>
          </button>
          <div className="op-chip">
            <span className="op-chip-name">{op.name}</span>
            <span className="op-chip-role">{op.role.toUpperCase()}</span>
          </div>
          <div className="op-chip">
            <span className="op-chip-name">{WEAPONS[s.primary]?.name ?? 'KV-12'}</span>
            <span className="op-chip-role">PRIMARY</span>
          </div>
        </div>
      </header>
      {page === 'home' && (
        <div className="menu-home">
          <div className="logo">
            <span className="logo-main">BLACKOUT</span>
            <span className="logo-sub">TACTICAL OPERATIONS</span>
          </div>
          <nav className="menu-nav">
            {ITEMS.map((it, i) => (
              <button key={it.id} className={'menu-item' + (it.id === 'play' ? ' primary' : '')} style={{ animationDelay: `${0.15 + i * 0.07}s` }} onMouseEnter={() => audio.ui('hover')} onClick={() => go(it.id)}>
                <span className="mi-label">
                  {it.label}
                  {it.id === 'training' && !s.trained && li.level <= 1 && <span className="mi-new">NEW</span>}
                </span>
                <span className="mi-hint">{it.hint}</span>
              </button>
            ))}
          </nav>
          <DailyPanel compact />
          <div className="menu-footer">
            <span>v1.0 · BUILD 2026.12</span>
            {acc.token && <span>SIGNED IN AS {acc.name}</span>}
            {!IS_TOUCH && (
              <span>
                {['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyName).join('')} MOVE · {keyName('ShiftLeft')} SPRINT · {keyName('KeyC')} CROUCH · {keyName('Space')} JUMP · {keyName('KeyR')} RELOAD · {keyName('KeyG')} LETHAL · {keyName('KeyF')} INTERACT · CHANGE KEYS IN SETTINGS › CONTROLS
              </span>
            )}
          </div>
        </div>
      )}
      {page === 'play' && (
        <Page title="PLAY" onBack={back} wide>
          <PlayPage />
        </Page>
      )}
      {page === 'campaign' && (
        <Page title="CAMPAIGN" onBack={back} wide>
          <CampaignPage />
        </Page>
      )}
      {page === 'training' && (
        <Page title="TRAINING" onBack={back} wide>
          <TrainingPage />
        </Page>
      )}
      {page === 'lobby' && (
        <Page title="ONLINE ROOM" onBack={back} wide>
          <LobbyPage />
        </Page>
      )}
      {page === 'operators' && (
        <Page title="OPERATORS" onBack={back} showcase>
          <OperatorsPage />
        </Page>
      )}
      {page === 'armory' && (
        <Page title="ARMORY" onBack={back} showcase>
          <ArmoryPage />
        </Page>
      )}
      {page === 'settings' && (
        <Page title="SETTINGS" onBack={back} wide>
          <SettingsPanel />
        </Page>
      )}
      {page === 'leaderboard' && (
        <Page title="LEADERBOARD" onBack={back} wide>
          <LeaderboardPage />
        </Page>
      )}
      {page === 'exit' && <ExitDialog onCancel={back} />}
    </div>
  );
}

function Page({ title, children, onBack, wide, showcase }: { title: string; children: ReactNode; onBack: () => void; wide?: boolean; showcase?: boolean }) {
  return (
    <div className={'menu-page' + (wide ? ' wide' : '') + (showcase ? ' showcase' : '')}>
      <div className="page-head">
        <button className="back" onClick={onBack} onMouseEnter={() => audio.ui('hover')}>
          ‹ BACK <kbd>ESC</kbd>
        </button>
        <h1>{title}</h1>
      </div>
      <div className="page-body">
        <ErrorBoundary label="THIS PAGE COULD NOT BE SHOWN" action="‹ BACK" onAction={onBack}>
          {children}
        </ErrorBoundary>
      </div>
    </div>
  );
}

function ExitDialog({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const exit = () => {
    audio.ui('click');
    setBusy(true);
    audio.stopMenuMusic();
    window.close();
    // browsers only allow scripts to close windows they opened; fall back to a terminal screen
    window.setTimeout(() => app.set({ page: 'closed' }), 250);
  };
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>EXIT BLACKOUT?</h2>
        <p>Any match in progress will be lost.</p>
        <div className="modal-actions">
          <button className="btn" onClick={onCancel} onMouseEnter={() => audio.ui('hover')}>
            CANCEL
          </button>
          <button className="btn danger" disabled={busy} onClick={exit} onMouseEnter={() => audio.ui('hover')}>
            EXIT GAME
          </button>
        </div>
      </div>
    </div>
  );
}
