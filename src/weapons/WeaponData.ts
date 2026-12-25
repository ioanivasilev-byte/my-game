import type { GunSound } from '../audio/AudioEngine';

export type WeaponCategory = 'AR' | 'SMG' | 'SNIPER' | 'SHOTGUN' | 'PISTOL' | 'LMG' | 'DMR' | 'LAUNCHER';
export type ReloadType = 'mag' | 'shell';

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;
  slot: 'primary' | 'secondary';
  description: string;
  damage: number;
  pellets: number;
  rpm: number;
  auto: boolean;
  magSize: number;
  reserve: number;
  reloadType: ReloadType;
  reloadTime: number;
  reloadEmpty: number;
  /** Bolt / pump cycle time after each shot (0 = none). */
  cycle: number;
  hipSpread: number; // degrees
  adsSpread: number;
  moveSpread: number;
  bloom: number; // degrees added per shot
  recoilV: number; // degrees per shot
  recoilH: number;
  adsTime: number;
  /** Camera zoom factor when aiming (1 = none). */
  adsZoom: number;
  scope: boolean;
  moveSpeed: number; // multiplier
  range: [number, number, number]; // falloff start, end, min multiplier
  headMult: number;
  sound: GunSound;
  /** Viewmodel kick strength. */
  kick: number;
  /** Player customisation (attachments / camo). */
  look?: { att: string[]; camo: string };
  /** Fitted with a suppressor. */
  suppressed?: boolean;
  /** Fires a slow explosive rocket instead of a bullet. */
  rocket?: { speed: number; radius: number; damage: number };
  /** Bot usage: preferred engagement distance. */
  botRange: number;
  stats: { damage: number; fireRate: number; accuracy: number; range: number; mobility: number; control: number };
}

