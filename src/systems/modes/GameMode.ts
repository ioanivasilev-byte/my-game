import * as THREE from 'three';
import type { Combatant, DamageInfo, Team } from '../../core/types';
import type { Game } from '../../core/Game';
import type { Bot } from '../../enemies/Bot';

export type ModeId = 'tdm' | 'kc' | 'dom' | 'snd' | 'survival' | 'gungame' | 'range' | 'tutorial' | 'campaign';

export interface MatchResult {
  winner: Team | 'draw';
  blue: number;
  red: number;
  reason: string;
  /** Overrides the team check for "did the local player win" (individual modes). */
  playerWon?: boolean;
  /** Extra line shown on the end screen. */
  summary?: string;
}

/** World-space objective marker drawn on the HUD and minimap. */
export interface ObjectiveMarker {
  label: string;
  pos: THREE.Vector3;
  /** Owning team (colour) or null for neutral. */
  team: Team | null;
  /** 0..1 capture / plant progress ring (or -1). */
  progress: number;
  /** Contested / under attack: blink. */
  alert: boolean;
}

export interface TopBar {
  leftLabel?: string;
  rightLabel?: string;
  left: string | number;
  right: string | number;
  leftFill: number;
  rightFill: number;
  center: string;
  sub: string;
  warn: boolean;
}

export interface ModeInfo {
  id: ModeId;
  name: string;
  short: string;
  desc: string;
  rules: string[];
}

export const MODES: ModeInfo[] = [
  { id: 'tdm', name: 'TEAM DEATHMATCH', short: 'TDM', desc: 'Two squads, one battlefield. First team to 30 eliminations wins.', rules: ['30 kills or 10:00', 'Instant redeploy', 'Killstreaks on'] },
  { id: 'kc', name: 'KILL CONFIRMED', short: 'KC', desc: 'Every kill drops dog tags. Only collected tags score. Grab your own side\'s tags to deny the enemy.', rules: ['First to 20 tags', 'Deny with friendly tags', 'Killstreaks on'] },
  { id: 'dom', name: 'DOMINATION', short: 'DOM', desc: 'Capture and hold three zones. Every held zone keeps scoring for your team.', rules: ['3 capture zones', 'First to 150', 'Killstreaks on'] },
  { id: 'snd', name: 'SEARCH & DESTROY', short: 'S&D', desc: 'No respawns. Attackers plant the charge at A or B, defenders stop them.', rules: ['One life per round', 'First to 4 rounds', 'Sides swap at half'] },
  { id: 'survival', name: 'SURVIVAL', short: 'SURV', desc: 'Hold out against endless waves with two allies. Earn cash, buy guns from wall stations.', rules: ['Waves get harder', 'Buy with [F]', 'Survive as long as you can'] },
  { id: 'gungame', name: 'GUN GAME', short: 'GUN', desc: 'Every kill swaps your weapon. Finish the ladder first. Knife kills demote.', rules: ['10 weapon ladder', 'Knife = steal a level', 'No killstreaks'] },
];

/** Played alone on the training ground; never offered for matches. */
export const TRAINING: ModeInfo[] = [
  { id: 'tutorial', name: 'BASIC TRAINING', short: '2 MIN', desc: 'Moving, aiming, vaulting, reloading, knife and grenades, one step at a time.', rules: ['11 short steps', 'No enemies'] },
  { id: 'range', name: 'SHOOTING RANGE', short: 'FREE', desc: 'Every weapon, endless ammunition, still and moving targets from 10 to 150 m, a wall for recoil patterns and a timed drill.', rules: ['All weapons', '10–150 m', 'Timed drill'] },
];

export const CAMPAIGN: ModeInfo = { id: 'campaign', name: 'CAMPAIGN', short: 'SOLO', desc: 'Story missions.', rules: [] };

/** Instruction card on the HUD. */
export interface ModeCard {
  title: string;
  text: string;
  step?: number;
  total?: number;
  done?: boolean;
}

