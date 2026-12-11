// Визуална част на света: път, терен, декор, препятствия и предмети.
import * as THREE from 'three';
import { SAMPLES, nearestIndex } from './tracks.js';

const themes = {
  valley: {
    sky: '#8ecae6', hemiSky: '#d8f0ff', hemiGround: '#557a3a',
    ground: '#6aa84f', ground2: '#5d9a45', wall: '#e63946', wall2: '#ffffff',
    decor: 'trees',
  },
  desert: {
    sky: '#ffcf99', hemiSky: '#fff1dc', hemiGround: '#a0653a',
    ground: '#e0b072', ground2: '#d29f5f', wall: '#ff8c1a', wall2: '#ffffff',
    decor: 'cacti',
  },
  snow: {
    sky: '#c9e4f5', hemiSky: '#ffffff', hemiGround: '#9fb4c7',
    ground: '#f4f8fb', ground2: '#e3edf5', wall: '#3a86ff', wall2: '#ffffff',
    decor: 'pines',
  },
};

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Лента по пистата между отместванията d1 и d2 (странично), на височина y.
function ribbon(data, d1, d2, y, vScale) {
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const k = i % SAMPLES;
    const p = data.pts[k], n = data.normals[k];
    if (i > 0) dist += data.pts[k].distanceTo(data.pts[(i - 1) % SAMPLES]);
    pos.push(p.x + n.x * d1, y, p.z + n.z * d1, p.x + n.x * d2, y, p.z + n.z * d2);
    uv.push(0, dist / vScale, 1, dist / vScale);
    if (i < SAMPLES) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  // лицата трябва да гледат нагоре, иначе се изрязват
  const ax = pos[0], az = pos[2], bx = pos[3], bz = pos[5], cx = pos[6], cz = pos[8];
  const upY = (cz - az) * (bx - ax) - (cx - ax) * (bz - az);
  if (upY < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function wallGeo(data, d, h, vScale) {
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const k = i % SAMPLES;
    const p = data.pts[k], n = data.normals[k];
    if (i > 0) dist += data.pts[k].distanceTo(data.pts[(i - 1) % SAMPLES]);
    const x = p.x + n.x * d, z = p.z + n.z * d;
    pos.push(x, 0, z, x, h, z);
    uv.push(dist / vScale, 0, dist / vScale, 1);
    if (i < SAMPLES) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bounds(data) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of data.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
}

function buildGround(world, data, theme) {
  const b = bounds(data);
  const tex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = theme.ground; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = Math.random() < 0.5 ? theme.ground2 : 'rgba(255,255,255,0.06)';
      g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
  });
  tex.repeat.set(80, 80);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(b.cx, -0.02, b.cz);
  ground.receiveShadow = true;
  world.add(ground);
}

