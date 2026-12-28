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

/** For surfaces below ground: they mirror little of the sky, which cannot be seen from there. */
export function underground<T extends THREE.MeshStandardMaterial>(m: T) {
  m.onBeforeCompile = (s) => {
    const chunk = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(getIBLRadiance[\s\S]*?\* envMapIntensity)/, '$1 * 0.2');
    s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', chunk);
  };
  m.customProgramCacheKey = () => 'underground';
  return m;
}

/** Painted steel of a metro car, 5 m a side and lined up with the car floor: panel joints, rivets, soot and rain streaks. */
function carSkin() {
  const S = 1024, c = document.createElement('canvas'), r = new Rng(81), m = S / 5;
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const Y = (h: number) => S - h * m;
  g.fillStyle = '#b4bab6';
  g.fillRect(0, 0, S, S);
  // uneven fading
  for (let i = 0; i < 90; i++) {
    const x = r.range(0, S), y = r.range(0, S), q = r.range(40, 170), d = r.next() < 0.5;
    for (const o of [-S, 0, S]) {
      const k = g.createRadialGradient(x + o, y, 0, x + o, y, q);
      k.addColorStop(0, d ? 'rgba(92,90,80,0.13)' : 'rgba(225,230,226,0.13)');
      k.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = k;
      g.fillRect(x + o - q, y - q, q * 2, q * 2);
    }
  }
  // soot below the gutter and above the belt
  const fade = (a: number, b: number, col: string, al: number) => {
    const k = g.createLinearGradient(0, Y(a), 0, Y(b));
    k.addColorStop(0, `rgba(${col},${al})`);
    k.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = k;
    g.fillRect(0, Math.min(Y(a), Y(b)), S, Math.abs(Y(a) - Y(b)));
  };
  fade(2.8, 2.25, '44,40,34', 0.55);
  fade(0.86, 1.15, '60,52,42', 0.4);
  fade(0.86, 0.5, '60,52,42', 0.4);
  fade(0, 0.3, '40,36,30', 0.5);
  // rain streaks from the gutter, rust runs from the rivets
  for (let i = 0; i < 260; i++) {
    const x = r.range(0, S), rust = r.next() < 0.22, y = rust ? Y(r.pick([2.06, 2.42])) : Y(r.range(2.3, 2.76)), l = r.range(0.12, rust ? 0.45 : 1.1) * m;
    const k = g.createLinearGradient(0, y, 0, y + l);
    k.addColorStop(0, rust ? `rgba(120,64,32,${r.range(0.25, 0.6)})` : `rgba(48,44,38,${r.range(0.08, 0.3)})`);
    k.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = k;
    g.fillRect(x, y, r.range(1, rust ? 4 : 6), l);
  }
  // panel joints and rivets
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * (S / 4);
    g.fillStyle = 'rgba(30,30,28,0.55)';
    g.fillRect(x, 0, 2, S);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(x + 2, 0, 1, S);
    for (let y = 6; y < S; y += 20) for (const o of [-9, 11]) {
      g.fillStyle = 'rgba(40,38,34,0.5)';
      g.fillRect(x + o, y, 3, 3);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fillRect(x + o, y, 2, 1);
    }
  }
  // chips and scratches down to primer
  for (let i = 0; i < 240; i++) {
    g.fillStyle = r.next() < 0.5 ? 'rgba(104,62,38,0.7)' : 'rgba(70,72,70,0.6)';
    g.fillRect(r.range(0, S), r.range(0, S), r.range(1, 5), r.range(1, 3));
  }
  return wallTex(c);
}

