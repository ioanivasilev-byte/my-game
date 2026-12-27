import { TouchMic } from './VoiceUI';
import { useEffect, useRef, useState } from 'react';
import { director } from '../core/Director';
import { STREAKS } from '../combat/Killstreaks';
import { useFrame, useStore } from './hooks';
import { settings } from '../core/Settings';
import { Store } from '../core/Store';
import { audio } from '../audio/AudioEngine';
import { Slider } from './SettingsPanel';
import { net } from '../net/Net';
import { open as openChat } from './ChatBox';

/** Buttons whose place and size the player can change. */
/** Every piece of the on-screen controls that can be moved and resized on its own. */
export const LAYOUT_KEYS = ['stick', 'fire', 'ads', 'jump', 'crouch', 'prone', 'reload', 'b-swap', 'b-lethal', 'b-tactical', 'b-drone', 'b-knife', 'b-use', 'b-light', 'b-nvg', 'b-look', 'h-ammo', 'h-feed', 'h-top', 'h-map', 'h-vitals', 'h-fps'] as const;
const LAYOUT_NAMES: Record<string, string> = {
  stick: 'MOVE STICK', fire: 'FIRE', ads: 'AIM', jump: 'JUMP', crouch: 'CROUCH', prone: 'PRONE', reload: 'RELOAD',
  'b-swap': 'SWAP', 'b-lethal': 'GRENADE', 'b-tactical': 'SMOKE / FLASH', 'b-drone': 'DRONE', 'b-knife': 'KNIFE', 'b-use': 'USE', 'b-light': 'LIGHT', 'b-nvg': 'NVG', 'b-look': 'INSPECT',
  'h-ammo': 'AMMO', 'h-feed': 'KILL FEED', 'h-top': 'SCORE / PAUSE', 'h-map': 'MINIMAP', 'h-vitals': 'HEALTH', 'h-fps': 'FPS',
};
/** The small buttons, in their default order along the top-right row. */
const SMALL_KEYS = ['b-swap', 'b-lethal', 'b-tactical', 'b-drone', 'b-knife', 'b-use', 'b-light', 'b-nvg', 'b-look'] as const;
type LayoutKey = (typeof LAYOUT_KEYS)[number];

/** Opens the on-screen button editor (from the settings). */
export const layoutEditor = new Store<{ open: boolean }>({ open: false });

