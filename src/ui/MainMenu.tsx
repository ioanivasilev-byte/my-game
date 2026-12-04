import { useState } from 'react';
import { useStore } from '../game/state/store';
import { hasSave, loadLatest } from '../game/systems/save';

export function MainMenu() {
  const startNew = useStore((s) => s.startNew);
  const continueGame = useStore((s) => s.continueGame);
  const loadSaved = useStore((s) => s.loadSaved);
  const [confirm, setConfirm] = useState(false);
  const save = loadLatest();
  const exists = hasSave();
  return (
    <div className="menu">
      <div className="menu-card">
        <div className="menu-sub">Средновековна островна стратегия</div>
        <h1>Tiny Empire</h1>
        <p className="menu-lead">Превърнете малкото селище на острова в процъфтяваща империя: строете, търгувайте и разширявайте земите си.</p>
        <div className="menu-buttons">
          {exists && (
            <button className="btn-primary big" onClick={continueGame}>
              Продължи
              {save && <small>{new Date(save.savedAt).toLocaleString('bg-BG')} · {save.state.population} жители</small>}
            </button>
          )}
          {exists && !confirm ? (
            <button className="btn-ghost big" onClick={() => setConfirm(true)}>
              Нова игра
            </button>
          ) : (
            <button className={exists ? 'btn-danger big' : 'btn-primary big'} onClick={startNew}>
              {exists ? 'Започни отначало (записът остава)' : 'Нова игра'}
            </button>
          )}
          {exists && (
            <button className="btn-ghost big" onClick={loadSaved}>
              Зареди записа
            </button>
          )}
        </div>
        <div className="menu-help">
          <b>Управление:</b> влачене — движение · десен бутон — завъртане · колелце — мащаб · R — завърта сградата
        </div>
      </div>
    </div>
  );
}
