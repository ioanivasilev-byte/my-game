import { useRef } from 'react';
import { app, director } from '../core/Director';
import { settings } from '../core/Settings';
import type { MinimapBlip } from '../core/Game';
import { STREAKS } from '../combat/Killstreaks';
import { useFrame, useStore } from './hooks';

const blips: MinimapBlip[] = [];

function fmtTime(t: number) {
  const s = Math.ceil(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function HUD() {
  const mm = useRef<HTMLCanvasElement>(null);
  const st = useStore(app);
  const s = useStore(settings);
  useFrame(() => drawMinimap(mm.current));
  const g = director.game;
  if (!g) return null;
  const p = g.player;
  const ws = g.weapons;
  const w = ws.weapon;
  const slot = ws.current;
  const t = g.time;
  const showBoard = director.input.keys.has('Tab') && st.phase === 'playing';
  // crosshair gap from spread (degrees) projected to pixels
  const vfov = (g.camera.fov * Math.PI) / 180;
  const gap = Math.max(3, (Math.tan((ws.spread * Math.PI) / 180) / Math.tan(vfov / 2)) * (window.innerHeight / 2));
  const hideCross = ws.ads > 0.6 || !p.alive || p.sprinting;
  const hm = t - g.hitmarker.time;
  const lowAmmo = slot.mag <= Math.ceil(w.magSize * 0.25);
  const center = g.centerMessage && t - g.centerMessage.time < 2.2 ? g.centerMessage : null;
  const yaw = p.yaw;
  return (
    <div className={'hud' + (st.phase === 'paused' ? ' dim' : '')}>
      {/* top: score + timer */}
      <div className="hud-top">
        <div className="score blue">
          <span className="team">BLUE</span>
          <span className="pts">{g.tdm.score.blue}</span>
          <span className="bar"><span style={{ width: `${(g.tdm.score.blue / g.tdm.scoreLimit) * 100}%` }} /></span>
        </div>
        <div className={'timer' + (g.tdm.timeLeft < 60 ? ' warn' : '')}>
          <span>{fmtTime(g.tdm.timeLeft)}</span>
          <small>FIRST TO {g.tdm.scoreLimit}</small>
        </div>
        <div className="score red">
          <span className="bar"><span style={{ width: `${(g.tdm.score.red / g.tdm.scoreLimit) * 100}%` }} /></span>
          <span className="pts">{g.tdm.score.red}</span>
          <span className="team">RED</span>
        </div>
      </div>

      {/* minimap */}
      <div className="minimap">
        <canvas ref={mm} width={220} height={220} />
        <div className="mm-north" style={{ transform: `rotate(${(-yaw * 180) / Math.PI}deg)` }}>
          <span>N</span>
        </div>
        <div className="mm-kd">
          <span>K {p.kills}</span>
          <span>D {p.deaths}</span>
        </div>
      </div>

      {/* kill feed */}
      <div className="killfeed">
        {g.killFeed.map((k) => (
          <div key={k.id} className={'kf' + (k.killerIsPlayer || k.victimIsPlayer ? ' me' : '')} style={{ opacity: Math.min(1, (7 - (t - k.time)) * 1.5) }}>
            {k.killer && <span className={'kf-name ' + (k.killerTeam ?? '')}>{k.killer}</span>}
            {k.notice ? (
              <span className="kf-notice">CALLED IN {k.weapon}</span>
            ) : (
            <>
            <span className="kf-weapon">
              {k.weapon}
              {k.headshot && <span className="kf-hs">⌖</span>}
              {k.explosive && <span className="kf-hs">✷</span>}
            </span>
            <span className={'kf-name ' + k.victimTeam}>{k.victim}</span>
            </>
            )}
          </div>
        ))}
      </div>

      {/* crosshair */}
      {!hideCross && (
        <div className="crosshair" style={{ ['--gap' as string]: `${gap}px` }}>
          <i className="ch-t" />
          <i className="ch-b" />
          <i className="ch-l" />
          <i className="ch-r" />
          <i className="ch-dot" />
        </div>
      )}
      {hm < 0.3 && (
        <div className={'hitmarker' + (g.hitmarker.kill ? ' kill' : '') + (g.hitmarker.headshot ? ' hs' : '')} style={{ opacity: 1 - hm / 0.3, transform: `translate(-50%,-50%) scale(${1 + hm})` }}>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {ws.scoped && p.alive && <ScopeOverlay />}

      {/* damage direction */}
      {g.damageIndicators.map((d) => {
        const rel = d.angle - Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
        return <div key={d.id} className="dmg-ind" style={{ transform: `translate(-50%,-50%) rotate(${(-rel * 180) / Math.PI}deg)`, opacity: Math.max(0, 1 - (t - d.time) / 2.2) }} />;
      })}

      {center && (
        <div className="center-msg" style={{ opacity: Math.min(1, (2.2 - (t - center.time)) * 2) }}>
          <div className="cm-text">{center.text}</div>
          <div className="cm-sub">{center.sub}</div>
        </div>
      )}

      {/* medals */}
      <div className="medals" style={{ display: g.finalKill ? 'none' : undefined }}>
        {g.medalPopups.map((m) => {
          const a = t - m.time;
          return (
            <div key={m.id} className="medal" style={{ opacity: Math.min(1, (2.6 - a) * 2.5), transform: `scale(${a < 0.12 ? 1.4 - a * 3.3 : 1})` }}>
              <span className="medal-name">{m.name}</span>
              <span className="medal-xp">+{m.xp}</span>
            </div>
          );
        })}
      </div>

      {/* killstreaks */}
      <div className="streaks">
        {g.streaks.uavActive('blue') && <div className="uav-badge">◉ UAV ACTIVE</div>}
        {g.streaks.uavActive('red') && <div className="uav-badge enemy">◉ ENEMY UAV</div>}
        {STREAKS.map((k) => {
          const ready = g.readyStreaks.filter((r) => r === k.id).length;
          const cur = g.killStreak.get(p) ?? 0;
          return (
            <div key={k.id} className={'streak' + (ready ? ' ready' : '') + (cur >= k.kills ? ' got' : '')}>
              <kbd>{k.key}</kbd>
              <span className="st-name">{k.name}</span>
              <span className="st-kills">{ready ? (ready > 1 ? `×${ready}` : 'READY') : `${Math.min(cur, k.kills)}/${k.kills}`}</span>
            </div>
          );
        })}
      </div>

      {/* reload ring */}
      {ws.reloading && p.alive && (
        <div className="reload-ind">
          RELOADING
          {ws.reloadProgress >= 0 && <span className="rbar"><span style={{ width: `${ws.reloadProgress * 100}%` }} /></span>}
        </div>
      )}

      {/* vitals */}
      <div className="vitals">
        <div className="vital hp">
          <span className="v-icon">✚</span>
          <span className="v-num">{Math.ceil(p.health)}</span>
          <span className="v-bar"><span style={{ width: `${p.health}%` }} /></span>
        </div>
        <div className="vital armor">
          <span className="v-icon">⛉</span>
          <span className="v-num">{Math.ceil(p.armor)}</span>
          <span className="v-bar"><span style={{ width: `${p.armor}%` }} /></span>
        </div>
      </div>

      {/* weapon */}
      <div className="weapon">
        <div className="w-name">{w.name}</div>
        <div className="w-ammo">
          <span className={'w-mag' + (lowAmmo ? ' low' : '')}>{slot.mag}</span>
          <span className="w-res">/ {slot.reserve}</span>
        </div>
        <div className="w-slots">
          {ws.slots.map((sl, i) => (
            <span key={i} className={'w-slot' + (i === ws.active ? ' on' : '')}>
              <kbd>{i + 1}</kbd> {sl.def.name}
            </span>
          ))}
          <span className={'w-slot' + (ws.grenades ? '' : ' empty')}>
            <kbd>3</kbd> FRAG ×{ws.grenades}
          </span>
          <span className="w-slot">
            <kbd>V</kbd> KNIFE
          </span>
        </div>
        {lowAmmo && slot.mag > 0 && !ws.reloading && <div className="w-hint">LOW AMMO · [R] RELOAD</div>}
        {slot.mag === 0 && slot.reserve === 0 && <div className="w-hint">NO AMMO · SWITCH WEAPON</div>}
      </div>

      {/* death */}
      {!p.alive && g.deathInfo && !g.finalKill && (
        <div className="death">
          <div className="death-kicker">ELIMINATED BY</div>
          <div className="death-name">{g.deathInfo.killer}</div>
          <div className="death-weapon">
            {g.deathInfo.weapon}
            {g.deathInfo.headshot ? ' · HEADSHOT' : ''}
          </div>
          {!g.ended && <div className="death-timer">REDEPLOYING IN {Math.max(0, Math.ceil(g.respawnIn))}</div>}
        </div>
      )}

      {showBoard && <Scoreboard />}
      {s.showFps && <div className="fps">{g.fps} FPS</div>}
    </div>
  );
}

function ScopeOverlay() {
  return (
    <div className="scope">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet">
        <line x1="0" y1="500" x2="440" y2="500" stroke="#000" strokeWidth="3" />
        <line x1="560" y1="500" x2="1000" y2="500" stroke="#000" strokeWidth="3" />
        <line x1="500" y1="560" x2="500" y2="1000" stroke="#000" strokeWidth="3" />
        <line x1="500" y1="0" x2="500" y2="440" stroke="#000" strokeWidth="3" />
        <line x1="440" y1="500" x2="560" y2="500" stroke="#000" strokeWidth="1" />
        <line x1="500" y1="440" x2="500" y2="560" stroke="#000" strokeWidth="1" />
        {[1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={500 - 4} y1={500 + i * 22} x2={500 + 4} y2={500 + i * 22} stroke="#000" strokeWidth="1.5" />
            <line x1={500 + i * 22} y1={500 - 4} x2={500 + i * 22} y2={500 + 4} stroke="#000" strokeWidth="1.5" />
            <line x1={500 - i * 22} y1={500 - 4} x2={500 - i * 22} y2={500 + 4} stroke="#000" strokeWidth="1.5" />
          </g>
        ))}
        <circle cx="500" cy="500" r="1.8" fill="#e33" />
      </svg>
    </div>
  );
}

function Scoreboard() {
  const g = director.game;
  const rows = g.scoreboard();
  return (
    <div className="scoreboard">
      <div className="sb-head">
        <span>TEAM DEATHMATCH · ABANDONED CITY</span>
        <span>{fmtTime(g.tdm.timeLeft)}</span>
      </div>
      <div className="sb-cols">
        {(['blue', 'red'] as const).map((t) => (
          <div key={t} className={'sb-team ' + t}>
            <div className="sb-team-head">
              <span>{t === 'blue' ? 'BLUE TEAM' : 'RED TEAM'}</span>
              <span className="sb-score">{g.tdm.score[t]}</span>
            </div>
            <div className="sb-row sb-label">
              <span>OPERATOR</span>
              <span>K</span>
              <span>D</span>
            </div>
            {rows
              .filter((r) => r.team === t)
              .map((r) => (
                <div key={r.name} className={'sb-row' + (r.isPlayer ? ' me' : '') + (r.alive ? '' : ' dead')}>
                  <span>{r.name}</span>
                  <span>{r.kills}</span>
                  <span>{r.deaths}</span>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Rotating minimap centred on the player: static city image + team blips. */
function drawMinimap(c: HTMLCanvasElement | null) {
  const g = director.game;
  if (!c || !g || !g.minimap) return;
  const ctx = c.getContext('2d')!;
  const W = c.width, H = c.height;
  const sc = g.minimapScale;
  const zoom = 0.9; // canvas px per map px
  const p = g.player.alive ? g.player.position : g.camera.position;
  const yaw = g.player.yaw;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#121518';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  // rotate so the view direction points up: forward = (-sin yaw, -cos yaw) in XZ -> should map to -Y
  ctx.rotate(yaw);
  ctx.scale(zoom, zoom);
  const mx = (p.x - g.mapBounds.minX) * sc, mz = (p.z - g.mapBounds.minZ) * sc;
  ctx.globalAlpha = 0.95;
  ctx.drawImage(g.minimap, -mx, -mz);
  ctx.globalAlpha = 1;
  // blips
  g.blips(blips);
  for (const b of blips) {
    const x = (b.x - p.x) * sc, y = (b.z - p.z) * sc;
    ctx.fillStyle = b.team === 'blue' ? '#4c9bff' : '#ff4a3d';
    ctx.beginPath();
    ctx.arc(x, y, b.firing ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (b.team === 'blue') {
      ctx.strokeStyle = 'rgba(76,155,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sin(b.yaw) * 9, y - Math.cos(b.yaw) * 9);
      ctx.stroke();
    }
  }
  for (const h of g.streaks.activeHelis) {
    const x = (h.model.root.position.x - p.x) * sc, y = (h.model.root.position.z - p.z) * sc;
    ctx.fillStyle = h.team === 'blue' ? '#7fb8ff' : '#ff7a6a';
    ctx.font = 'bold 16px sans-serif';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-yaw);
    ctx.fillText('✣', -6, 6);
    ctx.restore();
  }
  ctx.restore();
  // player arrow + view cone (always pointing up)
  ctx.save();
  ctx.translate(W / 2, H / 2);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 70);
  grad.addColorStop(0, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 70, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2f5f7';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // ring
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2);
  ctx.stroke();
}
