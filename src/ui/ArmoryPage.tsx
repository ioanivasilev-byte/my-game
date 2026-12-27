import { camoSwatch } from '../weapons/WeaponModels';
import { keyName } from '../core/Keys';
import { IS_TOUCH } from '../core/Device';
import { useState } from 'react';
import { DailyPanel } from './DailyPanel';
import { settings } from '../core/Settings';
import { PRIMARIES, SECONDARIES, WEAPONS, type WeaponDef } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { Stage } from './Stage';
import type { GrenadeKind } from '../combat/Grenades';
import {
  profile,
  levelInfo,
  ATTACHMENTS,
  CAMOS,
  CHALLENGES,
  WEAPON_LEVEL,
  lookFor,
  setLook,
  customized,
  attachmentUnlocked,
  camoUnlocked,
  type AttachmentId,
  type CamoId,
} from '../systems/Progression';

const STAT_LABELS: [keyof WeaponDef['stats'], string][] = [
  ['damage', 'DAMAGE'],
  ['fireRate', 'FIRE RATE'],
  ['accuracy', 'ACCURACY'],
  ['range', 'RANGE'],
  ['mobility', 'MOBILITY'],
  ['control', 'CONTROL'],
];

const MAX_ATTACHMENTS = 3;
const EQUIP: Record<string, [string, string]> = {
  frag: ['FRAG GRENADE ×2', 'COOKED 3 S FUSE, BOUNCES'],
  c4: ['C4 CHARGE ×2', 'STICKS TO WALLS · PRESS AGAIN TO DETONATE'],
  claymore: ['CLAYMORE ×2', 'PLANTED MINE · TRIPS WHEN AN ENEMY WALKS IN FRONT'],
  smoke: ['SMOKE GRENADE ×1', 'THICK SCREEN FOR 17 S'],
  flash: ['FLASHBANG ×2', 'BLINDS AND DEAFENS EVERYONE LOOKING AT IT'],
};
const CAMO_SWATCH: Partial<Record<CamoId, string>> = {
  arctic: 'radial-gradient(circle at 30% 35%,#9aa3ab 20%,transparent 22%),radial-gradient(circle at 70% 65%,#6a737b 16%,transparent 18%),#d8dde2',
  champion: 'radial-gradient(circle at 30% 35%,#b8862b 20%,transparent 22%),radial-gradient(circle at 70% 65%,#e9c46a 16%,transparent 18%),#0d0d0f',
  crimson: 'radial-gradient(circle at 30% 35%,#7a1a1e 20%,transparent 22%),radial-gradient(circle at 70% 65%,#a32a2a 16%,transparent 18%),#1c0a0b',
  none: 'linear-gradient(135deg,#26282b,#3e4044)',
  woodland: 'radial-gradient(circle at 30% 30%,#2d3220 20%,transparent 22%),radial-gradient(circle at 70% 60%,#6b5a3a 18%,transparent 20%),#4b5232',
  urban: 'radial-gradient(circle at 30% 60%,#2f3134 20%,transparent 22%),radial-gradient(circle at 70% 30%,#b9bbbd 18%,transparent 20%),#8c8f92',
  digital: 'repeating-linear-gradient(90deg,#56604a 0 6px,#7b8066 6px 12px,#353c2e 12px 18px)',
  tiger: 'repeating-linear-gradient(160deg,#b06a24 0 7px,#1a1612 7px 11px)',
  gold: 'linear-gradient(135deg,#8a6a1c,#f0cc62 45%,#a8801f)',
};

/** Effective stat bars after attachments. */
function effectiveStats(base: WeaponDef, w: WeaponDef) {
  const s = { ...base.stats };
  if (w.damage < base.damage) s.damage = Math.round(s.damage * 0.92);
  if (w.range[1] < base.range[1]) s.range = Math.round(s.range * 0.9);
  if (w.recoilV < base.recoilV) s.control = Math.min(100, Math.round(s.control * 1.3));
  if (w.hipSpread < base.hipSpread) s.accuracy = Math.min(100, Math.round(s.accuracy * 1.15));
  if (w.adsTime > base.adsTime) s.mobility = Math.round(s.mobility * 0.95);
  return s;
}

const key = (code: string) => (IS_TOUCH ? '' : ' · KEY ' + keyName(code));

export function ArmoryPage() {
  const [tab, setTab] = useState<'weapons' | 'career'>('weapons');
  return (
    <div className="armory">
      <div className="seg tabs">
        <button className={'seg-btn' + (tab === 'weapons' ? ' on' : '')} onClick={() => (audio.ui('click'), setTab('weapons'))}>
          WEAPONS
        </button>
        <button className={'seg-btn' + (tab === 'career' ? ' on' : '')} onClick={() => (audio.ui('click'), setTab('career'))}>
          CAREER & CHALLENGES
        </button>
      </div>
      {tab === 'weapons' ? <Weapons /> : <Career />}
    </div>
  );
}

