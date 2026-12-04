import { useState } from 'react';
import { STAGES, TECHS, TERRITORY } from '../game/config/progression';
import { useStore, type Quality } from '../game/state/store';
import { appealOf, storageCap } from '../game/systems/economy';
import { canExpand, missionStatus, stageProgress, techAvailability, territoryCost } from '../game/systems/progression';
import { prices, tradeAccess, TRADE_GOODS, type TradeGood } from '../game/systems/trade';
import { hasSave } from '../game/systems/save';
import { Cost, Progress, fmt } from './common';
import { ResIcon } from './icons';

function Window({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  const setPanel = useStore((s) => s.setPanel);
  const panel = useStore((s) => s.panel);
  return (
    <div className={`panel window ${wide ? 'wide' : ''}`}>
      <div className="window-head">
        <h3>{title}</h3>
        <button className="close" onClick={() => setPanel(panel)}>
          ×
        </button>
      </div>
      <div className="window-body">{children}</div>
    </div>
  );
}

function Missions() {
  const game = useStore((s) => s.game);
  const claim = useStore((s) => s.claim);
  const list = missionStatus(game);
  const sorted = [...list].sort((a, b) => Number(a.claimed) - Number(b.claimed) || Number(b.done) - Number(a.done));
  const done = list.filter((m) => m.claimed).length;
  return (
    <Window title={`Мисии (${done}/${list.length})`}>
      <div className="missions">
        {sorted.map((m) => (
          <div key={m.def.id} className={`mission ${m.claimed ? 'claimed' : m.done ? 'done' : ''}`}>
            <div className="mission-main">
              <div className="mission-title">{m.def.title}</div>
              <Progress cur={m.cur} target={m.target} />
            </div>
            <div className="mission-reward">
              <Cost cost={m.def.reward} />
              {m.claimed ? (
                <span className="muted small">Получено ✓</span>
              ) : (
                <button className="btn-primary small" disabled={!m.done} onClick={() => claim(m.def.id)}>
                  Вземи
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </Window>
  );
}

function Empire() {
  const game = useStore((s) => s.game);
  const report = useStore((s) => s.report);
  const expand = useStore((s) => s.expand);
  const req = stageProgress(game);
  const exp = canExpand(game);
  const cost = territoryCost(game);
  return (
    <Window title="Развитие на цивилизацията" wide>
      <div className="stages">
        {STAGES.map((s, i) => (
          <div key={s.name} className={`stage ${i < game.stage ? 'past' : i === game.stage ? 'current' : ''}`}>
            <div className="stage-num">{i + 1}</div>
            <div>
              <b>{s.name}</b>
              <div className="small muted">{s.description}</div>
            </div>
          </div>
        ))}
      </div>
      {req ? (
        <div className="section">
          <h4>Към етап „{STAGES[game.stage + 1].name}“</h4>
          {req.map((r) => (
            <div key={r.label} className="req">
              <span>{r.label}</span>
              <Progress cur={r.cur} target={r.target} />
            </div>
          ))}
          <div className="small muted">Етапът се достига автоматично, когато всички условия са изпълнени. Подобрете кметството от панела на сградата.</div>
        </div>
      ) : (
        <div className="section">
          <h4>Вашата империя е в разцвета си!</h4>
        </div>
      )}
      <div className="section">
        <h4>Територия: {TERRITORY[game.territory].name}</h4>
        {cost ? (
          <div className="row">
            <span>
              Следваща: <b>{TERRITORY[game.territory + 1].name}</b>
            </span>
            <Cost cost={cost} have={game.resources} />
            <button className="btn-primary" disabled={!exp.ok} onClick={expand}>
              {exp.ok ? 'Разшири' : exp.reason}
            </button>
          </div>
        ) : (
          <div className="muted">Цялата налична земя е ваша.</div>
        )}
      </div>
      <div className="section grid2">
        <div>
          Привлекателност: <b>{fmt(appealOf(game))}</b>
        </div>
        <div>
          Склад: <b>{storageCap(game)}</b>
        </div>
        <div>
          Връх на населението: <b>{game.stats.peakPopulation}</b>
        </div>
        <div>
          Произведена храна: <b>{fmt(game.stats.produced.food)}</b>
        </div>
        <div>
          Сделки: <b>{game.stats.tradesMade}</b>
        </div>
        <div>
          Работни места: <b>{report.jobs}</b>
        </div>
      </div>
    </Window>
  );
}

function Tech() {
  const game = useStore((s) => s.game);
  const research = useStore((s) => s.research);
  return (
    <Window title="Технологии" wide>
      {!game.buildings.some((b) => b.type === 'school') && <div className="notice">Постройте училище (етап „Градче“), за да изследвате технологии.</div>}
      <div className="techs">
        {TECHS.map((t) => {
          const a = techAvailability(game, t.id);
          const done = game.techs.includes(t.id);
          return (
            <div key={t.id} className={`tech ${done ? 'done' : ''}`}>
              <b>{t.name}</b>
              <div className="small">{t.description}</div>
              <div className="small muted">Изисква училище ниво {t.school}</div>
              <div className="row">
                {!done && <Cost cost={t.cost} have={game.resources} />}
                {done ? (
                  <span className="pos">Изследвано ✓</span>
                ) : (
                  <button className="btn-primary small" disabled={!a.ok} onClick={() => research(t.id)} title={a.reason}>
                    {a.ok ? 'Изследвай' : a.reason}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Window>
  );
}

const GOOD_NAMES: Record<TradeGood, string> = { wood: 'Дървесина', food: 'Храна', stone: 'Камък' };

function Trade() {
  const game = useStore((s) => s.game);
  const doTrade = useStore((s) => s.trade);
  const [amount, setAmount] = useState(10);
  const access = tradeAccess(game);
  return (
    <Window title="Търговия">
      {!access.any ? (
        <div className="notice">Постройте пазар (етап „Градче“) или пристанище, за да търгувате.</div>
      ) : (
        <>
          <div className="small muted">
            {access.international
              ? 'Международна търговия: най-добрите цени.'
              : access.port
                ? 'Пристанището осигурява по-добри цени.'
                : 'Местен пазар. Пристанище ще подобри цените.'}
          </div>
          <div className="amounts">
            {[10, 50, 100].map((a) => (
              <button key={a} className={amount === a ? 'on' : ''} onClick={() => setAmount(a)}>
                ×{a}
              </button>
            ))}
          </div>
          <table className="trade">
            <thead>
              <tr>
                <th>Стока</th>
                <th>Имате</th>
                <th>Купи</th>
                <th>Продай</th>
              </tr>
            </thead>
            <tbody>
              {TRADE_GOODS.map((g) => {
                const p = prices(game, g);
                return (
                  <tr key={g}>
                    <td>
                      <ResIcon r={g} size={16} /> {GOOD_NAMES[g]}
                    </td>
                    <td>{fmt(game.resources[g])}</td>
                    <td>
                      <button className="btn-ghost small" disabled={game.resources.coins < Math.ceil(p.buy * amount)} onClick={() => doTrade(g, amount, 'buy')}>
                        −{Math.ceil(p.buy * amount)} <ResIcon r="coins" size={12} />
                      </button>
                    </td>
                    <td>
                      <button className="btn-ghost small" disabled={game.resources[g] < amount} onClick={() => doTrade(g, amount, 'sell')}>
                        +{Math.floor(p.sell * amount)} <ResIcon r="coins" size={12} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </Window>
  );
}

function Settings() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const save = useStore((s) => s.save);
  const load = useStore((s) => s.loadSaved);
  const startNew = useStore((s) => s.startNew);
  const [confirmNew, setConfirmNew] = useState(false);
  const qualities: [Quality, string][] = [
    ['high', 'Високо'],
    ['medium', 'Средно'],
    ['low', 'Ниско'],
  ];
  return (
    <Window title="Настройки">
      <div className="setting">
        <span>Графика</span>
        <div className="amounts">
          {qualities.map(([q, l]) => (
            <button key={q} className={settings.quality === q ? 'on' : ''} onClick={() => update({ quality: q })}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <label className="setting">
        <span>Винаги показвай строителната мрежа</span>
        <input type="checkbox" checked={settings.showGrid} onChange={(e) => update({ showGrid: e.target.checked })} />
      </label>
      <label className="setting">
        <span>Автоматично запазване (на 30 с)</span>
        <input type="checkbox" checked={settings.autosave} onChange={(e) => update({ autosave: e.target.checked })} />
      </label>
      <div className="row gap">
        <button className="btn-primary" onClick={save}>
          Запази
        </button>
        <button className="btn-ghost" onClick={load} disabled={!hasSave()}>
          Зареди
        </button>
        {confirmNew ? (
          <button className="btn-danger" onClick={startNew}>
            Потвърди нова игра
          </button>
        ) : (
          <button className="btn-ghost" onClick={() => setConfirmNew(true)}>
            Нова игра
          </button>
        )}
      </div>
      <h4>Управление</h4>
      <div className="controls small">
        <div><kbd>Ляв бутон</kbd> + влачене / <kbd>WASD</kbd> — движение</div>
        <div><kbd>Десен бутон</kbd> + влачене / <kbd>Q</kbd> <kbd>E</kbd> — завъртане</div>
        <div><kbd>Колелце</kbd> — приближаване</div>
        <div><kbd>R</kbd> — завърта сградата, <kbd>Esc</kbd> — отказ</div>
        <div><kbd>Shift</kbd> + клик — строи още от същата сграда</div>
        <div><kbd>Space</kbd> — пауза, <kbd>Delete</kbd> — разруши избраната</div>
      </div>
    </Window>
  );
}

export function Panels() {
  const panel = useStore((s) => s.panel);
  switch (panel) {
    case 'missions':
      return <Missions />;
    case 'empire':
      return <Empire />;
    case 'tech':
      return <Tech />;
    case 'trade':
      return <Trade />;
    case 'settings':
      return <Settings />;
    default:
      return null;
  }
}
