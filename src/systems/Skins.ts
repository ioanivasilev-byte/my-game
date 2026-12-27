import type { Gear, SoldierLook } from '../enemies/SoldierModel';
import type { HatKind } from '../enemies/Headgear';
import { settings } from '../core/Settings';
import { OPERATORS, operatorById, type OperatorDef } from './Operators';

/** Clothes and gear an operator can wear. Everything here is only for looks. */
interface Item<T extends string> {
  id: T;
  name: string;
  level: number;
}
export type OutfitId = 'own' | 'black' | 'woodland' | 'urban' | 'desert' | 'fleck' | 'arctic' | 'tiger' | 'crimson' | 'champion';
export const OUTFITS: (Item<OutfitId> & { camo: string[]; pattern?: 'digital' | 'tiger' | 'fleck' })[] = [
  { id: 'own', name: 'STANDARD', level: 1, camo: [] },
  { id: 'black', name: 'BLACK OPS', level: 1, camo: ['#26282b', '#1b1d1f', '#34373b', '#141516'] },
  { id: 'woodland', name: 'WOODLAND', level: 1, camo: ['#56603a', '#33401f', '#6a4e30', '#1d1f16'] },
  { id: 'urban', name: 'URBAN DIGITAL', level: 2, camo: ['#7f858b', '#565c62', '#34383d', '#a4aab0'], pattern: 'digital' },
  { id: 'desert', name: 'DESERT DIGITAL', level: 3, camo: ['#c2a878', '#a68a5c', '#8a6c46', '#d8c7a0'], pattern: 'digital' },
  { id: 'fleck', name: 'FOREST FLECK', level: 5, camo: ['#77794f', '#4d5a34', '#6e4a30', '#1a1c17'], pattern: 'fleck' },
  { id: 'arctic', name: 'ARCTIC', level: 7, camo: ['#b4babe', '#98a2a9', '#76828a', '#cbd0d2'] },
  { id: 'tiger', name: 'TIGER STRIPE', level: 9, camo: ['#7d7a4c', '#2a2c1c', '#4f5a30', '#a59a68'], pattern: 'tiger' },
  { id: 'crimson', name: 'CRIMSON', level: 12, camo: ['#3a1c1f', '#24191a', '#5e2226', '#141213'] },
  { id: 'champion', name: 'BLACK GOLD', level: 15, camo: ['#1b1a18', '#0f0f10', '#7e6126', '#b58a35'], pattern: 'tiger' },
];
export type HeadId = 'helmet1' | 'helmet2' | HatKind;
export const HEADS: Item<HeadId>[] = [
  { id: 'helmet1', name: 'COMBAT HELMET', level: 1 },
  { id: 'helmet2', name: 'NETTED HELMET', level: 1 },
  { id: 'cap', name: 'FIELD CAP', level: 1 },
  { id: 'beanie', name: 'WOOL CAP', level: 1 },
  { id: 'boonie', name: 'BOONIE HAT', level: 2 },
  { id: 'beret', name: 'BERET', level: 4 },
  { id: 'visor', name: 'FACE SHIELD', level: 6 },
];
export type FaceId = 'none' | 'gaiter' | 'balaclava' | 'scarf' | 'gasmask';
export const FACES: Item<FaceId>[] = [
  { id: 'none', name: 'UNCOVERED', level: 1 },
  { id: 'gaiter', name: 'NECK MASK', level: 1 },
  { id: 'balaclava', name: 'BALACLAVA', level: 1 },
  { id: 'scarf', name: 'SCARF', level: 1 },
  { id: 'gasmask', name: 'GAS MASK', level: 8 },
];
export type EyesId = 'none' | 'glasses' | 'goggles';
export const EYES: Item<EyesId>[] = [
  { id: 'none', name: 'NOTHING', level: 1 },
  { id: 'glasses', name: 'BALLISTIC GLASSES', level: 1 },
  { id: 'goggles', name: 'HELMET GOGGLES', level: 1 },
];
export type ExtraId = Extract<Gear, 'nvg' | 'headset' | 'pack' | 'radio' | 'admin' | 'holster' | 'dump' | 'knees'>;
export const EXTRAS: Item<ExtraId>[] = [
  { id: 'nvg', name: 'NIGHT VISION', level: 1 },
  { id: 'headset', name: 'HEADSET', level: 1 },
  { id: 'pack', name: 'BACKPACK', level: 1 },
  { id: 'radio', name: 'RADIO', level: 1 },
  { id: 'admin', name: 'CHEST POUCH', level: 1 },
  { id: 'holster', name: 'HOLSTER', level: 1 },
  { id: 'dump', name: 'DUMP POUCH', level: 1 },
  { id: 'knees', name: 'KNEE PADS', level: 1 },
];

