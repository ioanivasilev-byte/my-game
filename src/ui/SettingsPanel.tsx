import { KEY_GROUPS, bindKey, canBind, keyName, resetKeys } from '../core/Keys';
import { buzz, VIBRATES } from '../core/Haptics';
import { useEffect, useState } from 'react';
import { settings, resetSettings, type GameSettings } from '../core/Settings';
import { autoInset, edgeInset } from '../core/ScreenEdge';
import { gyro, gyroState, type GyroStatus } from '../player/Gyro';
import type { QualityLevel } from '../core/types';
import { app, director } from '../core/Director';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { IS_TOUCH } from '../core/Device';
import { layoutEditor } from './TouchControls';

const QUALITIES: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
const Q_DESC: Record<QualityLevel, string> = {
  low: IS_TOUCH ? 'No shadows, reduced resolution. For older phones.' : 'Simple shadows, full resolution. For integrated GPUs.',
  medium: IS_TOUCH ? 'Shadows and bloom. Balanced.' : 'Sharp shadows, bloom, smooth edges. Balanced.',
  high: 'Soft shadows, ambient occlusion, SMAA.',
  ultra: '4K shadow maps, supersampling, more lights & particles.',
};

type Tab = 'graphics' | 'screen' | 'controls' | 'audio' | 'credits';
const TABS: { id: Tab; label: string }[] = [
  { id: 'graphics', label: 'GRAPHICS' },
  { id: 'screen', label: 'SCREEN & HUD' },
  { id: 'controls', label: 'CONTROLS' },
  { id: 'audio', label: 'AUDIO' },
];
/** The animals are built on these models, licensed CC BY 4.0 (changed: coats, poses, size). */
const ANIMAL_CREDITS: [string, string, string, string][] = [
  ['Goat', 'goat animation', 'dinomaster', '6efcfd71eb54471da0ddeccc79336d80'],
  ['Cow', 'Cow', 'Josué Boisvert', '99d333e3b4e4470a8d7d38436489c001'],
  ['Chicken', 'Chicken', 'pooiloui2', '98830a78e8c54354a7fbe5ca8346fbf9'],
  ['Pigeon', 'pigeon - 3dModel - Free', 'velvel', 'e3ee02557a7d43a59ac030f5292aa2d3'],
  ['Pigeon in flight', 'Свободная 3д модель голубя со скилетом', 'HAMSTERXP', 'b541d3a39e0c457eabbb4ddfa801d953'],
  ['Crow', 'Crow', 'Alexei Ostapenko', 'd5a9b0df4da3493688b63ce42c8a83e2'],
  ['Seagull', 'Seagull', 'Dayvable', 'dc42ffc81c86480e9e7f7752fa134174'],
];
/** Stays on the same tab when the settings are opened again. */
let lastTab: Tab = 'graphics';

const CROSS_COLORS = ['#f0f8f0', '#5dff7a', '#35e0ff', '#ffe14a', '#ff5bd1', '#ff5a4d'];
const GYRO_NOTE: Record<GyroStatus, string> = {
  off: '',
  waiting: 'Waiting for the motion sensor…',
  on: 'Motion sensor connected.',
  denied: 'Motion access was refused. Allow "Motion & Orientation" for this site (or reopen it), then switch this on again.',
  unsupported: 'No motion sensor is available here.',
};

