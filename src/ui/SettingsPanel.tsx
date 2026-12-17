import { useEffect, useState } from 'react';
import { settings, type GameSettings } from '../core/Settings';
import type { QualityLevel } from '../core/types';
import { director } from '../core/Director';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { IS_TOUCH } from '../core/Device';
import { layoutEditor } from './TouchControls';

const QUALITIES: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
const Q_DESC: Record<QualityLevel, string> = {
  low: 'No shadows, reduced resolution. For integrated GPUs.',
  medium: 'Shadows and bloom. Balanced.',
  high: 'Soft shadows, ambient occlusion, SMAA.',
  ultra: '4K shadow maps, supersampling, more lights & particles.',
};

export function SettingsPanel() {
  const s = useStore(settings);
  const [fs, setFs] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const set = (p: Partial<GameSettings>) => settings.set(p);
  return (
    <div className="settings">
      <section>
        <h3>GRAPHICS</h3>
        <div className="row">
          <label>QUALITY PRESET</label>
          <div className="seg">
            {QUALITIES.map((q) => (
              <button
                key={q}
                className={s.quality === q ? 'on' : ''}
                onClick={() => {
                  audio.ui('click');
                  set({ quality: q });
                }}
              >
                {q.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="row note">{Q_DESC[s.quality]}{IS_TOUCH && s.quality !== 'ultra' && s.quality !== 'low' ? ' Phones: full native screen resolution on Ultra.' : ''}{IS_TOUCH && s.quality === 'ultra' ? ' Phones: full native screen resolution (no ambient occlusion).' : ''}</div>
        <Slider label="FIELD OF VIEW" value={s.fov} min={70} max={110} step={1} fmt={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
        <Toggle label="FULLSCREEN" value={fs} onChange={() => director.toggleFullscreen()} />
        <Toggle label="DYNAMIC RESOLUTION" value={s.dynamicRes} onChange={(v) => set({ dynamicRes: v })} />
        {s.dynamicRes ? (
          <div className="row note">Lowers the render resolution when the frame rate drops and raises it back when there is headroom.</div>
        ) : (
          <Slider label="RENDER SCALE" value={s.renderScale} min={0.5} max={1} step={0.05} fmt={pct} onChange={(v) => set({ renderScale: v })} />
        )}
        <Slider label="SHARPNESS" value={s.sharpness} min={0} max={1} step={0.05} fmt={pct} onChange={(v) => set({ sharpness: v })} />
        <Toggle label="SHOW FPS" value={s.showFps} onChange={(v) => set({ showFps: v })} />
      </section>
      <section>
        <h3>CONTROLS</h3>
        <Slider label="MOUSE SENSITIVITY" value={s.sensitivity} min={0.1} max={4} step={0.05} fmt={(v) => v.toFixed(2)} onChange={(v) => set({ sensitivity: v })} />
        <Slider label="ADS SENSITIVITY" value={s.adsSensitivity} min={0.2} max={1.5} step={0.05} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ adsSensitivity: v })} />
        <Toggle label="INVERT Y AXIS" value={s.invertY} onChange={(v) => set({ invertY: v })} />
        {IS_TOUCH && (
          <div className="row">
            <label>TOUCH BUTTONS</label>
            <button className="btn" onClick={() => (audio.ui('click'), layoutEditor.set({ open: true }))}>
              EDIT LAYOUT
            </button>
          </div>
        )}
        <h3>AUDIO</h3>
        <Slider label="MASTER VOLUME" value={s.masterVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ masterVolume: v })} />
        <Slider label="EFFECTS VOLUME" value={s.sfxVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ sfxVolume: v })} />
        <Slider label="MUSIC VOLUME" value={s.musicVolume} min={0} max={1} step={0.01} fmt={pct} onChange={(v) => set({ musicVolume: v })} />
      </section>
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
