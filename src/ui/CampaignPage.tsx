import { useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { director } from '../core/Director';
import { DIFFICULTY, settings, type Difficulty } from '../core/Settings';
import { MISSIONS } from '../systems/campaign/Missions';
import { profile } from '../systems/Progression';
import { useStore } from './hooks';

/** Missions open one after the other; finished ones can be played again. */
export function CampaignPage() {
  const s = useStore(settings), done = useStore(profile).missions ?? [];
  const open = (i: number) => i === 0 || done.includes(MISSIONS[i - 1].id) || done.includes(MISSIONS[i].id);
  const next = MISSIONS.findIndex((m) => !done.includes(m.id));
  const [sel, setSel] = useState(next < 0 ? 0 : next);
  const m = MISSIONS[sel];
  return (
    <div className="camp">
      <div className="camp-list">
        {MISSIONS.map((x, i) => (
          <button key={x.id} disabled={!open(i)} className={'camp-item' + (i === sel ? ' on' : '') + (open(i) ? '' : ' locked')} onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), setSel(i))}>
            <span className="ci-n">{x.n}</span>
            <span className="ci-name">{x.name}</span>
            <span className="ci-state">{done.includes(x.id) ? '✓' : open(i) ? '' : 'LOCKED'}</span>
          </button>
        ))}
      </div>
      <div className="camp-brief">
        <div className="tr-kicker">{m.time}</div>
        <h2>{m.name}</h2>
        <p>{m.brief}</p>
        <ul>
          {m.goals.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
        <div className="camp-go">
          <div className="seg">
            {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
              <button key={d} className={'seg-btn' + (s.difficulty === d ? ' on' : '')} onClick={() => (audio.ui('click'), settings.set({ difficulty: d }))}>
                {DIFFICULTY[d].label}
              </button>
            ))}
          </div>
          <button className="btn primary" onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), void director.playMission(m.id))}>
            START MISSION
          </button>
        </div>
      </div>
    </div>
  );
}
