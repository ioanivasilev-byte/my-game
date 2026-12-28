import type * as THREE from 'three';
import type { Ctx } from './Structures';
import { buildCity, type CityInfo } from './CityMap';
import { buildRailDepot } from './RailDepot';
import { buildMetro } from './MetroMap';
import { buildPort } from './PortMap';
import { buildWinter } from './WinterMap';
import { buildAirport } from './AirportMap';
import { buildRange } from './RangeMap';
import { buildMedina } from './MedinaMap';
import { buildPass } from './PassMap';
import { buildValley } from './ValleyMap';
import type { ThemeId } from '../assets/manifest';
import type { TreeSet } from './Trees';

export type MapId = 'city' | 'depot' | 'metro' | 'port' | 'winter' | 'airport' | 'medina' | 'pass' | 'valley' | 'range';

interface MapDef { theme?: ThemeId; trees: TreeSet[]; id: MapId; name: string; desc: string; build: (ctx: Ctx, decor: THREE.Group) => CityInfo }

export const MAPS: MapDef[] = [
  { id: 'city', trees: ['autumn', 'shrub'], name: 'ABANDONED CITY', desc: 'Panel blocks, a boulevard, an underpass and a factory district. Large, many routes.', build: buildCity },
  { id: 'depot', trees: ['autumn', 'shrub'], name: 'RAIL DEPOT', desc: 'Freight yard full of wagons, a footbridge, a locomotive shed and a loading dock. Tighter, faster.', build: buildRailDepot },
  { id: 'metro', trees: ['autumn', 'shrub'], name: 'METRO', desc: 'Abandoned underground station: platforms, a stranded train, dark tunnels, and the square above it.', build: buildMetro },
  { id: 'port', trees: ['autumn', 'shrub'], name: 'PORT', desc: 'Cargo harbour: a moored ship with a playable deck and bridge, a gantry crane, container lanes and a warehouse.', build: buildPort },
  { id: 'winter', trees: ['firsnow', 'autumn'], name: 'WINTER BASE', desc: 'Snowed-in mountain radar station: barracks, a command bunker, the radar hill and a vehicle hangar. Falling snow.', build: buildWinter },
  { id: 'airport', trees: ['autumn', 'shrub'], name: 'OLD AIRPORT', desc: 'Closed regional airport: a two-storey terminal, a stranded airliner you can board and cross, the control tower and a hangar.', build: buildAirport },
  { id: 'medina', trees: ['shrub', 'autumn'], name: 'MEDINA', theme: 'desert', desc: 'Moroccan old town in the desert: a souk under awnings, courtyard houses with roof terraces, a dye works, a kasbah and an oasis.', build: buildMedina },
  { id: 'pass', trees: ['fir', 'shrub'], name: 'MOUNTAIN PASS', theme: 'alpine', desc: 'High pass with real slopes: a gorge with two bridges, a stone hamlet, a mountain hut, a sawmill and pine woods.', build: buildPass },
  { id: 'valley', trees: ['fir', 'leaf', 'shrub'], name: 'RIVER VALLEY', theme: 'alpine', desc: 'Meadows on both sides of a river you can wade: an old stone bridge, a water mill, a farm and a castle ruin.', build: buildValley },
];
/** The training ground: only reached from the TRAINING page. */
export const TRAINING_MAP: MapDef = { id: 'range', trees: ['autumn', 'shrub'], name: 'TRAINING GROUND', desc: 'Firing line and obstacle lane.', build: buildRange };
export const mapInfo = (id: string) => (id === 'range' ? TRAINING_MAP : (MAPS.find((m) => m.id === id) ?? MAPS[0]));
