// Моделите, направени в Blender (tools/blender/build_assets.py → assets/models.json).
// Зареждат се веднъж при старта; ако файлът липсва, играта използва простите форми.
import * as THREE from 'three';
import { preloadPhotoTex } from './tex.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

export const GEO = {};
export async function loadAssets(url = 'assets/models.json') {
  const photos = preloadPhotoTex();
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      if (!geo.attributes.uv) boxUV(geo, /rock|olive|palm_trunk/.test(o.name) ? 0.8 : /robe|torso|sleeve|hood|veil/.test(o.name) ? 9 : 4);
      geo.computeBoundingSphere();
      GEO[o.name] = geo;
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
