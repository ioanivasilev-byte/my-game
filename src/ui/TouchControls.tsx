import { useEffect, useRef, useState } from 'react';
import { director } from '../core/Director';
import { STREAKS } from '../combat/Killstreaks';
import { useFrame } from './hooks';

/** Finger drag → look, in mouse-equivalent pixels per screen pixel. */
const LOOK_GAIN = 1.5;
const STICK_RADIUS = 72; // interface pixels

/** Screen pixels per interface pixel (the interface is scaled down on small screens). */
const scaleOf = (el: HTMLElement | null) => (el ? el.getBoundingClientRect().width / (el.offsetWidth || 1) : 1);

/**
 * On-screen controls for phones and tablets: a floating stick on the left half, look by dragging anywhere
 * on the right half, and buttons for everything the keyboard does.
 */
export function TouchControls() {
  const input = director.input;
  const layer = useRef<HTMLDivElement>(null);
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [ads, setAds] = useState(false);
  const [crouch, setCrouch] = useState(false);
  useFrame();

  // release everything when the controls go away (pause, death screen, match end)
  useEffect(
    () => () => {
      input.setStick(0, 0, false);
      input.setButton(0, false);
      input.setButton(2, false);
      input.setKey('KeyC', false);
      input.setKey('KeyF', false);
      input.setKey('Tab', false);
    },
    [input],
  );
  useEffect(() => input.setButton(2, ads), [ads, input]);
  useEffect(() => input.setKey('KeyC', crouch), [crouch, input]);

  // ---- left half: floating stick ----
  const stickId = useRef(-1);
  const stickOrigin = useRef({ x: 0, y: 0 });
  const onStickDown = (e: React.PointerEvent) => {
    if (stickId.current !== -1) return;
    stickId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    stickOrigin.current = { x: e.clientX, y: e.clientY };
    const z = scaleOf(layer.current);
    const r = layer.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z;
    setStick({ x, y, kx: 0, ky: 0 });
    input.setStick(0, 0, true);
  };
  const onStickMove = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    const z = scaleOf(layer.current);
    let dx = (e.clientX - stickOrigin.current.x) / z;
    let dy = (e.clientY - stickOrigin.current.y) / z;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx *= STICK_RADIUS / len;
      dy *= STICK_RADIUS / len;
    }
    setStick((s) => (s ? { ...s, kx: dx, ky: dy } : s));
    input.setStick(dx / STICK_RADIUS, -dy / STICK_RADIUS, true);
  };
  const onStickUp = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = -1;
    setStick(null);
    input.setStick(0, 0, false);
  };

  // ---- look drag (right half, and the fire buttons) ----
  const lookLast = useRef(new Map<number, { x: number; y: number }>());
  const lookDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    lookLast.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookMove = (e: React.PointerEvent) => {
    const last = lookLast.current.get(e.pointerId);
    if (!last) return;
    input.addLook((e.clientX - last.x) * LOOK_GAIN, (e.clientY - last.y) * LOOK_GAIN);
    last.x = e.clientX;
    last.y = e.clientY;
  };
  const lookUp = (e: React.PointerEvent) => {
    lookLast.current.delete(e.pointerId);
  };

  // fire: hold to shoot, slide the finger to aim while shooting
  const firing = useRef(new Set<number>());
  const fireDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    lookDown(e);
    firing.current.add(e.pointerId);
    input.setButton(0, true);
  };
  const fireUp = (e: React.PointerEvent) => {
    lookUp(e);
    firing.current.delete(e.pointerId);
    if (!firing.current.size) input.setButton(0, false);
  };

  // Safety net: Safari can drop the button's own pointerup (multi-touch, gestures, lost capture).
  // Any finger lifted anywhere releases the trigger it was holding; no fingers left releases everything.
  useEffect(() => {
    const release = (id: number) => {
      lookLast.current.delete(id);
      if (firing.current.delete(id) && !firing.current.size) input.setButton(0, false);
    };
    const onUp = (e: PointerEvent) => release(e.pointerId);
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0 && firing.current.size) {
        firing.current.clear();
        lookLast.current.clear();
        input.setButton(0, false);
      }
    };
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('touchend', onTouchEnd, true);
    window.addEventListener('touchcancel', onTouchEnd, true);
    const onBlur = () => {
      firing.current.clear();
      input.setButton(0, false);
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      window.removeEventListener('touchend', onTouchEnd, true);
      window.removeEventListener('touchcancel', onTouchEnd, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [input]);

  /** A button that does one thing per tap. */
  const tapBtn = (cls: string, label: string, act: () => void, title?: string) => (
    <button
      className={'tc-btn ' + cls}
      aria-label={title ?? label}
      onPointerDown={(e) => {
        e.stopPropagation();
        act();
      }}
    >
      {label}
    </button>
  );
  /** A button that is held. */
  const holdBtn = (cls: string, label: string, code: string) => (
    <button
      className={'tc-btn ' + cls}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        input.setKey(code, true);
      }}
      onPointerUp={() => input.setKey(code, false)}
      onPointerCancel={() => input.setKey(code, false)}
    >
      {label}
    </button>
  );

  const g = director.game;
  const ws = g?.weapons;
  // the fire buttons vanish on death: never leave the trigger held behind them
  const aliveNow = !!g?.player.alive;
  useEffect(() => {
    if (!aliveNow) {
      firing.current.clear();
      input.setButton(0, false);
    }
  }, [aliveNow, input]);
  const ready = g ? STREAKS.filter((k) => g.readyStreaks.includes(k.id)) : [];
  const alive = !!g?.player.alive;

  return (
    <div ref={layer} className="touch-layer" onContextMenu={(e) => e.preventDefault()}>
      <div className="tc-stick-zone" onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp}>
        {stick ? (
          <div className="tc-stick" style={{ left: stick.x, top: stick.y }}>
            <div className="tc-knob" style={{ transform: `translate(${stick.kx}px, ${stick.ky}px)` }} />
          </div>
        ) : (
          <div className="tc-stick idle">
            <div className="tc-knob" />
          </div>
        )}
      </div>
      <div className="tc-look-zone" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />

      {alive && (
        <>
          <button className="tc-btn tc-fire" onPointerDown={fireDown} onPointerMove={lookMove} onPointerUp={fireUp} onPointerCancel={fireUp} onLostPointerCapture={fireUp} aria-label="Fire">
            FIRE
          </button>
          <button className="tc-btn tc-fire-left" onPointerDown={fireDown} onPointerMove={lookMove} onPointerUp={fireUp} onPointerCancel={fireUp} onLostPointerCapture={fireUp} aria-label="Fire">
            FIRE
          </button>
          {tapBtn('tc-ads' + (ads ? ' on' : ''), 'AIM', () => setAds((a) => !a))}
          {tapBtn('tc-jump', 'JUMP', () => input.tap('Space'))}
          {tapBtn('tc-crouch' + (crouch ? ' on' : ''), 'CROUCH', () => setCrouch((c) => !c), 'Crouch (while sprinting: slide)')}
          {tapBtn('tc-prone' + (g?.player.proneTarget ? ' on' : ''), 'PRONE', () => {
            setCrouch(false);
            input.tap('KeyZ');
          })}
          {tapBtn('tc-reload', 'RELOAD', () => input.tap('KeyR'))}
          <div className="tc-row">
            {tapBtn('small', 'SWAP', () => input.tap('KeyQ'), 'Switch weapon')}
            {ws && g && (ws.grenades > 0 || g.grenades.hasC4(g.player)) && tapBtn('small' + (g.grenades.hasC4(g.player) ? ' on' : ''), ws.lethalKind === 'c4' && g.grenades.hasC4(g.player) ? 'BOOM' : `${ws.lethalKind === 'claymore' ? 'MINE' : ws.lethalKind.toUpperCase()} ${ws.grenades}`, () => input.tap('KeyG'))}
            {ws && ws.smokes > 0 && tapBtn('small', ws.tacticalKind === 'flash' ? `FLASH ${ws.smokes}` : 'SMOKE', () => input.tap('KeyH'))}
            {g && (g.drone.ready || g.drone.active) && tapBtn('small' + (g.drone.active ? ' on' : ''), g.drone.active ? 'EXIT' : 'DRONE', () => input.tap('KeyX'), 'Recon drone')}
            {tapBtn('small', 'KNIFE', () => input.tap('KeyV'))}
            {holdBtn('small', 'USE', 'KeyF')}
            {g?.weather && tapBtn('small', 'LIGHT', () => input.tap('KeyT'), 'Flashlight')}
            {g?.nvgAvailable && tapBtn('small' + (g.nvg ? ' on' : ''), 'NVG', () => input.tap('KeyN'), 'Night vision')}
          </div>
          {g?.drone.active && (
            <div className="tc-drone">
              {holdBtn('small', 'UP', 'Space')}
              {holdBtn('small', 'DOWN', 'ControlLeft')}
            </div>
          )}
          {ready.length > 0 && (
            <div className="tc-streaks">
              {ready.map((k) => tapBtn('streak', k.name, () => input.tap('Digit' + k.key)))}
            </div>
          )}
        </>
      )}
      <div className="tc-top">
        {holdBtn('small', 'SCORE', 'Tab')}
        {tapBtn('small', 'II', () => director.pause(), 'Pause')}
      </div>
    </div>
  );
}

/** Asks to turn the phone sideways (portrait is too narrow for the game). */
export function RotateHint() {
  return (
    <div className="rotate-hint">
      <div className="rh-phone" />
      <div className="rh-text">TURN YOUR PHONE SIDEWAYS</div>
      <div className="rh-sub">BLACKOUT is played in landscape.</div>
    </div>
  );
}
