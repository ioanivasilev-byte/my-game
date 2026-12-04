import { useState } from 'react';
import { BUILD_MENU, BUILDINGS, HOUSING_BY_LEVEL, LEVEL_MULT, upgradeCost } from '../game/config/buildings';
import { STAGES } from '../game/config/progression';
import { selectedBuilding, useStore } from '../game/state/store';
import { canUpgrade } from '../game/systems/construction';
import { buildingOutput, computeStaffing, housingOf, jobsOf, techBonus } from '../game/systems/economy';
import { missionStatus } from '../game/systems/progression';
import { canAfford } from '../game/systems/resources';
import { RESOURCE_KEYS, type BuildingCategory } from '../game/types';
import { Cost, Rates, fmt } from './common';
import { BuildingIcon, ResIcon } from './icons';
import { Panels } from './Panels';

const RES_NAMES = { coins: 'Монети', wood: 'Дървесина', food: 'Храна', stone: 'Камък' };

export function TopBar() {
  const r = useStore((s) => s.game.resources);
  const pop = useStore((s) => s.game.population);
  const stage = useStore((s) => s.game.stage);
  const report = useStore((s) => s.report);
  const speed = useStore((s) => s.speed);
  const setSpeed = useStore((s) => s.setSpeed);
  const save = useStore((s) => s.save);
  const toMenu = useStore((s) => s.toMenu);
  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-title">Tiny Empire</span>
        <span className="stage-chip">{STAGES[stage].name}</span>
      </div>
      <div className="resources">
        {RESOURCE_KEYS.map((k) => {
          const d = report.delta[k];
          const full = k !== 'coins' && r[k] >= report.storage - 0.5;
          return (
            <div key={k} className="res" title={`${RES_NAMES[k]}${k !== 'coins' ? ` (склад ${report.storage})` : ''}`}>
              <ResIcon r={k} size={22} />
              <div className="res-val">
                <b className={full ? 'warn' : ''}>{fmt(r[k])}</b>
                <small className={d < 0 ? 'neg' : 'pos'}>
                  {d >= 0 ? '+' : ''}
                  {d.toFixed(1)}/с
                </small>
              </div>
            </div>
          );
        })}
        <div className="res" title="Население / капацитет на жилищата">
          <ResIcon r="pop" size={22} />
          <div className="res-val">
            <b className={pop >= report.housing ? 'warn' : ''}>
              {pop} / {report.housing}
            </b>
            <small className={r.food <= 0 ? 'neg' : 'pos'}>{r.food <= 0 ? 'глад!' : pop < report.housing ? `+${report.growthPerMin.toFixed(1)}/мин` : 'няма жилища'}</small>
          </div>
        </div>
        <div className="res" title="Заети работници / работни места">
          <ResIcon r="work" size={22} />
          <div className="res-val">
            <b>
              {report.employed} / {report.jobs}
            </b>
            <small className="muted">{pop - report.employed} без работа</small>
          </div>
        </div>
      </div>
      <div className="top-actions">
        <div className="speed">
          {[0, 1, 2, 4].map((s) => (
            <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)} title={s === 0 ? 'Пауза (интервал)' : `Скорост ×${s}`}>
              {s === 0 ? '❚❚' : `${s}×`}
            </button>
          ))}
        </div>
        <button className="btn-ghost" onClick={save} title="Запази играта">
          Запази
        </button>
        <button className="btn-ghost" onClick={toMenu} title="Главно меню">
          Меню
        </button>
      </div>
    </div>
  );
}

const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;

