import * as THREE from 'three';
import { getTextures, type TextureName } from './textures';

export type MatName =
  | TextureName
  | 'glass'
  | 'gold'
  | 'water'
  | 'leaves'
  | 'cloth'
  | 'lampGlow'
  | 'rope'
  | 'sail';

let mats: Record<MatName, THREE.MeshStandardMaterial> | null = null;

export function getMaterials(): Record<MatName, THREE.MeshStandardMaterial> {
  if (mats) return mats;
  const t = getTextures();
  const pbr = (name: TextureName, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ ...t[name], normalScale: new THREE.Vector2(1, 1), ...extra });
  mats = {
    stone: pbr('stone'),
    stoneLight: pbr('stoneLight'),
    brick: pbr('brick'),
    brickDark: pbr('brickDark'),
    plaster: pbr('plaster'),
    plasterWarm: pbr('plasterWarm'),
    timber: pbr('timber'),
    planks: pbr('planks'),
    roofRed: pbr('roofRed'),
    roofBrown: pbr('roofBrown'),
    slate: pbr('slate', { metalness: 0.05 }),
    cobble: pbr('cobble'),
    flagstone: pbr('flagstone'),
    crop: pbr('crop'),
    clothRed: pbr('clothRed', { side: THREE.DoubleSide }),
    clothGreen: pbr('clothGreen', { side: THREE.DoubleSide }),
    soil: pbr('soil'),
    iron: pbr('iron', { metalness: 0.75, color: new THREE.Color('#9a9a9a') }),
    hay: pbr('hay'),
    glass: new THREE.MeshStandardMaterial({ color: '#2a3640', roughness: 0.08, metalness: 0.6, envMapIntensity: 1.4 }),
    gold: new THREE.MeshStandardMaterial({ color: '#c9a043', roughness: 0.3, metalness: 0.9 }),
    water: new THREE.MeshStandardMaterial({ color: '#2d5a66', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 }),
    leaves: new THREE.MeshStandardMaterial({ color: '#3d5a2a', roughness: 0.9 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#7a2a22', roughness: 0.95, side: THREE.DoubleSide }),
    lampGlow: new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb347', emissiveIntensity: 1.2, roughness: 0.4 }),
    rope: new THREE.MeshStandardMaterial({ color: '#8a7550', roughness: 1 }),
    sail: new THREE.MeshStandardMaterial({ color: '#e4dcc6', roughness: 0.95, side: THREE.DoubleSide }),
  };
  return mats;
}
