// Моделите, направени в Blender (tools/blender/build_assets.py → assets/models.json).
// Зареждат се веднъж при старта; ако файлът липсва, играта използва простите форми.
import * as THREE from 'three';
import { preloadPhotoTex } from './tex.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

export const GEO = {};
export const EXTRA = {};  // данни от Blender (напр. къде са рамото и шията)
export async function loadAssets(url = 'assets/models.json') {
  const photos = preloadPhotoTex();
  try {
    // Буферът е вграден като base64; страницата не позволява fetch на data: адреси,
    // затова от JSON-а сглобяваме двоичен GLB в паметта и го подаваме направо на зареждача.
    const j = await (await fetch(url)).json();
    const b64 = j.buffers[0].uri.split(',')[1]; delete j.buffers[0].uri;
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const gltf = await new GLTFLoader().parseAsync(toGLB(j, bin), '');
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      if (!geo.attributes.uv) boxUV(geo, /rock|olive|palm_trunk/.test(o.name) ? 0.8 : /robe|torso|sleeve|hood|veil/.test(o.name) ? 9 : /head|hand|feet/.test(o.name) ? 6 : 4);
      geo.computeBoundingSphere();
      GEO[o.name] = geo;
      if (o.userData && Object.keys(o.userData).length) { const x = {}; for (const [k, v] of Object.entries(o.userData)) { try { x[k] = JSON.parse(v); } catch (e) { x[k] = v; } } EXTRA[o.name] = x; }
    });
  } catch (e) { console.warn('Моделите от Blender не се заредиха:', e && e.message); }
  await photos;
  return GEO;
}

// UV по най-близката ос (за моделите без развивка), за да лягат текстурите на плат, кожа и камък
function boxUV(geo, k) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = z; v = y; } else if (ay >= az) { u = x; v = z; } else { u = x; v = y; }
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function toGLB(json, bin) {
  const pad = (n) => (n + 3) & ~3;
  const js = new TextEncoder().encode(JSON.stringify(json));
  const jl = pad(js.length), bl = pad(bin.length), total = 12 + 8 + jl + 8 + bl;
  const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); u8.set(js, 20); for (let i = js.length; i < jl; i++) u8[20 + i] = 0x20;
  const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004E4942, true); u8.set(bin, o + 8);
  return out;
}
