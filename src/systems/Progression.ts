import { Store } from '../core/Store';
import { account } from '../net/Account';
import { WEAPONS, type WeaponDef } from '../weapons/WeaponData';

/**
 * Persistent player profile: XP and levels, per-weapon kill counts that unlock attachments and
 * camos, global challenges, and the chosen customisation for every weapon.
 */

export type AttachmentId = 'suppressor' | 'extmag' | 'grip' | 'laser';
export type CamoId = 'none' | 'woodland' | 'digital' | 'urban' | 'tiger' | 'gold' | 'arctic' | 'crimson' | 'champion' | 'sand' | 'hex' | 'topo' | 'carbon' | 'lava' | 'damascus' | 'ghost';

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

export const CAMOS: { id: CamoId; name: string; desc: string; kills: number; headshots: number; dailies?: number; season?: boolean; missions?: number }[] = [
  { id: 'none', name: 'FACTORY', desc: 'Standard finish.', kills: 0, headshots: 0 },
  { id: 'woodland', name: 'WOODLAND', desc: '25 kills with this weapon.', kills: 25, headshots: 0 },
  { id: 'urban', name: 'URBAN', desc: '15 headshots with this weapon.', kills: 0, headshots: 15 },
  { id: 'digital', name: 'DIGITAL', desc: '75 kills with this weapon.', kills: 75, headshots: 0 },
  { id: 'tiger', name: 'TIGER', desc: '40 headshots with this weapon.', kills: 0, headshots: 40 },
  { id: 'gold', name: 'GOLD', desc: '150 kills and 60 headshots with this weapon.', kills: 150, headshots: 60 },
  { id: 'sand', name: 'DUNE', desc: '10 kills with this weapon.', kills: 10, headshots: 0 },
  { id: 'hex', name: 'HEXAGON', desc: '50 kills with this weapon.', kills: 50, headshots: 0 },
  { id: 'carbon', name: 'CARBON', desc: '100 kills with this weapon.', kills: 100, headshots: 0 },
  { id: 'lava', name: 'MAGMA', desc: '25 headshots with this weapon.', kills: 0, headshots: 25 },
  { id: 'damascus', name: 'DAMASCUS', desc: '200 kills with this weapon.', kills: 200, headshots: 0 },
  { id: 'topo', name: 'CONTOUR', desc: 'Finish 3 campaign missions (all weapons).', kills: 0, headshots: 0, missions: 3 },
  { id: 'ghost', name: 'GHOST', desc: 'Finish 5 campaign missions (all weapons).', kills: 0, headshots: 0, missions: 5 },
  { id: 'arctic', name: 'ARCTIC', desc: 'Complete 5 daily challenges (all weapons).', kills: 0, headshots: 0, dailies: 5 },
  { id: 'crimson', name: 'CRIMSON', desc: 'Complete 15 daily challenges (all weapons).', kills: 0, headshots: 0, dailies: 15 },
  { id: 'champion', name: 'CHAMPION', desc: 'Finish a season in the top 10 of the leaderboard (all weapons).', kills: 0, headshots: 0, season: true },
];

/** Player level needed to use each weapon. */
export const WEAPON_LEVEL: Record<string, number> = { ak: 1, pistol: 1, carbine: 1, smg: 2, mpistol: 2, dmr: 3, pdw: 3, shotgun: 4, magnum: 4, lmg: 5, bullpup: 5, sniper: 6, autoshot: 6, launcher: 7 };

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
  daily: DailyState;
  /** Campaign missions finished. */
  missions: string[];
}

const KEY = 'blackout.profile.v1';
export const blankProfile = (): Profile => ({ xp: 0, counters: {}, weaponKills: {}, weaponHeadshots: {}, looks: {}, done: [], modes: [], daily: { day: '', progress: {}, claimed: [], sweep: false }, missions: [] });

