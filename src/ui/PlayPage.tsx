import { MAPS, mapInfo } from '../world/Maps';
import { director } from '../core/Director';
import { settings, DIFFICULTY, type Difficulty } from '../core/Settings';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { MODES } from '../systems/modes/GameMode';
import { OnlinePanel } from './OnlinePanel';
import { WEATHERS, weatherInfo } from '../world/Weather';

/** Mode / difficulty selection and deploy. */
export function PlayPage() {
  const s = useStore(settings);
  return (
    <div className="play-page">
      <div className="pp-section">MODE</div>
      <div className="mode-grid">
        {MODES.map((m) => (
          <button
            key={m.id}
            className={'mode-card' + (s.mode === m.id ? ' on' : '')}
            onMouseEnter={() => audio.ui('hover')}
            onClick={() => {
              audio.ui('click');
              settings.set({ mode: m.id });
            }}
          >
            <span className="mc-short">{m.short}</span>
            <span className="mc-name">{m.name}</span>
            <span className="mc-desc">{m.desc}</span>
            <span className="mc-rules">
              {m.rules.map((r) => (
                <i key={r}>{r}</i>
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="pp-row">
        <div>
          <div className="pp-section">DIFFICULTY</div>
          <div className="seg">
            {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
              <button
                key={d}
                className={'seg-btn' + (s.difficulty === d ? ' on' : '')}
                onMouseEnter={() => audio.ui('hover')}
                onClick={() => {
                  audio.ui('click');
                  settings.set({ difficulty: d });
                }}
              >
                {DIFFICULTY[d].label}
              </button>
            ))}
          </div>
          <div className="pp-hint">{DIFFICULTY[s.difficulty].desc}</div>
        </div>
        <div>
          <div className="pp-section">MAP</div>
          <div className="seg wrap">
            {MAPS.map((m) => (
              <button
                key={m.id}
                className={'seg-btn' + (mapInfo(s.map).id === m.id ? ' on' : '')}
                onMouseEnter={() => audio.ui('hover')}
                onClick={() => {
                  audio.ui('click');
                  settings.set({ map: m.id });
                }}
              >
                {m.name}
              </button>
            ))}
          </div>
          <div className="pp-hint">{mapInfo(s.map).desc}</div>
        </div>
        <div>
          <div className="pp-section">CONDITIONS</div>
          <div className="seg">
            {[{ id: 'random' as const, name: 'RANDOM', desc: 'A different sky every match.' }, ...WEATHERS.map((w) => weatherInfo(w, mapInfo(s.map).theme))].map((w) => (
              <button
                key={w.id}
                className={'seg-btn' + (s.weather === w.id ? ' on' : '')}
                onMouseEnter={() => audio.ui('hover')}
                onClick={() => {
                  audio.ui('click');
                  settings.set({ weather: w.id });
                }}
              >
                {w.name}
              </button>
            ))}
          </div>
          <div className="pp-hint">{[{ id: 'random', desc: 'A different sky every match.' }, ...WEATHERS.map((w) => weatherInfo(w, mapInfo(s.map).theme))].find((w) => w.id === s.weather)?.desc}</div>
        </div>
        <button
          className="btn primary deploy-btn"
          onMouseEnter={() => audio.ui('hover')}
          onClick={() => {
            audio.ui('click');
            director.deploy();
          }}
        >
          DEPLOY ›
        </button>
      </div>
      <OnlinePanel />
    </div>
  );
}
