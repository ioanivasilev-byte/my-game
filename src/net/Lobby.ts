import { myOperatorCode } from '../systems/Skins';
import { Store } from '../core/Store';
import { settings, type Difficulty } from '../core/Settings';
import type { Team } from '../core/types';
import type { ModeId } from '../systems/modes/GameMode';
import { net } from './Net';
import type { MatchConfig } from './Session';
import { pickWeather, type WeatherId } from '../world/Weather';

export interface LobbyState {
  mode: ModeId;
  difficulty: Difficulty;
  coop: boolean;
  weather: WeatherId | 'random';
  map: string;
  teams: Record<number, Team>;
  operators: Record<number, string>;
  /** A match is running (late joiners wait). */
  inMatch: boolean;
  /** Made by QUICK MATCH: strangers may join, and the match starts on its own. */
  quick?: boolean;
}

/** Room settings. The host owns them and pushes every change to the other players. */
export const lobby = new Store<LobbyState>({ mode: 'tdm', difficulty: 'regular', coop: true, weather: 'random', map: 'city', teams: {}, operators: {}, inMatch: false });

let onStart: ((cfg: MatchConfig) => void) | null = null;

export function setLobbyStartHandler(fn: (cfg: MatchConfig) => void) {
  onStart = fn;
}

/** Host: assign a team to every player (keeps existing choices, balances newcomers). */
function balance() {
  const s = lobby.get();
  const ids = net.state.get().players.map((p) => p.id);
  const teams: Record<number, Team> = {};
  for (const id of ids) {
    if (s.coop) teams[id] = 'blue';
    else if (s.teams[id]) teams[id] = s.teams[id];
  }
  if (!s.coop) {
    for (const id of ids) {
      if (teams[id]) continue;
      const blue = Object.values(teams).filter((t) => t === 'blue').length;
      const red = Object.values(teams).filter((t) => t === 'red').length;
      teams[id] = blue <= red ? 'blue' : 'red';
    }
  }
  lobby.set({ teams });
}

export function pushLobby() {
  if (!net.isHost) return;
  balance();
  const s = lobby.get();
  net.send('others', { k: 'lobby', s });
  net.roomInfo({ mode: s.mode, coop: s.coop, quick: !!s.quick }, !s.inMatch);
}

export function hostSet(patch: Partial<LobbyState>) {
  if (!net.isHost) return;
  lobby.set(patch);
  if (patch.mode) settings.set({ mode: patch.mode });
  if (patch.difficulty) settings.set({ difficulty: patch.difficulty });
  pushLobby();
}

/** Ask the host to put us on a team (versus). */
export function requestTeam(team: Team) {
  if (net.isHost) {
    const s = lobby.get();
    lobby.set({ teams: { ...s.teams, [net.myId]: team } });
    pushLobby();
  } else net.send('host', { k: 'team', team });
}

export function shareOperator() {
  const op = myOperatorCode();
  if (net.isHost) {
    lobby.set({ operators: { ...lobby.get().operators, [net.myId]: op } });
    pushLobby();
  } else net.send('host', { k: 'op', op });
}

/** Host: start (or restart) the match for everyone in the room. */
export function startOnline() {
  if (!net.isHost) return;
  balance();
  const s = lobby.get();
  const roster = net.state.get().players;
  const cfg: MatchConfig = {
    mode: s.mode,
    difficulty: s.difficulty,
    weather: pickWeather(s.weather),
    map: s.map,
    coop: s.coop,
    hostId: net.myId,
    players: roster.map((p) => ({ id: p.id, name: p.name, team: s.teams[p.id] ?? 'blue', operator: s.operators[p.id] ?? 'wraith' })),
  };
  lobby.set({ inMatch: true });
  pushLobby();
  net.send('all', { k: 'start', cfg });
}

export function endedOnline() {
  if (!net.isHost) return;
  lobby.set({ inMatch: false });
  pushLobby();
}

// ---------------------------------------------------------------- message handling
net.on((from, d) => {
  switch (d.k) {
    case 'lobby':
      if (!net.isHost) {
        const s = d.s as LobbyState;
        lobby.set(s);
        settings.set({ mode: s.mode, difficulty: s.difficulty });
      }
      break;
    case 'team':
      if (net.isHost && !lobby.get().coop) {
        lobby.set({ teams: { ...lobby.get().teams, [from]: d.team as Team } });
        pushLobby();
      }
      break;
    case 'op':
      if (net.isHost) {
        lobby.set({ operators: { ...lobby.get().operators, [from]: d.op as string } });
        pushLobby();
      }
      break;
    case 'start':
      onStart?.(d.cfg as MatchConfig);
      break;
  }
});

// newcomers get the current settings; leavers are dropped from the team list
net.state.subscribe(() => {
  if (net.isHost) {
    const ids = new Set(net.state.get().players.map((p) => p.id));
    const t = lobby.get().teams;
    if (Object.keys(t).some((k) => !ids.has(Number(k))) || [...ids].some((id) => !(id in t))) pushLobby();
  }
});
