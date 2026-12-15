import type * as THREE from 'three';
import type { Ctx } from './Structures';
import { buildCity, type CityInfo } from './CityMap';
import { buildRailDepot } from './RailDepot';

export type MapId = 'city' | 'depot';

export const MAPS: { id: MapId; name: string; desc: string; build: (ctx: Ctx, decor: THREE.Group) => CityInfo }[] = [
  { id: 'city', name: 'ABANDONED CITY', desc: 'Panel blocks, a boulevard, an underpass and a factory district. Large, many routes.', build: buildCity },
  { id: 'depot', name: 'RAIL DEPOT', desc: 'Freight yard full of wagons, a footbridge, a locomotive shed and a loading dock. Tighter, faster.', build: buildRailDepot },
];
export const mapInfo = (id: string) => MAPS.find((m) => m.id === id) ?? MAPS[0];
