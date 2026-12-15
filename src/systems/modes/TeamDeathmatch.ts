import type { Combatant, DamageInfo } from '../../core/types';
import { GameMode, fmtClock } from './GameMode';

/** First team to 30 eliminations, or the leader after 10 minutes. */
export class TeamDeathmatch extends GameMode {
  readonly id = 'tdm' as const;
  readonly scoreLimit = 30;

  reset() {
    super.reset();
    this.timeLeft = 600;
  }

  update(dt: number) {
    super.update(dt);
    if (this.tickClock(dt)) this.finish('TIME EXPIRED');
  }

  onKill(attacker: Combatant | null, victim: Combatant, _info: DamageInfo) {
    if (!attacker || attacker === victim || attacker.team === victim.team) return;
    this.score[attacker.team]++;
    if (this.score[attacker.team] >= this.scoreLimit) this.finish('SCORE LIMIT REACHED');
  }

  topBar() {
    return this.bar(this.scoreLimit, fmtClock(this.timeLeft), `FIRST TO ${this.scoreLimit}`);
  }
}
