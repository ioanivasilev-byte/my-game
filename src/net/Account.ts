import { Store } from '../core/Store';
import { settings } from '../core/Settings';

/**
 * Player accounts and the global leaderboard, kept in Supabase Postgres.
 * The database is only reachable through checked functions (lb_*): the tables themselves are closed to the
 * browser. The server notes when each match starts and refuses results that are impossible for the time
 * played, so a score can't simply be written in by hand.
 */

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
export const accountsAvailable = !!URL && !!KEY;

const STORE_KEY = 'blackout.account.v1';

export type SubmitState = '' | 'pending' | 'ok' | 'offline' | 'rejected' | 'error';

interface AccountState {
  name: string;
  token: string;
  /** Result of sending the last match to the leaderboard. */
  submit: SubmitState;
  submitNote: string;
}

function load(): AccountState {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (typeof s.name === 'string' && typeof s.token === 'string') return { name: s.name, token: s.token, submit: '', submitNote: '' };
  } catch {
    /* storage off */
  }
  return { name: '', token: '', submit: '', submitNote: '' };
}

export const account = new Store<AccountState>(load());
account.subscribe(() => {
  const { name, token } = account.get();
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ name, token }));
  } catch {
    /* storage off */
  }
});

export class AccountError extends Error {}

const MESSAGES: Record<string, string> = {
  BAD_NAME: 'Name: 3–16 letters, digits, _ or -',
  BAD_PASSWORD: 'Password: at least 6 characters',
  NAME_TAKEN: 'That name is taken',
  BAD_LOGIN: 'Wrong name or password',
  LOCKED: 'Too many wrong passwords. Try again in 5 minutes',
  TRY_LATER: 'Too many sign-ups right now, try later',
  NOT_LOGGED_IN: 'Session expired, log in again',
  NO_SUCH_PLAYER: 'No player with that name',
  SELF: "That's you",
  TOO_MANY: 'Limit reached',
  NETWORK: 'No connection to the leaderboard server (the claude.ai link cannot reach it: use the installed version)',
};
export const errorText = (code: string) => MESSAGES[code] ?? code;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!accountsAvailable) throw new AccountError('NETWORK');
  let res: Response;
  try {
    res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch {
    throw new AccountError('NETWORK');
  }
  if (!res.ok) throw new AccountError('NETWORK');
  const data = (await res.json()) as T & { error?: string };
  if (data && typeof data === 'object' && !Array.isArray(data) && data.error) {
    if (data.error === 'NOT_LOGGED_IN') signedOut();
    throw new AccountError(data.error);
  }
  return data;
}

function signedOut() {
  account.set({ name: '', token: '' });
}

function signedIn(r: { name: string; token: string }) {
  account.set({ name: r.name, token: r.token });
  // the account name is the callsign online, so a leaderboard name always matches the player you met
  settings.set({ playerName: r.name });
}

export async function register(name: string, pass: string) {
  signedIn(await rpc<{ name: string; token: string }>('lb_register', { p_name: name.trim(), p_pass: pass }));
}
export async function login(name: string, pass: string) {
  signedIn(await rpc<{ name: string; token: string }>('lb_login', { p_name: name.trim(), p_pass: pass }));
}
export async function logout() {
  const t = account.get().token;
  signedOut();
  if (t) await rpc('lb_logout', { p_token: t }).catch(() => {});
}

export interface Career {
  name: string;
  matches: number;
  kills: number;
  deaths: number;
  wins: number;
  xp: number;
  wave: number;
}
export const fetchCareer = () => rpc<Career>('lb_me', { p_token: account.get().token });

export type Metric = 'kills' | 'wins' | 'xp' | 'kd' | 'headshots' | 'wave';
export type Period = 'week' | 'all' | 'friends';
export interface BoardRow {
  rank: number;
  name: string;
  value: number;
  matches: number;
  me: boolean;
}
export const fetchBoard = (metric: Metric, period: Period) =>
  rpc<BoardRow[]>('lb_board', { p_metric: metric, p_period: period, p_token: account.get().token || null });

export const fetchFriends = async () => (await rpc<{ friends: string[] }>('lb_friend_list', { p_token: account.get().token })).friends;
export const setFriend = (name: string, add: boolean) => rpc('lb_friend', { p_token: account.get().token, p_name: name.trim(), p_add: add });

// ------------------------------------------------------------------ ranked matches
let current: Promise<number | null> | null = null;

/** A match began: the server notes the time, so the result sent later must fit it. */
export function matchStarted(mode: string, map: string) {
  account.set({ submit: '', submitNote: '' });
  const t = account.get().token;
  if (!t) {
    current = null;
    return;
  }
  current = rpc<{ match: number }>('lb_start', { p_token: t, p_mode: mode, p_map: map })
    .then((r) => r.match)
    .catch(() => null);
}

/** Left the match before it ended: nothing is sent, the server drops the open entry later. */
export function matchAbandoned() {
  current = null;
}

export interface MatchResultForBoard {
  kills: number;
  deaths: number;
  headshots: number;
  won: boolean;
  xp: number;
  wave: number | null;
}

export async function matchFinished(r: MatchResultForBoard) {
  const pending = current;
  current = null;
  if (!account.get().token) return;
  if (!pending) {
    account.set({ submit: 'offline', submitNote: '' });
    return;
  }
  account.set({ submit: 'pending', submitNote: '' });
  const id = await pending;
  if (id == null) {
    account.set({ submit: 'offline', submitNote: '' });
    return;
  }
  try {
    await rpc('lb_finish', {
      p_token: account.get().token,
      p_match: id,
      p_kills: r.kills,
      p_deaths: r.deaths,
      p_headshots: r.headshots,
      p_won: r.won,
      p_xp: Math.round(r.xp),
      p_wave: r.wave,
    });
    account.set({ submit: 'ok', submitNote: '' });
  } catch (e) {
    const code = e instanceof AccountError ? e.message : 'NETWORK';
    if (code === 'NETWORK') account.set({ submit: 'offline', submitNote: '' });
    else account.set({ submit: code === 'REJECTED' ? 'rejected' : 'error', submitNote: code });
  }
}
