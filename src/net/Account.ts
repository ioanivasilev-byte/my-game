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
export const accountsAvailable = !!URL && !!KEY && import.meta.env.VITE_PACKED !== '1';

const STORE_KEY = 'blackout.account.v1';

export type SubmitState = '' | 'pending' | 'ok' | 'offline' | 'rejected' | 'error';

export interface SeasonAward {
  season: string;
  rank: number;
}

interface AccountState {
  name: string;
  token: string;
  /** Clan tag, '' when not in a clan. */
  tag: string;
  /** Finished seasons the player ended in the top 10. */
  awards: SeasonAward[];
  /** Result of sending the last match to the leaderboard. */
  submit: SubmitState;
  submitNote: string;
}

function load(): AccountState {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (typeof s.name === 'string' && typeof s.token === 'string')
      return { name: s.name, token: s.token, tag: typeof s.tag === 'string' ? s.tag : '', awards: Array.isArray(s.awards) ? s.awards : [], submit: '', submitNote: '' };
  } catch {
    /* storage off */
  }
  return { name: '', token: '', tag: '', awards: [], submit: '', submitNote: '' };
}

export const account = new Store<AccountState>(load());
account.subscribe(() => {
  const { name, token, tag, awards } = account.get();
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ name, token, tag, awards }));
  } catch {
    /* storage off */
  }
});

export class AccountError extends Error {}

const MESSAGES: Record<string, string> = {
  BAD_NAME: 'Name: 3–16 letters, digits, _ or -',
  BAD_PASSWORD: 'Password: at least 6 characters',
  NAME_TAKEN: 'That name is taken',
  BAD_LOGIN: 'Wrong name, email or password',
  BAD_EMAIL: 'That is not a valid email address',
  EMAIL_TAKEN: 'There is already an account with that email',
  BAD_LINK: 'This link is no longer valid. Ask for a new one',
  NO_ACCOUNT: 'There is no player with this email address',
  MAIL_LIMIT: 'Too many emails right now. Try again in an hour',
  MAIL_OFF: 'The game cannot send email to this address yet',
  LOCKED: 'Too many wrong passwords. Try again in 5 minutes',
  TRY_LATER: 'Too many sign-ups right now, try later',
  NOT_LOGGED_IN: 'Session expired, log in again',
  NO_SUCH_PLAYER: 'No player with that name',
  SELF: "That's you",
  TOO_MANY: 'Limit reached',
  IN_CLAN: 'Leave your clan first',
  BAD_TAG: 'Tag: 2–5 letters or digits',
  BAD_CLAN_NAME: 'Clan name: 3–24 letters, digits, spaces, _ or -',
  TAG_TAKEN: 'That tag is taken',
  NO_SUCH_CLAN: 'No clan with that tag',
  CLAN_FULL: 'That clan is full (30 members)',
  NOT_OWNER: 'Only the clan leader can do that',
  NETWORK: 'No connection to the leaderboard server (the claude.ai link cannot reach it: use the installed version)',
};
export const errorText = (code: string) => MESSAGES[code] ?? code;

