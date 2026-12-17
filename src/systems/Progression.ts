import { Store } from '../core/Store';
import { WEAPONS, type WeaponDef } from '../weapons/WeaponData';

/**
 * Persistent player profile: XP and levels, per-weapon kill counts that unlock attachments and
 * camos, global challenges, and the chosen customisation for every weapon.
 */

export type AttachmentId = 'suppressor' | 'extmag' | 'grip' | 'laser';
export type CamoId = 'none' | 'woodland' | 'digital' | 'urban' | 'tiger' | 'gold';

export interface WeaponLook {
  att: AttachmentId[];
  camo: CamoId;
}

export const ATTACHMENTS: { id: AttachmentId; name: string; desc: string; kills: number }[] = [
  { id: 'extmag', name: 'EXTENDED MAG', desc: '+50% magazine, slightly slower reload.', kills: 5 },
  { id: 'suppressor', name: 'SUPPRESSOR', desc: 'Quiet shots that the enemy hears only up close. −8% damage, −10% range.', kills: 15 },
  { id: 'grip', name: 'VERTICAL GRIP', desc: '−25% recoil, slightly slower aiming.', kills: 30 },
  { id: 'laser', name: 'TACTICAL LASER', desc: '−35% hip-fire spread.', kills: 50 },
];

export const CAMOS: { id: CamoId; name: string; desc: string; kills: number; headshots: number }[] = [
  { id: 'none', name: 'FACTORY', desc: 'Standard finish.', kills: 0, headshots: 0 },
  { id: 'woodland', name: 'WOODLAND', desc: '25 kills with this weapon.', kills: 25, headshots: 0 },
  { id: 'urban', name: 'URBAN', desc: '15 headshots with this weapon.', kills: 0, headshots: 15 },
  { id: 'digital', name: 'DIGITAL', desc: '75 kills with this weapon.', kills: 75, headshots: 0 },
  { id: 'tiger', name: 'TIGER', desc: '40 headshots with this weapon.', kills: 0, headshots: 40 },
  { id: 'gold', name: 'GOLD', desc: '150 kills and 60 headshots with this weapon.', kills: 150, headshots: 60 },
];

/** Player level needed to use each weapon. */
export const WEAPON_LEVEL: Record<string, number> = { ak: 1, pistol: 1, smg: 2, dmr: 3, shotgun: 4, lmg: 5, sniper: 6, launcher: 7 };

export interface Challenge {
  id: string;
  name: string;
  desc: string;
  counter: string;
  goal: number;
  xp: number;
}

export const CHALLENGES: Challenge[] = [
  { id: 'win1', name: 'FIRST VICTORY', desc: 'Win a match.', counter: 'wins', goal: 1, xp: 500 },
  { id: 'kills50', name: 'OPERATOR', desc: 'Get 50 eliminations.', counter: 'kills', goal: 50, xp: 750 },
  { id: 'hs25', name: 'MARKSMAN', desc: 'Land 25 headshot kills.', counter: 'headshots', goal: 25, xp: 750 },
  { id: 'knife10', name: 'CLOSE QUARTERS', desc: 'Get 10 knife kills.', counter: 'knife', goal: 10, xp: 1000 },
  { id: 'boom15', name: 'DEMOLITION EXPERT', desc: 'Get 15 explosive kills.', counter: 'explosive', goal: 15, xp: 1000 },
  { id: 'streak10', name: 'AIR SUPPORT', desc: 'Call in 10 killstreaks.', counter: 'streaks', goal: 10, xp: 1000 },
  { id: 'long20', name: 'LONG RANGE', desc: 'Get 20 kills from over 45 m.', counter: 'longshots', goal: 20, xp: 1000 },
  { id: 'wins10', name: 'VETERAN', desc: 'Win 10 matches.', counter: 'wins', goal: 10, xp: 2500 },
  { id: 'modes', name: 'ALL-ROUNDER', desc: 'Finish a match in every game mode.', counter: 'modesPlayed', goal: 5, xp: 1500 },
  { id: 'kills500', name: 'LEGEND', desc: 'Get 500 eliminations.', counter: 'kills', goal: 500, xp: 5000 },
];

export interface Profile {
  xp: number;
  counters: Record<string, number>;
  weaponKills: Record<string, number>;
  weaponHeadshots: Record<string, number>;
  looks: Record<string, WeaponLook>;
  done: string[];
  modes: string[];
}

const KEY = 'blackout.profile.v1';
const blank = (): Profile => ({ xp: 0, counters: {}, weaponKills: {}, weaponHeadshots: {}, looks: {}, done: [], modes: [] });

function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return blank();
}

export const profile = new Store<Profile>(load());
profile.subscribe(() => {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile.get()));
  } catch {
    /* storage full / blocked */
  }
});

export const MAX_LEVEL = 40;
const need = (lvl: number) => 1000 + (lvl - 1) * 300;

/** Level from total XP, with progress inside the level. */
export function levelInfo(xp: number) {
  let level = 1;
  let rest = xp;
  while (level < MAX_LEVEL && rest >= need(level)) {
    rest -= need(level);
    level++;
  }
  return { level, into: rest, need: level >= MAX_LEVEL ? 1 : need(level) };
}

export const weaponUnlocked = (id: string, level = levelInfo(profile.get().xp).level) => level >= (WEAPON_LEVEL[id] ?? 1);
export const attachmentUnlocked = (wid: string, a: AttachmentId) => (profile.get().weaponKills[wid] ?? 0) >= (ATTACHMENTS.find((x) => x.id === a)?.kills ?? 0);
export function camoUnlocked(wid: string, c: CamoId) {
  const def = CAMOS.find((x) => x.id === c);
  if (!def) return false;
  const p = profile.get();
  return (p.weaponKills[wid] ?? 0) >= def.kills && (p.weaponHeadshots[wid] ?? 0) >= def.headshots;
}