export function layoutStyle(lay: Record<string, { x: number; y: number; s: number }>, key: string): React.CSSProperties | undefined {
  const l = lay[key];
  if (!l) return undefined;
  // HUD blocks carry the player's HUD size as well, and the drag is in unscaled interface pixels
  if (key[0] === 'h' && key !== 'h-top') return { transform: `${key === 'h-ammo' ? 'translateX(-50%) ' : ''}translate(calc(${l.x}px / var(--hud-scale, 1)), calc(${l.y}px / var(--hud-scale, 1))) scale(${l.s})` };
  return { transform: `translate(${l.x}px, ${l.y}px) scale(${l.s})` };
}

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
  const hint = director.game?.mode.hint ?? null;
  const lit = (k: string) => (hint && k === hint ? ' hinted' : '');
  const layer = useRef<HTMLDivElement>(null);
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [ads, setAds] = useState(false);
  const [crouch, setCrouch] = useState(false);
  useFrame();
  const { touchLayout: lay, touchOpacity, aimMode, crouchMode } = useStore(settings);
  const place = (cls: string) => layoutStyle(lay, cls.split(' ')[0].replace(/^tc-/, ''));
  const stickScale = lay.stick?.s ?? 1;
  const home = useRef<HTMLDivElement>(null);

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
    // a touch on (or near) the stick's resting place grabs it there; anywhere else on the left it appears under the thumb
    let ox = e.clientX, oy = e.clientY;
    const hr = home.current?.getBoundingClientRect();
    if (hr) {
      const cx = hr.left + hr.width / 2, cy = hr.top + hr.height / 2;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) < hr.width * 0.75) {
        ox = cx;
        oy = cy;
      }
    }
    stickOrigin.current = { x: ox, y: oy };
    const z = scaleOf(layer.current);
    const r = layer.current!.getBoundingClientRect();
    const x = (ox - r.left) / z, y = (oy - r.top) / z;
    setStick({ x, y, kx: 0, ky: 0 });
    input.setStick(0, 0, true);
  };
  const onStickMove = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    const z = scaleOf(layer.current);
    let dx = (e.clientX - stickOrigin.current.x) / z;
    let dy = (e.clientY - stickOrigin.current.y) / z;
    const rad = STICK_RADIUS * stickScale;
    const len = Math.hypot(dx, dy);
    if (len > rad) {
      dx *= rad / len;
      dy *= rad / len;
    }
    setStick((s) => (s ? { ...s, kx: dx, ky: dy } : s));
    input.setStick(dx / rad, -dy / rad, true);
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
  const tapBtn = (cls: string, label: string, act: () => void, title?: string, key?: string) => (
    <button
      className={'tc-btn ' + cls + lit(key ?? cls.split(' ')[0].replace(/^tc-/, ''))}
      aria-label={title ?? label}
      style={key ? layoutStyle(lay, key) : place(cls)}
      onPointerDown={(e) => {
        e.stopPropagation();
        act();
      }}
    >
      {label}
    </button>
  );
  /** Aim / crouch: one tap switches it, or it lasts while the finger stays, as chosen in the settings. */
  const modeBtn = (cls: string, label: string, on: boolean, set: (v: boolean) => void, mode: 'hold' | 'toggle', title?: string) => (
    <button
      className={'tc-btn ' + cls + (on ? ' on' : '') + lit(cls.split(' ')[0].replace(/^tc-/, ''))}
      aria-label={title ?? label}
      style={place(cls)}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (mode === 'toggle') return set(!on);
        lookDown(e);
        set(true);
      }}
      onPointerMove={mode === 'hold' ? lookMove : undefined}
      onPointerUp={mode === 'hold' ? (e) => (lookUp(e), set(false)) : undefined}
      onPointerCancel={mode === 'hold' ? (e) => (lookUp(e), set(false)) : undefined}
      onLostPointerCapture={mode === 'hold' ? (e) => (lookUp(e), set(false)) : undefined}
    >
      {label}
    </button>
  );
  /** A button that is held. */
  const holdBtn = (cls: string, label: string, code: string, key?: string) => (
    <button
      className={'tc-btn ' + cls}
      style={key ? layoutStyle(lay, key) : undefined}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        input.setKey(code, true);
      }}
      onPointerUp={() => input.setKey(code, false)}
      onPointerCancel={() => input.setKey(code, false)}
      onLostPointerCapture={() => input.setKey(code, false)}
    >
      {label}
    </button>
  );

  const g = director.game;
  const act = g?.mode.prompt?.includes('[F]') ? g.mode.prompt : null;
  // the big button goes away under the finger once the thing is done
  useEffect(() => {
    if (!act) input.setKey('KeyF', false);
  }, [!act, input]); // eslint-disable-line react-hooks/exhaustive-deps
  const ws = g?.weapons;
  // the fire buttons vanish on death: never leave the trigger held behind them
  const aliveNow = !!g?.player.alive;
  useEffect(() => {
    if (!aliveNow) {
      firing.current.clear();
      input.setButton(0, false);
    }
  }, [aliveNow, input]);
  const slot = (key: string) => <span key={key} className="tc-btn small slot" aria-hidden="true" />;
  const ready = g ? STREAKS.filter((k) => g.readyStreaks.includes(k.id)) : [];
  const alive = !!g?.player.alive;

  return (
    <div ref={layer} className="touch-layer" style={{ opacity: touchOpacity }} onContextMenu={(e) => e.preventDefault()}>
      <div className="tc-stick-zone" onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp} />
      <div className="tc-look-zone" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />
      {/* the stick's resting place: movable in the layout editor, and touchable wherever it was put */}
      <div ref={home} className={'tc-stick idle home' + (stick ? ' hidden' : '') + lit('stick')} style={place('tc-stick')} onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp}>
        <div className="tc-knob" />
      </div>
      {stick && (
        <div className="tc-stick" style={{ left: stick.x, top: stick.y, transform: `scale(${stickScale})` }}>
          <div className="tc-knob" style={{ transform: `translate(${stick.kx / stickScale}px, ${stick.ky / stickScale}px)` }} />
        </div>
      )}

      {alive && (
        <>
          <button className={'tc-btn tc-fire' + lit('fire')} style={place('tc-fire')} onPointerDown={fireDown} onPointerMove={lookMove} onPointerUp={fireUp} onPointerCancel={fireUp} onLostPointerCapture={fireUp} aria-label="Fire">
            FIRE
          </button>
          {modeBtn('tc-ads', 'AIM', ads, setAds, aimMode)}
          {tapBtn('tc-jump', 'JUMP', () => input.tap('Space'))}
          {modeBtn('tc-crouch', 'CROUCH', crouch, setCrouch, crouchMode, 'Crouch (while sprinting: slide)')}
          {tapBtn('tc-prone' + (g?.player.proneTarget ? ' on' : ''), 'PRONE', () => {
            setCrouch(false);
            input.tap('KeyZ');
          })}
          {tapBtn('tc-reload', 'RELOAD', () => input.tap('KeyR'))}
          <div className="tc-row" style={place('tc-row')}>
            {/* every slot is always there (hidden when not available) so moved buttons never shift */}
            {tapBtn('small', 'SWAP', () => input.tap('KeyQ'), 'Switch weapon', 'b-swap')}
            {ws && g && (ws.grenades > 0 || g.grenades.hasC4(g.player))
              ? tapBtn('small' + (g.grenades.hasC4(g.player) ? ' on' : ''), ws.lethalKind === 'c4' && g.grenades.hasC4(g.player) ? 'BOOM' : `${ws.lethalKind === 'claymore' ? 'MINE' : ws.lethalKind.toUpperCase()} ${ws.grenades}`, () => input.tap('KeyG'), undefined, 'b-lethal')
              : slot('b-lethal')}
            {ws && ws.smokes > 0 ? tapBtn('small', ws.tacticalKind === 'flash' ? `FLASH ${ws.smokes}` : 'SMOKE', () => input.tap('KeyH'), undefined, 'b-tactical') : slot('b-tactical')}
            {g && !g.mode.training && (g.drone.ready || g.drone.active) ? tapBtn('small' + (g.drone.active ? ' on' : ''), g.drone.active ? 'EXIT' : 'DRONE', () => input.tap('KeyX'), 'Recon drone', 'b-drone') : slot('b-drone')}
            {tapBtn('small', 'KNIFE', () => input.tap('KeyV'), undefined, 'b-knife')}
            {holdBtn('small', 'USE', 'KeyF', 'b-use')}
            {g?.weather ? tapBtn('small', 'LIGHT', () => input.tap('KeyT'), 'Flashlight', 'b-light') : slot('b-light')}
            {g?.nvgAvailable ? tapBtn('small' + (g.nvg ? ' on' : ''), 'NVG', () => input.tap('KeyN'), 'Night vision', 'b-nvg') : slot('b-nvg')}
            {tapBtn('small', 'INSPECT', () => input.tap('KeyI'), 'Look at the weapon', 'b-look')}
          </div>
          {act && holdBtn('tc-act', act.replace('[F] ', ''), 'KeyF')}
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
      {!alive && g?.spectating && !g.ended && tapBtn('small tc-spec', 'NEXT TEAMMATE ›', () => g.spectateNext(1))}
      <div className="tc-top" style={layoutStyle(lay, 'h-top')}>
        {holdBtn('small', 'SCORE', 'Tab')}
        {net.inRoom && tapBtn('small', 'CHAT', () => openChat(), 'Chat')}
        <TouchMic />
        {tapBtn('small', 'II', () => director.pause(), 'Pause')}
      </div>
    </div>
  );
}

