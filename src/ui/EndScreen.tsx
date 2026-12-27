import { MISSIONS } from '../systems/campaign/Missions';
import { director } from '../core/Director';
import type { EndStats } from '../core/Game';
import { audio } from '../audio/AudioEngine';
import { net } from '../net/Net';
import { startOnline } from '../net/Lobby';
import { RankedLine } from './LeaderboardPage';
import { levelInfo, DAILY_SWEEP_XP } from '../systems/Progression';

export function EndScreen({ stats }: { stats: EndStats }) {
  const r = stats.result;
  const title = r.winner === 'draw' ? 'DRAW' : stats.playerWon ? 'VICTORY' : 'DEFEAT';
  const cls = r.winner === 'draw' ? 'draw' : stats.playerWon ? 'win' : 'lose';
  const board = director.game.scoreboard();
  const kd = stats.deaths ? (stats.kills / stats.deaths).toFixed(2) : stats.kills.toFixed(2);
  const mi = MISSIONS.findIndex((m) => m.id === director.mission), mission = MISSIONS[mi], next = mission && MISSIONS[mi + 1];
  return (
    <div className={'end ' + cls}>
      <div className="end-inner">
        <div className="end-kicker">
          {director.game.mode.info.name} · {mission ? `MISSION ${mission.n} OF ${MISSIONS.length}` : r.reason}
        </div>
        <h1 className="end-title">{mission ? mission.name + ' ✓' : title}</h1>
        <div className="end-score" style={{ display: mission ? 'none' : undefined }}>
          <span className="blue">{r.blue}</span>
          <span className="sep">—</span>
          <span className="red">{r.red}</span>
        </div>
        <div className="end-main">
        <div className="end-side">
        <div className="end-stats">
          <Stat label="ELIMINATIONS" v={stats.kills} />
          <Stat label="DEATHS" v={stats.deaths} />
          <Stat label="K/D" v={kd} />
          <Stat label="HEADSHOTS" v={stats.headshots} />
          <Stat label="ACCURACY" v={`${stats.accuracy}%`} />
          <Stat label="DAMAGE" v={stats.damage} />
        </div>
        {r.summary && <div className="end-mvp">{r.summary}</div>}
        <div className="end-mvp">
          MVP · {stats.mvp}
          {stats.xp ? ` · +${stats.xp} XP` : ''}
        </div>
        {stats.award && <Award a={stats.award} />}
        {!mission && <RankedLine />}
        </div>
        <div className="end-board">
          {(['blue', 'red'] as const).map((t) => (
            <div className={'eb-col ' + t} key={t}>
              <div className="eb-head">{t === 'blue' ? 'BLUE TEAM' : 'RED TEAM'}</div>
              {board
                .filter((b) => b.team === t)
                .map((b) => (
                  <div className={'eb-row' + (b.isPlayer ? ' me' : '')} key={b.name}>
                    <span>{b.name}</span>
                    <span>{b.kills}</span>
                    <span>{b.deaths}</span>
                  </div>
                ))}
            </div>
          ))}
        </div>
        </div>
        {director.online ? (
          <div className="modal-actions">
            <button
              className="btn"
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                director.game.startReplay();
              }}
            >
              ▶ WATCH REPLAY
            </button>
            <button
              className="btn"
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                director.returnToLobby();
              }}
            >
              BACK TO ROOM
            </button>
            {net.isHost ? (
              <button
                className="btn primary"
                onMouseEnter={() => audio.ui('hover')}
                onClick={() => {
                  audio.ui('click');
                  startOnline();
                }}
              >
                REMATCH FOR EVERYONE
              </button>
            ) : (
              <span className="end-wait">WAITING FOR THE HOST…</span>
            )}
          </div>
        ) : mission ? (
          <div className="modal-actions">
            <button className="btn" onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), director.quitToMenu())}>
              MAIN MENU
            </button>
            <button className={'btn' + (next ? '' : ' primary')} onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), void director.restart())}>
              PLAY AGAIN
            </button>
            {next && (
              <button className="btn primary" onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), void director.playMission(next.id))}>
                NEXT · {next.name}
              </button>
            )}
          </div>
        ) : (
          <div className="modal-actions">
            <button
              className="btn"
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                director.game.startReplay();
              }}
            >
              ▶ WATCH REPLAY
            </button>
            <button
              className="btn"
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                director.quitToMenu();
              }}
            >
              MAIN MENU
            </button>
            <button
              className="btn primary"
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                director.deploy();
              }}
            >
              PLAY AGAIN
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, v }: { label: string; v: string | number }) {
  return (
    <div className="es">
      <span className="es-v">{v}</span>
      <span className="es-l">{label}</span>
    </div>
  );
}

function Award({ a }: { a: NonNullable<EndStats['award']> }) {
  const li = levelInfo(a.xpAfter);
  const before = levelInfo(a.xpBefore);
  const startPct = a.levelAfter > a.levelBefore ? 0 : (before.into / before.need) * 100;
  return (
    <div className="end-award">
      <div className="ea-row">
        <span className="rank-badge">{li.level}</span>
        <div className="ea-bar">
          <div className="xp-bar">
            <span className="xp-old" style={{ width: `${startPct}%` }} />
            <span className="xp-new" style={{ left: `${startPct}%`, width: `${Math.max(0, (li.into / li.need) * 100 - startPct)}%` }} />
          </div>
          <div className="career-sub">
            +{a.xpAfter - a.xpBefore} XP · {li.into} / {li.need}
          </div>
        </div>
      </div>
      {a.levelAfter > a.levelBefore && <div className="ea-up">LEVEL UP · {a.levelAfter}</div>}
      {a.unlocks.map((u) => (
        <div key={u} className="ea-unlock">NEW WEAPON · {u}</div>
      ))}
      {a.dailies.map((c) => (
        <div key={c.id} className="ea-unlock ea-daily">
          DAILY COMPLETE · {c.name} · +{c.xp} XP
        </div>
      ))}
      {a.sweep && <div className="ea-unlock ea-daily">ALL DAILIES DONE · +{DAILY_SWEEP_XP} XP BONUS</div>}
      {a.challenges.map((c) => (
        <div key={c.id} className="ea-unlock">
          CHALLENGE COMPLETE · {c.name} · +{c.xp} XP
        </div>
      ))}
    </div>
  );
}