/** Glazed station tiles, 2.4 m a side: cream with worn grout, a few cracked, stained and missing ones. */
function stationTile() {
  const S = 1024, N = 16, c = document.createElement('canvas'), r = new Rng(52), t = S / N;
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5b554a';
  g.fillRect(0, 0, S, S);
  for (let j = 0; j < N * 2; j++) for (let i = -1; i < N; i++) {
    const h = t / 2, x = i * t + (j % 2 ? h : 0), y = j * h, l = r.range(0.86, 1.03), miss = r.next() < 0.018;
    if (i === -1 && !(j % 2)) continue;
    const box = (ox: number) => {
      g.fillStyle = miss ? '#6f685c' : `rgb(${(198 * l) | 0},${(192 * l) | 0},${(172 * l) | 0})`;
      g.fillRect(x + ox + 1.5, y + 1.5, t - 3, h - 3);
      if (miss) return;
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(x + ox + 2, y + 2, t - 4, 2);
      g.fillStyle = 'rgba(40,34,24,0.2)';
      g.fillRect(x + ox + 2, y + h - 4, t - 4, 2);
    };
    box(0);
    if (i === -1 || (i === N - 1 && j % 2)) box(i === -1 ? S : -S);
  }
  for (let i = 0; i < 26; i++) {
    const x = r.range(0, S), y = r.range(0, S), q = r.range(140, 380);
    for (const o of [-S, 0, S]) for (const p of [-S, 0, S]) {
      if (x + o + q < 0 || x + o - q > S || y + p + q < 0 || y + p - q > S) continue;
      const k = g.createRadialGradient(x + o, y + p, 0, x + o, y + p, q);
      k.addColorStop(0, 'rgba(72,58,38,0.15)');
      k.addColorStop(1, 'rgba(72,58,38,0)');
      g.fillStyle = k;
      g.fillRect(x + o - q, y + p - q, q * 2, q * 2);
    }
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(66,50,32,${r.range(0.05, 0.16)})`;
    g.fillRect(r.range(0, S), r.range(0, S), r.range(1, 6), r.range(40, 260));
  }
  g.strokeStyle = 'rgba(45,38,28,0.7)';
  for (let i = 0; i < 26; i++) {
    let x = r.range(0, S), y = r.range(0, S);
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) g.lineTo((x += r.range(-22, 22)), (y += r.range(4, 22)));
    g.stroke();
  }
  return wallTex(c);
}

function wallTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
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
  def('safety', pbr('metal_plate', { color: 0xc9971c }), 2, 'metal');
  def('steelBlue', pbr('metal_plate', { color: 0x4c5f70 }), 2, 'metal');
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
  const skin = carSkin();
  def('metroSkin', underground(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5, metalness: 0.15 })), 5, 'metal');
  def('metroFrame', underground(new THREE.MeshStandardMaterial({ color: 0x17191a, roughness: 0.7, metalness: 0.2 })), 1, 'metal');
  def('metroTile', underground(new THREE.MeshStandardMaterial({ map: stationTile(), roughness: 0.32, metalness: 0 })), 2.4, 'tile');
  def('metroLining', underground(new THREE.MeshStandardMaterial({ map: skin, color: 0xded8bc, roughness: 0.7, metalness: 0.05 })), 5, 'metal');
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
    // light strands lie over dark gaps, so the colour doubles as the relief
    const straw = strawTexture(), roll = baleTexture();
    def('straw', new THREE.MeshStandardMaterial({ map: straw, bumpMap: straw, bumpScale: 2.5, roughness: 1, metalness: 0 }), 1.1, 'dirt');
    def('bale', new THREE.MeshStandardMaterial({ map: roll, bumpMap: roll, bumpScale: 2.5, roughness: 1, metalness: 0 }), 1, 'dirt');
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
const STRAW = ['#e6d08c', '#d9bd72', '#cba95c', '#b8934a', '#efdfa6', '#a37f3c', '#c7b27a', '#8f8a4c'];

/** Straws from dark at the bottom to sunlit on top; `flow` gives the direction at a point. Wraps inside w × h when `tile`. */
function strands(g: CanvasRenderingContext2D, r: Rng, w: number, h: number, count: number, flow: (x: number, y: number) => number, tile: boolean) {
  for (let i = 0; i < count; i++) {
    const x = r.range(0, w), y = r.range(0, h), a = flow(x, y), l = r.range(26, 120), k = i / count, bend = r.range(-0.12, 0.12);
    const cx = Math.cos(a), sx = Math.sin(a), wd = r.range(1.6, 3.6);
    for (const ox of tile ? [0, x + l > w ? -w : x - l < 0 ? w : 0] : [0])
      for (const oy of tile ? [0, y + l > h ? -h : y - l < 0 ? h : 0] : [0]) {
        const path = (d: number) => {
          g.beginPath();
          g.moveTo(x + ox, y + oy + d);
          g.quadraticCurveTo(x + ox + cx * l * 0.5 - sx * bend * l, y + oy + d + sx * l * 0.5 + cx * bend * l, x + ox + cx * l, y + oy + d + sx * l);
          g.stroke();
        };
        g.strokeStyle = 'rgba(38,26,8,0.5)';
        g.lineWidth = wd + 1.4;
        path(1.6);
        g.globalAlpha = 0.45 + k * 0.55;
        g.strokeStyle = r.pick(STRAW);
        g.lineWidth = wd;
        path(0);
        g.globalAlpha = 1;
      }
  }
}

function canvasMap(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Loose straw, tileable. */
function strawTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = new Rng(6);
  g.fillStyle = '#4a3917';
  g.fillRect(0, 0, S, S);
  strands(g, r, S, S, 7000, () => r.range(-0.9, 0.9) + (r.chance(0.25) ? 1.5 : 0), true);
  return canvasMap(c);
}

/** Round bale: left half the net-wrapped side (straw lying along the roll), right half the end with its spiral of layers. */
function baleTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = S * 2;
  c.height = S;
  const g = c.getContext('2d')!, r = new Rng(19);
  g.fillStyle = '#46360f';
  g.fillRect(0, 0, S * 2, S);
  g.save();
  g.translate(S, 0);
  strands(g, r, S, S, 6500, (x, y) => Math.atan2(y - S / 2, x - S / 2) + Math.PI / 2 + r.range(-0.4, 0.4), false);
  // the layers of the roll
  g.lineCap = 'round';
  for (const [col, w, d] of [['rgba(40,27,8,0.42)', 7, 0], ['rgba(246,228,170,0.2)', 5, 7]] as const) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (let a = 2; a < 6.283 * 11; a += 0.12) {
      const q = (a / (6.283 * 11)) * S * 0.49 + d + Math.sin(a * 2.3) * 3 + Math.sin(a * 5.1) * 2;
      g.lineTo(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q);
    }
    g.stroke();
  }
  g.restore();
  g.save();
  g.beginPath();
  g.rect(0, 0, S, S);
  g.clip();
  g.fillStyle = '#46360f';
  g.fillRect(0, 0, S, S);
  strands(g, r, S, S, 6500, () => r.range(-0.28, 0.28) + (r.chance(0.08) ? r.range(-1, 1) : 0), true);
  // net wrap: thin pale cords
  g.strokeStyle = 'rgba(240,236,214,0.5)';
  g.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const y = ((i + 0.5) / 26) * S;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= S; x += 64) g.lineTo(x, y + Math.sin((x / S) * 12.566 + i) * 3);
    g.stroke();
  }
  g.restore();
  return canvasMap(c);
}
