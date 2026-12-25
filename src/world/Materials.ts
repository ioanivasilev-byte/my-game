import * as THREE from 'three';
import { assets } from '../assets/AssetManager';
import type { TextureSetId } from '../assets/manifest';
import type { Surface } from '../core/types';

export interface MatDef {
  material: THREE.Material;
  /** Meters per texture repeat for world-space UVs. */
  scale: number;
  surface: Surface;
}

const lib = new Map<string, MatDef>();

function pbr(set: TextureSetId, opts: { color?: THREE.ColorRepresentation; normalScale?: number; roughness?: number; metalness?: number; envMapIntensity?: number } = {}) {
  const t = assets.tex(set);
  return new THREE.MeshStandardMaterial({
    map: t.map,
    normalMap: t.normal,
    normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
    aoMap: t.arm,
    aoMapIntensity: 0.9,
    roughnessMap: t.arm,
    metalnessMap: t.arm,
    roughness: opts.roughness ?? 1,
    metalness: opts.metalness ?? 1,
    color: opts.color ?? 0xffffff,
    envMapIntensity: opts.envMapIntensity ?? 1,
  });
}

function def(key: string, material: THREE.Material, scale: number, surface: Surface) {
  material.name = key;
  lib.set(key, { material, scale, surface });
}

/** Build the world material library. Requires assets to be loaded. */
export function initMaterials() {
  if (lib.size) return;
  def('concrete', pbr('concrete_wall_008', { color: 0xc8c4bc }), 3, 'concrete');
  def('concreteDark', pbr('concrete_wall_008', { color: 0x8a8780 }), 3, 'concrete');
  def('panelGrey', pbr('concrete_panels', { color: 0xd8d6d0 }), 6, 'concrete');
  def('panelBeige', pbr('concrete_panels', { color: 0xe6d6b8 }), 6, 'concrete');
  def('panelBlue', pbr('concrete_panels', { color: 0xa9b8c4 }), 6, 'concrete');
  def('brick', pbr('brick_wall_02', { color: 0xe0d0c4 }), 2.2, 'concrete');
  def('brickDark', pbr('brick_wall_02', { color: 0x8c7468 }), 2.2, 'concrete');
  def('asphalt', pbr('asphalt_02', { color: 0x9a9a9a }), 5, 'asphalt');
  def('pavers', pbr('concrete_pavers_02', { color: 0xbab6ae }), 2.5, 'concrete');
  def('floorConcrete', pbr('concrete_floor_worn_001', { color: 0xb5b0a8 }), 3, 'concrete');
  def('floorDamaged', pbr('concrete_floor_damaged_01', { color: 0xb0aca4 }), 3, 'concrete');
  def('plaster', pbr('damaged_plaster', { color: 0xd8d2c4 }), 2.5, 'concrete');
  def('plasterGreen', pbr('damaged_plaster', { color: 0x9fb2a0 }), 2.5, 'concrete');
  def('plasterBlue', pbr('damaged_plaster', { color: 0x9aaab8 }), 2.5, 'concrete');
  def('plasterYellow', pbr('damaged_plaster', { color: 0xd8c890 }), 2.5, 'concrete');
  def('corrugated', pbr('corrugated_iron_02', { color: 0xb8b8b4 }), 3, 'metal');
  def('corrugatedRed', pbr('corrugated_iron_02', { color: 0xa86858 }), 3, 'metal');
  def('rust', pbr('green_metal_rust', {}), 2, 'metal');
  def('wood', pbr('old_wood_floor', { color: 0xc0b0a0 }), 2.5, 'wood');
  def('tiles', pbr('dirty_tiles', {}), 1.6, 'tile');
  def('shutter', pbr('painted_metal_shutter', { color: 0xbbbbbb }), 3, 'metal');
  def('metalPlate', pbr('metal_plate', { color: 0x9a9a9a }), 2, 'metal');
  def('gravel', pbr('gravel_floor', { color: 0xa09a90 }), 3, 'gravel');
  // clean snow: the relief of the scan without its dirty patches
  const snow = pbr('snow_02', { color: 0xdfe6ee, roughness: 0.82 }) as THREE.MeshStandardMaterial;
  snow.map = null;
  snow.normalScale.setScalar(0.4);
  def('snow', snow, 4, 'dirt');
  def('water', new THREE.MeshStandardMaterial({ color: 0x1a2a30, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.1 }), 1, 'dirt');

  def('darkMetal', new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.55, metalness: 0.85 }), 1, 'metal');
  def('paintedMetal', new THREE.MeshStandardMaterial({ color: 0x3c4a3e, roughness: 0.6, metalness: 0.5 }), 1, 'metal');
  def('shipWhite', new THREE.MeshStandardMaterial({ color: 0xc9c7be, roughness: 0.5, metalness: 0.15 }), 1, 'metal');
  def('shipBuff', new THREE.MeshStandardMaterial({ color: 0xb58a45, roughness: 0.55, metalness: 0.15 }), 1, 'metal');
  def('metroSkin', new THREE.MeshStandardMaterial({ color: 0xb9c0bd, roughness: 0.55, metalness: 0.3 }), 1, 'metal');
  def('metroLining', new THREE.MeshStandardMaterial({ color: 0x9d9a86, roughness: 0.7, metalness: 0.05 }), 1, 'metal');
  def('frame', new THREE.MeshStandardMaterial({ color: 0x5b4f44, roughness: 0.75, metalness: 0.05 }), 1, 'wood');
  def('frameWhite', new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.6, metalness: 0.05 }), 1, 'wood');
  def('interior', new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 1, metalness: 0 }), 1, 'concrete');
  def('char', new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.95, metalness: 0.3 }), 1, 'metal');
  def('rubber', new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9, metalness: 0 }), 1, 'dirt');
  def('rail', new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.35, metalness: 0.95 }), 1, 'metal');
  def('curb', pbr('concrete_wall_008', { color: 0xa6a39d }), 1.5, 'concrete');
  def('dirt', pbr('gravel_floor', { color: 0x6e6252 }), 4, 'dirt');
  def('roadPaint', new THREE.MeshStandardMaterial({ color: 0xcfcab8, roughness: 0.85, metalness: 0 }), 1, 'asphalt');
  def('puddle', new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.06, metalness: 0.0, envMapIntensity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 1, 'asphalt');
  def('glass', new THREE.MeshPhysicalMaterial({
    color: 0x8fa3a8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35,
    envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide,
  }), 1, 'glass');
  def('windowDark', new THREE.MeshStandardMaterial({ color: 0x0d1012, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.2 }), 1, 'glass');
}

export function mat(key: string): MatDef {
  const m = lib.get(key);
  if (!m) throw new Error('Unknown material ' + key);
  return m;
}

export function allMaterials() {
  return [...lib.values()].map((d) => d.material);
}