export function SettingsPanel() {
  const s = useStore(settings);
  const gy = useStore(gyroState);
  const [tab, setTabState] = useState<Tab>(lastTab);
  const [sure, setSure] = useState(false);
  const [fs, setFs] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const set = (p: Partial<GameSettings>) => settings.set(p);
  const setTab = (t: Tab) => {
    audio.ui('click');
    lastTab = t;
    setTabState(t);
    setSure(false);
  };
  const setGyro = (v: boolean) => {
    set({ gyro: v });
    if (v) void gyro.enable();
    else gyro.disable();
  };
  return (
    <div className="settings-wrap">
      <div className="seg set-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="settings">
        {tab === 'graphics' && (
          <>
            <section>
              <h3>QUALITY</h3>
              <Choice label="PRESET" value={s.quality} options={QUALITIES.map((q) => [q, q.toUpperCase()])} onChange={(v) => set({ quality: v })} />
              <div className="row note">{Q_DESC[s.quality]}{IS_TOUCH && s.quality !== 'ultra' && s.quality !== 'low' ? ' Phones: full native screen resolution on Ultra.' : ''}{IS_TOUCH && s.quality === 'ultra' ? ' Phones: full native screen resolution (no ambient occlusion).' : ''}</div>
              <Toggle label="DYNAMIC RESOLUTION" value={s.dynamicRes} onChange={(v) => set({ dynamicRes: v })} />
              {s.dynamicRes ? (
                <div className="row note">Lowers the render resolution when the frame rate drops and raises it back when there is headroom.</div>
              ) : (
                <Slider label="RENDER SCALE" value={s.renderScale} min={0.5} max={1} step={0.05} fmt={pct} onChange={(v) => set({ renderScale: v })} />
              )}
              <Choice label="FRAME RATE" value={s.fpsCap} options={[[0, 'MAX'], [60, '60'], [30, '30 · SAVE BATTERY']]} onChange={(v) => set({ fpsCap: v, ...(v === 30 ? { dynamicRes: false } : {}) })} />
              {IS_TOUCH && (
                <>
                  <Toggle label="MEMORY SAVER" value={s.memorySaver} onChange={(v) => set({ memorySaver: v })} />
                  <div className="row note">For phones that restart the game during a match. Slightly less sharp on Ultra.</div>
                </>
              )}
              <Toggle label="SHOW FPS" value={s.showFps} onChange={(v) => set({ showFps: v })} />
            </section>
            <section>
              <h3>PICTURE</h3>
              <Slider label="FIELD OF VIEW" value={s.fov} min={70} max={110} step={1} fmt={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
              <Slider label="BRIGHTNESS" value={s.brightness} min={0.6} max={1.6} step={0.05} fmt={pct} onChange={(v) => set({ brightness: v })} />
              <Slider label="SOLDIER VISIBILITY" value={s.soldierLight} min={0} max={1} step={0.05} fmt={(v) => (v ? pct(v) : 'OFF')} onChange={(v) => set({ soldierLight: v })} />
              <Slider label="COLOUR" value={s.colour} min={0} max={1.5} step={0.05} fmt={pct} onChange={(v) => set({ colour: v })} />
              <Slider label="SHARPNESS" value={s.sharpness} min={0} max={1} step={0.05} fmt={pct} onChange={(v) => set({ sharpness: v })} />
              <Slider label="FILM EFFECTS" value={s.filmEffects} min={0} max={1} step={0.05} fmt={pct} onChange={(v) => set({ filmEffects: v })} />
              <Slider label="HEAD BOB" value={s.headBob} min={0} max={1} step={0.05} fmt={pct} onChange={(v) => set({ headBob: v })} />
              <Slider label="CAMERA SHAKE" value={s.cameraShake} min={0} max={1} step={0.05} fmt={pct} onChange={(v) => set({ cameraShake: v })} />
              <div className="row note">Film effects: dark corners, grain and colour fringes. Turn head bob and shake down if the motion makes you uneasy.</div>
            </section>
          </>
        )}
        {tab === 'screen' && (
          <>
            <section>
              <h3>SCREEN EDGES</h3>
              <Choice label="SIDE MARGIN" value={s.edgeSize < 0 ? 'auto' : 'manual'} options={[['auto', 'AUTO'], ['manual', 'MANUAL']]} onChange={(v) => set({ edgeSize: v === 'auto' ? -1 : edgeInset() })} />
              {s.edgeSize >= 0 && <Slider label="MARGIN SIZE" value={s.edgeSize} min={0} max={110} step={1} fmt={(v) => `${v}px`} onChange={(v) => set({ edgeSize: v })} />}
              <Choice label="MARGIN STYLE" value={s.edgeFrame ? 'frame' : 'full'} options={[['frame', 'DARK FRAMES'], ['full', 'FULL PICTURE']]} onChange={(v) => set({ edgeFrame: v === 'frame' })} />
              <div className="row note">Keeps buttons and information away from the phone's camera and rounded corners{s.edgeSize < 0 ? ` (now ${autoInset()}px on each side)` : ''}. Full picture lets the game show behind the margins.</div>
              <Toggle label="FULLSCREEN" value={fs} onChange={() => director.toggleFullscreen()} />
              <h3>HUD</h3>
              <Slider label="HUD SIZE" value={s.hudScale} min={0.7} max={1.3} step={0.05} fmt={pct} onChange={(v) => set({ hudScale: v })} />
              <Slider label="HUD OPACITY" value={s.hudOpacity} min={0.3} max={1} step={0.05} fmt={pct} onChange={(v) => set({ hudOpacity: v })} />
              <Toggle label="MINIMAP" value={s.minimap} onChange={(v) => set({ minimap: v })} />
              {s.minimap && <Slider label="MINIMAP ZOOM" value={s.minimapZoom} min={0.6} max={1.8} step={0.1} fmt={pct} onChange={(v) => set({ minimapZoom: v })} />}
            </section>
            <section>
              <h3>CROSSHAIR</h3>
              <Choice label="STYLE" value={s.crosshairStyle} options={[['cross', 'CROSS'], ['tee', 'T'], ['dot', 'DOT'], ['circle', 'CIRCLE']]} onChange={(v) => set({ crosshairStyle: v })} />
              <div className="row">
                <label>COLOUR</label>
                <div className="set-colors">
                  {CROSS_COLORS.map((c) => (
                    <button key={c} aria-label={'Crosshair colour ' + c} className={s.crosshairColor === c ? 'on' : ''} style={{ background: c }} onClick={() => (audio.ui('click'), set({ crosshairColor: c }))} />
                  ))}
                </div>
              </div>
              <Slider label="SIZE" value={s.crosshairSize} min={0.5} max={2} step={0.1} fmt={pct} onChange={(v) => set({ crosshairSize: v })} />
              <div className="cross-preview">
                <div className={'crosshair ' + s.crosshairStyle} style={{ ['--gap' as string]: '9px', ['--ch' as string]: s.crosshairColor, ['--cs' as string]: s.crosshairSize }}>
                  <b className="ch-ring" />
                  <i className="ch-t" />
                  <i className="ch-b" />
                  <i className="ch-l" />
                  <i className="ch-r" />
                  <i className="ch-dot" />
                </div>
              </div>
              <h3>INFORMATION</h3>
              <Toggle label="DAMAGE NUMBERS" value={s.damageNumbers} onChange={(v) => set({ damageNumbers: v })} />
              <Toggle label="TEAMMATE NAMES" value={s.nameTags} onChange={(v) => set({ nameTags: v })} />
              <Toggle label="KILL FEED" value={s.showKillfeed} onChange={(v) => set({ showKillfeed: v })} />
              <Choice label="TEAM COLOURS" value={s.teamColors} options={[['classic', 'BLUE / RED'], ['contrast', 'CYAN / ORANGE']]} onChange={(v) => set({ teamColors: v })} />
            </section>
          </>
        )}
        {tab === 'controls' && (
          <>
            <section>
              <h3>AIMING</h3>
              {IS_TOUCH ? (
                <Slider label="LOOK SENSITIVITY" value={s.touchSensitivity} min={0.4} max={2.5} step={0.05} fmt={(v) => v.toFixed(2)} onChange={(v) => set({ touchSensitivity: v })} />
              ) : (
                <Slider label="MOUSE SENSITIVITY" value={s.sensitivity} min={0.1} max={4} step={0.05} fmt={(v) => v.toFixed(2)} onChange={(v) => set({ sensitivity: v })} />
              )}
              <Slider label="ADS SENSITIVITY" value={s.adsSensitivity} min={0.2} max={1.5} step={0.05} fmt={pct} onChange={(v) => set({ adsSensitivity: v })} />
              <Toggle label="INVERT Y AXIS" value={s.invertY} onChange={(v) => set({ invertY: v })} />
              <Choice label="AIM BUTTON" value={s.aimMode} options={HOLD_TOGGLE} onChange={(v) => set({ aimMode: v })} />
              <Choice label="CROUCH BUTTON" value={s.crouchMode} options={HOLD_TOGGLE} onChange={(v) => set({ crouchMode: v })} />
              {!IS_TOUCH && <Choice label="SPRINT BUTTON" value={s.sprintMode} options={HOLD_TOGGLE} onChange={(v) => set({ sprintMode: v })} />}
            </section>
            {IS_TOUCH ? (
              <section>
                <h3>PHONE</h3>
                <Slider label="AIM ASSIST" value={s.aimAssist} min={0} max={1} step={0.05} fmt={(v) => (v ? pct(v) : 'OFF')} onChange={(v) => set({ aimAssist: v })} />
                <Toggle label="AUTO FIRE" value={s.autoFire} onChange={(v) => set({ autoFire: v })} />
                <div className="row note">Auto fire shoots by itself while the crosshair is on an enemy. Scoped rifles only fire through the scope.</div>
                <Toggle label="TILT TO AIM" value={s.gyro} onChange={setGyro} />
                {s.gyro && (
                  <>
                    {GYRO_NOTE[gy.status] && <div className={'row note' + (gy.status === 'denied' || gy.status === 'unsupported' ? ' bad' : '')}>{GYRO_NOTE[gy.status]}</div>}
                    <Slider label="TILT SENSITIVITY" value={s.gyroSensitivity} min={0.3} max={4} step={0.1} fmt={(v) => v.toFixed(1)} onChange={(v) => set({ gyroSensitivity: v })} />
                    <Choice label="USE TILT" value={s.gyroAdsOnly ? 'ads' : 'always'} options={[['ads', 'WHEN AIMING'], ['always', 'ALWAYS']]} onChange={(v) => set({ gyroAdsOnly: v === 'ads' })} />
                  </>
                )}
                <div className="row">
                  <label>TOUCH BUTTONS</label>
                  <button className="btn" onClick={() => (audio.ui('click'), layoutEditor.set({ open: true }))}>
                    EDIT LAYOUT
                  </button>
                </div>
              </section>
            ) : (
              <>
              <KeyList />
              <section>
                <h3>HOLD OR TOGGLE</h3>
                <div className="row note">Hold: active while the button is down. Toggle: one press switches it on, the next one off. A toggled sprint ends when you let go of the forward key.</div>
              </section>
              </>
            )}
          </>
        )}
        {tab === 'credits' && (
          <section className="credits">
            <p>The animals, trees and other models are free to use and were made by these people. Nothing here changes the game.</p>
            <h3>ANIMALS</h3>
            {ANIMAL_CREDITS.map(([kind, title, by, id]) => (
              <p key={id}>
                {kind}: “<a href={`https://sketchfab.com/3d-models/${id}`} target="_blank" rel="noreferrer">{title}</a>” by {by}
              </p>
            ))}
            <p>
              Licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Coats, poses and sizes were changed for the game.
            </p>
            <h3>TREES, PROPS, TEXTURES AND SKY</h3>
            <p>Poly Haven (CC0)</p>
            <h3>SOLDIERS</h3>
            <p>Built on the MakeHuman community’s CC0 models</p>
          </section>
        )}
        {tab === 'audio' && (
          <>
            <section>
              <h3>VOLUME</h3>
              <Slider label="MASTER" value={s.masterVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ masterVolume: v })} />
              <Slider label="EFFECTS" value={s.sfxVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ sfxVolume: v })} />
              <Slider label="MENU MUSIC" value={s.musicVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ musicVolume: v })} />
              <Slider label="MATCH MUSIC" value={s.matchMusic} min={0} max={1} step={0.01} fmt={(v) => (v ? pct(v) : 'OFF')} onChange={(v) => set({ matchMusic: v })} />
              <Slider label="TEAM VOICE CHAT" value={s.voiceVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ voiceVolume: v })} />
            </section>
            <section>
              <h3>FEEDBACK</h3>
              <Toggle label="HIT SOUNDS" value={s.hitSounds} onChange={(v) => set({ hitSounds: v })} />
              <div className="row note">The tick you hear when a bullet lands, and the heavier one for a kill.</div>
              <Slider label="HIT IMPACT" value={s.hitFeedback} min={0} max={1} step={0.05} fmt={(v) => (v ? pct(v) : 'OFF')} onChange={(v) => set({ hitFeedback: v })} />
              <div className="row note">How hard the picture kicks when your shot lands or you are hit. Camera shake lowers it too.</div>
              {IS_TOUCH && (
                <>
                  <Toggle
                    label="VIBRATION"
                    value={s.vibration}
                    onChange={(v) => {
                      set({ vibration: v });
                      if (v) buzz('kill');
                    }}
                  />
                  <div className="row note">{VIBRATES ? 'Shots, hits, kills and explosions.' : 'iPhones hardly let web games vibrate: you may feel only a light tick, or nothing.'}</div>
                </>
              )}
            </section>
          </>
        )}
      </div>
      <div className="set-reset">
        <button
          className={'btn' + (sure ? ' danger' : '')}
          onClick={() => {
            audio.ui('click');
            if (sure) {
              gyro.disable();
              resetSettings();
            }
            setSure(!sure);
          }}
        >
          {sure ? 'TAP AGAIN TO RESET' : 'RESET SETTINGS'}
        </button>
        {app.get().phase === 'menu' && (
          <button className="btn small" onClick={() => (audio.ui('click'), void director.playIntro())}>
            WATCH THE INTRO
          </button>
        )}
        <span>Your loadout, name and button layout are kept.</span>
        <button className="cred-link" onClick={() => (audio.ui('click'), setTabState(tab === 'credits' ? 'graphics' : 'credits'))}>
          {tab === 'credits' ? 'Close' : 'Who made the 3D models'}
        </button>
      </div>
    </div>
  );
}