async function rpc<T>(fn: string, args: Record<string, unknown>, bearer = KEY): Promise<T> {
  if (!accountsAvailable) throw new AccountError('NETWORK');
  let res: Response;
  try {
    res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY!, Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch {
    throw new AccountError('NETWORK');
  }
  if (res.status === 401 && bearer !== KEY) throw new AccountError('BAD_LINK');
  if (!res.ok) throw new AccountError('NETWORK');
  const data = (await res.json()) as T & { error?: string };
  if (data && typeof data === 'object' && !Array.isArray(data) && data.error) {
    if (data.error === 'NOT_LOGGED_IN') signedOut();
    throw new AccountError(data.error);
  }
  return data;
}

function signedOut() {
  account.set({ name: '', token: '', tag: '', awards: [] });
}

function signedIn(r: { name: string; token: string }) {
  account.set({ name: r.name, token: r.token, tag: '', awards: [] });
  // the account name is the callsign online, so a leaderboard name always matches the player you met
  settings.set({ playerName: r.name });
  void refreshAccount();
}

/** Name shown to other players online: the clan tag in front when there is one. */
export function onlineName(fallback: string) {
  const a = account.get();
  if (!a.token) return fallback;
  return a.tag ? `[${a.tag}] ${a.name}` : a.name;
}

/** Fresh clan tag and season awards from the server (they can change on other devices). */
export async function refreshAccount() {
  if (!account.get().token) return;
  try {
    const me = await rpc<{ tag: string | null }>('lb_me', { p_token: account.get().token });
    const aw = await rpc<{ awards: SeasonAward[] }>('lb_season_awards', { p_token: account.get().token });
    account.set({ tag: me.tag ?? '', awards: aw.awards });
  } catch {
    /* offline: keep what we had */
  }
}
if (account.get().token) void refreshAccount();

// ------------------------------------------------------------------ seasons
/** A season is a calendar month. */
export function seasonInfo(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const name = start.toLocaleString('en', { month: 'long', year: 'numeric' }).toUpperCase();
  const days = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000));
  return { name, days, id: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}` };
}
export const seasonLabel = (id: string) => {
  const [y, m] = id.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en', { month: 'short', year: 'numeric' }).toUpperCase();
};

// ------------------------------------------------------------------ clans
export interface ClanMember {
  name: string;
  kills: number;
  matches: number;
}
export interface Clan {
  tag: string;
  name: string;
  owner: string;
  mine: boolean;
  members: ClanMember[];
}
export const fetchClan = async (tag?: string) => (await rpc<{ clan: Clan | null }>('lb_clan_info', { p_token: account.get().token || null, p_tag: tag ?? null })).clan;
export interface ClanHit {
  tag: string;
  name: string;
  owner: string | null;
  members: number;
  mine: boolean;
}
/** Clans whose tag or name contains the text; the biggest ones for an empty text. */
export const searchClans = (query: string) => rpc<ClanHit[]>('lb_clan_search', { p_query: query, p_token: account.get().token || null });
export async function createClan(tag: string, name: string) {
  const r = await rpc<{ tag: string }>('lb_clan_create', { p_token: account.get().token, p_tag: tag.trim(), p_name: name.trim() });
  account.set({ tag: r.tag });
}
export async function joinClan(tag: string) {
  await rpc('lb_clan_join', { p_token: account.get().token, p_tag: tag.trim() });
  account.set({ tag: tag.trim().toUpperCase() });
}
export async function leaveClan() {
  await rpc('lb_clan_leave', { p_token: account.get().token });
  account.set({ tag: '' });
}
export const kickMember = (name: string) => rpc('lb_clan_kick', { p_token: account.get().token, p_name: name });
export interface ClanRow {
  rank: number;
  tag: string;
  name: string;
  value: number;
  members: number;
  mine: boolean;
}
export const fetchClanBoard = (metric: Metric, period: Period) =>
  rpc<ClanRow[]>('lb_clan_board', { p_metric: metric, p_period: period, p_token: account.get().token || null });

export async function register(name: string, email: string, pass: string) {
  signedIn(await rpc<{ name: string; token: string }>('lb_signup', { p_name: name.trim(), p_email: email.trim(), p_pass: pass }));
}

// ------------------------------------------------------------------ saved progress
export const fetchProgress = () => rpc<{ progress: Record<string, unknown> | null; email: string | null }>('lb_progress_get', { p_token: account.get().token });
export const storeProgress = (data: Record<string, unknown>) => rpc('lb_progress_set', { p_token: account.get().token, p_data: data });
export async function login(name: string, pass: string) {
  signedIn(await rpc<{ name: string; token: string }>('lb_login', { p_name: name.trim(), p_pass: pass }));
}
/** Emails a link that proves the address is the player's. Never says whether an account with it exists. */
export async function sendResetLink(email: string) {
  if (!accountsAvailable) throw new AccountError('NETWORK');
  let res: Response;
  try {
    const back = encodeURIComponent(location.origin + location.pathname);
    res = await fetch(`${URL}/auth/v1/otp?redirect_to=${back}`, {
      method: 'POST',
      headers: { apikey: KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), create_user: true }),
    });
  } catch {
    throw new AccountError('NETWORK');
  }
  if (res.ok) return;
  const code = ((await res.json().catch(() => ({}))) as { error_code?: string }).error_code ?? '';
  throw new AccountError(res.status === 429 ? 'MAIL_LIMIT' : code === 'email_address_invalid' || code === 'validation_failed' ? 'BAD_EMAIL' : 'MAIL_OFF');
}
/** New password, with the proof from the link. Signs out every other device. */
export async function resetPassword(proof: string, pass: string) {
  signedIn(await rpc<{ name: string; token: string }>('lb_reset', { p_pass: pass }, proof));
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
export type Period = 'season' | 'week' | 'all' | 'friends';
export interface BoardRow {
  rank: number;
  name: string;
  tag: string | null;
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

// ------------------------------------------------------------------ profiles
export interface ProfileStats {
  matches: number;
  wins: number;
  kills: number;
  deaths: number;
  headshots: number;
  xp: number;
  wave: number;
  favMap: string | null;
  favMode: string | null;
}
export interface ProfileMatch {
  mode: string;
  map: string;
  kills: number;
  deaths: number;
  won: boolean;
  at: string;
}
export interface PlayerProfile {
  name: string;
  tag: string | null;
  avatar: string;
  color: string;
  motto: string;
  since: string;
  /** Stats are only sent to the player themself and to friends. */
  full: boolean;
  self: boolean;
  stats: ProfileStats | null;
  recent: ProfileMatch[] | null;
  awards: number;
}
export const fetchProfile = (name: string) => rpc<PlayerProfile>('lb_profile', { p_token: account.get().token || null, p_name: name });
export const saveProfile = (avatar: string, color: string, motto: string) =>
  rpc('lb_profile_set', { p_token: account.get().token, p_avatar: avatar, p_color: color, p_motto: motto });

// ------------------------------------------------------------------ weekly clan cup
export interface CupRow {
  rank: number;
  tag: string;
  name: string;
  points: number;
  matches: number;
  players: number;
  mine: boolean;
}
export interface Cup {
  week: string;
  ends: string;
  now: string;
  standings: CupRow[];
  winners: { week: string; tag: string; name: string; points: number }[];
  top: { name: string; points: number; matches: number }[];
}
/** The server sends null instead of an empty list (e.g. no clan: no top players). */
export const fetchCup = async (): Promise<Cup> => {
  const c = await rpc<Cup>('lb_cup', { p_token: account.get().token || null });
  return { ...c, standings: c.standings ?? [], winners: c.winners ?? [], top: c.top ?? [] };
};
export const fetchCupWins = () => rpc<Record<string, number>>('lb_cup_wins', {});
