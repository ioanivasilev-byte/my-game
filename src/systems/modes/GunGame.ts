import type { Combatant, DamageInfo, Team } from '../../core/types';
import { GameMode, fmtClock } from './GameMode';
import { WEAPONS } from '../../weapons/WeaponData';

export const LADDER = ['ak', 'carbine', 'smg', 'bullpup', 'pdw', 'autoshot', 'dmr', 'sniper', 'magnum', 'pistol'];

/** Every kill with the current weapon advances you on the ladder; knife kills steal a level. */
export class GunGame extends GameMode {
  readonly id = 'gungame' as const;
  allowStreaks = false;
  readonly level = new Map<Combatant, number>();

  reset() {
    super.reset();
    this.timeLeft = 600;
    this.level.clear();
  }

  lvl(c: Combatant) {
    return this.level.get(c) ?? 0;
  }

  loadout(c: Combatant) {
    return { primary: LADDER[Math.min(this.lvl(c), LADDER.length - 1)], secondary: '' };
  }

  update(dt: number) {
    super.update(dt);
    for (const t of ['blue', 'red'] as Team[]) {
      let m = 0;
      for (const c of this.g.combatants) if (c.team === t && !this.g.isBenched(c)) m = Math.max(m, this.lvl(c));
      this.score[t] = m;
    }
    if (this.tickClock(dt)) {
      const leader = this.leader();
      this.finish('TIME EXPIRED', leader ? leader.team : 'draw', { playerWon: leader === this.g.player, summary: leader ? `${leader.name} LED THE LADDER` : undefined });
    }
  }

  leader() {
    let best: Combatant | null = null;
    for (const c of this.g.combatants) if (!this.g.isBenched(c) && (!best || this.lvl(c) > this.lvl(best))) best = c;
    return best;
  }

  onKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo) {
    if (!attacker || attacker === victim || attacker.team === victim.team) {
      // suicide costs a level
      if (attacker === victim || !attacker) this.level.set(victim, Math.max(0, this.lvl(victim) - 1));
      return;
    }
    const cur = WEAPONS[LADDER[this.lvl(attacker)]];
    if (info.melee) {
      const before = this.lvl(victim);
      this.level.set(victim, Math.max(0, before - 1));
      if (victim.isPlayer && before > 0) this.g.message('HUMILIATED', 'YOU LOST A LEVEL', 'warning');
      if (attacker.isPlayer) this.g.medal('HUMILIATION', 100);
    } else if (!cur || cur.name !== info.weaponName) return;
    const n = this.lvl(attacker) + 1;
    this.level.set(attacker, n);
    if (n >= LADDER.length) {
      this.finish('LADDER COMPLETE', attacker.team, { playerWon: attacker.isPlayer, summary: `${attacker.name} COMPLETED THE LADDER` });
      return;
    }
    if (!attacker.remote) this.g.giveWeapon(attacker, LADDER[n]);
    if (attacker.isPlayer) this.g.message(`LEVEL ${n + 1} / ${LADDER.length}`, WEAPONS[LADDER[n]].name, 'objective');
    else if (n === LADDER.length - 1) this.g.message(`${attacker.name} IS ON THE FINAL WEAPON`, '', 'warning');
  }

  topBar() {
    const me = this.lvl(this.g.player);
    const leader = this.leader();
    return {
      leftLabel: 'YOU',
      rightLabel: 'LEADER',
      left: `${me + 1}/${LADDER.length}`,
      right: leader ? `${this.lvl(leader) + 1}/${LADDER.length}` : '-',
      leftFill: me / LADDER.length,
      rightFill: leader ? this.lvl(leader) / LADDER.length : 0,
      center: fmtClock(this.timeLeft),
      sub: leader ? `LEADER: ${leader.name}` : '',
      warn: this.timeLeft < 60,
    };
  }

  net() {
    return { s: this.score, t: this.timeLeft, l: [...this.level].map(([c, l]) => [this.g.ref(c), l]) };
  }
  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number; l: [number, number][] };
    this.score = n.s;
    this.timeLeft = n.t;
    // compare with what we had before: only a real change of level swaps the weapon
    const mine = this.lvl(this.g.player);
    this.level.clear();
    for (const [id, l] of n.l) {
      const c = this.g.byRef(id);
      if (!c) continue;
      // our own level went up on the host: swap to the new weapon here
      if (c.isPlayer && l !== mine && l < LADDER.length) {
        this.g.giveWeapon(c, LADDER[l]);
        if (l > mine) this.g.message(`LEVEL ${l + 1} / ${LADDER.length}`, WEAPONS[LADDER[l]].name, 'objective');
        else this.g.message('HUMILIATED', 'YOU LOST A LEVEL', 'warning');
      }
      this.level.set(c, l);
    }
  }
}
