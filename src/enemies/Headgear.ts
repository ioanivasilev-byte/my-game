import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { soldierAssets } from './SoldierAssets';

/** Hats and masks that sit rigidly on the head. Origin at the centre of the head, face towards -Z, metres. */
export type HatKind = 'cap' | 'beanie' | 'boonie' | 'beret' | 'visor';
export type HeadPiece = HatKind | 'gasmask';
export type Pattern = 'digital' | 'tiger' | 'fleck' | undefined;
type P3 = [number, number, number];

/** Surface from a grid of points; u runs around, v along. Texture laid on at 0.2 m per tile. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => P3, tint = 1) {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [x, y, z] = f(i / nu, j / nv);
      pos.push(x, y, z);
      uv.push((Math.atan2(x, z) * 0.1) / 0.2, (y + Math.hypot(x, z) * 0.6) / 0.2);
      col.push(tint, tint, tint);
    }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Half axes of the head at the height of a hat band, a little looser than the skull. */
const RX = 0.086, RZ = 0.104, CZ = -0.002;
const ring = (u: number, rx: number, rz: number, y: number, cz = CZ): P3 => [Math.sin(u * Math.PI * 2) * rx, y, cz + Math.cos(u * Math.PI * 2) * rz];
/** Dome over the skull from the band at `y0` to `top`; `n` above 2 makes it squarer. */
const dome = (y0: number, top: number, rx: number, rz: number, n: number, nu = 28, nv = 8, bump: (u: number, v: number) => number = () => 0) =>
  sheet(nu, nv, (u, v) => {
    const a = (v * Math.PI) / 2, r = Math.pow(Math.cos(a), 2 / n), k = 1 + bump(u, v);
    return ring(u, rx * r * k + 1e-4, rz * r * k + 1e-4, y0 + (top - y0) * Math.pow(Math.sin(a), 2 / n));
  });
const band = (y0: number, y1: number, rx: number, rz: number, tint = 1) => sheet(28, 1, (u, v) => ring(u, rx, rz, y0 + (y1 - y0) * v), tint);

const geos = new Map<string, THREE.BufferGeometry>();
function cloth(kind: HatKind): THREE.BufferGeometry {
  if (kind === 'cap') {
    const seam = (u: number, v: number) => (v < 0.96 ? -0.012 * Math.pow(Math.abs(Math.cos(u * Math.PI * 6)), 24) : 0);
    const bill = (side: number) =>
      sheet(14, 5, (u, v) => {
        const a = (u - 0.5) * 2, x = Math.sin(a * 1.15) * (RX + 0.002) * (1 - 0.06 * v), z0 = CZ - Math.cos(a * 1.15) * (RZ + 0.002);
        const reach = 0.072 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 2.6)), 0.5);
        return [x, 0.05 - 0.02 * a * a - v * 0.016 + side * 0.0016, z0 - v * reach];
      }, side > 0 ? 0.95 : 0.55);
    const under = bill(-1);
    under.index!.array.reverse();
    under.computeVertexNormals();
    return mergeGeometries([dome(0.05, 0.128, RX + 0.004, RZ + 0.004, 2.5, 36, 9, seam), band(0.03, 0.05, RX + 0.003, RZ + 0.003, 0.8), bill(1), under, new THREE.SphereGeometry(0.006, 8, 5).translate(0, 0.128, CZ).toNonIndexed().deleteAttribute('normal') && button()])!;
  }
  if (kind === 'beanie') {
    const knit = (u: number, v: number) => 0.012 * Math.sin(u * Math.PI * 2 * 24) * (1 - v) + 0.02 * Math.sin(u * 13 + v * 5) * (v > 0.3 ? 1 : 0) * (1 - v);
    return mergeGeometries([dome(0.045, 0.132, RX + 0.005, RZ + 0.006, 2.2, 96, 9, knit), sheet(96, 3, (u, v) => ring(u, RX + 0.005 + 0.006 * Math.sin(v * Math.PI) + 0.0011 * Math.sin(u * Math.PI * 48), RZ + 0.006 + 0.006 * Math.sin(v * Math.PI) + 0.0011 * Math.sin(u * Math.PI * 48), 0.014 + 0.042 * v), 0.85)])!;
  }
  if (kind === 'boonie') {
    const wave = (u: number) => 0.007 * Math.sin(u * Math.PI * 4 + 1) + 0.004 * Math.sin(u * Math.PI * 10);
    const brim = (s: number) =>
      sheet(40, 4, (u, v) => {
        const [x, , z] = ring(u, RX + 0.003 + v * 0.062, RZ + 0.003 + v * 0.06, 0);
        return [x, 0.045 - v * 0.02 + v * wave(u) + s * 0.0015, z];
      }, s > 0 ? 1 : 0.55);
    const under = brim(-1);
    under.index!.array.reverse();
    under.computeVertexNormals();
    return mergeGeometries([dome(0.045, 0.126, RX + 0.004, RZ + 0.004, 3.4), band(0.05, 0.066, RX + 0.0055, RZ + 0.0055, 0.6), brim(1), under])!;
  }
  // beret: full on the wearer's right, badge over the left eye
  const crown = sheet(40, 10, (u, v) => {
    const a = v * Math.PI * 0.5, side = Math.sin(u * Math.PI * 2), r = v < 0.25 ? 1 + v * 0.7 : 1.175 * Math.pow(Math.cos(((v - 0.25) / 0.75) * Math.PI * 0.5), 0.55);
    const [x, , z] = ring(u, (RX + 0.003) * r, (RZ + 0.003) * r, 0), flop = Math.max(0, side) * Math.sin(Math.min(1, v * 1.6) * Math.PI);
    return [x + flop * 0.03, 0.058 + 0.056 * Math.sin(a) - flop * 0.04 - Math.max(0, x) * 0.2 * v, z];
  });
  return mergeGeometries([crown, band(0.036, 0.059, RX + 0.004, RZ + 0.004, 0.35)])!;
}
function button() {
  const b = new THREE.SphereGeometry(0.0055, 8, 5).translate(0, 0.128, CZ);
  b.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(b.attributes.position.count * 3).fill(0.8), 3));
  return b;
}

