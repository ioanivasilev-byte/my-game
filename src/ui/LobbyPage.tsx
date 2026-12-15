import { MAPS } from '../world/Maps';
import { app } from '../core/Director';
import { DIFFICULTY, type Difficulty } from '../core/Settings';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { net } from '../net/Net';
import { lobby, hostSet, requestTeam, startOnline } from '../net/Lobby';
import { MODES } from '../systems/modes/GameMode';
import type { Team } from '../core/types';
import { WEATHERS } from '../world/Weather';

/** Room screen: roster, teams and match settings. */
export function LobbyPage() {
  const n = useStore(net.state);
  const l = useStore(lobby);
  const host = n.hostId === n.id;
  const mode = MODES.find((m) => m.id === l.mode) ?? MODES[0];
  const click = (f: () => void) => () => {
    audio.ui('click');
    f();
  };
  if (!n.code) {
    return (
      <div className="lobby">
        <p>Not in a room.</p>
        <button className="btn" onClick={click(() => app.set({ page: 'play' }))}>
          ‹ BACK
        </button>
      </div>
    );
  }
  const teamOf = (id: number): Team => (l.coop ? 'blue' : (l.teams[id] ?? 'blue'));
  const col = (t: Team) => n.players.filter((p) => teamOf(p.id) === t);
  const copy = () => {
    navigator.clipboard?.writeText(n.code).catch(() => {});
    audio.ui('click');
  };
  return (
    <div className="lobby">
      <div className="lobby-code">
        <span className="lc-label">ROOM CODE</span>
        <button className="lc-code" onClick={copy} title="Copy">
          {n.code}
        </button>
        <span className="lc-hint">{n.players.length}/8 PLAYERS · {host ? 'YOU ARE THE HOST' : 'HOST RUNS THE MATCH'} · {n.ping} MS</span>
      </div>
      <div className="lobby-grid">
        <div className="lobby-settings">
          <div className="pp-section">MODE</div>
          <div className="seg wrap">
            {MODES.map((m) => (
              <button key={m.id} className={'seg-btn' + (l.mode === m.id ? ' on' : '')} disabled={!host} onClick={click(() => hostSet({ mode: m.id, coop: m.id === 'survival' ? true : l.coop }))}>
                {m.name}
              </button>
            ))}
          </div>
          <div className="pp-hint">{mode.desc}</div>
          <div className="pp-section">TEAMS</div>
          <div className="seg">
            <button className={'seg-btn' + (l.coop ? ' on' : '')} disabled={!host} onClick={click(() => hostSet({ coop: true }))}>
              CO-OP VS AI
            </button>
            <button className={'seg-btn' + (!l.coop ? ' on' : '')} disabled={!host || l.mode === 'survival'} onClick={click(() => hostSet({ coop: false }))}>
              PLAYERS VS PLAYERS
            </button>
          </div>
          <div className="pp-hint">{l.coop ? 'All players on BLUE. Bots fill both squads to 5.' : 'Players split between BLUE and RED. Bots fill empty slots.'}</div>
          <div className="pp-section">AI DIFFICULTY</div>
          <div className="seg">
            {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
              <button key={d} className={'seg-btn' + (l.difficulty === d ? ' on' : '')} disabled={!host} onClick={click(() => hostSet({ difficulty: d }))}>
                {DIFFICULTY[d].label}
              </button>
            ))}
          </div>
          <div className="pp-section">MAP</div>
          <div className="seg">
            {MAPS.map((m) => (
              <button key={m.id} className={'seg-btn' + (l.map === m.id ? ' on' : '')} disabled={!host} onClick={click(() => hostSet({ map: m.id }))}>
                {m.name}
              </button>
            ))}
          </div>
          <div className="pp-section">CONDITIONS</div>
          <div className="seg wrap">
            {[{ id: 'random' as const, name: 'RANDOM' }, ...WEATHERS].map((w) => (
              <button key={w.id} className={'seg-btn' + (l.weather === w.id ? ' on' : '')} disabled={!host} onClick={click(() => hostSet({ weather: w.id }))}>
                {w.name}
              </button>
            ))}
          </div>
        </div>
        <div className="lobby-teams">
          {(['blue', 'red'] as Team[]).map((t) => (
            <div key={t} className={'lt ' + t}>
              <div className="lt-head">
                <span>{t === 'blue' ? 'BLUE' : 'RED'}</span>
                {!l.coop && teamOf(n.id) !== t && (
                  <button className="lt-join" onClick={click(() => requestTeam(t))}>
                    JOIN
                  </button>
                )}
              </div>
              {col(t).map((p) => (
                <div key={p.id} className={'lt-row' + (p.id === n.id ? ' me' : '')}>
                  <span>{p.name}</span>
                  <span className="lt-tag">{p.id === n.hostId ? 'HOST' : ''}</span>
                </div>
              ))}
              {Array.from({ length: Math.max(0, 5 - col(t).length) }).map((_, i) => (
                <div key={'bot' + i} className="lt-row bot">
                  <span>AI SOLDIER</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="lobby-actions">
        <button
          className="btn"
          onClick={click(() => {
            net.leave();
            app.set({ page: 'play' });
          })}
        >
          LEAVE ROOM
        </button>
        {host ? (
          <button className="btn primary deploy-btn" onClick={click(() => startOnline())}>
            START MATCH ›
          </button>
        ) : (
          <span className="end-wait">{l.inMatch ? 'MATCH IN PROGRESS…' : 'WAITING FOR THE HOST TO START…'}</span>
        )}
      </div>
    </div>
  );
}