/** Base class for game rules. The Game owns the world; the mode decides scoring, spawning and objectives. */
export abstract class GameMode {
  abstract readonly id: ModeId;
  score: Record<Team, number> = { blue: 0, red: 0 };
  timeLeft = 600;
  ended = false;
  result: MatchResult | null = null;
  /** Training ground: no bots, no score, no XP. */
  readonly training: boolean = false;
  /** Fixed spawn place of the player (training). */
  spawnPos: THREE.Vector3 | null = null;
  spawnYaw: number | null = null;
  card: ModeCard | null = null;
  /** On-screen button to light up (training). */
  hint: string | null = null;
  /** The player hit a practice target. */
  onTarget(_t: Combatant, _info: DamageInfo, _down: boolean) {}
  /** Killstreak rewards enabled. */
  allowStreaks = true;
  /** Prompt shown at the bottom of the screen (interact). */
  prompt: string | null = null;
  /** 0..1 hold-to-interact progress (or -1). */
  holdProgress = -1;
  private objTimer = 0;

  constructor(protected readonly g: Game) {}

  get info() {
    return (MODES.find((m) => m.id === this.id) ?? TRAINING.find((m) => m.id === this.id) ?? CAMPAIGN)!;
  }

  reset() {
    this.score = { blue: 0, red: 0 };
    this.ended = false;
    this.result = null;
    this.prompt = null;
    this.holdProgress = -1;
    this.objTimer = 0;
  }

  /** Called once after all combatants were spawned for the first time. */
  begin() {}

  /** Advance rules; the Game calls `finish` when `ended` flips. */
  update(dt: number) {
    this.objTimer -= dt;
    if (this.objTimer <= 0) {
      this.objTimer = 1.5;
      for (const b of this.g.bots) if (b.alive) this.assignObjective(b);
    }
  }

  abstract onKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo): void;

  canRespawn(_c: Combatant) {
    return true;
  }
  /** Keep purchased weapons across respawns (survival). */
  keepLoadout = false;
  respawnDelay(c: Combatant): number {
    return c.isPlayer ? 5 : 4.5;
  }
  /** Which spawn area a team uses ('blue' = west base, 'red' = east base). */
  spawnSide(team: Team): Team {
    return team;
  }
  /** Weapons for a (re)spawning combatant, or null for the default. */
  loadout(_c: Combatant): { primary: string; secondary: string } | null {
    return null;
  }
  /** Ask a bot to move toward / hold something. */
  protected assignObjective(b: Bot) {
    b.objective = null;
  }
  /** Authoritative interact handling for a human (F held). Runs on the host / offline. */
  interact(_c: Combatant, _held: boolean, _dt: number) {}
  /** Prompt / hold bar for the local player; runs on every machine. */
  localPrompt(_held: boolean, _dt: number) {}
  /** Visual-only per-frame update (online clients do not run the rules). */
  animate(_dt: number) {}
  clientTick(dt: number) {
    this.animate(dt);
  }

  markers(): ObjectiveMarker[] {
    return [];
  }

  abstract topBar(): TopBar;

  /** Text under the death screen. */
  respawnText(): string | null {
    return null;
  }

  /** Serialisable snapshot for online clients. */
  net(): unknown {
    return { s: this.score, t: this.timeLeft };
  }
  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number };
    this.score = n.s;
    this.timeLeft = n.t;
  }

  /** Remove any scene objects owned by the mode. */
  dispose() {}

  protected finish(reason: string, winner?: Team | 'draw', extra: Partial<MatchResult> = {}) {
    if (this.ended) return;
    this.ended = true;
    const { blue, red } = this.score;
    const w = winner ?? (blue > red ? 'blue' : red > blue ? 'red' : 'draw');
    this.result = { winner: w, blue, red, reason, ...extra };
  }

  protected tickClock(dt: number) {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    return this.timeLeft <= 0;
  }

  protected bar(limit: number, center: string, sub: string): TopBar {
    return {
      left: this.score.blue,
      right: this.score.red,
      leftFill: this.score.blue / limit,
      rightFill: this.score.red / limit,
      center,
      sub,
      warn: this.timeLeft < 60,
    };
  }
}

export function fmtClock(t: number) {
  const s = Math.ceil(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
