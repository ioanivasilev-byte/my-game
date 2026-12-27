import { keyName, withKeys } from '../core/Keys';
import { screenH } from '../core/Screen';
import { useRef, type ReactElement } from 'react';
import { app, director } from '../core/Director';
import { HudChat } from './ChatBox';
import { VoiceHud } from './VoiceUI';
import { settings } from '../core/Settings';
import type { MinimapBlip } from '../core/Game';
import { STREAKS } from '../combat/Killstreaks';
import { DRONE } from '../combat/Drone';
import { IS_TOUCH } from '../core/Device';
import * as THREE from 'three';

const _m = new THREE.Vector3();
import { IS_TOUCH as IS_TOUCH_UI } from '../core/Device';
import { useFrame, useStore, uiZoom } from './hooks';
import { layoutStyle } from './TouchControls';
import { edgeInset, frameInset } from '../core/ScreenEdge';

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
  if (!g || !g.weapons.slots.length) return null;
  const p = g.player;
  const ws = g.weapons;
  const w = ws.weapon;
  const slot = ws.current;
  const t = g.time;
  const showBoard = director.input.keys.has('Tab') && st.phase === 'playing';
  // crosshair gap from spread (degrees) projected to pixels
  const vfov = (g.camera.fov * Math.PI) / 180;
  const gap = Math.max(3, (Math.tan((ws.spread * Math.PI) / 180) / Math.tan(vfov / 2)) * (screenH() / 2 / uiZoom()));
  const hideCross = ws.ads > 0.6 || !p.alive || p.sprinting;
  const hm = t - g.hitmarker.time;
  const lowAmmo = slot.mag <= Math.ceil(w.magSize * 0.25);
  const center = g.centerMessage && t - g.centerMessage.time < 2.2 ? g.centerMessage : null;
  const yaw = p.yaw;
  const bar = g.mode.topBar();
  const mode = g.mode;
  const markers = mode.markers();
  // in the edge-to-edge picture the HUD box is narrower than the screen: keep markers out of the margins too
  const side = 4 + ((edgeInset() - frameInset()) / director.engine.width) * 100;
  // on a phone every block sits where the player put it in the layout editor
  const at = (k: string) => (IS_TOUCH ? layoutStyle(s.touchLayout, k) : undefined);
  const tgt = g.aimTarget ? (g.aimTarget.team === p.team ? 'on-friend' : 'on-enemy') : '';
  return (
    <div className={'hud' + (st.phase === 'paused' ? ' dim' : '')}>
      {/* top: score + timer */}
      <div className="hud-top">
        <div className="score blue">
          <span className="team">{bar.leftLabel ?? 'BLUE'}</span>
          <span className="pts">{bar.left}</span>
          <span className="bar"><span style={{ width: `${Math.min(1, bar.leftFill) * 100}%` }} /></span>
        </div>
        <div className={'timer' + (bar.warn ? ' warn' : '')}>
          <span>{bar.center}</span>
          <small>{bar.sub}</small>
        </div>
        <div className="score red">
          <span className="bar"><span style={{ width: `${Math.min(1, bar.rightFill) * 100}%` }} /></span>
          <span className="pts">{bar.right}</span>
          <span className="team">{bar.rightLabel ?? 'RED'}</span>
        </div>
      </div>

      {/* minimap */}
      <div className={'minimap' + (s.minimap ? '' : ' off')} style={at('h-map')}>
        <canvas ref={mm} width={220} height={220} />
        <div className="mm-north" style={{ transform: `rotate(${(-yaw * 180) / Math.PI}deg)` }}>
          <span>N</span>
        </div>
        <div className="mm-kd">
          <span>K {p.kills}</span>
          <span>D {p.deaths}</span>
        </div>
      </div>

      <HudChat />
      <VoiceHud />

      {/* kill feed */}
      <div className="killfeed" style={{ ...at('h-feed'), display: s.showKillfeed ? undefined : 'none' }}>
        {(IS_TOUCH ? g.killFeed.slice(-3) : g.killFeed).map((k) => (
          <div key={k.id} className={'kf' + (k.killerIsPlayer || k.victimIsPlayer ? ' me' : '')} style={{ opacity: Math.min(1, (7 - (t - k.time)) * 1.5) }}>
            {k.killer && <span className={'kf-name ' + (k.killerTeam ?? '')}>{k.killer}</span>}
            {k.notice ? (
              <span className="kf-notice">{k.weapon.startsWith('!') ? k.weapon.slice(1) : 'CALLED IN ' + k.weapon}</span>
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
        <div className={'crosshair ' + s.crosshairStyle + ' ' + tgt} style={{ ['--gap' as string]: `${gap}px`, ['--ch' as string]: s.crosshairColor, ['--cs' as string]: s.crosshairSize }}>
          <b className="ch-ring" />
          <i className="ch-t" />
          <i className="ch-b" />
          <i className="ch-l" />
          <i className="ch-r" />
          <i className="ch-dot" />
        </div>
      )}
      {g.hitmarker.kill && hm >= 0 && hm < 0.42 && s.hitFeedback > 0 && <div className={'kill-ring' + (g.hitmarker.headshot ? ' hs' : '')} style={{ opacity: (1 - hm / 0.42) * s.hitFeedback, transform: `translate(-50%,-50%) scale(${0.45 + 1.1 * Math.sqrt(hm / 0.42)})` }} />}
      {hm >= 0 && hm < 0.3 && (
        <div className={'hitmarker' + (g.hitmarker.kill ? ' kill' : '') + (g.hitmarker.headshot ? ' hs' : '')} style={{ opacity: 1 - hm / 0.3, transform: `translate(-50%,-50%) scale(${1 + hm + Math.max(0, 0.08 - hm) * (g.hitmarker.kill ? 9 : 6) * s.hitFeedback})` }}>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {ws.scoped && p.alive && <ScopeOverlay target={tgt} />}
      {/* aim point while aiming down sights: shows exactly where the bullet goes */}
      {!ws.scoped && p.alive && ws.ads > 0.6 && !g.finalKill && <div className={'ads-dot ' + tgt} />}

      {/* damage direction */}
      {g.damageIndicators.map((d) => {
        const rel = d.angle - Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
        return <div key={d.id} className="dmg-ind" style={{ transform: `translate(-50%,-50%) rotate(${(-rel * 180) / Math.PI}deg)`, opacity: Math.max(0, 1 - (t - d.time) / 2.2) }} />;
      })}

      {center && (
        <div className="center-msg" style={{ opacity: Math.min(1, (2.2 - (t - center.time)) * 2) }}>
          <div className="cm-text">{withKeys(center.text)}</div>
          <div className="cm-sub">{withKeys(center.sub)}</div>
        </div>
      )}

      {/* name tags: teammates always (through walls), enemies only under the crosshair */}
      <div className="hud-world">
        {!g.finalKill && p.alive && nameTags(g, s.nameTags)}
        {!g.finalKill && damageNumbers(g)}
      </div>
      {g.drone.active && (
        <div className="drone-hud">
          <div className="dr-corner tl" /><div className="dr-corner tr" /><div className="dr-corner bl" /><div className="dr-corner br" />
          <div className="dr-top">
            <span className="dr-rec">● RECON DRONE</span>
            <span className="dr-bat"><span style={{ width: `${(g.drone.battery / DRONE.battery) * 100}%` }} /></span>
            <span>{Math.ceil(g.drone.battery)}s</span>
          </div>
          <div className="dr-cross" />
          <div className="dr-bottom">{g.drone.inView ? `${g.drone.inView} HOSTILE${g.drone.inView > 1 ? 'S' : ''} MARKED` : 'SCANNING…'} · {IS_TOUCH ? 'STICK FLY · UP / DOWN' : 'WASD FLY · SPACE / CTRL ALTITUDE · X EXIT'}</div>
        </div>
      )}

      {/* objective markers */}
      <div className="hud-world">
      {!g.finalKill &&
        markers.map((m, i) => {
          _m.copy(m.pos);
          _m.y += 2.2;
          const dist = _m.distanceTo(g.camera.position);
          _m.project(g.camera);
          const behind = _m.z > 1;
          let x = (_m.x * 0.5 + 0.5) * 100, y = (-_m.y * 0.5 + 0.5) * 100;
          if (behind) {
            x = 100 - x;
            y = 92;
          }
          x = Math.min(100 - side, Math.max(side, x));
          y = Math.min(92, Math.max(8, y));
          return (
            <div key={i} className={'obj-marker ' + (m.team ?? 'neutral') + (m.alert ? ' alert' : '')} style={{ left: `${x}%`, top: `${y}%` }}>
              <svg viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15" className="om-bg" />
                {m.progress >= 0 && <circle cx="18" cy="18" r="15" className="om-ring" strokeDasharray={`${m.progress * 94.2} 94.2`} transform="rotate(-90 18 18)" />}
              </svg>
              <span className="om-label">{m.label}</span>
              <span className="om-dist">{Math.round(dist)}m</span>
            </div>
          );
        })}
      </div>

      {/* training instructions */}
      {mode.card && !g.finalKill && (
        <div className={'coach' + (mode.card.done ? ' done' : '')} role="status">
          <div className="co-head">
            {mode.card.done ? '✓ ' : ''}
            {mode.card.title}
            {mode.card.total && (
              <small>
                {mode.card.step}/{mode.card.total}
              </small>
            )}
          </div>
          <div className="co-text">{withKeys(mode.card.text)}</div>
        </div>
      )}

      {/* interaction prompt */}
      {mode.prompt && p.alive && !(IS_TOUCH && mode.prompt.includes('[F]')) && (
        <div className="interact">
          <span>{withKeys(mode.prompt)}</span>
          {mode.holdProgress >= 0 && <span className="hold"><span style={{ width: `${Math.min(1, mode.holdProgress) * 100}%` }} /></span>}
        </div>
      )}

      {/* medals */}
      <div className="medals" style={{ display: g.finalKill ? 'none' : undefined }}>
        {g.medalPopups.map((m) => {
          const a = t - m.time;
          return (
            <div key={m.id} className="medal" style={{ opacity: Math.min(1, (2.6 - a) * 2.5), transform: `scale(${a < 0.12 ? 1.4 - a * 3.3 : 1})` }}>
              <span className="medal-name">{m.name}</span>
              {m.xp > 0 && <span className="medal-xp">+{m.xp}</span>}
            </div>
          );
        })}
      </div>

      {/* killstreaks */}
      <div className="streaks">
        {g.streaks.uavActive(p.team) && <div className="uav-badge">◉ UAV ACTIVE</div>}
        {g.streaks.uavActive(p.team === 'blue' ? 'red' : 'blue') && <div className="uav-badge enemy">◉ ENEMY UAV</div>}
        {mode.allowStreaks && STREAKS.map((k) => {
          const ready = g.readyStreaks.filter((r) => r === k.id).length;
          const cur = g.killStreak.get(p) ?? 0;
          return (
            <div key={k.id} className={'streak' + (ready ? ' ready' : '') + (cur >= k.kills ? ' got' : '')}>
              <kbd>{keyName('Digit' + k.key)}</kbd>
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
      <div className="vitals" style={at('h-vitals')}>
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
      <div className="weapon" style={at('h-ammo')}>
        <div className="w-name">{w.name}</div>
        <div className="w-ammo">
          <span className={'w-mag' + (lowAmmo ? ' low' : '')}>{slot.mag}</span>
          <span className="w-res">/ {slot.reserve}</span>
        </div>
        <div className="w-slots">
          {ws.slots.map((sl, i) => (
            <span key={i} className={'w-slot' + (i === ws.active ? ' on' : '')}>
              <kbd>{keyName('Digit' + (i + 1))}</kbd> {sl.def.name}
            </span>
          ))}
          <span className={'w-slot' + (ws.grenades || g.grenades.hasC4(p) ? '' : ' empty')} style={{ display: mode.id === 'gungame' ? 'none' : undefined }}>
            <kbd>{keyName('KeyG')}</kbd> {ws.lethalKind === 'c4' && g.grenades.hasC4(p) ? 'DETONATE C4' : `${EQUIP_NAME[ws.lethalKind]} ×${ws.grenades}`}
          </span>
          <span className={'w-slot' + (ws.smokes ? '' : ' empty')} style={{ display: mode.id === 'gungame' ? 'none' : undefined }}>
            <kbd>{keyName('KeyH')}</kbd> {EQUIP_NAME[ws.tacticalKind]} ×{ws.smokes}
          </span>
          <span className={'w-slot' + (g.drone.ready || g.drone.active ? '' : ' empty')} style={{ display: mode.training ? 'none' : undefined }}>
            <kbd>{keyName('KeyX')}</kbd> {g.drone.active ? 'EXIT DRONE' : g.drone.ready ? 'DRONE' : `DRONE ${Math.ceil(g.drone.cooldown)}s`}
          </span>
          <span className="w-slot">
            <kbd>{keyName('KeyV')}</kbd> KNIFE
          </span>
        </div>
        {lowAmmo && slot.mag > 0 && !ws.reloading && <div className="w-hint">{withKeys('LOW AMMO · [R] RELOAD')}</div>}
        {slot.mag === 0 && slot.reserve === 0 && <div className="w-hint">NO AMMO · SWITCH WEAPON</div>}
      </div>

      {/* death */}
      {!p.alive && g.spectating && !g.finalKill && !g.ended && (
        <div className="spectate">
          <div className="spec-kicker">SPECTATING</div>
          <div className="spec-name">{g.spectating.name}</div>
          {!IS_TOUCH_UI && (
            <button className="spec-next" onPointerDown={(e) => (e.stopPropagation(), g.spectateNext(1))}>
              NEXT ›
            </button>
          )}
          <div className="spec-hint">{IS_TOUCH_UI ? '' : '[CLICK] / [SPACE] NEXT TEAMMATE · '}{mode.respawnText() ?? `REDEPLOYING IN ${Math.max(0, Math.ceil(g.respawnIn))}`}</div>
        </div>
      )}
      {!p.alive && g.deathInfo && !g.finalKill && !g.spectating && (
        <div className="death">
          <div className="death-kicker">ELIMINATED BY</div>
          <div className="death-name">{g.deathInfo.killer}</div>
          <div className="death-weapon">
            {g.deathInfo.weapon}
            {g.deathInfo.headshot ? ' · HEADSHOT' : ''}
          </div>
          {!g.ended && <div className="death-timer">{mode.respawnText() ?? `REDEPLOYING IN ${Math.max(0, Math.ceil(g.respawnIn))}`}</div>}
        </div>
      )}

      {showBoard && <Scoreboard />}
      {s.showFps && <div className="fps" style={at('h-fps')}>{g.fps} FPS · {Math.round(director.engine.renderScale * 100)}%</div>}
    </div>
  );
}

function ScopeOverlay({ target }: { target: string }) {
  return (
    <div className={'scope ' + target}>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet">
        <line x1="0" y1="500" x2="440" y2="500" className="rh" /><line x1="0" y1="500" x2="440" y2="500" stroke="#000" strokeWidth="4" />
        <line x1="560" y1="500" x2="1000" y2="500" className="rh" /><line x1="560" y1="500" x2="1000" y2="500" stroke="#000" strokeWidth="4" />
        <line x1="500" y1="560" x2="500" y2="1000" className="rh" /><line x1="500" y1="560" x2="500" y2="1000" stroke="#000" strokeWidth="4" />
        <line x1="500" y1="0" x2="500" y2="440" className="rh" /><line x1="500" y1="0" x2="500" y2="440" stroke="#000" strokeWidth="4" />
        <line x1="440" y1="500" x2="560" y2="500" className="rh thin" /><line x1="440" y1="500" x2="560" y2="500" stroke="#000" strokeWidth="1.4" />
        <line x1="500" y1="440" x2="500" y2="560" className="rh thin" /><line x1="500" y1="440" x2="500" y2="560" stroke="#000" strokeWidth="1.4" />
        {[1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={500 - 4} y1={500 + i * 22} x2={500 + 4} y2={500 + i * 22} stroke="#000" strokeWidth="1.5" />
            <line x1={500 + i * 22} y1={500 - 4} x2={500 + i * 22} y2={500 + 4} stroke="#000" strokeWidth="1.5" />
            <line x1={500 - i * 22} y1={500 - 4} x2={500 - i * 22} y2={500 + 4} stroke="#000" strokeWidth="1.5" />
          </g>
        ))}
        {/* glowing centre so the reticle reads in the dark */}
        <circle cx="500" cy="500" r="5" className="scope-glow" />
        <circle cx="500" cy="500" r="2.6" className="scope-dot" />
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
        <span>{g.mode.info.name} · {app.get().mapName}</span>
        <span>{g.mode.topBar().center}</span>
      </div>
      <div className="sb-cols">
        {(['blue', 'red'] as const).map((t) => (
          <div key={t} className={'sb-team ' + t}>
            <div className="sb-team-head">
              <span>{t === 'blue' ? 'BLUE TEAM' : 'RED TEAM'}</span>
              <span className="sb-score">{g.mode.score[t]}</span>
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
  const zoom = 0.9 * settings.get().minimapZoom; // canvas px per map px
  const col = settings.get().teamColors === 'contrast' ? { blue: '#35d6ff', red: '#ff9d1e' } : { blue: '#4c9bff', red: '#ff4a3d' };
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
    ctx.fillStyle = col[b.team];
    ctx.beginPath();
    ctx.arc(x, y, b.firing ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (b.team === g.player.team) {
      ctx.strokeStyle = 'rgba(76,155,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sin(b.yaw) * 9, y - Math.cos(b.yaw) * 9);
      ctx.stroke();
    }
  }
  for (const m of g.mode.markers()) {
    const x = (m.pos.x - p.x) * sc, y = (m.pos.z - p.z) * sc;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-yaw);
    ctx.fillStyle = m.team ? col[m.team] : '#f2a93b';
    ctx.globalAlpha = 0.9;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b0d0f';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.label, 0, 1);
    ctx.restore();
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

type GameRef = NonNullable<typeof director.game>;

const EQUIP_NAME: Record<string, string> = { frag: 'FRAG', c4: 'C4', claymore: 'CLAYMORE', smoke: 'SMOKE', flash: 'FLASH' };

/** Team-coloured tags over soldiers' heads, projected from the world. */
function nameTags(g: GameRef, mates: boolean) {
  const p = g.player;
  const out: ReactElement[] = [];
  const names: [number, number][] = [];
  for (const c of g.combatants) {
    if (c === p || !c.alive) continue;
    const friend = c.team === p.team;
    const aimed = g.aimTarget === c;
    const marked = !friend && (g.spotted.get(c) ?? 0) > g.time;
    if (!friend && !aimed && !marked) continue;
    if (friend && !mates && !aimed) continue;
    // just above the head, whatever the stance (standing, crouched, lying)
    c.eyePosition(_m);
    _m.y += 0.42;
    const dist = _m.distanceTo(g.camera.position);
    if (friend && dist > 140 && !aimed) continue;
    _m.project(g.camera);
    if (_m.z > 1 || Math.abs(_m.x) > 1.05 || Math.abs(_m.y) > 1.05) continue;
    const x = `${(_m.x * 0.5 + 0.5) * 100}%`, y = `${(-_m.y * 0.5 + 0.5) * 100}%`;
    // one name per spot: when soldiers stand together the others keep only their arrow
    const w = director.engine.width / uiZoom(), h = screenH() / uiZoom(), sx = _m.x * 0.5 * w, sy = _m.y * 0.5 * h;
    const named = aimed || (dist < 45 && !names.some((n) => Math.abs(n[0] - sx) < 96 && Math.abs(n[1] - sy) < 19));
    if (named) names.push([sx, sy]);
    const fade = aimed ? 1 : Math.max(0.35, 1 - Math.max(0, dist - 25) / 115);
    out.push(
      <div key={c.id} className={'name-tag ' + c.team + (friend ? ' friend' : ' enemy') + (aimed ? ' aimed' : '') + (marked && !aimed ? ' marked' : '')} style={{ left: x, top: y, opacity: fade }}>
        {named && <span className="nt-name">{c.name}</span>}
        <svg viewBox="0 0 16 10" className="nt-chev"><path d="M1 1 L8 8 L15 1" /></svg>
      </div>,
    );
  }
  return out;
}

/** Damage dealt, floating up from where the hit landed. */
function damageNumbers(g: GameRef) {
  const out: ReactElement[] = [];
  for (const d of g.damagePopups) {
    _m.copy(d.pos).project(g.camera);
    if (_m.z > 1 || Math.abs(_m.x) > 1 || Math.abs(_m.y) > 1) continue;
    const a = (g.time - d.time) / 0.9;
    if (a >= 1) continue;
    out.push(
      <div key={d.id} className={'dmg-num' + (d.headshot ? ' hs' : '') + (d.kill ? ' kill' : '')} style={{ left: `${(_m.x * 0.5 + 0.5) * 100}%`, top: `${(-_m.y * 0.5 + 0.5) * 100}%`, opacity: Math.min(1, (1 - a) * 2.2), transform: `translate(20px, ${-18 - a * 34}px) scale(${a < 0.12 ? 1.35 - a * 2.9 : 1})` }}>
        {Math.round(d.amount)}
      </div>,
    );
  }
  return out;
}
