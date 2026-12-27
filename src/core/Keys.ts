import { IS_TOUCH } from './Device';
import { settings } from './Settings';

/**
 * Key bindings. The game asks for fixed codes ("KeyF" is always "interact"); this table says which physical
 * key or mouse button stands for each of them. Mouse buttons are written Mouse0, Mouse1, ...
 */
export interface KeyAction {
  /** The code the game asks for, and the default key. */
  code: string;
  name: string;
  /** More default keys for the same thing, until the player picks one. */
  alt?: string[];
}
export const KEY_GROUPS: { title: string; actions: KeyAction[] }[] = [
  {
    title: 'MOVEMENT',
    actions: [
      { code: 'KeyW', name: 'FORWARD' },
      { code: 'KeyS', name: 'BACK' },
      { code: 'KeyA', name: 'LEFT' },
      { code: 'KeyD', name: 'RIGHT' },
      { code: 'ShiftLeft', name: 'SPRINT', alt: ['ShiftRight'] },
      { code: 'KeyC', name: 'CROUCH / SLIDE', alt: ['ControlLeft', 'ControlRight'] },
      { code: 'Space', name: 'JUMP / VAULT' },
      { code: 'KeyZ', name: 'PRONE' },
    ],
  },
  {
    title: 'COMBAT',
    actions: [
      { code: 'Mouse0', name: 'FIRE' },
      { code: 'Mouse2', name: 'AIM' },
      { code: 'KeyR', name: 'RELOAD' },
      { code: 'Digit1', name: 'PRIMARY WEAPON' },
      { code: 'Digit2', name: 'SECONDARY WEAPON' },
      { code: 'KeyQ', name: 'LAST WEAPON' },
      { code: 'KeyV', name: 'KNIFE' },
      { code: 'KeyG', name: 'LETHAL', alt: ['Digit3'] },
      { code: 'KeyH', name: 'TACTICAL' },
      { code: 'KeyI', name: 'INSPECT WEAPON' },
    ],
  },
  {
    title: 'EQUIPMENT & TEAM',
    actions: [
      { code: 'KeyF', name: 'INTERACT / BUY' },
      { code: 'KeyX', name: 'DRONE' },
      { code: 'KeyT', name: 'WEAPON LIGHT' },
      { code: 'KeyN', name: 'NIGHT VISION' },
      { code: 'Digit4', name: 'UAV' },
      { code: 'Digit5', name: 'AIRSTRIKE' },
      { code: 'Digit6', name: 'ATTACK HELI' },
      { code: 'Tab', name: 'SCOREBOARD' },
      { code: 'KeyB', name: 'PUSH TO TALK' },
    ],
  },
];
const ACTIONS = KEY_GROUPS.flatMap((g) => g.actions);
/** Keys the browser or the menus need. */
const RESERVED = new Set(['Escape', 'Enter', 'NumpadEnter', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ContextMenu']);

let of: Record<string, string> | null = null;
let from: Map<string, string> = new Map();
/** Physical key -> code the game asks for. A key picked by the player always wins over a default. */
function table() {
  const binds = settings.get().keys;
  if (of === binds) return from;
  of = binds;
  from = new Map();
  for (const a of ACTIONS) if (binds[a.code]) from.set(binds[a.code], a.code);
  for (const a of ACTIONS) if (!binds[a.code]) for (const c of [a.code, ...(a.alt ?? [])]) if (!from.has(c)) from.set(c, a.code);
  return from;
}

/** What a physical key or mouse button means in the game, or '' for nothing. */
export const logicalKey = (physical: string) => table().get(physical) ?? '';
/** The key now standing for an action. */
export const boundKey = (code: string) => settings.get().keys[code] || code;

export const canBind = (physical: string) => !!physical && !RESERVED.has(physical);
/** Give an action a new key. If another action had it, the two swap. */
export function bindKey(code: string, physical: string) {
  if (!canBind(physical)) return;
  const keys = { ...settings.get().keys };
  const before = boundKey(code);
  for (const a of ACTIONS) if (a.code !== code && boundKey(a.code) === physical) keys[a.code] = before;
  keys[code] = physical;
  for (const a of ACTIONS) if (keys[a.code] === a.code) delete keys[a.code];
  settings.set({ keys });
}
export const resetKeys = () => settings.set({ keys: {} });

const NAMES: Record<string, string> = {
  Space: 'SPACE', Tab: 'TAB', ShiftLeft: 'SHIFT', ShiftRight: 'R SHIFT', ControlLeft: 'CTRL', ControlRight: 'R CTRL', AltLeft: 'ALT', AltRight: 'R ALT', CapsLock: 'CAPS', Backspace: 'BACKSPACE',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'LEFT MOUSE', Mouse1: 'MIDDLE MOUSE', Mouse2: 'RIGHT MOUSE', Mouse3: 'MOUSE 4', Mouse4: 'MOUSE 5',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\',
};
export const physicalName = (c: string) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
/** Name of the key for an action, as printed on it. */
export const keyName = (code: string) => physicalName(boundKey(code));

const TOUCH_NAMES: Record<string, string> = { KeyF: 'USE', KeyR: 'RELOAD' };
/** Put the player's own keys into a text: "[F] BUY" becomes "[E] BUY", or names the button on a phone; {KeyF} becomes E. */
export const withKeys = (text: string) =>
  text.replace(/\{(\w+)\}/g, (_, code: string) => keyName(code)).replace(/\[([A-Z0-9])\]/g, (_, k: string) => {
    const code = (k >= '0' && k <= '9' ? 'Digit' : 'Key') + k;
    return `[${IS_TOUCH ? (TOUCH_NAMES[code] ?? k) : keyName(code)}]`;
  });
