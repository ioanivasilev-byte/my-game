import { settings } from '../core/Settings';
import { OPERATORS } from '../systems/Operators';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { Stage } from './Stage';

export function OperatorsPage() {
  const s = useStore(settings);
  const sel = OPERATORS.find((o) => o.id === s.operator) ?? OPERATORS[0];
  return (
    <div className="split">
      <div className="list">
        {OPERATORS.map((o) => (
          <button
            key={o.id}
            className={'card' + (o.id === sel.id ? ' active' : '')}
            onMouseEnter={() => audio.ui('hover')}
            onClick={() => {
              audio.ui('click');
              settings.set({ operator: o.id });
            }}
          >
            <span className="swatch" style={{ background: `linear-gradient(135deg, ${o.look.camo[0]}, ${o.look.camo[2]} 50%, ${o.look.camo[1]})` }} />
            <span className="card-text">
              <span className="card-title">{o.name}</span>
              <span className="card-sub">{o.role.toUpperCase()}</span>
            </span>
            {o.id === sel.id && <span className="equipped">EQUIPPED</span>}
          </button>
        ))}
      </div>
      <Stage show={{ kind: 'operator' }} />
      <div className="detail">
        <div className="detail-kicker">OPERATOR DOSSIER</div>
        <h2>{sel.name}</h2>
        <div className="detail-meta">
          <span>ROLE · {sel.role.toUpperCase()}</span>
          <span>ORIGIN · {sel.origin.toUpperCase()}</span>
          <span>FACE · {sel.look.gear.includes('balaclava') ? 'BALACLAVA' : sel.look.gear.includes('gaiter') ? 'MASK' : 'UNCOVERED'}</span>
        </div>
        <p>{sel.bio}</p>
        <p className="muted">Your operator's camouflage is visible on your sleeves in first person and on the operator shown here.</p>
      </div>
    </div>
  );
}
