import type { WeatherId } from '../world/Weather';
import { Store } from './Store';
import { IS_TOUCH } from './Device';
import type { QualityLevel } from './types';
import type { ModeId } from '../systems/modes/GameMode';

export type Difficulty = 'recruit' | 'regular' | 'veteran';
export const DIFFICULTY: Record<Difficulty, { label: string; skill: number; damage: number; desc: string }> = {
  recruit: { label: 'RECRUIT', skill: 0.7, damage: 0.6, desc: 'Slower reactions, weaker shots.' },
  regular: { label: 'REGULAR', skill: 1, damage: 1, desc: 'The intended experience.' },
  veteran: { label: 'VETERAN', skill: 1.3, damage: 1.35, desc: 'Fast, accurate and merciless.' },
};

export interface GameSettings {
  quality: QualityLevel;
  sensitivity: number; // 0.1 .. 5
  adsSensitivity: number; // multiplier 0.2 .. 1.5
  fov: number; // 70..110
  invertY: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  /** Score during a match, 0 = off. */
  matchMusic: number;
  showFps: boolean;
  /** Lower the resolution automatically to hold the frame rate. */
  dynamicRes: boolean;
  /** Phones: smaller buffers and shadow maps, for devices that restart the page when memory runs out. */
  memorySaver: boolean;
  /** Fixed render scale 0.5..1 when dynamic resolution is off. */
  renderScale: number;
  /** Image sharpening 0..1. */
  sharpness: number;
  operator: string;
  primary: string; // weapon id
  secondary: string;
  /** Lethal equipment: frag, C4 or claymore. */
  lethal: 'frag' | 'c4' | 'claymore';
  /** Tactical equipment: smoke or flashbang. */
  tactical: 'smoke' | 'flash';
  mode: ModeId;
  difficulty: Difficulty;
  weather: WeatherId | 'random';
  map: string;
  playerName: string;
  /** Phone controls: per-button offset (interface px) and size. */
  touchLayout: Record<string, { x: number; y: number; s: number }>;
  /** Phone controls opacity 0.3..1. */
  touchOpacity: number;
  // ---- screen edges
  /** Side margin in CSS pixels, or -1 to follow the phone's camera cut-out. */
  edgeSize: number;
  /** Fill the margins with a dark frame (the picture stays between them) instead of letting the picture run under the camera. */
  edgeFrame: boolean;
  // ---- picture
  brightness: number; // 0.6..1.6
  colour: number; // saturation 0..1.5
  /** Vignette, grain and colour fringes, 0..1. */
  filmEffects: number;
  /** Frame rate cap, 0 = none. */
  fpsCap: 0 | 30 | 60;
  headBob: number; // 0..1
  cameraShake: number; // 0..1
  // ---- interface
  hudScale: number; // 0.7..1.3
  hudOpacity: number; // 0.3..1
  crosshairStyle: 'cross' | 'tee' | 'dot' | 'circle';
  crosshairColor: string;
  crosshairSize: number; // 0.5..2
  minimap: boolean;
  minimapZoom: number; // 0.6..1.8
  nameTags: boolean;
  showKillfeed: boolean;
  damageNumbers: boolean;
  /** Team colours: the usual blue / red, or cyan / orange that colour-blind players can tell apart. */
  teamColors: 'classic' | 'contrast';
  // ---- controls
  touchSensitivity: number; // 0.4..2.5
  /** Keys the player changed: code the game asks for -> physical key (see Keys.ts). */
  keys: Record<string, string>;
  /** What each operator wears, where it differs from the standard (see Skins.ts). */
  skins: Record<string, unknown>;
  aimMode: 'hold' | 'toggle';
  crouchMode: 'hold' | 'toggle';
  sprintMode: 'hold' | 'toggle';
  aimAssist: number; // 0..1, touch only
  autoFire: boolean; // touch only
  gyro: boolean; // touch only
  gyroSensitivity: number; // 0.3..4
  gyroAdsOnly: boolean;
  // ---- sound
  hitSounds: boolean;
  /** Strength of the kick and flash when a shot lands or you are hit, 0..1. */
  hitFeedback: number;
  /** Light on distant soldiers so they stand out, 0..1. */
  soldierLight: number;
  /** Phone vibration. */
  vibration: boolean;
  /** Basic training finished once. */
  trained: boolean;
  /** Best score of the range drill. */
  drillBest: number;
  voiceVolume: number;
}

const DEFAULTS: GameSettings = {
  quality: IS_TOUCH ? 'low' : 'high',
  sensitivity: 1.0,
  adsSensitivity: 0.75,
  fov: 85,
  invertY: false,
  masterVolume: 0.8,
  sfxVolume: 0.9,
  musicVolume: 0.55,
  matchMusic: 0.6,
  showFps: false,
  dynamicRes: true,
  memorySaver: false,
  renderScale: 1,
  sharpness: IS_TOUCH ? 0.6 : 0.35,
  operator: 'wraith',
  primary: 'ak',
  secondary: 'pistol',
  lethal: 'frag',
  tactical: 'smoke',
  mode: 'tdm',
  difficulty: 'regular',
  weather: 'random',
  map: 'city',
  playerName: '',
  touchLayout: {},
  touchOpacity: 1,
  edgeSize: -1,
  edgeFrame: true,
  brightness: 1,
  colour: 1,
  filmEffects: 1,
  fpsCap: 0,
  hitFeedback: 1,
  soldierLight: 0.6,
  vibration: true,
  trained: false,
  drillBest: 0,
  headBob: 1,
  cameraShake: 1,
  hudScale: 1,
  hudOpacity: 1,
  crosshairStyle: 'cross',
  crosshairColor: '#f0f8f0',
  crosshairSize: 1,
  minimap: true,
  minimapZoom: 1,
  nameTags: true,
  showKillfeed: true,
  damageNumbers: true,
  teamColors: 'classic',
  touchSensitivity: 1,
  keys: {},
  skins: {},
  aimMode: IS_TOUCH ? 'toggle' : 'hold',
  crouchMode: IS_TOUCH ? 'toggle' : 'hold',
  sprintMode: 'hold',
  aimAssist: 0.5,
  autoFire: false,
  gyro: false,
  gyroSensitivity: 1.5,
  gyroAdsOnly: true,
  hitSounds: true,
  voiceVolume: 1,
};