export const WEAPONS: Record<string, WeaponDef> = {
  ak: {
    id: 'ak', name: 'KV-12', category: 'AR', slot: 'primary',
    description: '7.62mm assault rifle. Hard-hitting and reliable, with a punchy recoil that rewards burst control.',
    damage: 31, pellets: 1, rpm: 640, auto: true, magSize: 30, reserve: 150, reloadType: 'mag', reloadTime: 2.3, reloadEmpty: 2.75, cycle: 0,
    hipSpread: 2.4, adsSpread: 0.12, moveSpread: 2.6, bloom: 0.32, recoilV: 0.62, recoilH: 0.3, adsTime: 0.24, adsZoom: 1.3, scope: false,
    moveSpeed: 0.93, range: [28, 75, 0.7], headMult: 2.6,
    sound: { thump: 85, crack: 1300, decay: 0.1, tail: 1.1, gain: 0.9 }, kick: 1, botRange: 35,
    stats: { damage: 76, fireRate: 64, accuracy: 62, range: 72, mobility: 55, control: 48 },
  },
  smg: {
    id: 'smg', name: 'VX-9', category: 'SMG', slot: 'primary',
    description: '9mm submachine gun. Blistering fire rate and agile handling for close-quarters breaching.',
    damage: 21, pellets: 1, rpm: 900, auto: true, magSize: 32, reserve: 192, reloadType: 'mag', reloadTime: 1.9, reloadEmpty: 2.3, cycle: 0,
    hipSpread: 2.0, adsSpread: 0.35, moveSpread: 1.4, bloom: 0.2, recoilV: 0.34, recoilH: 0.26, adsTime: 0.17, adsZoom: 1.2, scope: false,
    moveSpeed: 1.04, range: [14, 40, 0.55], headMult: 2.0,
    sound: { thump: 120, crack: 2100, decay: 0.07, tail: 0.7, gain: 0.7 }, kick: 0.6, botRange: 18,
    stats: { damage: 52, fireRate: 90, accuracy: 58, range: 40, mobility: 88, control: 74 },
  },
  sniper: {
    id: 'sniper', name: 'RS-338', category: 'SNIPER', slot: 'primary',
    description: '.338 bolt-action precision rifle with variable optic. One shot to the head or chest is lethal.',
    damage: 105, pellets: 1, rpm: 48, auto: false, magSize: 5, reserve: 30, reloadType: 'mag', reloadTime: 2.9, reloadEmpty: 3.3, cycle: 1.0,
    hipSpread: 7, adsSpread: 0.0, moveSpread: 5, bloom: 2, recoilV: 3.4, recoilH: 0.8, adsTime: 0.36, adsZoom: 5.5, scope: true,
    moveSpeed: 0.86, range: [80, 160, 0.85], headMult: 2.5,
    sound: { thump: 60, crack: 900, decay: 0.16, tail: 2.2, gain: 1.25, mech: 0 }, kick: 3, botRange: 60,
    stats: { damage: 98, fireRate: 12, accuracy: 96, range: 98, mobility: 34, control: 30 },
  },
  shotgun: {
    id: 'shotgun', name: 'M-12 BREACHER', category: 'SHOTGUN', slot: 'primary',
    description: '12 gauge pump-action. Devastating up close, every room becomes yours.',
    damage: 17, pellets: 10, rpm: 72, auto: false, magSize: 7, reserve: 42, reloadType: 'shell', reloadTime: 0.52, reloadEmpty: 0.52, cycle: 0.62,
    hipSpread: 4.6, adsSpread: 3.4, moveSpread: 1, bloom: 0, recoilV: 3.0, recoilH: 1.1, adsTime: 0.22, adsZoom: 1.15, scope: false,
    moveSpeed: 0.96, range: [8, 26, 0.25], headMult: 1.6,
    sound: { thump: 70, crack: 700, decay: 0.18, tail: 1.6, gain: 1.15 }, kick: 2.4, botRange: 9,
    stats: { damage: 95, fireRate: 22, accuracy: 30, range: 22, mobility: 70, control: 40 },
  },
  pistol: {
    id: 'pistol', name: 'P-17', category: 'PISTOL', slot: 'secondary',
    description: '9mm service pistol. Fast to draw, accurate in short bursts of semi-automatic fire.',
    damage: 27, pellets: 1, rpm: 420, auto: false, magSize: 15, reserve: 60, reloadType: 'mag', reloadTime: 1.5, reloadEmpty: 1.8, cycle: 0,
    hipSpread: 1.6, adsSpread: 0.3, moveSpread: 1.0, bloom: 0.5, recoilV: 1.0, recoilH: 0.35, adsTime: 0.14, adsZoom: 1.15, scope: false,
    moveSpeed: 1.06, range: [12, 35, 0.6], headMult: 2.2,
    sound: { thump: 140, crack: 2400, decay: 0.06, tail: 0.6, gain: 0.65 }, kick: 1.1, botRange: 14,
    stats: { damage: 45, fireRate: 50, accuracy: 70, range: 35, mobility: 95, control: 70 },
  },
  lmg: {
    id: 'lmg', name: 'HX-100', category: 'LMG', slot: 'primary',
    description: 'Belt-fed 7.62mm light machine gun. A 100-round box keeps a whole street pinned down, but it is heavy and slow to reload.',
    damage: 29, pellets: 1, rpm: 720, auto: true, magSize: 100, reserve: 200, reloadType: 'mag', reloadTime: 4.6, reloadEmpty: 5.2, cycle: 0,
    hipSpread: 3.2, adsSpread: 0.22, moveSpread: 3.4, bloom: 0.26, recoilV: 0.5, recoilH: 0.38, adsTime: 0.34, adsZoom: 1.3, scope: false,
    moveSpeed: 0.84, range: [32, 85, 0.7], headMult: 2.2,
    sound: { thump: 70, crack: 1100, decay: 0.12, tail: 1.3, gain: 1.0 }, kick: 1.1, botRange: 38,
    stats: { damage: 72, fireRate: 72, accuracy: 50, range: 78, mobility: 28, control: 52 },
  },
  dmr: {
    id: 'dmr', name: 'SVR-7', category: 'DMR', slot: 'primary',
    description: 'Semi-automatic 7.62mm marksman rifle with a 2.5x prism sight. Two body shots or one to the head at any range.',
    damage: 58, pellets: 1, rpm: 320, auto: false, magSize: 10, reserve: 60, reloadType: 'mag', reloadTime: 2.4, reloadEmpty: 2.9, cycle: 0,
    hipSpread: 4, adsSpread: 0.04, moveSpread: 3, bloom: 0.9, recoilV: 1.5, recoilH: 0.45, adsTime: 0.28, adsZoom: 2.4, scope: false,
    moveSpeed: 0.9, range: [60, 140, 0.85], headMult: 2.3,
    sound: { thump: 65, crack: 1000, decay: 0.13, tail: 1.8, gain: 1.1 }, kick: 1.8, botRange: 50,
    stats: { damage: 86, fireRate: 32, accuracy: 88, range: 90, mobility: 48, control: 45 },
  },
  launcher: {
    id: 'launcher', name: 'RG-7', category: 'LAUNCHER', slot: 'secondary',
    description: 'Shoulder-fired rocket launcher. Blows up cars, barricades and weak brick walls; one rocket clears a room. Carry 3 spare rockets.',
    damage: 0, pellets: 1, rpm: 30, auto: false, magSize: 1, reserve: 3, reloadType: 'mag', reloadTime: 3.0, reloadEmpty: 3.0, cycle: 0,
    hipSpread: 2.5, adsSpread: 0.2, moveSpread: 2, bloom: 0, recoilV: 4, recoilH: 1, adsTime: 0.4, adsZoom: 1.5, scope: false,
    moveSpeed: 0.9, range: [100, 200, 1], headMult: 1,
    sound: { thump: 45, crack: 380, decay: 0.3, tail: 2.6, gain: 1.3 }, kick: 4, botRange: 30,
    rocket: { speed: 55, radius: 7, damage: 210 },
    stats: { damage: 100, fireRate: 5, accuracy: 60, range: 70, mobility: 50, control: 20 },
  },
  carbine: {
    id: 'carbine', name: 'CR-556', category: 'AR', slot: 'primary',
    description: '5.56mm carbine with a slotted rail and collapsing stock. Fast to aim and easy to control, at a little less damage per hit.',
    damage: 26, pellets: 1, rpm: 780, auto: true, magSize: 30, reserve: 180, reloadType: 'mag', reloadTime: 2.0, reloadEmpty: 2.5, cycle: 0,
    hipSpread: 2.2, adsSpread: 0.1, moveSpread: 2.1, bloom: 0.24, recoilV: 0.46, recoilH: 0.22, adsTime: 0.21, adsZoom: 1.3, scope: false,
    moveSpeed: 0.96, range: [26, 70, 0.68], headMult: 2.5,
    sound: { thump: 105, crack: 1750, decay: 0.085, tail: 1.0, gain: 0.85 }, kick: 0.8, botRange: 34,
    stats: { damage: 64, fireRate: 78, accuracy: 72, range: 68, mobility: 66, control: 66 },
  },
  bullpup: {
    id: 'bullpup', name: 'BX-95', category: 'AR', slot: 'primary',
    description: 'Bullpup rifle: the magazine sits behind the grip, so a long, accurate barrel fits into a short gun. Slower to reload.',
    damage: 29, pellets: 1, rpm: 700, auto: true, magSize: 30, reserve: 150, reloadType: 'mag', reloadTime: 2.6, reloadEmpty: 3.1, cycle: 0,
    hipSpread: 2.0, adsSpread: 0.07, moveSpread: 2.0, bloom: 0.26, recoilV: 0.52, recoilH: 0.2, adsTime: 0.22, adsZoom: 1.4, scope: false,
    moveSpeed: 0.97, range: [34, 90, 0.74], headMult: 2.5,
    sound: { thump: 95, crack: 1550, decay: 0.09, tail: 1.15, gain: 0.88 }, kick: 0.85, botRange: 38,
    stats: { damage: 70, fireRate: 70, accuracy: 80, range: 80, mobility: 70, control: 60 },
  },
  pdw: {
    id: 'pdw', name: 'PD-46', category: 'SMG', slot: 'primary',
    description: 'Tiny 4.6mm defence weapon with forty rounds in the grip. Hardly any recoil, ideal on stairs and in corridors.',
    damage: 19, pellets: 1, rpm: 950, auto: true, magSize: 40, reserve: 200, reloadType: 'mag', reloadTime: 1.8, reloadEmpty: 2.2, cycle: 0,
    hipSpread: 1.8, adsSpread: 0.28, moveSpread: 1.2, bloom: 0.17, recoilV: 0.28, recoilH: 0.2, adsTime: 0.15, adsZoom: 1.2, scope: false,
    moveSpeed: 1.06, range: [16, 44, 0.6], headMult: 2.1,
    sound: { thump: 135, crack: 2500, decay: 0.06, tail: 0.65, gain: 0.66 }, kick: 0.5, botRange: 18,
    stats: { damage: 46, fireRate: 95, accuracy: 62, range: 44, mobility: 92, control: 82 },
  },
  autoshot: {
    id: 'autoshot', name: 'SG-20', category: 'SHOTGUN', slot: 'primary',
    description: 'Magazine-fed semi-automatic 12 gauge. Less punch per shell than the pump-action, but eight of them as fast as you can pull.',
    damage: 12, pellets: 9, rpm: 200, auto: false, magSize: 8, reserve: 40, reloadType: 'mag', reloadTime: 2.6, reloadEmpty: 3.1, cycle: 0,
    hipSpread: 5.0, adsSpread: 3.8, moveSpread: 1.2, bloom: 0.5, recoilV: 2.3, recoilH: 1.0, adsTime: 0.26, adsZoom: 1.15, scope: false,
    moveSpeed: 0.93, range: [7, 22, 0.22], headMult: 1.5,
    sound: { thump: 78, crack: 820, decay: 0.15, tail: 1.4, gain: 1.05 }, kick: 1.9, botRange: 9,
    stats: { damage: 84, fireRate: 44, accuracy: 26, range: 20, mobility: 60, control: 32 },
  },
  magnum: {
    id: 'magnum', name: 'HP-50', category: 'PISTOL', slot: 'secondary',
    description: '.50 heavy pistol. Two hits stop anyone and a head shot always does, but it kicks hard and holds only seven rounds.',
    damage: 56, pellets: 1, rpm: 170, auto: false, magSize: 7, reserve: 35, reloadType: 'mag', reloadTime: 1.8, reloadEmpty: 2.15, cycle: 0,
    hipSpread: 2.4, adsSpread: 0.22, moveSpread: 1.6, bloom: 1.4, recoilV: 2.6, recoilH: 0.7, adsTime: 0.2, adsZoom: 1.2, scope: false,
    moveSpeed: 1.0, range: [18, 48, 0.6], headMult: 2.4,
    sound: { thump: 80, crack: 1250, decay: 0.12, tail: 1.3, gain: 0.95 }, kick: 2.2, botRange: 16,
    stats: { damage: 84, fireRate: 24, accuracy: 72, range: 48, mobility: 82, control: 30 },
  },
  mpistol: {
    id: 'mpistol', name: 'MP-18', category: 'PISTOL', slot: 'secondary',
    description: 'Fully automatic machine pistol with a compensator. Empties twenty-two rounds in little over a second at arm\'s length.',
    damage: 17, pellets: 1, rpm: 1050, auto: true, magSize: 22, reserve: 88, reloadType: 'mag', reloadTime: 1.6, reloadEmpty: 1.95, cycle: 0,
    hipSpread: 2.4, adsSpread: 0.6, moveSpread: 1.2, bloom: 0.3, recoilV: 0.55, recoilH: 0.4, adsTime: 0.15, adsZoom: 1.12, scope: false,
    moveSpeed: 1.05, range: [9, 28, 0.5], headMult: 2.0,
    sound: { thump: 150, crack: 2300, decay: 0.055, tail: 0.55, gain: 0.62 }, kick: 0.7, botRange: 12,
    stats: { damage: 40, fireRate: 98, accuracy: 44, range: 26, mobility: 94, control: 46 },
  },
};

export const PRIMARIES = ['ak', 'carbine', 'bullpup', 'smg', 'pdw', 'lmg', 'dmr', 'sniper', 'shotgun', 'autoshot'];
export const SECONDARIES = ['pistol', 'magnum', 'mpistol', 'launcher'];
/** On the wall of the shooting range. */
export const RACK = [...PRIMARIES, ...SECONDARIES];
export const isSidearm = (id: string) => WEAPONS[id]?.category === 'PISTOL';

export const GRENADE = { damage: 160, radius: 8, fuse: 3.0, count: 2 };