function Weapons() {
  const s = useStore(settings);
  const p = useStore(profile);
  const { level } = levelInfo(p.xp);
  const [view, setView] = useState(s.primary);
  const [equip, setEquip] = useState<GrenadeKind | null>(null);
  const base = WEAPONS[view] ?? WEAPONS.ak;
  const w = customized(base.id);
  const look = lookFor(base.id);
  const stats = effectiveStats(base, w);
  const kills = p.weaponKills[base.id] ?? 0;
  const hs = p.weaponHeadshots[base.id] ?? 0;
  const locked = level < (WEAPON_LEVEL[base.id] ?? 1);
  const toggleAtt = (a: AttachmentId) => {
    if (!attachmentUnlocked(base.id, a)) return;
    audio.ui('click');
    const has = look.att.includes(a);
    if (!has && look.att.length >= MAX_ATTACHMENTS) return;
    setLook(base.id, { ...look, att: has ? look.att.filter((x) => x !== a) : [...look.att, a] });
  };
  const pickCamo = (c: CamoId) => {
    if (!camoUnlocked(base.id, c)) return;
    audio.ui('click');
    setLook(base.id, { ...look, camo: c });
  };
  const item = (id: string) => {
    const def = WEAPONS[id];
    const need = WEAPON_LEVEL[id] ?? 1;
    const lk = level < need;
    const equipped = id === s.primary || id === (WEAPONS[s.secondary] ? s.secondary : 'pistol');
    return (
      <button
        key={id}
        className={'card' + (id === view && !equip ? ' active' : '') + (lk ? ' locked' : '')}
        onMouseEnter={() => audio.ui('hover')}
        onClick={() => {
          audio.ui('click');
          setView(id);
          setEquip(null);
          if (!lk) settings.set(def.slot === 'secondary' ? { secondary: id } : { primary: id });
        }}
      >
        <span className="card-text">
          <span className="card-title">{def.name}</span>
          <span className="card-sub">{lk ? `UNLOCKS AT LEVEL ${need}` : `${catName(def)} · ${p.weaponKills[id] ?? 0} KILLS`}</span>
        </span>
        {lk ? <span className="lock">🔒</span> : equipped && <span className="equipped">EQUIPPED</span>}
      </button>
    );
  };
  return (
    <div className="split">
      <div className="list">
        <div className="list-head">PRIMARY</div>
        {PRIMARIES.map(item)}
        <div className="list-head">SECONDARY</div>
        {SECONDARIES.map(item)}
        <div className="list-head">LETHAL{key('KeyG')}</div>
        {(['frag', 'c4', 'claymore'] as const).map((k) => (
          <button key={k} className={'card' + (equip === k ? ' active' : '')} onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), setEquip(k), settings.set({ lethal: k }))}>
            <span className="card-text">
              <span className="card-title">{EQUIP[k][0]}</span>
              <span className="card-sub">{EQUIP[k][1]}</span>
            </span>
            {s.lethal === k && <span className="equipped">EQUIPPED</span>}
          </button>
        ))}
        <div className="list-head">TACTICAL{key('KeyH')}</div>
        {(['smoke', 'flash'] as const).map((k) => (
          <button key={k} className={'card' + (equip === k ? ' active' : '')} onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), setEquip(k), settings.set({ tactical: k }))}>
            <span className="card-text">
              <span className="card-title">{EQUIP[k][0]}</span>
              <span className="card-sub">{EQUIP[k][1]}</span>
            </span>
            {s.tactical === k && <span className="equipped">EQUIPPED</span>}
          </button>
        ))}
        <div className="card static">
          <span className="card-text">
            <span className="card-title">RECON DRONE{key('KeyX')}</span>
            <span className="card-sub">FLY AHEAD, MARK ENEMIES FOR THE TEAM · 22 S BATTERY</span>
          </span>
        </div>
      </div>
      <Stage show={equip ? { kind: 'equipment', id: equip } : { kind: 'weapon', id: base.id, look }} />
      {equip ? (
        <div className="detail">
          <div className="detail-kicker">{equip === 'smoke' || equip === 'flash' ? 'TACTICAL' + key('KeyH') : 'LETHAL' + key('KeyG')}</div>
          <h2>{EQUIP[equip][0]}</h2>
          <p>{EQUIP[equip][1]}</p>
        </div>
      ) : (
      <div className="detail">
        <div className="detail-kicker">
          {catName(base)} · {kills} KILLS · {hs} HEADSHOTS
        </div>
        <h2>
          {base.name}
          {look.camo !== 'none' && <span className="camo-tag"> · {CAMOS.find((c) => c.id === look.camo)?.name}</span>}
        </h2>
        <p>{locked ? `Reach level ${WEAPON_LEVEL[base.id]} to use this weapon.` : base.description}</p>
        <div className="stats">
          {STAT_LABELS.map(([k, label]) => (
            <div className="stat" key={k}>
              <span className="stat-label">{label}</span>
              <span className="stat-bar">
                <span className="stat-fill" style={{ width: `${stats[k]}%` }} />
                {stats[k] !== base.stats[k] && <span className={'stat-delta ' + (stats[k] > base.stats[k] ? 'up' : 'down')} style={{ left: `${Math.min(stats[k], base.stats[k])}%`, width: `${Math.abs(stats[k] - base.stats[k])}%` }} />}
              </span>
              <span className="stat-val">{stats[k]}</span>
            </div>
          ))}
        </div>
        <div className="detail-meta">
          <span>MAG · {w.magSize}</span>
          <span>RPM · {w.rpm}</span>
          <span>MODE · {w.auto ? 'AUTO' : w.cycle > 0 ? (w.category === 'SHOTGUN' ? 'PUMP' : 'BOLT') : 'SEMI'}</span>
          <span>RELOAD · {w.reloadType === 'shell' ? `${w.reloadTime.toFixed(2)}s / SHELL` : `${w.reloadTime.toFixed(1)}s`}</span>
        </div>
        {!base.rocket && (<>
        <div className="pp-section">
          ATTACHMENTS · {look.att.length}/{MAX_ATTACHMENTS}
        </div>
        <div className="att-grid">
          {ATTACHMENTS.map((a) => {
            const un = attachmentUnlocked(base.id, a.id);
            const on = look.att.includes(a.id);
            return (
              <button key={a.id} className={'att' + (on ? ' on' : '') + (un ? '' : ' locked')} onClick={() => toggleAtt(a.id)} onMouseEnter={() => audio.ui('hover')}>
                <span className="att-name">{a.name}</span>
                <span className="att-desc">{un ? a.desc : `${Math.min(kills, a.kills)} / ${a.kills} KILLS`}</span>
                {!un && <span className="att-bar" style={{ width: `${(Math.min(kills, a.kills) / a.kills) * 100}%` }} />}
              </button>
            );
          })}
        </div>
        <div className="pp-section">CAMO</div>
        <div className="camo-grid">
          {CAMOS.map((c) => {
            const un = camoUnlocked(base.id, c.id);
            return (
              <button key={c.id} className={'camo' + (look.camo === c.id ? ' on' : '') + (un ? '' : ' locked')} title={c.desc} onClick={() => pickCamo(c.id)} onMouseEnter={() => audio.ui('hover')}>
                <span className="camo-swatch" style={{ background: (CAMO_SWATCH[c.id] ??= `${camoSwatch(c.id)} 0 0 / 90px`) }} />
                <span className="camo-name">{c.name}</span>
                {!un && <span className="camo-req">{c.desc}</span>}
              </button>
            );
          })}
        </div>
        </>)}
      </div>
      )}
    </div>
  );
}

