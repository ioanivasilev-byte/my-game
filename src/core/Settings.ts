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
  showFps: boolean;
  operator: string;
  primary: string; // weapon id
  secondary: string;
  mode: ModeId;
  difficulty: Difficulty;
  weather: WeatherId | 'random';
  map: string;
  playerName: string;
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
  showFps: false,
  operator: 'wraith',
  primary: 'ak',
  secondary: 'pistol',
  mode: 'tdm',
  difficulty: 'regular',
  weather: 'random',
  map: 'city',
  playerName: '',
};

const KEY = 'blackout.settings.v1';

function load(): GameSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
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
  drawDistance: number;
  anisotropy: number;
  particlesScale: number;
  softShadows: boolean;
  lodBias: number; // multiplier for LOD distances
  smaa: boolean;
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  low: { pixelRatio: 0.75, shadows: false, shadowMapSize: 1024, shadowDistance: 40, ao: false, bloom: false, maxPointLights: 2, drawDistance: 170, anisotropy: 1, particlesScale: 0.5, softShadows: false, lodBias: 0.6, smaa: false },
  medium: { pixelRatio: 1, shadows: true, shadowMapSize: 1024, shadowDistance: 55, ao: false, bloom: true, maxPointLights: 4, drawDistance: 260, anisotropy: 4, particlesScale: 0.75, softShadows: false, lodBias: 0.85, smaa: false },
  high: { pixelRatio: 1, shadows: true, shadowMapSize: 2048, shadowDistance: 75, ao: true, bloom: true, maxPointLights: 6, drawDistance: 360, anisotropy: 8, particlesScale: 1, softShadows: true, lodBias: 1, smaa: true },
  ultra: { pixelRatio: 1.5, shadows: true, shadowMapSize: 4096, shadowDistance: 95, ao: true, bloom: true, maxPointLights: 10, drawDistance: 450, anisotropy: 16, particlesScale: 1.3, softShadows: true, lodBias: 1.4, smaa: true },
};
