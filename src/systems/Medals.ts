import type { Combatant, DamageInfo } from '../core/types';

export interface Medal {
  id: string;
  name: string;
  xp: number;
}

/** Tracks kill events for one combatant (the local player) and awards medals. */
export class MedalTracker {
  private firstBlood = false;
  private multi = 0;
  private lastKillTime = -99;
  private streak = 0;
  /** Who killed the player last (for revenge). */
  private nemesis: number | null = null;
  private time = 0;

  constructor(private readonly self: () => Combatant) {}

  reset() {
    this.firstBlood = false;
    this.multi = 0;
    this.lastKillTime = -99;
    this.streak = 0;
    this.nemesis = null;
    this.time = 0;
  }

  update(dt: number) {
    this.time += dt;
  }

  /** Any kill in the match (first blood is global). Returns medals for the local player. */
  onKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo, victimStreak = 0): Medal[] {
    const me = this.self();
    const out: Medal[] = [];
    const first = !this.firstBlood;
    this.firstBlood = true;
    if (victim === me) {
      // Victim-side bookkeeping
      this.streak = 0;
      this.multi = 0;
      this.nemesis = attacker && attacker !== me ? attacker.id : null;
      return out;
    }
    if (attacker !== me) {
      return out;
    }
    if (first) out.push({ id: 'first', name: 'FIRST BLOOD', xp: 100 });
    // multi kills inside a 4 second window
    this.multi = this.time - this.lastKillTime < 4 ? this.multi + 1 : 1;
    this.lastKillTime = this.time;
    if (this.multi === 2) out.push({ id: 'double', name: 'DOUBLE KILL', xp: 100 });
    else if (this.multi === 3) out.push({ id: 'triple', name: 'TRIPLE KILL', xp: 200 });
    else if (this.multi >= 4) out.push({ id: 'multi', name: 'MULTI KILL', xp: 300 });
    this.streak++;
    if (this.streak === 5) out.push({ id: 'rampage', name: 'RAMPAGE', xp: 250 });
    if (this.streak === 10) out.push({ id: 'unstoppable', name: 'UNSTOPPABLE', xp: 500 });
    if (info.melee) out.push({ id: 'knife', name: 'KNIFE KILL', xp: 75 });
    else if (info.explosive) out.push({ id: 'explosive', name: 'DEMOLITION', xp: 50 });
    else {
      if (info.zone === 'head') out.push({ id: 'headshot', name: 'HEADSHOT', xp: 50 });
      const d = victim.position.distanceTo(me.position);
      if (d > 45) out.push({ id: 'longshot', name: 'LONGSHOT', xp: 50 });
      else if (d < 3) out.push({ id: 'pointblank', name: 'POINT BLANK', xp: 25 });
    }
    if (this.nemesis === victim.id) {
      out.push({ id: 'revenge', name: 'REVENGE', xp: 50 });
      this.nemesis = null;
    }
    if (victimStreak >= 3) {
      out.push({ id: 'buzzkill', name: 'BUZZKILL', xp: 75 });
    }
    return out;
  }

  get currentStreak() {
    return this.streak;
  }
}