/**
 * Drag the on-screen buttons where your thumbs want them, pick one to resize it, and set how see-through
 * the controls are. Saved with the settings.
 */
export function TouchLayoutEditor() {
  const s = useStore(settings);
  const lay = s.touchLayout;
  const layer = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<LayoutKey | null>('fire');
  const [folded, setFolded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ key: LayoutKey; id: number; x0: number; y0: number; bx: number; by: number } | null>(null);
  const get = (k: LayoutKey) => lay[k] ?? { x: 0, y: 0, s: 1 };
  const put = (k: LayoutKey, v: { x: number; y: number; s: number }) => settings.set({ touchLayout: { ...settings.get().touchLayout, [k]: v } });
  const down = (k: LayoutKey) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const c = get(k);
    drag.current = { key: k, id: e.pointerId, x0: e.clientX, y0: e.clientY, bx: c.x, by: c.y };
    setSel(k);
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const z = scaleOf(layer.current);
    put(d.key, { ...get(d.key), x: Math.round(d.bx + (e.clientX - d.x0) / z), y: Math.round(d.by + (e.clientY - d.y0) / z) });
  };
  const up = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) {
      drag.current = null;
      setDragging(false);
    }
  };
  const mock = (k: LayoutKey, cls: string, label: string) => (
    <button key={k} className={'tc-btn ' + cls + (sel === k ? ' editing' : '')} style={layoutStyle(lay, k)} onPointerDown={down(k)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {label}
    </button>
  );
  const block = (k: LayoutKey, cls: string, body: React.ReactNode) => (
    <div className={cls + ' le-block' + (sel === k ? ' editing' : '')} style={layoutStyle(lay, k)} onPointerDown={down(k)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {body}
    </div>
  );
  const close = () => {
    audio.ui('back');
    layoutEditor.set({ open: false });
  };
  const size = sel ? get(sel).s : 1;
  return (
    <div ref={layer} className="touch-layer layout-editor hud">
      <div style={{ opacity: s.touchOpacity }}>
        <div className={'tc-stick idle home' + (sel === 'stick' ? ' editing' : '')} style={layoutStyle(lay, 'stick')} onPointerDown={down('stick')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="tc-knob" />
        </div>
        {mock('fire', 'tc-fire', 'FIRE')}
        {mock('ads', 'tc-ads', 'AIM')}
        {mock('jump', 'tc-jump', 'JUMP')}
        {mock('crouch', 'tc-crouch', 'CROUCH')}
        {mock('prone', 'tc-prone', 'PRONE')}
        {mock('reload', 'tc-reload', 'RELOAD')}
        <div className="tc-row" style={layoutStyle(lay, 'row')}>
          {SMALL_KEYS.map((k) => mock(k, 'small', LAYOUT_NAMES[k].split(' ')[0]))}
        </div>
        {/* the read-outs, drawn as they look in a match */}
        {block('h-map', 'minimap', <div className="le-map">MAP</div>)}
        {block('h-vitals', 'vitals', <div className="le-box">✚ 100 &nbsp; ⛉ 100</div>)}
        {block('h-ammo', 'weapon', <><div className="w-name">KV-12</div><div className="w-ammo"><span className="w-mag">30</span><span className="w-res">/ 90</span></div></>)}
        {block('h-feed', 'killfeed', ['VOLK', 'RAVEN'].map((n) => <div key={n} className="kf"><span className="kf-name blue">{n}</span><span className="kf-weapon">KV-12</span><span className="kf-name red">ENEMY</span></div>))}
        {block('h-fps', 'fps', '60 FPS')}
        {block('h-top', 'tc-top', <><span className="tc-btn small">SCORE</span><span className="tc-btn small">II</span></>)}
      </div>
      {folded ? (
        <button className="btn le-unfold" onClick={() => setFolded(false)}>
          LAYOUT ▾
        </button>
      ) : (
      <div className={'le-panel settings' + (dragging ? ' dragging' : '')}>
        <div className="le-head">
          <div className="le-title">BUTTON LAYOUT</div>
          <button className="btn ghost" onClick={() => setFolded(true)} aria-label="Hide panel">
            ▴ HIDE
          </button>
        </div>
        <div className="le-hint">Drag any button, the stick, the ammo, kill feed or map to where you want it. The one you touched last can be resized.</div>
        <Slider label={'SIZE · ' + (sel ? LAYOUT_NAMES[sel] : '—')} value={size} min={0.6} max={1.6} step={0.05} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => sel && put(sel, { ...get(sel), s: v })} />
        <Slider label="OPACITY" value={s.touchOpacity} min={0.3} max={1} step={0.05} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => settings.set({ touchOpacity: v })} />
        <div className="le-buttons">
          <button className="btn ghost" onClick={() => (audio.ui('click'), settings.set({ touchLayout: {}, touchOpacity: 1 }))}>
            RESET
          </button>
          <button className="btn" onClick={close}>
            DONE
          </button>
        </div>
      </div>
      )}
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