export function BuildMenu() {
  const [cat, setCat] = useState<BuildingCategory>('housing');
  const [open, setOpen] = useState(() => !isNarrow());
  const game = useStore((s) => s.game);
  const placing = useStore((s) => s.placing);
  const selected = useStore((s) => s.selectedId);
  const panel = useStore((s) => s.panel);
  const startPlacing = useStore((s) => s.startPlacing);
  const group = BUILD_MENU.find((g) => g.category === cat)!;
  if (isNarrow() && (selected || panel)) return null;
  if (!open) {
    return (
      <button className="build-fab" onClick={() => setOpen(true)}>
        {placing ? `${BUILDINGS[placing].name}: докоснете терена` : 'Строителство'}
        {placing && (
          <span
            className="fab-cancel"
            onClick={(e) => {
              e.stopPropagation();
              startPlacing(null);
            }}
          >
            ×
          </span>
        )}
      </button>
    );
  }
  return (
    <div className="panel buildmenu">
      <div className="build-head">
        <h3>Строителство</h3>
        <button className="close" onClick={() => setOpen(false)} aria-label="Скрий">
          ×
        </button>
      </div>
      <div className="tabs">
        {BUILD_MENU.map((g) => (
          <button key={g.category} className={cat === g.category ? 'on' : ''} onClick={() => setCat(g.category)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="cards">
        {group.types.map((t) => {
          const def = BUILDINGS[t];
          const locked = def.stage > game.stage;
          const count = game.buildings.filter((b) => b.type === t).length;
          const maxed = def.maxCount !== undefined && count >= def.maxCount;
          const afford = canAfford(game.resources, def.cost);
          return (
            <button
              key={t}
              className={`card ${placing === t ? 'active' : ''} ${locked || maxed ? 'locked' : ''} ${!afford ? 'poor' : ''}`}
              disabled={locked || maxed}
              onClick={() => {
                startPlacing(placing === t ? null : t);
                // on phones hide the sheet so the island is visible for placing
                if (isNarrow() && placing !== t) setOpen(false);
              }}
              title={def.description}
            >
              <div className="card-icon">
                <BuildingIcon type={t} />
              </div>
              <div className="card-body">
                <div className="card-title">
                  {def.name}
                  {count > 0 && <span className="count">×{count}</span>}
                </div>
                {locked ? <span className="muted">🔒 Етап „{STAGES[def.stage].name}“</span> : maxed ? <span className="muted">Достигнат лимит</span> : <Cost cost={def.cost} have={game.resources} />}
              </div>
            </button>
          );
        })}
      </div>
      {placing && !isNarrow() && (
        <div className="hint">
          <b>{BUILDINGS[placing].name}</b>: кликнете на терена.{' '}
          {BUILDINGS[placing].paintable ? 'Задръжте и плъзнете за поредица. ' : ''}
          <kbd>R</kbd> завърта, <kbd>Esc</kbd> отказва.
          {BUILDINGS[placing].coastal && ' Трябва да е на брега.'}
        </div>
      )}
    </div>
  );
}

export function InfoPanel() {
  const b = useStore(selectedBuilding);
  const game = useStore((s) => s.game);
  const upgrade = useStore((s) => s.upgradeSelected);
  const demolish = useStore((s) => s.demolishSelected);
  const select = useStore((s) => s.select);
  const [confirm, setConfirm] = useState(false);
  if (!b) return null;
  const def = BUILDINGS[b.type];
  const staffing = computeStaffing(game);
  const staff = staffing.ratio.get(b.id) ?? 0;
  const bonus = techBonus(game);
  const out = buildingOutput(game, b, staff, bonus);
  const jobs = jobsOf(b);
  const up = canUpgrade(game, b);
  const housing = housingOf(b, bonus.housing);
  const next = { ...b, level: b.level + 1 };
  const nextOut = b.level < def.maxLevel ? buildingOutput(game, next, 1, bonus) : null;
  const nextHousing = b.level < def.maxLevel && def.housing ? housingOf(next, bonus.housing) : 0;
  const levelName = b.type === 'house' ? ['Селска къща', 'Градска къща', 'Имение'][b.level - 1] : `Ниво ${b.level}`;
  return (
    <div className="panel info">
      <div className="info-head">
        <div className="card-icon big">
          <BuildingIcon type={b.type} size={32} />
        </div>
        <div>
          <h3>{def.name}</h3>
          <div className="muted">
            {levelName} {def.maxLevel > 1 && `· ${b.level}/${def.maxLevel}`}
          </div>
        </div>
        <button className="close" onClick={() => select(null)}>
          ×
        </button>
      </div>
      <p className="desc">{def.description}</p>
      <div className="stats">
        {housing > 0 && (
          <div>
            <span>Жилищен капацитет</span>
            <b>{housing} жители</b>
          </div>
        )}
        {jobs > 0 && (
          <div>
            <span>Работници</span>
            <b className={staff < 1 ? 'warn' : ''}>
              {Math.round(staff * jobs)} / {jobs}
            </b>
          </div>
        )}
        {def.produces && (
          <div>
            <span>Производство</span>
            <Rates rates={out.produces} />
          </div>
        )}
        {def.consumes && (
          <div>
            <span>Потребление</span>
            <Rates rates={Object.fromEntries(Object.entries(out.consumes).map(([k, v]) => [k, -(v as number)]))} />
          </div>
        )}
        {def.storage && (
          <div>
            <span>Склад</span>
            <b>+{def.storage * b.level}</b>
          </div>
        )}
        {def.appeal && (
          <div>
            <span>Привлекателност</span>
            <b>+{def.appeal * (def.maxLevel > 1 ? b.level : 1)}</b>
          </div>
        )}
        {jobs > 0 && staff < 1 && <div className="warn small">Няма достатъчно свободни жители за всички работни места.</div>}
      </div>
      {def.maxLevel > 1 && b.level < def.maxLevel && (
        <div className="upgrade">
          <h4>Подобрение до ниво {b.level + 1}</h4>
          <div className="small muted">
            {nextOut && def.produces && (
              <>
                Производство ×{(LEVEL_MULT[b.level] / LEVEL_MULT[b.level - 1]).toFixed(2)}{' '}
              </>
            )}
            {nextHousing > 0 && <>Жилища: {nextHousing} </>}
            {b.type === 'house' && b.level === 1 && '→ двуетажна градска къща'}
            {b.type === 'house' && b.level === 2 && '→ каменно имение'}
            {def.storage && `Склад +${def.storage}`}
            {HOUSING_BY_LEVEL[b.type] && b.type !== 'house' && ''}
          </div>
          <Cost cost={upgradeCost(b.type, b.level)} have={game.resources} />
          <button className="btn-primary" disabled={!up.ok} onClick={upgrade} title={up.reason}>
            {up.ok ? 'Подобри' : up.reason}
          </button>
        </div>
      )}
      {!def.permanent && (
        <div className="demolish">
          {confirm ? (
            <>
              <span className="small">Сигурни ли сте? Връщат се 50% от ресурсите.</span>
              <button
                className="btn-danger"
                onClick={() => {
                  demolish();
                  setConfirm(false);
                }}
              >
                Разруши
              </button>
              <button className="btn-ghost" onClick={() => setConfirm(false)}>
                Отказ
              </button>
            </>
          ) : (
            <button className="btn-danger-ghost" onClick={() => setConfirm(true)}>
              Разрушаване
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function BottomBar() {
  const panel = useStore((s) => s.panel);
  const setPanel = useStore((s) => s.setPanel);
  const game = useStore((s) => s.game);
  const claimable = missionStatus(game).filter((m) => m.done && !m.claimed).length;
  const items = [
    { id: 'missions', label: 'Мисии', badge: claimable },
    { id: 'empire', label: 'Развитие' },
    { id: 'tech', label: 'Технологии' },
    { id: 'trade', label: 'Търговия' },
    { id: 'settings', label: 'Настройки' },
  ] as const;
  return (
    <>
      <Panels />
      <div className="bottombar">
        {items.map((it) => (
          <button key={it.id} className={panel === it.id ? 'on' : ''} onClick={() => setPanel(it.id)}>
            {it.label}
            {'badge' in it && it.badge > 0 && <span className="badge">{it.badge}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