/** Rubber face piece with two eye glasses and a filter. */
function gasmask() {
  const face = sheet(24, 12, (u, v) => {
    const a = (u - 0.5) * 2.7, y = 0.045 - v * 0.135, w = 1 - Math.pow(Math.max(0, v - 0.55) / 0.45, 2) * 0.42;
    const nose = 0.02 * Math.exp(-a * a * 4) * Math.exp(-Math.pow((v - 0.6) / 0.3, 2));
    return [Math.sin(a) * 0.082 * w, y, CZ - 0.012 - Math.cos(a) * 0.098 * (0.9 + 0.1 * w) - nose];
  });
  const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, rx = 0) => g.rotateX(Math.PI / 2 + rx).rotateY(ry).translate(x, y, z);
  const parts = [face];
  for (const s of [-1, 1]) parts.push(place(new THREE.TorusGeometry(0.0245, 0.0045, 6, 22).rotateX(Math.PI / 2), s * 0.036, 0.004, -0.108, -s * 0.36));
  parts.push(place(new THREE.CylinderGeometry(0.031, 0.033, 0.036, 22), -0.04, -0.066, -0.122, 0.55, -0.25), place(new THREE.CylinderGeometry(0.018, 0.02, 0.02, 16), 0.0, -0.05, -0.133, 0), place(new THREE.TorusGeometry(0.029, 0.003, 6, 22).rotateX(Math.PI / 2), -0.0495, -0.071, -0.139, 0.55, -0.25));
  for (const g of parts) if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return mergeGeometries(parts)!;
}
function lenses() {
  return mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.026, 14, 6, 0, Math.PI * 2, 0, 0.9).scale(1, 0.35, 1).rotateX(-Math.PI / 2).rotateY(-s * 0.36).translate(s * 0.0355, 0.004, -0.105)))!;
}
/** Curved polycarbonate shield hinged on the helmet. */
const shield = () =>
  sheet(24, 8, (u, v) => {
    const a = (u - 0.5) * 2.75, y = 0.072 - v * 0.155, bulge = 0.012 * Math.sin(v * Math.PI);
    return [Math.sin(a) * (0.116 + bulge * 0.4), y, CZ - Math.cos(a) * (0.142 + bulge) + 0.004];
  });
function hinge() {
  const rim = sheet(24, 1, (u, v) => {
    const a = (u - 0.5) * 2.85;
    return [Math.sin(a) * 0.1175, 0.064 + v * 0.013, CZ - Math.cos(a) * 0.1435 + 0.004];
  });
  const parts: THREE.BufferGeometry[] = [rim];
  for (const s of [-1, 1]) parts.push(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 16).rotateZ(Math.PI / 2).translate(s * 0.112, 0.062, CZ - 0.018));
  for (const g of parts) if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return mergeGeometries(parts)!;
}
const geo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g;
};