export type GloveId = 'none' | 'tactical' | 'coyote' | 'half' | 'crimson' | 'winter' | 'goldline';
export const GLOVES: Item<GloveId>[] = [
  { id: 'none', name: 'BARE HANDS', level: 1 },
  { id: 'tactical', name: 'TACTICAL', level: 1 },
  { id: 'half', name: 'HALF-FINGER', level: 1 },
  { id: 'coyote', name: 'COYOTE', level: 2 },
  { id: 'winter', name: 'WINTER', level: 4 },
  { id: 'crimson', name: 'CRIMSON', level: 8 },
  { id: 'goldline', name: 'BLACK GOLD', level: 14 },
];
export type WatchId = 'field' | 'digital' | 'diver' | 'pilot' | 'gold' | 'none';
export const WATCHES: Item<WatchId>[] = [
  { id: 'field', name: 'FIELD', level: 1 },
  { id: 'digital', name: 'DIGITAL', level: 1 },
  { id: 'pilot', name: 'PILOT', level: 3 },
  { id: 'diver', name: 'DIVER', level: 5 },
  { id: 'gold', name: 'GOLD', level: 12 },
  { id: 'none', name: 'NO WATCH', level: 1 },
];
export type SleeveId = 'rolled' | 'long' | 'tight' | 'ink';
export const SLEEVES: Item<SleeveId>[] = [
  { id: 'rolled', name: 'ROLLED UP', level: 1 },
  { id: 'long', name: 'FULL LENGTH', level: 1 },
  { id: 'tight', name: 'BLACK BASE LAYER', level: 1 },
  { id: 'ink', name: 'TATTOOED ARMS', level: 6 },
];
/** What each operator has on the hands and wrists out of the box. */
const HANDS: Record<string, { gloves: GloveId; watch: WatchId; sleeve: SleeveId }> = {
  wraith: { gloves: 'none', watch: 'field', sleeve: 'rolled' },
  nomad: { gloves: 'half', watch: 'field', sleeve: 'long' },
  viper: { gloves: 'tactical', watch: 'digital', sleeve: 'rolled' },
  atlas: { gloves: 'tactical', watch: 'field', sleeve: 'tight' },
};

export interface Skin {
  outfit: OutfitId;
  head: HeadId;
  face: FaceId;
  eyes: EyesId;
  extras: ExtraId[];
  gloves: GloveId;
  watch: WatchId;
  sleeve: SleeveId;
}

const hasShell = (h: HeadId) => h === 'helmet1' || h === 'helmet2' || h === 'visor';
/** Why something cannot be worn with the rest, or null. */
export function clash(s: Skin, kind: 'eyes' | 'extras', id: string): string | null {
  if ((id === 'goggles' || id === 'nvg') && (!hasShell(s.head) || s.head === 'visor')) return 'NEEDS A HELMET';
  if (kind === 'eyes' && id === 'glasses' && s.face === 'gasmask') return 'NOT WITH A GAS MASK';
  if (id === 'goggles' && s.extras.includes('nvg')) return 'NOT WITH NIGHT VISION';
  return null;
}