/** Choices that are not preferences: "reset settings" leaves them alone. */
const KEEP: (keyof GameSettings)[] = ['operator', 'primary', 'secondary', 'lethal', 'tactical', 'mode', 'difficulty', 'weather', 'map', 'playerName', 'touchLayout', 'touchOpacity', 'keys', 'skins', 'trained', 'drillBest'];
export function resetSettings() {
  const next: Partial<GameSettings> = { ...DEFAULTS };
  for (const k of KEEP) delete next[k];
  settings.set(next);
}

const KEY = 'blackout.settings.v1';

function load(): GameSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<GameSettings>;
      // phones used the mouse sensitivity before they had their own
      if (IS_TOUCH && saved.touchSensitivity === undefined && saved.sensitivity) saved.touchSensitivity = Math.min(2.5, Math.max(0.4, saved.sensitivity));
      return { ...DEFAULTS, ...saved };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS };
}

export const settings = new Store<GameSettings>(load());
settings.subscribe(() => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings.get()));
  } catch {
    /* ignore */
  }
});

export interface QualityProfile {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  shadowDistance: number;
  ao: boolean;
  bloom: boolean;
  maxPointLights: number;
  /** Redraw the shadow map every n-th frame (default 1). */
  shadowEvery?: number;
  drawDistance: number;
  anisotropy: number;
  particlesScale: number;
  softShadows: boolean;
  lodBias: number; // multiplier for LOD distances
  smaa: boolean;
  /** Pixel density cap (default MAX_DPR). */
  dprCap?: number;
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  low: { pixelRatio: 1, shadows: true, shadowEvery: 2, shadowMapSize: 1024, shadowDistance: 45, ao: false, bloom: false, maxPointLights: 2, drawDistance: 260, anisotropy: 4, particlesScale: 0.5, softShadows: false, lodBias: 0.75, smaa: false },
  medium: { pixelRatio: 1, shadows: true, shadowEvery: 2, shadowMapSize: 2048, shadowDistance: 65, ao: false, bloom: true, maxPointLights: 4, drawDistance: 360, anisotropy: 8, particlesScale: 0.75, softShadows: false, lodBias: 1, smaa: true },
  high: { pixelRatio: 1, shadows: true, shadowEvery: 2, shadowMapSize: 2048, shadowDistance: 75, ao: true, bloom: true, maxPointLights: 6, drawDistance: 360, anisotropy: 8, particlesScale: 1, softShadows: true, lodBias: 1, smaa: true },
  ultra: { pixelRatio: 1.5, shadows: true, shadowEvery: 2, shadowMapSize: 4096, shadowDistance: 95, ao: true, bloom: true, maxPointLights: 10, drawDistance: 450, anisotropy: 16, particlesScale: 1.3, softShadows: true, lodBias: 1.4, smaa: true },
};

/** The two light presets are lighter still on phones. */
const PHONE: Partial<Record<QualityLevel, Partial<QualityProfile>>> = {
  low: { shadows: false, drawDistance: 170, anisotropy: 1, lodBias: 0.6 },
  medium: { drawDistance: 260, anisotropy: 4, lodBias: 0.85 },
};

/**
 * Phones and tablets: the same look, tuned for mobile GPUs (they are fill-rate bound):
 * no screen-space AO (Ultra renders at native density instead), fewer dynamic lights, smaller shadow maps.
 */
export function qualityFor(level: QualityLevel): QualityProfile {
  const q = QUALITY[level], saver = settings.get().memorySaver;
  if (!IS_TOUCH) return q;
  return {
    ...q,
    ...PHONE[level],
    // screen-space AO costs too much at phone pixel densities; Ultra spends that budget on resolution
    ao: false,
    maxPointLights: Math.min(q.maxPointLights, level === 'ultra' ? 4 : 3),
    shadowMapSize: Math.min(q.shadowMapSize, level === 'ultra' && !saver ? 2048 : 1024),
    shadowDistance: Math.min(q.shadowDistance, level === 'ultra' ? 60 : 45),
    // at native density the pixels are too small to need it, and its buffers cost 40 MB
    smaa: level === 'high' && !saver,
    // shadows creep; drawing the map every other frame halves its cost unseen
    shadowEvery: 2,
    pixelRatio: level === 'low' ? 0.75 : 1,
    // Ultra renders at the phone's native density (3x on iPhones): the sharpest picture
    dprCap: level === 'ultra' && !saver ? 3 : 2,
  };
}

/** Device pixel density cap: phones have 3x screens that no mobile GPU can fill in a shooter. */
export const MAX_DPR = 2;
/** Lowest dynamic resolution scale: below this the image turns visibly soft. */
export const MIN_DYN_SCALE = IS_TOUCH ? 0.75 : 0.65;