function fabric(cols: string[], pattern: Pattern) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let seed = 4711;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = cols[0];
  g.fillRect(0, 0, 256, 256);
  const at = (x: number, y: number, draw: () => void) => {
    // drawn on all sides, so that the tile has no edges
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      g.setTransform(1, 0, 0, 1, x + dx, y + dy);
      draw();
    }
  };
  const n = pattern === 'fleck' ? 420 : pattern === 'digital' ? 60 : pattern === 'tiger' ? 34 : 30;
  for (let i = 0; i < n; i++) {
    const col = cols[1 + (i % (cols.length - 1))], x = r() * 256, y = r() * 256, pts: [number, number][] = [];
    const s = pattern === 'fleck' ? 4 + r() * 5 : pattern === 'tiger' ? 1 : 16 + r() * 18;
    if (pattern === 'digital') for (let k = 0; k < 16; k++) pts.push([Math.round(((r() + r() - 1) * s) / 5) * 5, Math.round(((r() + r() - 1) * s) / 5) * 5]);
    else for (let a = 0; a < 6.2; a += 0.6) pts.push(pattern === 'tiger' ? [Math.cos(a) * (40 + r() * 20), Math.sin(a) * (3 + r() * 4) + Math.cos(a) * 9] : [Math.cos(a) * s * (0.6 + r() * 0.6), Math.sin(a) * s * (0.5 + r() * 0.5)]);
    at(x, y, () => {
      g.fillStyle = col;
      if (pattern === 'digital') for (const [a, b] of pts) g.fillRect(a, b, 12, 9);
      else {
        g.beginPath();
        for (const [a, b] of pts) g.lineTo(a, b);
        g.fill();
      }
    });
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  // weave
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.06 + r() * 0.08})`;
    g.fillRect(0, y, 256, 1);
    g.fillRect(y, 0, 1, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const mats = new Map<string, THREE.Material>();
/** Darkens in the rain and stands out from the dark at a distance, as the uniform does. */
function field(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSee = soldierAssets.see;
    s.uniforms.uWet = soldierAssets.wet;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSee, uWet;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1. - .42 * uWet;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uSee * smoothstep(4., 22., length(vViewPosition)) * diffuseColor.rgb * .9;');
  };
  m.customProgramCacheKey = () => 'headgear';
  return m;
}
const mat = (key: string, make: () => THREE.Material) => {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = make()));
  return m;
};
const rubber = () => mat('rubber', () => field(new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide })));

/** The meshes of a hat or mask. Geometry and materials are shared between soldiers. */
export function buildHeadPiece(kind: HeadPiece, camo: string[], pattern: Pattern) {
  const out = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, solid = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = solid;
    mesh.userData.solid = solid;
    out.add(mesh);
    return mesh;
  };
  if (kind === 'gasmask') {
    add(geo('gasmask', gasmask), rubber());
    add(geo('lenses', lenses), mat('lens', () => new THREE.MeshStandardMaterial({ color: 0x0c0f10, roughness: 0.06, metalness: 0.4 })));
  } else if (kind === 'visor') {
    add(geo('hinge', hinge), rubber());
    add(geo('shield', shield), mat('shield', () => new THREE.MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })), false).renderOrder = 2;
  } else {
    // wool is one colour, the rest follows the uniform
    const wool = kind === 'beanie' || kind === 'beret', key = kind === 'beret' ? 'beret' + camo[1] : wool ? 'wool' + camo[1] : 'cloth' + camo.join() + pattern;
    add(geo(kind, () => cloth(kind)), mat(key, () => field(new THREE.MeshStandardMaterial({ map: wool ? null : fabric(camo, pattern), color: wool ? camo[1] : 0xffffff, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }))));
    if (kind === 'beret') {
      const badge = add(geo('badge', () => new THREE.CylinderGeometry(0.011, 0.012, 0.004, 6).rotateX(Math.PI / 2)), mat('brass', () => new THREE.MeshStandardMaterial({ color: 0xb8923c, roughness: 0.35, metalness: 0.9 })));
      badge.position.set(-0.034, 0.066, -0.104);
      badge.rotation.y = 0.35;
    }
  }
  return out;
}
