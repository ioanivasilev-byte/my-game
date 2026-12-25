import { director } from '../core/Director';
import { settings } from '../core/Settings';
import { audio } from '../audio/AudioEngine';
import { TRAINING } from '../systems/modes/GameMode';
import { useStore } from './hooks';

/** Basic training and the shooting range: one tap starts either. */
export function TrainingPage() {
  const s = useStore(settings);
  return (
    <div className="training-page">
      {TRAINING.map((m) => (
        <button
          key={m.id}
          className="training-card"
          onMouseEnter={() => audio.ui('hover')}
          onClick={() => {
            audio.ui('click');
            void director.deploy(null, m.id as 'range' | 'tutorial');
          }}
        >
          <span className="tr-kicker">{m.id === 'tutorial' ? (s.trained ? 'COMPLETED ✓' : 'NEW HERE? START WITH THIS') : s.drillBest ? `BEST DRILL · ${s.drillBest} POINTS` : 'NO TIME LIMIT'}</span>
          <span className="tr-name">{m.name}</span>
          <span className="tr-desc">{m.desc}</span>
          <span className="mc-rules">
            {m.rules.map((r) => (
              <i key={r}>{r}</i>
            ))}
          </span>
          <span className="tr-go">START ›</span>
        </button>
      ))}
    </div>
  );
}