function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blankProfile(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return blankProfile();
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
  if (def.season) return account.get().awards.length > 0;
  const p = profile.get();
  if (def.missions) return (p.missions ?? []).length >= def.missions;
  if (def.dailies) return (p.counters.dailies ?? 0) >= def.dailies;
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

/** Record a kill. Returns the daily challenges it just completed. */
export function recordKill(weaponId: string | null, o: { headshot: boolean; knife: boolean; explosive: boolean; distance: number }): DailyDef[] {
  const p = profile.get();
  const dc = ['kills'];
  if (o.headshot) dc.push('headshots');
  if (o.knife) dc.push('knife');
  if (o.explosive) dc.push('explosive');
  if (o.distance > 45) dc.push('longshots');
  if (weaponId && WEAPONS[weaponId]) dc.push('w:' + WEAPONS[weaponId].category);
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
  return dailyBump(dc);
}

export function recordStreak(): DailyDef[] {
  profile.set({ counters: bump(profile.get().counters, 'streaks') });
  return dailyBump(['streaks']);
}

export interface MatchAward {
  xpBefore: number;
  xpAfter: number;
  levelBefore: number;
  levelAfter: number;
  challenges: Challenge[];
  unlocks: string[];
  dailies: DailyDef[];
  /** All three dailies done today: bonus XP. */
  sweep: boolean;
}

/** End of match: bank XP, update counters, complete challenges, report unlocks. */
export function finishMatch(matchXp: number, won: boolean, modeId: string): MatchAward {
  dailyBump(['matches', ...(won ? ['wins'] : []), 'mode:' + modeId]);
  const claim = claimDailies();
  const p0 = profile.get();
  const p = { ...p0, xp: p0.xp - claim.xp };
  const before = levelInfo(p.xp).level;
  const weaponsBefore = Object.keys(WEAPON_LEVEL).filter((w) => weaponUnlocked(w, before));
  let counters = bump(p.counters, 'matches');
  if (won) counters = bump(counters, 'wins');
  const modes = p.modes.includes(modeId) ? p.modes : [...p.modes, modeId];
  counters = { ...counters, modesPlayed: modes.length };
  counters = { ...counters, dailies: p0.counters.dailies ?? 0 };
  let xp = p0.xp + matchXp;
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
  return { xpBefore: p.xp, xpAfter: xp, levelBefore: before, levelAfter: after, challenges: completed, unlocks, dailies: claim.dailies, sweep: claim.sweep };
}

/** Weapon-specific unlock that the last kill just earned (attachment or camo), for a HUD toast. */
export function newUnlockFor(weaponId: string, headshot: boolean): string | null {
  const p = profile.get();
  const k = p.weaponKills[weaponId] ?? 0;
  const hs = p.weaponHeadshots[weaponId] ?? 0;
  const a = ATTACHMENTS.find((x) => x.kills === k);
  if (a) return `${a.name} UNLOCKED`;
  const c = CAMOS.find((x) => x.id !== 'none' && !x.dailies && !x.season && !x.missions && ((x.kills === k && hs >= x.headshots) || (headshot && x.headshots === hs && x.headshots > 0 && k >= x.kills)));
  return c ? `${c.name} CAMO UNLOCKED` : null;
}

// ------------------------------------------------------------------ daily challenges
export interface DailyDef {
  id: string;
  name: string;
  desc: string;
  counter: string;
  goal: number;
  xp: number;
}

export interface DailyState {
  /** Local date (YYYY-MM-DD) these dailies belong to. */
  day: string;
  progress: Record<string, number>;
  claimed: string[];
  sweep: boolean;
}

/** Bonus XP for finishing all three dailies in one day. */
export const DAILY_SWEEP_XP = 1500;

/** Pool the day's three challenges are drawn from (never two on the same counter). */
const DAILY_POOL: DailyDef[] = [
  { id: 'd-kills20', name: 'BODY COUNT', desc: 'Get 20 eliminations.', counter: 'kills', goal: 20, xp: 800 },
  { id: 'd-kills40', name: 'WAR MACHINE', desc: 'Get 40 eliminations.', counter: 'kills', goal: 40, xp: 1400 },
  { id: 'd-hs6', name: 'HEAD HUNTER', desc: 'Land 6 headshot kills.', counter: 'headshots', goal: 6, xp: 900 },
  { id: 'd-hs12', name: 'PRECISION', desc: 'Land 12 headshot kills.', counter: 'headshots', goal: 12, xp: 1400 },
  { id: 'd-knife3', name: 'SILENT BLADE', desc: 'Get 3 knife kills.', counter: 'knife', goal: 3, xp: 1100 },
  { id: 'd-boom4', name: 'FIRE IN THE HOLE', desc: 'Get 4 explosive kills (grenade, C4, mine, rocket, barrel).', counter: 'explosive', goal: 4, xp: 1000 },
  { id: 'd-long4', name: 'FAR SIGHT', desc: 'Get 4 kills from over 45 m.', counter: 'longshots', goal: 4, xp: 1000 },
  { id: 'd-streak2', name: 'CALL IT IN', desc: 'Call in 2 killstreaks.', counter: 'streaks', goal: 2, xp: 1000 },
  { id: 'd-win1', name: 'TAKE THE WIN', desc: 'Win a match.', counter: 'wins', goal: 1, xp: 900 },
  { id: 'd-win2', name: 'DOUBLE VICTORY', desc: 'Win 2 matches.', counter: 'wins', goal: 2, xp: 1500 },
  { id: 'd-play3', name: 'ON DUTY', desc: 'Finish 3 matches.', counter: 'matches', goal: 3, xp: 900 },
  { id: 'd-ar', name: 'RIFLEMAN', desc: 'Get 15 kills with an assault rifle.', counter: 'w:AR', goal: 15, xp: 900 },
  { id: 'd-smg', name: 'RUN AND GUN', desc: 'Get 12 kills with an SMG.', counter: 'w:SMG', goal: 12, xp: 900 },
  { id: 'd-lmg', name: 'SUPPRESSIVE FIRE', desc: 'Get 12 kills with an LMG.', counter: 'w:LMG', goal: 12, xp: 1000 },
  { id: 'd-shotgun', name: 'DOOR KICKER', desc: 'Get 8 kills with a shotgun.', counter: 'w:SHOTGUN', goal: 8, xp: 1000 },
  { id: 'd-sniper', name: 'OVERWATCH', desc: 'Get 6 kills with a sniper rifle.', counter: 'w:SNIPER', goal: 6, xp: 1100 },
  { id: 'd-dmr', name: 'DESIGNATED', desc: 'Get 8 kills with a marksman rifle.', counter: 'w:DMR', goal: 8, xp: 1000 },
  { id: 'd-pistol', name: 'SIDEARM', desc: 'Get 5 kills with a pistol.', counter: 'w:PISTOL', goal: 5, xp: 1000 },
  { id: 'd-dom', name: 'ZONE CONTROL', desc: 'Finish a Domination match.', counter: 'mode:dom', goal: 1, xp: 800 },
  { id: 'd-snd', name: 'BOMB SQUAD', desc: 'Finish a Search & Destroy match.', counter: 'mode:snd', goal: 1, xp: 800 },
  { id: 'd-surv', name: 'HOLD THE LINE', desc: 'Finish a Survival match.', counter: 'mode:survival', goal: 1, xp: 800 },
  { id: 'd-gun', name: 'LADDER CLIMB', desc: 'Finish a Gun Game match.', counter: 'mode:gungame', goal: 1, xp: 800 },
];

/** Today's date in local time, YYYY-MM-DD. */
export function today(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The three challenges for a day: same for every player on that date. */
export function dailiesFor(day: string): DailyDef[] {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)), ((h >>>= 0) % 100000) / 100000);
  const picks: DailyDef[] = [];
  const pool = DAILY_POOL.slice();
  while (picks.length < 3 && pool.length) {
    const d = pool.splice(Math.floor(r() * pool.length), 1)[0];
    if (picks.some((p) => p.counter === d.counter)) continue;
    picks.push(d);
  }
  return picks;
}

