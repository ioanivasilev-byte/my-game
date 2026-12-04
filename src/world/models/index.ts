import * as THREE from 'three';
import type { BuildingType } from '../../game/types';
import { ModelBuilder } from './builder';
import { HOUSE_STYLES, manor, townHouse } from './houses';
import * as S from './structures';

/** Which visual template a building uses (levels and variants can change the model). */
export function modelKey(type: BuildingType, level: number, variant: number): string {
  switch (type) {
    case 'house':
      return level >= 3 ? 'house-manor' : level === 2 ? 'house-town' : `house-${variant % HOUSE_STYLES.length}`;
    case 'townhall':
      return `townhall-${level}`;
    case 'castle':
      return `castle-${level}`;
    case 'school':
      return `school-${level}`;
    case 'stall':
      return `stall-${variant % 4}`;
    default:
      return type;
  }
}

function buildTemplate(key: string): THREE.Group {
  const b = new ModelBuilder();
  const [type, arg] = key.split('-');
  const n = Number(arg);
  switch (type) {
    case 'house':
      if (arg === 'manor') manor(b);
      else if (arg === 'town') townHouse(b);
      else HOUSE_STYLES[n](b);
      break;
    case 'townhall':
      S.townHall(b, n);
      break;
    case 'castle':
      S.castle(b, n);
      break;
    case 'school':
      S.school(b, n);
      break;
    case 'stall':
      S.stall(b, n);
      break;
    case 'farm':
      S.farm(b);
      break;
    case 'sawmill':
      S.sawmill(b);
      break;
    case 'quarry':
      S.quarry(b);
      break;
    case 'warehouse':
      S.warehouse(b);
      break;
    case 'market':
      S.market(b);
      break;
    case 'bakery':
      S.bakery(b);
      break;
    case 'workshop':
      S.workshop(b);
      break;
    case 'windmill':
      S.windmill(b);
      break;
    case 'port':
      S.port(b);
      break;
    case 'road':
      S.road(b);
      break;
    case 'plaza':
      S.plaza(b);
      break;
    case 'well':
      S.well(b);
      break;
    case 'lantern':
      S.lantern(b);
      break;
    case 'fence':
      S.fence(b);
      break;
    case 'fountain':
      S.fountain(b);
      break;
    default:
      b.block('stone', 1, 1, 1, 0, 0, 0);
  }
  const flat = type === 'road' || type === 'plaza';
  return b.build(!flat);
}

const templates = new Map<string, THREE.Group>();

export function getTemplate(key: string): THREE.Group {
  let t = templates.get(key);
  if (!t) {
    t = buildTemplate(key);
    templates.set(key, t);
  }
  return t;
}

/** A new instance sharing geometry and materials with the cached template. */
export function instantiate(type: BuildingType, level: number, variant: number): THREE.Group {
  const t = getTemplate(modelKey(type, level, variant));
  const g = t.clone(true);
  g.userData = { ...t.userData };
  return g;
}

/** Warm the template cache gradually to avoid hitches when building. */
export function prewarm(keys: string[]) {
  let i = 0;
  const step = () => {
    if (i >= keys.length) return;
    getTemplate(keys[i++]);
    setTimeout(step, 30);
  };
  step();
}
