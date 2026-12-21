import type * as THREE from 'three';
import type { Ctx } from './Structures';
import { buildCity, type CityInfo } from './CityMap';
import { buildRailDepot } from './RailDepot';
import { buildMetro } from './MetroMap';
import { buildPort } from './PortMap';
import { buildWinter } from './WinterMap';
import { buildAirport } from './AirportMap';

export type MapId = 'city' | 'depot' | 'metro' | 'port' | 'winter' | 'airport';

export const MAPS: { id: MapId; name: string; desc: string; build: (ctx: Ctx, decor: THREE.Group) => CityInfo }[] = [
  { id: 'city', name: 'ABANDONED CITY', desc: 'Panel blocks, a boulevard, an underpass and a factory district. Large, many routes.', build: buildCity },
  { id: 'depot', name: 'RAIL DEPOT', desc: 'Freight yard full of wagons, a footbridge, a locomotive shed and a loading dock. Tighter, faster.', build: buildRailDepot },
  { id: 'metro', name: 'METRO', desc: 'Abandoned underground station: platforms, a stranded train, dark tunnels, and the square above it.', build: buildMetro },
  { id: 'port', name: 'PORT', desc: 'Cargo harbour: a moored ship with a playable deck and bridge, a gantry crane, container lanes and a warehouse.', build: buildPort },
  { id: 'winter', name: 'WINTER BASE', desc: 'Snowed-in mountain radar station: barracks, a command bunker, the radar hill and a vehicle hangar. Falling snow.', build: buildWinter },
  { id: 'airport', name: 'OLD AIRPORT', desc: 'Closed regional airport: a two-storey terminal, a stranded airliner you can board and cross, the control tower and a hangar.', build: buildAirport },
];
export const mapInfo = (id: string) => MAPS.find((m) => m.id === id) ?? MAPS[0];
