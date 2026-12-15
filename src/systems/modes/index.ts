import type { Game } from '../../core/Game';
import type { GameMode, ModeId } from './GameMode';
import { TeamDeathmatch } from './TeamDeathmatch';
import { Domination } from './Domination';
import { SearchDestroy } from './SearchDestroy';
import { Survival } from './Survival';
import { GunGame } from './GunGame';

export * from './GameMode';

export function createMode(id: ModeId, g: Game): GameMode {
  switch (id) {
    case 'dom':
      return new Domination(g);
    case 'snd':
      return new SearchDestroy(g);
    case 'survival':
      return new Survival(g);
    case 'gungame':
      return new GunGame(g);
    default:
      return new TeamDeathmatch(g);
  }
}