export function lookFor(wid: string): WeaponLook {
  const l = profile.get().looks[wid];
  if (!l) return { att: [], camo: 'none' };
  // drop anything that is no longer unlocked (e.g. after a profile reset)
  return { att: l.att.filter((a) => attachmentUnlocked(wid, a)), camo: camoUnlocked(wid, l.camo) ? l.camo : 'none' };
}

export function setLook(wid: string, look: WeaponLook) {
  const p = profile.get();
  profile.set({ looks: { ...p.looks, [wid]: look } });
}

export const suppressedSound = (s: WeaponDef['sound']): WeaponDef['sound'] => ({ ...s, thump: s.thump * 0.75, crack: s.crack * 0.45, decay: s.decay * 0.6, tail: s.tail * 0.3, gain: s.gain * 0.38 });

/** A weapon definition with the player's attachments applied. */
export function customized(id: string): WeaponDef {
  const base = WEAPONS[id] ?? WEAPONS.ak;
  const look = lookFor(base.id);
  if (!look.att.length && look.camo === 'none') return base;
  const w: WeaponDef = { ...base, look };
  for (const a of look.att) {
    if (a === 'extmag') {
      w.magSize = Math.round(base.magSize * 1.5);
      w.reserve = Math.round(base.reserve * 1.5);
      w.reloadTime *= 1.12;
      w.reloadEmpty *= 1.12;
    } else if (a === 'suppressor') {
      w.suppressed = true;
      w.damage *= 0.92;
      w.range = [base.range[0] * 0.9, base.range[1] * 0.9, base.range[2]];
      w.sound = suppressedSound(base.sound);
    } else if (a === 'grip') {
      w.recoilV *= 0.75;
      w.recoilH *= 0.75;
      w.adsTime *= 1.08;
    } else if (a === 'laser') {
      w.hipSpread *= 0.65;
      w.moveSpread *= 0.8;
    }
  }
  return w;
}

// ------------------------------------------------------------------ recording
const bump = (c: Record<string, number>, k: string, n = 1) => ({ ...c, [k]: (c[k] ?? 0) + n });

export function recordKill(weaponId: string | null, o: { headshot: boolean; knife: boolean; explosive: boolean; distance: number }) {
  const p = profile.get();
  let counters = bump(p.counters, 'kills');
  if (o.headshot) counters = bump(counters, 'headshots');
  if (o.knife) counters = bump(counters, 'knife');
  if (o.explosive) counters = bump(counters, 'explosive');
  if (o.distance > 45) counters = bump(counters, 'longshots');
  const patch: Partial<Profile> = { counters };
  if (weaponId && WEAPONS[weaponId] && !o.knife && !o.explosive) {
    patch.weaponKills = bump(p.weaponKills, weaponId);
    if (o.headshot) patch.weaponHeadshots = bump(p.weaponHeadshots, weaponId);
  }
  profile.set(patch);
}

export function recordStreak() {
  profile.set({ counters: bump(profile.get().counters, 'streaks') });
}

export interface MatchAward {
  xpBefore: number;
  xpAfter: number;
  levelBefore: number;
  levelAfter: number;
  challenges: Challenge[];
  unlocks: string[];
}

/** End of match: bank XP, update counters, complete challenges, report unlocks. */
export function finishMatch(matchXp: number, won: boolean, modeId: string): MatchAward {
  const p = profile.get();
  const before = levelInfo(p.xp).level;
  const weaponsBefore = Object.keys(WEAPON_LEVEL).filter((w) => weaponUnlocked(w, before));
  let counters = bump(p.counters, 'matches');
  if (won) counters = bump(counters, 'wins');
  const modes = p.modes.includes(modeId) ? p.modes : [...p.modes, modeId];
  counters = { ...counters, modesPlayed: modes.length };
  let xp = p.xp + matchXp;
  const done = [...p.done];
  const completed: Challenge[] = [];
  for (const c of CHALLENGES) {
    if (done.includes(c.id) || (counters[c.counter] ?? 0) < c.goal) continue;
    done.push(c.id);
    completed.push(c);
    xp += c.xp;
  }
  profile.set({ xp, counters, done, modes });
  const after = levelInfo(xp).level;
  const unlocks = Object.keys(WEAPON_LEVEL)
    .filter((w) => weaponUnlocked(w, after) && !weaponsBefore.includes(w))
    .map((w) => WEAPONS[w].name);
  return { xpBefore: p.xp, xpAfter: xp, levelBefore: before, levelAfter: after, challenges: completed, unlocks };
}

/** Weapon-specific unlock that the last kill just earned (attachment or camo), for a HUD toast. */
export function newUnlockFor(weaponId: string, headshot: boolean): string | null {
  const p = profile.get();
  const k = p.weaponKills[weaponId] ?? 0;
  const hs = p.weaponHeadshots[weaponId] ?? 0;
  const a = ATTACHMENTS.find((x) => x.kills === k);
  if (a) return `${a.name} UNLOCKED`;
  const c = CAMOS.find((x) => x.id !== 'none' && ((x.kills === k && hs >= x.headshots) || (headshot && x.headshots === hs && x.headshots > 0 && k >= x.kills)));
  return c ? `${c.name} CAMO UNLOCKED` : null;
}
