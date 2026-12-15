import { settings } from '../core/Settings';
import { PRIMARIES, WEAPONS, type WeaponDef } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';

const STAT_LABELS: [keyof WeaponDef['stats'], string][] = [
  ['damage', 'DAMAGE'],
  ['fireRate', 'FIRE RATE'],
  ['accuracy', 'ACCURACY'],
  ['range', 'RANGE'],
  ['mobility', 'MOBILITY'],
  ['control', 'CONTROL'],
];

export function ArmoryPage() {
  const s = useStore(settings);
  const sel = WEAPONS[s.primary] ?? WEAPONS.ak;
  const pistol = WEAPONS.pistol;
  return (
    <div className="split">
      <div className="list">
        <div className="list-head">PRIMARY</div>
        {PRIMARIES.map((id) => {
          const w = WEAPONS[id];
          return (
            <button
              key={id}
              className={'card' + (id === sel.id ? ' active' : '')}
              onMouseEnter={() => audio.ui('hover')}
              onClick={() => {
                audio.ui('click');
                settings.set({ primary: id });
              }}
            >
              <span className="card-text">
                <span className="card-title">{w.name}</span>
                <span className="card-sub">{catName(w)}</span>
              </span>
              {id === sel.id && <span className="equipped">EQUIPPED</span>}
            </button>
          );
        })}
        <div className="list-head">SECONDARY</div>
        <div className="card active static">
          <span className="card-text">
            <span className="card-title">{pistol.name}</span>
            <span className="card-sub">{catName(pistol)}</span>
          </span>
          <span className="equipped">EQUIPPED</span>
        </div>
        <div className="list-head">EQUIPMENT</div>
        <div className="card static">
          <span className="card-text">
            <span className="card-title">FRAG GRENADE ×2</span>
            <span className="card-sub">LETHAL · KEY 3 / G</span>
          </span>
        </div>
      </div>
      <div className="detail">
        <div className="detail-kicker">{catName(sel)}</div>
        <h2>{sel.name}</h2>
        <p>{sel.description}</p>
        <div className="stats">
          {STAT_LABELS.map(([k, label]) => (
            <div className="stat" key={k}>
              <span className="stat-label">{label}</span>
              <span className="stat-bar">
                <span className="stat-fill" style={{ width: `${sel.stats[k]}%` }} />
              </span>
              <span className="stat-val">{sel.stats[k]}</span>
            </div>
          ))}
        </div>
        <div className="detail-meta">
          <span>MAG · {sel.magSize}</span>
          <span>RPM · {sel.rpm}</span>
          <span>MODE · {sel.auto ? 'AUTO' : sel.cycle > 0 ? (sel.category === 'SHOTGUN' ? 'PUMP' : 'BOLT') : 'SEMI'}</span>
          <span>RELOAD · {sel.reloadType === 'shell' ? `${sel.reloadTime}s / SHELL` : `${sel.reloadTime}s`}</span>
        </div>
      </div>
    </div>
  );
}

function catName(w: WeaponDef) {
  return { AR: 'ASSAULT RIFLE', SMG: 'SUBMACHINE GUN', SNIPER: 'SNIPER RIFLE', SHOTGUN: 'SHOTGUN', PISTOL: 'PISTOL' }[w.category];
}
