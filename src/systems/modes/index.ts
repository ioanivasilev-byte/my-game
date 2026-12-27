import type { Game } from '../../core/Game';
import type { GameMode, ModeId } from './GameMode';
import { TeamDeathmatch } from './TeamDeathmatch';
import { KillConfirmed } from './KillConfirmed';
import { Domination } from './Domination';
import { SearchDestroy } from './SearchDestroy';
import { Survival } from './Survival';
import { GunGame } from './GunGame';
import { createCampaign } from './Campaign';
import { ShootingRange, Tutorial } from './Training';

export * from './GameMode';

export function createMode(id: ModeId, g: Game): GameMode {
  switch (id) {
    case 'kc':
      return new KillConfirmed(g);
    case 'dom':
      return new Domination(g);
    case 'snd':
      return new SearchDestroy(g);
    case 'survival':
      return new Survival(g);
    case 'gungame':
      return new GunGame(g);
    case 'campaign':
      return createCampaign(g);
    case 'range':
      return new ShootingRange(g);
    case 'tutorial':
      return new Tutorial(g);
    default:
      return new TeamDeathmatch(g);
  }
}