/** Milliseconds until the next local midnight (when dailies change). */
export function dailyResetIn() {
  const n = new Date();
  const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  return m.getTime() - n.getTime();
}

/** Make sure the stored dailies are today's. Completed but unclaimed ones from an earlier day are paid out first. */
export function rollDaily() {
  const d = profile.get().daily ?? blankProfile().daily;
  const t = today();
  if (d.day === t) return;
  if (d.day) claimDailies(d);
  profile.set({ daily: { day: t, progress: {}, claimed: [], sweep: false } });
}

/** Today's dailies with progress. */
export function dailyStatus() {
  rollDaily();
  const d = profile.get().daily;
  return {
    sweep: d.sweep,
    list: dailiesFor(d.day).map((c) => ({ ...c, value: Math.min(c.goal, d.progress[c.counter] ?? 0), done: (d.progress[c.counter] ?? 0) >= c.goal, claimed: d.claimed.includes(c.id) })),
  };
}

/** Advance daily counters. Returns the challenges this just completed. */
function dailyBump(counters: string[]): DailyDef[] {
  rollDaily();
  const d = profile.get().daily;
  const defs = dailiesFor(d.day);
  const progress = { ...d.progress };
  const reached: DailyDef[] = [];
  for (const c of counters) {
    const def = defs.find((x) => x.counter === c);
    if (!def) continue;
    const before = progress[c] ?? 0;
    progress[c] = before + 1;
    if (before < def.goal && before + 1 >= def.goal) reached.push(def);
  }
  if (Object.keys(progress).length !== Object.keys(d.progress).length || counters.some((c) => progress[c] !== d.progress[c])) profile.set({ daily: { ...d, progress } });
  return reached;
}

/** Pay out XP for completed dailies (and the sweep bonus). */
function claimDailies(d = profile.get().daily) {
  const defs = dailiesFor(d.day);
  const fresh = defs.filter((c) => !d.claimed.includes(c.id) && (d.progress[c.counter] ?? 0) >= c.goal);
  const claimed = [...d.claimed, ...fresh.map((c) => c.id)];
  const sweep = !d.sweep && defs.every((c) => claimed.includes(c.id));
  const xp = fresh.reduce((a, c) => a + c.xp, 0) + (sweep ? DAILY_SWEEP_XP : 0);
  if (fresh.length) {
    const p = profile.get();
    profile.set({ xp: p.xp + xp, counters: bump(p.counters, 'dailies', fresh.length), daily: { ...d, claimed, sweep: d.sweep || sweep } });
  }
  return { dailies: fresh, sweep, xp };
}
