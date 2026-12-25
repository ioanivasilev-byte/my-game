import { settings, type GameSettings } from '../core/Settings';
import { profile, blankProfile, rollDaily, type Profile } from '../systems/Progression';
import { account, fetchProgress, storeProgress } from './Account';

/**
 * Keeps level, unlocks and loadout with the account, so that they are there on every device.
 * Signing in takes whichever side is further along; afterwards every change is sent up.
 */
const LOADOUT = ['operator', 'skins', 'primary', 'secondary', 'lethal', 'tactical'] as const satisfies readonly (keyof GameSettings)[];
/** Whose progress this browser holds: another person signing in here must not inherit it. */
const OWNER = 'blackout.progress.owner';

let synced = '';
let timer = 0;
let busy = false;

const snapshot = () => {
  const s = settings.get();
  return { v: 1, profile: profile.get(), loadout: Object.fromEntries(LOADOUT.map((k) => [k, s[k]])) };
};
let sent = '';

async function begin(token: string, name: string) {
  if (busy) return;
  busy = true;
  try {
    const remote = (await fetchProgress()).progress as { profile?: Partial<Profile>; loadout?: Partial<GameSettings> } | null;
    if (account.get().token !== token) return;
    let owner: string | null = null;
    try {
      owner = localStorage.getItem(OWNER);
      localStorage.setItem(OWNER, name);
    } catch {
      /* storage off */
    }
    const foreign = !!owner && owner !== name;
    if (remote?.profile && (foreign || (remote.profile.xp ?? 0) >= profile.get().xp)) {
      profile.set({ ...blankProfile(), ...remote.profile });
      const lo: Partial<GameSettings> = {};
      for (const k of LOADOUT) if (remote.loadout?.[k] !== undefined) Object.assign(lo, { [k]: remote.loadout[k] });
      settings.set(lo);
      sent = JSON.stringify(snapshot());
    } else if (foreign) profile.set(blankProfile());
    rollDaily();
    synced = token;
    queue();
  } catch {
    /* offline: tried again at the next change */
  } finally {
    busy = false;
  }
}

function queue() {
  window.clearTimeout(timer);
  timer = window.setTimeout(push, 3000);
}
async function push() {
  const { token, name } = account.get();
  if (!token) return;
  if (synced !== token) return void begin(token, name);
  const data = snapshot(), text = JSON.stringify(data);
  if (text === sent) return;
  try {
    await storeProgress(data);
    sent = text;
  } catch {
    /* sent with the next change */
  }
}

export function startProgressSync() {
  let last = '';
  const check = () => {
    const { token, name } = account.get();
    if (token === last) return;
    last = token;
    if (token) void begin(token, name);
  };
  account.subscribe(check);
  check();
  profile.subscribe(queue);
  settings.subscribe(queue);
}