function buildRoad(world, data, theme) {
  const hw = data.halfWidth;
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4e57'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      const v = 60 + Math.random() * 40;
      g.fillStyle = `rgba(${v},${v},${v + 6},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(w / 2 - 3, 0, 6, h * 0.5);
  });
  const road = new THREE.Mesh(
    ribbon(data, hw, -hw, 0.02, 14),
    new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85 })
  );
  road.receiveShadow = true;
  world.add(road);

  const curbTex = canvasTex(32, 64, (g, w, h) => {
    g.fillStyle = theme.wall; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#ffffff'; g.fillRect(0, h / 2, w, h / 2);
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
  for (const s of [1, -1]) {
    const curb = new THREE.Mesh(ribbon(data, s * hw, s * (hw - 1.3), 0.04, 4), curbMat);
    curb.receiveShadow = true;
    world.add(curb);
  }

  const wallTex = canvasTex(64, 32, (g, w, h) => {
    g.fillStyle = theme.wall; g.fillRect(0, 0, w / 2, h);
    g.fillStyle = theme.wall2; g.fillRect(w / 2, 0, w / 2, h);
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.DoubleSide, roughness: 0.6 });
  for (const s of [1, -1]) {
    const wall = new THREE.Mesh(wallGeo(data, s * (hw + 0.2), 1.1, 6), wallMat);
    wall.castShadow = true;
    wall.receiveShadow = true;
    world.add(wall);
  }
}

function buildStart(world, data) {
  const hw = data.halfWidth;
  const p = data.pts[0], t = data.tangents[0];
  const angle = Math.atan2(t.x, t.z);
  const g = new THREE.Group();
  g.position.copy(p);
  g.rotation.y = angle;
  world.add(g);

  const check = canvasTex(128, 32, (c, w, h) => {
    const s = 16;
    for (let x = 0; x < w / s; x++) for (let y = 0; y < h / s; y++) {
      c.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      c.fillRect(x * s, y * s, s, s);
    }
  }, false);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2.4), new THREE.MeshStandardMaterial({ map: check }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.05;
  line.receiveShadow = true;
  g.add(line);

  const postMat = new THREE.MeshStandardMaterial({ color: '#2b2d42' });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1, 10, 1), postMat);
    post.position.set(s * (hw + 1.2), 5, 0);
    post.castShadow = true;
    g.add(post);
  }
  const banner = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#e63946'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd60a'; c.font = 'italic 900 84px Segoe UI, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('TURBO PARTY RACE', w / 2, h / 2 + 4);
  }, false);
  const bannerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hw * 2 + 3.4, 2.4, 0.6),
    [postMat, postMat, postMat, postMat,
      new THREE.MeshStandardMaterial({ map: banner }), new THREE.MeshStandardMaterial({ map: banner })]
  );
  bannerMesh.position.y = 9.5;
  bannerMesh.castShadow = true;
  g.add(bannerMesh);

  // трибуна до старта
  const stand = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 40), new THREE.MeshStandardMaterial({ color: '#8d99ae' }));
  for (let r = 0; r < 4; r++) {
    const step = base.clone();
    step.scale.set(1, 1 + r * 1.6, 1);
    step.position.set(r * 1.5, (1 + r * 1.6) / 2, 0);
    step.scale.x = 0.25;
    stand.add(step);
  }
  const fanColors = ['#e63946', '#ffd60a', '#3a86ff', '#ff4fa3', '#2ec4b6', '#ffffff', '#8338ec'];
  const fanGeo = new THREE.BoxGeometry(0.6, 0.9, 0.6);
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 26; k++) {
      if (Math.random() < 0.2) continue;
      const fan = new THREE.Mesh(fanGeo, new THREE.MeshStandardMaterial({ color: fanColors[Math.floor(Math.random() * fanColors.length)] }));
      fan.position.set(r * 1.5, 1 + r * 1.6 + 0.45, -18 + k * 1.45 + Math.random() * 0.3);
      fan.userData.fan = Math.random() * 6;
      stand.add(fan);
    }
  }
  stand.position.set(-(hw + 5), 0, -10);
  stand.name = 'stand';
  stand.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(stand);
}

function buildDecor(world, data, theme, density = 1) {
  const b = bounds(data);
  const hw = data.halfWidth;
  const spots = [];
  // по-голяма писта – повече дървета, за да не изглежда празно
  const area = Math.max(1, ((b.maxX - b.minX + 360) * (b.maxZ - b.minZ + 360)) / (700 * 650));
  const tries = Math.round(1600 * area);
  for (let i = 0; i < tries && spots.length < 420 * density * area; i++) {
    const x = b.minX - 180 + Math.random() * (b.maxX - b.minX + 360);
    const z = b.minZ - 180 + Math.random() * (b.maxZ - b.minZ + 360);
    const ni = nearestIndex(data, x, z);
    const p = data.pts[ni];
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < hw + 7) continue;
    // близо до пистата – по-гъсто
    if (d > 60 && Math.random() < 0.55) continue;
    spots.push({ x, z, s: 0.7 + Math.random() * 0.8, r: Math.random() * Math.PI * 2 });
  }

  const dummy = new THREE.Object3D();
  const addInstanced = (geo, mat, list, place) => {
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      place(dummy, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    world.add(inst);
  };
  const std = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });

  if (theme.decor === 'trees') {
    const trees = spots.filter((_, i) => i % 5 !== 0);
    const bushes = spots.filter((_, i) => i % 5 === 0);
    addInstanced(new THREE.CylinderGeometry(0.4, 0.6, 3, 6), std('#7f5539'), trees, (o, s) => {
      o.position.set(s.x, 1.5 * s.s, s.z); o.scale.setScalar(s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.IcosahedronGeometry(2.6, 0), std('#40916c'), trees, (o, s) => {
      o.position.set(s.x, 4.6 * s.s, s.z); o.scale.set(s.s, s.s * 1.25, s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.IcosahedronGeometry(1.4, 0), std('#74c69d'), bushes, (o, s) => {
      o.position.set(s.x, 0.6, s.z); o.scale.set(s.s * 1.3, s.s, s.s * 1.3); o.rotation.set(0, s.r, 0);
    });
    addHills(world, b, '#95d5b2', 10);
  } else if (theme.decor === 'cacti') {
    const cacti = spots.filter((_, i) => i % 3 !== 0);
    const rocks = spots.filter((_, i) => i % 3 === 0);
    addInstanced(new THREE.CylinderGeometry(0.6, 0.7, 5, 8), std('#2d6a4f'), cacti, (o, s) => {
      o.position.set(s.x, 2.5 * s.s, s.z); o.scale.setScalar(s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.CylinderGeometry(0.4, 0.4, 2.2, 8), std('#2d6a4f'), cacti, (o, s) => {
      o.position.set(s.x + Math.cos(s.r) * 1.1 * s.s, 3 * s.s, s.z + Math.sin(s.r) * 1.1 * s.s);
      o.scale.setScalar(s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.DodecahedronGeometry(1.8, 0), std('#b5651d'), rocks, (o, s) => {
      o.position.set(s.x, 0.8, s.z); o.scale.set(s.s * 1.4, s.s, s.s * 1.2); o.rotation.set(s.r, s.r, 0);
    });
    addMesas(world, b);
  } else {
    const pines = spots.filter((_, i) => i % 6 !== 0);
    const snowmen = spots.filter((_, i) => i % 6 === 0).slice(0, 25);
    addInstanced(new THREE.CylinderGeometry(0.35, 0.5, 2, 6), std('#6b4f3a'), pines, (o, s) => {
      o.position.set(s.x, 1 * s.s, s.z); o.scale.setScalar(s.s);
    });
    addInstanced(new THREE.ConeGeometry(2.4, 6, 7), std('#1b4332'), pines, (o, s) => {
      o.position.set(s.x, 5 * s.s, s.z); o.scale.setScalar(s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.ConeGeometry(1.3, 2.2, 7), std('#ffffff'), pines, (o, s) => {
      o.position.set(s.x, 7.4 * s.s, s.z); o.scale.setScalar(s.s); o.rotation.set(0, s.r, 0);
    });
    addInstanced(new THREE.SphereGeometry(1.2, 10, 8), std('#ffffff'), snowmen, (o, s) => {
      o.position.set(s.x, 1.1, s.z); o.scale.setScalar(1);
    });
    addInstanced(new THREE.SphereGeometry(0.8, 10, 8), std('#ffffff'), snowmen, (o, s) => {
      o.position.set(s.x, 2.8, s.z); o.scale.setScalar(1);
    });
    addInstanced(new THREE.ConeGeometry(0.15, 0.7, 6), std('#ff8c1a'), snowmen, (o, s) => {
      o.position.set(s.x + Math.cos(s.r) * 0.9, 2.85, s.z + Math.sin(s.r) * 0.9);
      o.rotation.set(0, 0, 0); o.lookAt(s.x + Math.cos(s.r) * 3, 2.85, s.z + Math.sin(s.r) * 3); o.rotateX(Math.PI / 2);
    });
    addHills(world, b, '#ffffff', 12, true);
  }
}

function addHills(world, b, color, count, peaks = false) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const r = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.5 + 280 + Math.random() * 120;
    const size = 60 + Math.random() * 70;
    const geo = peaks ? new THREE.ConeGeometry(size, size * 1.3, 6) : new THREE.SphereGeometry(size, 10, 8);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(b.cx + Math.cos(a) * r, peaks ? size * 0.5 : -size * 0.45, b.cz + Math.sin(a) * r);
    m.rotation.y = Math.random() * 3;
    world.add(m);
  }
}

function addMesas(world, b) {
  const mat = new THREE.MeshStandardMaterial({ color: '#c8693a', roughness: 1, flatShading: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
    const r = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.5 + 260 + Math.random() * 140;
    const h = 30 + Math.random() * 50;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(40 + Math.random() * 30, 55 + Math.random() * 30, h, 7), mat);
    m.position.set(b.cx + Math.cos(a) * r, h / 2, b.cz + Math.sin(a) * r);
    world.add(m);
  }
}

// ---------- Предмети ----------
function itemMesh(type) {
  const g = new THREE.Group();
  const colors = { engine: '#ff8c1a', tires: '#52b788', turbo: '#3a86ff', box: '#ff4fa3' };
  const color = colors[type];
  const icon = new THREE.Group();
  icon.name = 'icon';
  const glow = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.3 });

  if (type === 'box') {
    const q = canvasTex(64, 64, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#ff4fa3'); grd.addColorStop(0.5, '#ffd60a'); grd.addColorStop(1, '#3a86ff');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', w / 2, h / 2 + 2);
    }, false);
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), new THREE.MeshStandardMaterial({ map: q, emissive: '#ffffff', emissiveIntensity: 0.15, transparent: true, opacity: 0.92 }));
    cube.rotation.set(0.4, 0, 0.4);
    icon.add(cube);
  } else if (type === 'engine') {
    icon.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), glow(color)));
    for (const x of [-0.45, 0, 0.45]) {
      const pist = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.6, 8), glow('#ffd60a'));
      pist.position.set(x, 0.8, 0);
      icon.add(pist);
    }
    const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.7, 4), glow('#ffd60a'));
    bolt.position.set(0, 0, 0.75);
    bolt.rotation.x = Math.PI / 2;
    icon.add(bolt);
  } else if (type === 'tires') {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.35, 10, 20), new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.8 }));
    icon.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), glow(color));
    rim.rotation.x = Math.PI / 2;
    icon.add(rim);
  } else {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 14), glow(color));
    can.rotation.z = Math.PI / 2;
    icon.add(can);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 12), new THREE.MeshBasicMaterial({ color: '#ffd60a' }));
    flame.rotation.z = Math.PI / 2;
    flame.position.x = -1.2;
    icon.add(flame);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10), glow('#ffffff'));
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.9;
    icon.add(cap);
  }
  icon.position.y = 1.8;
  icon.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.add(icon);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.6, 2.2, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.name = 'ring';
  g.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.2, 14, 16, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 7;
  g.add(beam);
  return g;
}

function animateItem(mesh, t) {
  const icon = mesh.getObjectByName('icon');
  icon.rotation.y = t * 2;
  icon.position.y = 1.8 + Math.sin(t * 3 + mesh.position.x) * 0.3;
  const ring = mesh.getObjectByName('ring');
  ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
}

// ---------- Препятствия ----------
const stripes = () => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#ffd60a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#111';
  for (let i = -w; i < w * 2; i += 24) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 12, 0); g.lineTo(i + 12 - h, h); g.lineTo(i - h, h); g.fill();
  }
});

function obstacleMesh(o) {
  const g = new THREE.Group();
  g.position.set(o.x, 0, o.z);
  g.rotation.y = o.angle; // локално +Z = напред, +X = наляво
  const shadowAll = () => g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  switch (o.type) {
    case 'hammer': {
      const hw = o.amp + 1.8;
      const dark = new THREE.MeshStandardMaterial({ color: '#2b2d42', metalness: 0.4, roughness: 0.5 });
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 15, 0.9), dark);
        post.position.set(s * (hw + 1), 7.5, 0);
        g.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 2.8, 0.9, 0.9), dark);
      beam.position.y = 14.6;
      g.add(beam);
      const pivot = new THREE.Group();
      pivot.position.y = 14.2;
      pivot.name = 'pivot';
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 12, 8), new THREE.MeshStandardMaterial({ color: '#adb5bd', metalness: 0.8, roughness: 0.3 }));
      arm.position.y = -6;
      pivot.add(arm);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 16), new THREE.MeshStandardMaterial({ map: stripes(), roughness: 0.4 }));
      head.rotation.x = Math.PI / 2;
      head.position.y = -12.8;
      pivot.add(head);
      g.add(pivot);
      o.armLen = 12.8;
      break;
    }
    case 'slider': {
      const hw = o.hw;
      const blockW = hw * 1.6;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(blockW + 0.6, 3.4, 4.4), new THREE.MeshStandardMaterial({ color: '#2b2d42' }));
      housing.position.set(o.side * (hw + 0.5 + blockW / 2), 1.7, 0);
      g.add(housing);
      const block = new THREE.Mesh(new THREE.BoxGeometry(blockW, 2.4, 3.2), new THREE.MeshStandardMaterial({ map: stripes(), roughness: 0.5 }));
      block.position.y = 1.2;
      block.name = 'block';
      g.add(block);
      o.blockW = blockW;
      break;
    }
    case 'oil': {
      const oil = new THREE.Mesh(
        new THREE.CircleGeometry(o.r, 24),
        new THREE.MeshStandardMaterial({ color: '#0b0b0f', roughness: 0.05, metalness: 0.9 })
      );
      oil.rotation.x = -Math.PI / 2;
      oil.position.y = 0.06;
      oil.scale.set(1, 0.8 + Math.random() * 0.3, 1);
      g.add(oil);
      const sheen = new THREE.Mesh(
        new THREE.RingGeometry(o.r * 0.3, o.r * 0.55, 24),
        new THREE.MeshBasicMaterial({ color: '#8338ec', transparent: true, opacity: 0.35 })
      );
      sheen.rotation.x = -Math.PI / 2;
      sheen.position.y = 0.07;
      sheen.name = 'sheen';
      g.add(sheen);
      break;
    }
    case 'mud': {
      const mud = new THREE.Mesh(new THREE.CircleGeometry(o.r, 20), new THREE.MeshStandardMaterial({ color: '#6f4518', roughness: 1 }));
      mud.rotation.x = -Math.PI / 2;
      mud.position.y = 0.05;
      g.add(mud);
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * o.r * 0.8;
        const lump = new THREE.Mesh(new THREE.SphereGeometry(0.4 + Math.random() * 0.5, 8, 6), new THREE.MeshStandardMaterial({ color: '#5a3611', roughness: 1 }));
        lump.scale.y = 0.35;
        lump.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
        g.add(lump);
      }
      break;
    }
    case 'barrels': {
      const red = new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.5, metalness: 0.3 });
      const band = new THREE.MeshStandardMaterial({ color: '#ffffff' });
      for (const k of [-1.7, 0, 1.7]) {
        const bg = new THREE.Group();
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.7, 14), red);
        b.position.y = 0.85;
        bg.add(b);
        for (const y of [0.45, 1.25]) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.15, 14), band);
          ring.position.y = y;
          bg.add(ring);
        }
        bg.position.x = k;
        g.add(bg);
      }
      break;
    }
    case 'rocks': {
      // свлачище: камъни затварят половината път
      const pile = new THREE.Group();
      pile.name = 'pile';
      const rockMat = new THREE.MeshStandardMaterial({ color: '#7d6b5d', roughness: 1, flatShading: true });
      const cx = o.side * (o.hw - o.ext / 2);
      for (let i = 0; i < 9; i++) {
        const r = 1 + Math.random() * 1.3;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
        rock.position.set(cx + (Math.random() - 0.5) * (o.ext - 1.5), r * 0.6, (Math.random() - 0.5) * (o.halfL * 2 - 1.5));
        rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        pile.add(rock);
      }
      const sign = new THREE.Mesh(new THREE.BoxGeometry(o.ext, 0.5, 0.3), new THREE.MeshStandardMaterial({ map: stripes() }));
      sign.position.set(cx, 0.25, -o.halfL - 1.2);
      g.add(sign);
      g.add(pile);
      break;
    }
    case 'pit': {
      // пропаднал път: дупка с пукнатини
      const tex = canvasTex(128, 256, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = '#050505';
        c.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const rr = 0.42 + Math.random() * 0.08;
          const x = w / 2 + Math.cos(a) * w * rr, y = h / 2 + Math.sin(a) * h * rr;
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.fill();
        c.strokeStyle = '#1b1b1b'; c.lineWidth = 3;
        for (let i = 0; i < 10; i++) {
          c.beginPath(); c.moveTo(w / 2, h / 2);
          const a = Math.random() * Math.PI * 2;
          c.lineTo(w / 2 + Math.cos(a) * w * 0.55, h / 2 + Math.sin(a) * h * 0.55); c.stroke();
        }
      }, false);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(o.ext + 1, o.halfL * 2 + 1.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(o.side * (o.hw - o.ext / 2), 0.07, 0);
      hole.name = 'hole';
      g.add(hole);
      const coneMat = new THREE.MeshStandardMaterial({ color: '#ff8c1a' });
      for (const z of [-o.halfL - 1, o.halfL + 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 10), coneMat);
        cone.position.set(o.side * (o.hw - o.ext), 0.6, z);
        g.add(cone);
      }
      break;
    }
    case 'boost': {
      const tex = canvasTex(64, 128, (c, w, h) => {
        c.fillStyle = '#0b3d91'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#4cc9f0';
        for (let y = 0; y < h; y += 64) {
          c.beginPath(); c.moveTo(6, y + 50); c.lineTo(w / 2, y + 14); c.lineTo(w - 6, y + 50); c.lineTo(w - 6, y + 62); c.lineTo(w / 2, y + 28); c.lineTo(6, y + 62); c.fill();
        }
      });
      tex.repeat.set(1, 2);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.4), new THREE.MeshBasicMaterial({ map: tex }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.06;
      pad.name = 'pad';
      if (o.ramp) pad.scale.set(1.6, 1.5, 1);
      g.add(pad);
      break;
    }
  }
  shadowAll();
  if (o.type === 'oil' || o.type === 'mud' || o.type === 'boost') g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  return g;
}

function animateObstacle(o, t) {
  const g = o.mesh;
  if (o.type === 'hammer' && o.headD !== undefined) {
    g.getObjectByName('pivot').rotation.z = Math.asin(Math.max(-1, Math.min(1, o.headD / o.armLen)));
  } else if (o.type === 'slider' && o.ext !== undefined) {
    const block = g.getObjectByName('block');
    // вътрешният ръб е на side*(hw - ext)
    block.position.x = o.side * (o.hw - o.ext + o.blockW / 2);
  } else if (o.type === 'oil') {
    g.getObjectByName('sheen').rotation.z = t * 0.5;
  } else if (o.type === 'rocks' || o.type === 'pit') {
    // появяване: камъните падат отгоре, дупката се отваря
    if (o.shownAt === undefined) o.shownAt = t;
    const u = Math.min(1, Math.max(0, (t - o.shownAt) / 0.9));
    if (o.type === 'rocks') g.getObjectByName('pile').position.y = (1 - u) * (1 - u) * 28;
    else g.getObjectByName('hole').scale.setScalar(0.05 + 0.95 * u);
  } else if (o.type === 'boost') {
    g.getObjectByName('pad').material.map.offset.y = -t * 1.5;
  }
}

// ---------- Ефекти по колите ----------
function updateCarFx(p, c, scene, dt) {
  const m = p.mesh;
  if (!p.fx || p.fx.root.parent !== m) {
    const root = new THREE.Group();
    const stars = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffd60a' });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), starMat);
      s.position.set(Math.cos((i / 3) * Math.PI * 2) * 1, 0, Math.sin((i / 3) * Math.PI * 2) * 1);
      stars.add(s);
    }
    stars.position.y = 3;
    root.add(stars);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 2.4, 12),
      new THREE.MeshBasicMaterial({ color: '#4cc9f0', transparent: true, opacity: 0.85 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.8, -3);
    root.add(flame);
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 20, 14),
      new THREE.MeshStandardMaterial({ color: '#4cc9f0', emissive: '#4cc9f0', emissiveIntensity: 0.4, transparent: true, opacity: 0.28, depthWrite: false })
    );
    bubble.position.y = 1.2;
    bubble.scale.set(1, 0.8, 1.3);
    root.add(bubble);
    m.add(root);
    p.fx = { root, stars, flame, bubble };
  }
  updateTrail(p, c, dt);
  const prop = m.userData.car?.getObjectByName('propeller');
  if (prop) prop.rotation.y += dt * (6 + Math.abs(c.speed) * 0.6);
  p.fx.stars.visible = c.stun > 0 || c.spin > 0;
  p.fx.bubble.visible = c.shield > 0;
  if (c.shield > 0) p.fx.bubble.material.opacity = 0.2 + Math.abs(Math.sin(performance.now() / 200)) * 0.15;
  p.fx.stars.rotation.y += dt * 8;
  const boosting = c.turboTime > 0 || c.boost > 0;
  p.fx.flame.visible = boosting;
  if (boosting) {
    p.fx.flame.material.color.set(c.turboTime > 0 ? '#ff9f1c' : '#4cc9f0');
    p.fx.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
  }
}

// ---------- Следа зад колата (от магазина) ----------
const TRAIL_LOOK = {
  fire:    { colors: ['#ff9f1c', '#ff4d00', '#ffd60a'], size: 0.55, rise: 1.2, life: 0.45, shape: 'cube' },
  rainbow: { colors: ['#e63946', '#ff8c1a', '#ffd60a', '#52b788', '#3a86ff', '#8338ec'], size: 0.45, rise: 0, life: 0.9, shape: 'cube', ordered: true },
  hearts:  { colors: ['#ff4fa3', '#ff85c0'], size: 0.5, rise: 1.6, life: 0.9, shape: 'heart' },
  stars:   { colors: ['#ffd60a', '#ffffff'], size: 0.45, rise: 0.8, life: 0.8, shape: 'star' },
  bubbles: { colors: ['#bde0fe', '#a2d2ff', '#ffffff'], size: 0.5, rise: 2, life: 1.1, shape: 'sphere' },
};
const trailGeo = {};
function trailGeometry(shape) {
  if (trailGeo[shape]) return trailGeo[shape];
  let g;
  if (shape === 'sphere') g = new THREE.SphereGeometry(0.5, 8, 6);
  else if (shape === 'star') g = new THREE.OctahedronGeometry(0.6);
  else if (shape === 'heart') {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.5);
    sh.bezierCurveTo(-0.9, 0.1, -0.4, 0.75, 0, 0.3);
    sh.bezierCurveTo(0.4, 0.75, 0.9, 0.1, 0, -0.5);
    g = new THREE.ShapeGeometry(sh);
  } else g = new THREE.BoxGeometry(1, 1, 1);
  trailGeo[shape] = g;
  return g;
}

function updateTrail(p, c, dt) {
  const m = p.mesh;
  const kind = m.userData.trail;
  const look = TRAIL_LOOK[kind];
  const scene = m.parent;
  if (!look || !scene) return;
  if (!p.trail || p.trail.kind !== kind || p.trail.scene !== scene) {
    p.trail?.parts.forEach((q) => q.mesh.parent?.remove(q.mesh));
    const parts = [];
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: look.colors[i % look.colors.length], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(trailGeometry(look.shape), mat);
      mesh.visible = false;
      scene.add(mesh);
      parts.push({ mesh, life: 0 });
    }
    p.trail = { kind, scene, parts, next: 0, acc: 0, k: 0 };
  }
  const tr = p.trail;
  const moving = Math.abs(c.speed) > 6 && m.visible;
  tr.acc -= dt;
  if (moving && tr.acc <= 0) {
    tr.acc = 0.035;
    const q = tr.parts[tr.next];
    tr.next = (tr.next + 1) % tr.parts.length;
    const back = 2.3;
    const side = (Math.random() - 0.5) * 0.8;
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    q.mesh.position.set(c.x - fx * back + fz * side, 0.5 + Math.random() * 0.3, c.z - fz * back - fx * side);
    q.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    if (look.shape === 'heart') q.mesh.rotation.set(0, c.heading + Math.PI, 0);
    if (look.ordered) q.mesh.material.color.set(look.colors[tr.k++ % look.colors.length]);
    q.life = look.life;
    q.mesh.visible = true;
  }
  for (const q of tr.parts) {
    if (q.life <= 0) { q.mesh.visible = false; continue; }
    q.life -= dt;
    const u = Math.max(0, q.life / look.life);
    q.mesh.material.opacity = u * 0.9;
    q.mesh.scale.setScalar(look.size * (0.4 + u * 0.8));
    q.mesh.position.y += look.rise * dt;
  }
}

export const Scenery = {
  themes, buildGround, buildRoad, buildStart, buildDecor,
  itemMesh, animateItem, obstacleMesh, animateObstacle, updateCarFx,
};