/** Every key and mouse button of the game: click one, then press what it should be. */
function KeyList() {
  useStore(settings);
  const [wait, setWait] = useState<string | null>(null);
  useEffect(() => {
    if (!wait) return;
    const take = (e: KeyboardEvent | MouseEvent, code: string) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (code !== 'Escape' && !canBind(code)) return;
      if (code !== 'Escape') bindKey(wait, code);
      audio.ui('click');
      setWait(null);
    };
    const key = (e: KeyboardEvent) => take(e, e.code);
    const mouse = (e: MouseEvent) => take(e, 'Mouse' + e.button);
    // what follows a mouse press must not click the button under it, open a menu or leave the page
    const eat = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
    const after = ['contextmenu', 'mouseup', 'click', 'auxclick'];
    window.addEventListener('keydown', key, true);
    window.addEventListener('mousedown', mouse, true);
    for (const n of after) window.addEventListener(n, eat, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('mousedown', mouse, true);
      window.setTimeout(() => {
        for (const n of after) window.removeEventListener(n, eat, true);
      }, 300);
    };
  }, [wait]);
  return (
    <section className="keys">
      <h3>
        KEYS
        <button className="btn small" onClick={() => (audio.ui('click'), resetKeys())}>
          DEFAULT KEYS
        </button>
      </h3>
      <div className="row note">Click a key, then press the new key or mouse button. Esc cancels. If the key is already in use, the two swap places.</div>
      {KEY_GROUPS.map((g) => (
        <div key={g.title}>
          <div className="keys-title">{g.title}</div>
          {g.actions.map((a) => (
            <div className="row key-row" key={a.code}>
              <label>{a.name}</label>
              <button className={'key' + (wait === a.code ? ' wait' : '')} onClick={() => (audio.ui('click'), setWait(a.code))}>
                {wait === a.code ? 'PRESS A KEY…' : keyName(a.code)}
              </button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

const HOLD_TOGGLE: ['hold' | 'toggle', string][] = [['hold', 'HOLD'], ['toggle', 'TOGGLE']];

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="row">
      <label>{label}</label>
      <div className="seg">
        {options.map(([v, name]) => (
          <button
            key={v}
            className={value === v ? 'on' : ''}
            onClick={() => {
              audio.ui('click');
              onChange(v);
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Slider({ label, value, min, max, step, fmt, onChange }: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <div className="row">
      <label>{label}</label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} style={{ ['--p' as string]: `${((value - min) / (max - min)) * 100}%` }} />
      <span className="val">{fmt(value)}</span>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row">
      <label>{label}</label>
      <button
        className={'toggle' + (value ? ' on' : '')}
        onClick={() => {
          audio.ui('click');
          onChange(!value);
        }}
      >
        <span />
      </button>
      <span className="val">{value ? 'ON' : 'OFF'}</span>
    </div>
  );
}
