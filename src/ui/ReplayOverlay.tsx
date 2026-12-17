import { useEffect, useRef } from 'react';
import { director } from '../core/Director';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { replayUi, type CamMode } from '../systems/Replay';
import { MODES } from '../systems/modes/GameMode';
import { mapInfo } from '../world/Maps';

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const SPEEDS = [0.25, 0.5, 1, 2, 4];
const CAMS: { id: CamMode; label: string }[] = [
  { id: 'follow', label: 'FOLLOW' },
  { id: 'eyes', label: 'FIRST PERSON' },
  { id: 'orbit', label: 'ORBIT' },
];

/** Controls for watching the last match: timeline, speed, camera and who to watch. */
export function ReplayOverlay() {
  const ui = useStore(replayUi);
  const g = director.game;
  const r = g.replay;
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  const close = () => {
    audio.ui('back');
    g.stopReplay();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const rp = director.game.replay;
      if (!rp) return;
      const u = replayUi.get();
      if (e.code === 'Space') replayUi.set({ playing: !u.playing });
      else if (e.code === 'ArrowRight') rp.seek(u.t + 5);
      else if (e.code === 'ArrowLeft') rp.seek(u.t - 5);
      else if (e.code === 'KeyE' || e.code === 'BracketRight') rp.cycle(1);
      else if (e.code === 'KeyQ' || e.code === 'BracketLeft') rp.cycle(-1);
      else if (e.code === 'Escape') director.game.stopReplay();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!ui.open || !r) return null;
  const target = ui.names[ui.target];
  const rec = r.rec;
  const modeName = MODES.find((m) => m.id === rec.mode)?.name ?? '';

  return (
    <div
      className="replay"
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        if (ui.cam !== 'orbit') r.setCam('orbit');
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        g.replayLook.dx += e.clientX - d.x;
        g.replayLook.dy += e.clientY - d.y;
        d.x = e.clientX;
        d.y = e.clientY;
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onWheel={(e) => {
        g.replayLook.wheel += e.deltaY;
        if (ui.cam !== 'orbit') r.setCam('orbit');
      }}
    >
      <div className="rp-top">
        <button className="btn" onClick={close}>
          ‹ RESULTS
        </button>
        <div className="rp-title">
          <b>REPLAY</b>
          <span>
            {mapInfo(rec.map).name} · {modeName}
          </span>
        </div>
      </div>
      <div className="rp-feed">
        {ui.feed.map((f) => (
          <div className="rp-feed-row" key={f.id}>
            {f.notice ? (
              <span className="kf-weapon">{f.weapon.replace(/^!/, '')}</span>
            ) : (
              <>
                <span className={'kf-name ' + (f.killerTeam ?? '')}>{f.killer}</span>
                <span className="kf-weapon">
                  {f.weapon}
                  {f.headshot ? ' ◎' : ''}
                </span>
                <span className={'kf-name ' + f.victimTeam}>{f.victim}</span>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="rp-who">
        <button className="btn small" onClick={() => r.cycle(-1)} aria-label="Previous">
          ‹
        </button>
        <span className={'rp-name ' + (target?.team ?? '')}>{target?.name ?? '-'}</span>
        <button className="btn small" onClick={() => r.cycle(1)} aria-label="Next">
          ›
        </button>
      </div>
      <div className="rp-bar">
        <button className="btn small rp-play" onClick={() => {
            if (ui.t >= ui.duration) r.seek(0);
            replayUi.set({ playing: !ui.playing || ui.t >= ui.duration });
          }}>
          {ui.playing ? '❚❚' : '▶'}
        </button>
        <span className="rp-time">
          {fmt(ui.t)} / {fmt(ui.duration)}
        </span>
        <input className="rp-scrub" type="range" min={0} max={ui.duration} step={0.1} value={ui.t} onChange={(e) => r.seek(Number(e.target.value))} />
        <div className="seg rp-seg">
          {SPEEDS.map((s) => (
            <button key={s} className={ui.speed === s ? 'on' : ''} onClick={() => replayUi.set({ speed: s })}>
              {s}×
            </button>
          ))}
        </div>
        <div className="seg rp-seg">
          {CAMS.map((c) => (
            <button key={c.id} className={ui.cam === c.id ? 'on' : ''} onClick={() => r.setCam(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rp-hint">SPACE PLAY/PAUSE · ← → 5 S · Q/E PLAYER · DRAG TO ORBIT · WHEEL ZOOM</div>
    </div>
  );
}