/** What the operator wears out of the box. */
export function ownSkin(op: OperatorDef): Skin {
  const g = op.look.gear, pick = <T extends string>(list: Item<T>[], or: T) => list.find((i) => i.id !== 'none' && g.includes(i.id as Gear))?.id ?? or;
  return { outfit: 'own', head: pick(HEADS, 'helmet1'), face: pick(FACES, 'none'), eyes: pick(EYES, 'none'), extras: EXTRAS.filter((e) => g.includes(e.id)).map((e) => e.id), ...(HANDS[op.id] ?? HANDS.wraith) };
}
const has = <T extends string>(list: Item<T>[], id: unknown, or: T) => (list.some((i) => i.id === id) ? (id as T) : or);
/** Saved data and data from other players both pass through here. */
function clean(op: OperatorDef, s: Partial<Record<keyof Skin, unknown>> | undefined): Skin {
  const o = ownSkin(op);
  if (!s) return o;
  return {
    outfit: has(OUTFITS, s.outfit, o.outfit), head: has(HEADS, s.head, o.head), face: has(FACES, s.face, o.face), eyes: has(EYES, s.eyes, o.eyes),
    extras: Array.isArray(s.extras) ? EXTRAS.filter((e) => (s.extras as unknown[]).includes(e.id)).map((e) => e.id) : o.extras,
    gloves: has(GLOVES, s.gloves, o.gloves), watch: has(WATCHES, s.watch, o.watch), sleeve: has(SLEEVES, s.sleeve, o.sleeve),
  };
}
export const skinOf = (id: string) => clean(operatorById(id), settings.get().skins[id] as Partial<Skin> | undefined);
export function setSkin(id: string, patch: Partial<Skin>) {
  settings.set({ skins: { ...settings.get().skins, [id]: { ...skinOf(id), ...patch } } });
}
export function resetSkin(id: string) {
  const skins = { ...settings.get().skins };
  delete skins[id];
  settings.set({ skins });
}

/** The operator with this skin on. */
export function dressed(op: OperatorDef, s: Skin): SoldierLook {
  const out = OUTFITS.find((o) => o.id === s.outfit)!;
  const gear: Gear[] = [];
  const hat = s.head === 'helmet1' || s.head === 'helmet2' ? undefined : s.head;
  if (!hat) gear.push(s.head as Gear);
  else if (hat === 'visor') gear.push('helmet1');
  if (hasShell(s.head) && (s.face === 'none' || s.face === 'scarf')) gear.push('strap');
  if (s.face === 'gasmask') gear.push('balaclava');
  else if (s.face !== 'none') gear.push(s.face);
  if (s.eyes !== 'none' && !clash(s, 'eyes', s.eyes)) gear.push(s.eyes);
  for (const e of s.extras) if (!clash(s, 'extras', e)) gear.push(e);
  return { ...op.look, gear, hat, mask: s.face === 'gasmask', scheme: s.outfit === 'own' ? op.look.scheme : s.outfit, camo: s.outfit === 'own' ? op.look.camo : out.camo, pattern: out.pattern, hands: { gloves: s.gloves, watch: s.watch, sleeve: s.sleeve } };
}

/** One string for the operator and the skin, as sent to the other players. */
export function myOperatorCode() {
  const id = settings.get().operator, s = skinOf(id);
  return [id, s.outfit, s.head, s.face, s.eyes, s.extras.join('.'), s.gloves, s.watch, s.sleeve].join('~');
}
export function lookFromCode(code: unknown): SoldierLook {
  const [id, outfit, head, face, eyes, extras, gloves, watch, sleeve] = String(code ?? '').slice(0, 200).split('~');
  const op = OPERATORS.find((o) => o.id === id) ?? OPERATORS[0];
  return dressed(op, clean(op, outfit ? { outfit, head, face, eyes, extras: (extras ?? '').split('.'), gloves, watch, sleeve } : undefined));
}
export const myLook = () => lookFromCode(myOperatorCode());
