import type { Team } from '../core/types';

export interface MatchResult {
  winner: Team | 'draw';
  blue: number;
  red: number;
  reason: 'score' | 'time';
}

/** Team Deathmatch rules: first team to the score limit, or the leader when time runs out. */
export class TeamDeathmatch {
  readonly scoreLimit = 30;
  readonly timeLimit = 600;
  score: Record<Team, number> = { blue: 0, red: 0 };
  timeLeft = this.timeLimit;
  ended = false;
  result: MatchResult | null = null;

  reset() {
    this.score = { blue: 0, red: 0 };
    this.timeLeft = this.timeLimit;
    this.ended = false;
    this.result = null;
  }

  /** Register a kill for a team. Returns true if this ended the match. */
  addKill(team: Team) {
    if (this.ended) return false;
    this.score[team]++;
    if (this.score[team] >= this.scoreLimit) {
      this.finish('score');
      return true;
    }
    return false;
  }

  update(dt: number) {
    if (this.ended) return false;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finish('time');
      return true;
    }
    return false;
  }

  private finish(reason: 'score' | 'time') {
    this.ended = true;
    const { blue, red } = this.score;
    this.result = { winner: blue > red ? 'blue' : red > blue ? 'red' : 'draw', blue, red, reason };
  }
}
