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
    case 'bridge':
      S.bridge(b);
      break;
    default:
      b.block('stone', 1, 1, 1, 0, 0, 0);
  }
  const flat = type === 'road' || type === 'plaza';
  return b.build(!flat);
}

const templates = new Map<string, THREE.Group>();
/** GLB models exported from Blender that replace procedural ones (see public/models/README.md). */
const overrides = new Map<string, THREE.Group>();

/**
 * Lazily loads `public/models/manifest.json` and the GLB files it lists.
 * Keys are model keys (e.g. "house-0", "townhall-2") or building types ("farm").
 * Resolves to the number of models loaded.
 */
export async function loadModelOverrides(): Promise<number> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models/manifest.json`);
    if (!res.ok) return 0;
    const manifest = (await res.json()) as Record<string, string | { file: string; scale?: number; y?: number }>;
    const entries = Object.entries(manifest).filter(([k]) => !k.startsWith('_'));
    if (!entries.length) return 0;
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    for (const [key, spec] of entries) {
      const o = typeof spec === 'string' ? { file: spec } : spec;
      try {
        const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${o.file}`);
        const g = new THREE.Group();
        gltf.scene.scale.setScalar(o.scale ?? 1);
        gltf.scene.position.y = o.y ?? 0;
        gltf.scene.traverse((m) => {
          if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true;
        });
        g.add(gltf.scene);
        const box = new THREE.Box3().setFromObject(g);
        g.userData = { smoke: [], lamps: [], top: box.max.y };
        overrides.set(key, g);
        templates.delete(key);
      } catch (e) {
        console.warn(`Model ${o.file} could not be loaded`, e);
      }
    }
    return overrides.size;
  } catch {
    return 0;
  }
}

export function getTemplate(key: string): THREE.Group {
  const o = overrides.get(key) ?? overrides.get(key.split('-')[0]);
  if (o) return o;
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