function Career() {
  const p = useStore(profile);
  const li = levelInfo(p.xp);
  const c = p.counters;
  return (
    <div className="career">
      <div className="career-head">
        <div className="rank-badge big">{li.level}</div>
        <div className="career-xp">
          <div className="career-title">LEVEL {li.level}</div>
          <div className="xp-bar">
            <span style={{ width: `${(li.into / li.need) * 100}%` }} />
          </div>
          <div className="career-sub">
            {li.into} / {li.need} XP · TOTAL {p.xp} XP
          </div>
        </div>
        <div className="career-stats">
          <span>MATCHES · {c.matches ?? 0}</span>
          <span>WINS · {c.wins ?? 0}</span>
          <span>KILLS · {c.kills ?? 0}</span>
          <span>HEADSHOTS · {c.headshots ?? 0}</span>
        </div>
      </div>
      <DailyPanel />
      <div className="pp-section">CHALLENGES</div>
      <div className="chal-grid">
        {CHALLENGES.map((ch) => {
          const done = p.done.includes(ch.id);
          const v = Math.min(ch.goal, c[ch.counter] ?? 0);
          return (
            <div key={ch.id} className={'chal' + (done ? ' done' : '')}>
              <div className="chal-top">
                <span className="chal-name">{ch.name}</span>
                <span className="chal-xp">{done ? '✓ COMPLETE' : `+${ch.xp} XP`}</span>
              </div>
              <div className="chal-desc">{ch.desc}</div>
              <div className="xp-bar small">
                <span style={{ width: `${(v / ch.goal) * 100}%` }} />
              </div>
              <div className="chal-prog">
                {v} / {ch.goal}
              </div>
            </div>
          );
        })}
      </div>
      <div className="pp-section">WEAPON UNLOCKS</div>
      <div className="unlock-row">
        {Object.entries(WEAPON_LEVEL).map(([id, lv]) => (
          <span key={id} className={'unlock' + (li.level >= lv ? ' got' : '')}>
            LV {lv} · {WEAPONS[id].name}
          </span>
        ))}
      </div>
    </div>
  );
}

function catName(w: WeaponDef) {
  return { AR: 'ASSAULT RIFLE', SMG: 'SUBMACHINE GUN', SNIPER: 'SNIPER RIFLE', SHOTGUN: 'SHOTGUN', PISTOL: 'PISTOL', LMG: 'LIGHT MACHINE GUN', DMR: 'MARKSMAN RIFLE', LAUNCHER: 'ROCKET LAUNCHER' }[w.category];
}
