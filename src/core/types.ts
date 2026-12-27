import type * as THREE from 'three';

export type Team = 'blue' | 'red';

export type Surface =
  | 'concrete'
  | 'asphalt'
  | 'metal'
  | 'wood'
  | 'gravel'
  | 'tile'
  | 'glass'
  | 'dirt'
  | 'water'
  | 'flesh';

export type HitZone = 'head' | 'chest' | 'stomach' | 'limb';

export interface DamageInfo {
  amount: number;
  zone: HitZone;
  attacker: Combatant | null;
  weaponName: string;
  direction: THREE.Vector3; // direction the damage travelled
  headshot: boolean;
  explosive?: boolean;
  melee?: boolean;
  /** Damage dealt by a killstreak (does not extend streaks). */
  streak?: boolean;
}

/** Anything that can be shot and belongs to a team: the player and every bot. */
export interface Combatant {
  readonly id: number;
  readonly name: string;
  readonly team: Team;
  readonly isPlayer: boolean;
  alive: boolean;
  health: number;
  armor: number;
  kills: number;
  deaths: number;
  /** Simulated on another machine (online): damage is forwarded, not applied. */
  remote?: boolean;
  /** Practice target: no blood, no kill credit. */
  readonly dummy?: boolean;
  /** Outgoing damage multiplier. */
  damageMult?: number;
  /** Carries a lit weapon light (easier to spot at night). */
  lit?: boolean;
  /** Feet position. */
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  eyePosition(out: THREE.Vector3): THREE.Vector3;
  /** Ray test against hitboxes. Returns distance and zone or null. */
  raycastHitboxes(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null;
  applyDamage(info: DamageInfo): void;
}

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
