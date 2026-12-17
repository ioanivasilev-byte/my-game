import { Store } from '../core/Store';
import type { Team } from '../core/types';
import { settings } from '../core/Settings';
import { net } from './Net';
import { onlineName } from './Account';
import { lobby } from './Lobby';

export interface ChatLine {
  id: number;
  name: string;
  text: string;
  /** Team-only message for this team; null = everyone. */
  team: Team | null;
  /** Join / leave notice. */
  sys: boolean;
  mine: boolean;
  /** performance.now() when received. */
  at: number;
}

export interface ChatState {
  lines: ChatLine[];
  /** In-match chat input is open. */
  open: boolean;
  teamOnly: boolean;
}

export const chat = new Store<ChatState>({ lines: [], open: false, teamOnly: false });

/** Quick messages for phones (no typing). */
export const QUICK_CHAT = ['ENEMY SPOTTED', 'NEED BACKUP', 'ON MY WAY', 'COVER ME', 'ATTACKING', 'DEFENDING', 'NICE SHOT', 'GG'];

export const CHAT_MAX = 120;
let seq = 0;
let lastSent = 0;

function myTeam(): Team {
  const l = lobby.get();
  return l.coop ? 'blue' : (l.teams[net.myId] ?? 'blue');
}

function push(line: Omit<ChatLine, 'id' | 'at'>) {
  const lines = [...chat.get().lines, { ...line, id: ++seq, at: performance.now() }];
  chat.set({ lines: lines.slice(-60) });
}

/** Send a chat line to the room (team-only goes to everyone but only teammates show it). */
export function sendChat(raw: string, teamOnly = chat.get().teamOnly): boolean {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  if (!text || !net.inRoom) return false;
  const now = performance.now();
  if (now - lastSent < 600) return false;
  lastSent = now;
  const team = teamOnly ? myTeam() : null;
  net.send('others', { k: 'chat', n: onlineName(settings.get().playerName || 'OPERATOR'), x: text, tm: team });
  push({ name: settings.get().playerName || 'YOU', text, team, sys: false, mine: true });
  return true;
}

net.on((_from, d) => {
  if (d.k !== 'chat') return;
  const team = (d.tm as Team | null) ?? null;
  if (team && team !== myTeam()) return;
  const text = String(d.x ?? '').slice(0, CHAT_MAX);
  if (!text) return;
  push({ name: String(d.n ?? '?').slice(0, 24), text, team, sys: false, mine: false });
});

// roster changes: join / leave notices; a new room starts a fresh log
let roster = new Map<number, string>();
let room = '';
net.state.subscribe(() => {
  const s = net.state.get();
  if (s.code !== room) {
    room = s.code;
    roster = new Map(s.players.map((p) => [p.id, p.name]));
    chat.set({ lines: [], open: false });
    return;
  }
  if (!room) return;
  const now = new Map(s.players.map((p) => [p.id, p.name]));
  for (const [id, name] of now) if (!roster.has(id)) push({ name, text: 'joined the room', team: null, sys: true, mine: false });
  for (const [id, name] of roster) if (!now.has(id)) push({ name, text: 'left the room', team: null, sys: true, mine: false });
  roster = now;
});

/** Link that opens the game and joins this room. */
export function inviteLink(code: string) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('room', code);
  return u.toString();
}

/** Room code from an invite link (?room=ABCDE), read once at startup. */
export const invitedRoom = (() => {
  try {
    const c = new URLSearchParams(location.search).get('room');
    return c && /^[A-Za-z0-9]{5}$/.test(c) ? c.toUpperCase() : '';
  } catch {
    return '';
  }
})();
