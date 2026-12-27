import * as THREE from 'three';
import { Rng } from '../core/math';
import { assets } from '../assets/AssetManager';
import type { TextureSetId, ThemeId } from '../assets/manifest';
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

/** Surfaces of the landscape maps, made once their textures are there. */
export function initTheme(id: ThemeId) {
  if (id === 'desert' && !lib.has('clay')) {
    def('clay', pbr('rough_plaster_broken', { color: 0xf0d8c4 }), 3.4, 'concrete');
    def('clayRed', pbr('rough_plaster_broken', { color: 0xeab8a4 }), 3.4, 'concrete');
    def('clayPale', pbr('rough_plaster_broken', { color: 0xfff0dc }), 3.8, 'concrete');
    def('claySmooth', pbr('clay_plaster', { color: 0xffe2c0 }), 2.6, 'concrete');
    def('clayIn', pbr('clay_plaster', { color: 0xfff6e6, normalScale: 0.7 }), 2.6, 'concrete');
    def('clayBlue', pbr('damaged_plaster', { color: 0x7fb6ee, normalScale: 0.7 }), 2.6, 'concrete');
    def('sandstone', pbr('sandstone_blocks_08', { color: 0xf2cfa6 }), 2.4, 'concrete');
    def('terracotta', pbr('terracotta_floor_tiles', { color: 0xffc8a8 }), 2, 'tile');
    def('sand', pbr('dense_sand', { color: 0xf0c08c, normalScale: 0.8 }), 3, 'dirt');
    const tile = zelligeTexture();
    def('zellige', new THREE.MeshStandardMaterial({ map: tile, roughness: 0.28, metalness: 0 }), 0.9, 'tile');
    def('roofGreen', new THREE.MeshStandardMaterial({ color: 0x2f7a56, roughness: 0.35, metalness: 0 }), 1, 'tile');
    def('cedar', pbr('old_wood_floor', { color: 0xc4a888 }), 1.6, 'wood');
    (mat('cedar').material as THREE.MeshStandardMaterial).color.multiplyScalar(1.8);
    (mat('terracotta').material as THREE.MeshStandardMaterial).color.setRGB(1.9, 2.1, 1.7);
  }
  // the wood scan is very dark: in daylight it has to be lifted
  const lift = (keys: string[], k: number) => keys.forEach((q) => (mat(q).material as THREE.MeshStandardMaterial).color.multiplyScalar(k));
  if (id === 'alpine' && !lib.has('fieldstone')) {
    def('fieldstone', pbr('rustic_stone_wall', { color: 0xccd6de }), 2.4, 'concrete');
    def('fieldstoneDark', pbr('rustic_stone_wall', { color: 0x9aa4aa }), 2.4, 'concrete');
    def('roofTile', pbr('clay_roof_tiles_02', { color: 0xb4aca0 }), 2.6, 'tile');
    def('limewash', pbr('damaged_plaster', { color: 0xf4efe2 }), 2.8, 'concrete');
    def('timber', pbr('old_wood_floor', { color: 0xb09c86 }), 1.8, 'wood');
    def('timberGrey', pbr('old_wood_floor', { color: 0xe6ded2 }), 1.8, 'wood');
    def('shutterGreen', pbr('old_wood_floor', { color: 0x9ad0a4 }), 1.2, 'wood');
    def('rope', new THREE.MeshStandardMaterial({ color: 0x9a8258, roughness: 1, metalness: 0 }), 1, 'wood');
    def('concretePale', pbr('concrete_wall_008', { color: 0xe4e2dc }), 3, 'concrete');
    def('terracottaFloor', pbr('concrete_pavers_02', { color: 0xd8a080 }), 2, 'tile');
    def('bark', pbr('bark_brown_02', { color: 0xfff0e0 }), 1, 'wood');
    def('straw', new THREE.MeshStandardMaterial({ map: strawTexture(), roughness: 1, metalness: 0 }), 1.2, 'dirt');
    def('shingle', pbr('old_wood_floor', { color: 0xa8a8a4 }), 1.1, 'wood');
    lift(['timber', 'timberGrey', 'shingle', 'shutterGreen'], 2.2);
  }
}

export function mat(key: string): MatDef {
  const m = lib.get(key);
  if (!m) throw new Error('Unknown material ' + key);
  return m;
}

export function allMaterials() {
  return [...lib.values()].map((d) => d.material);
}

/** Glazed mosaic: eight-pointed stars and crosses in blue, green, ochre and white. */
function zelligeTexture() {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = new Rng(12), n = 4, q = S / n;
  g.fillStyle = '#d9d2c0';
  g.fillRect(0, 0, S, S);
  const star = (x: number, y: number, R: number, col: string, rot = 0) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rot, d = i % 2 ? R * 0.765 : R;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.fill();
  };
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = i * q, y = j * q, k = (i % n) + (j % n);
      star(x, y, q * 0.49, k % 2 ? '#1f4f8c' : '#1d6a78');
      star(x, y, q * 0.36, '#e9e3d2');
      star(x, y, q * 0.27, k % 2 ? '#c8892c' : '#2d7a55', 0.2);
      star(x, y, q * 0.13, '#17304f');
      g.save();
      g.translate(x + q / 2, y + q / 2);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#2d7a55';
      g.fillRect(-q * 0.2, -q * 0.2, q * 0.4, q * 0.4);
      g.fillStyle = '#e9e3d2';
      g.fillRect(-q * 0.13, -q * 0.13, q * 0.26, q * 0.26);
      g.fillStyle = '#1f4f8c';
      g.fillRect(-q * 0.07, -q * 0.07, q * 0.14, q * 0.14);
      g.restore();
    }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${r.chance(0.5) ? '255,255,255' : '40,30,20'},${r.range(0.02, 0.12)})`;
    g.fillRect(r.range(0, S), r.range(0, S), r.range(2, 14), r.range(2, 14));
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Pressed straw: a mat of pale stalks. */
function strawTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = new Rng(6);
  g.fillStyle = '#8a7038';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = r.range(0, S), y = r.range(0, S), a = r.range(-0.5, 0.5), l = r.range(10, 40);
    g.strokeStyle = r.pick(['#cdb068', '#b89a52', '#dcc684', '#a48844', '#6f5a2c']);
    g.lineWidth = r.range(0.8, 2);
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
