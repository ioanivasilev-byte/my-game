// 3D модели на подвижните неща по пистата: оръжия и предмети от публиката.
// PropSync показва списък [id, вид, x, z, височина, ъгъл] – еднакво на
// главния екран, на телефоните и в повторенията.
import * as THREE from 'three';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

function rocketMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.8, 12), std('#e63946', { metalness: 0.4 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 12), std('#f1f1f1'));
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.25;
  g.add(nose);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.5), std('#ffd60a'));
    fin.position.z = -0.7;
    fin.rotation.z = (i * Math.PI) / 2;
    fin.position.x = Math.cos((i * Math.PI) / 2) * 0.35;
    fin.position.y = Math.sin((i * Math.PI) / 2) * 0.35;
    g.add(fin);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.3, 10), new THREE.MeshBasicMaterial({ color: '#ff9f1c' }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -1.5;
  flame.name = 'flicker';
  g.add(flame);
  g.position.y = 1;
  return g;
}

function bombMesh() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), std('#1b1b1b', { metalness: 0.5, roughness: 0.3 }));
  ball.position.y = 0.75;
  g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 8), std('#888'));
  cap.position.y = 1.55;
  g.add(cap);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2020' }));
  light.position.y = 1.75;
  light.name = 'blink';
  g.add(light);
  return g;
}

function oilMesh() {
  const g = new THREE.Group();
  const oil = new THREE.Mesh(new THREE.CircleGeometry(3, 22), std('#0b0b0f', { roughness: 0.05, metalness: 0.9 }));
  oil.rotation.x = -Math.PI / 2;
  oil.position.y = 0.07;
  g.add(oil);
  const sheen = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.6, 22), new THREE.MeshBasicMaterial({ color: '#ff4fa3', transparent: true, opacity: 0.35 }));
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.08;
  g.add(sheen);
  return g;
}

function barrelMesh() {
  const g = new THREE.Group();
  const red = std('#3a86ff', { metalness: 0.3 });
  const band = std('#ffffff');
  for (const [x, z] of [[-0.9, 0], [0.9, 0], [0, 0.9]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 12), red);
    b.position.set(x, 0.75, z);
    g.add(b);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.14, 12), band);
    r.position.set(x, 1.1, z);
    g.add(r);
  }
  return g;
}

function cowMesh() {
  const g = new THREE.Group();
  const white = std('#f5f5f5');
  const black = std('#222');
  const pink = std('#ffadc6');
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 2.4), white);
  body.position.y = 1.5;
  g.add(body);
  for (const [x, y, z, w, h, d] of [[0.71, 1.6, 0.3, 0.02, 0.6, 0.8], [-0.71, 1.4, -0.5, 0.02, 0.5, 0.7], [0.2, 2.06, -0.4, 0.6, 0.02, 0.7]]) {
    const spot = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), black);
    spot.position.set(x, y, z);
    g.add(spot);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.9), white);
  head.position.set(0, 2.0, 1.5);
  g.add(head);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.25), pink);
  nose.position.set(0, 1.8, 2.0);
  g.add(nose);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), std('#e9d8a6'));
    horn.position.set(s * 0.35, 2.55, 1.4);
    g.add(horn);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), black);
    eye.position.set(s * 0.25, 2.15, 1.96);
    g.add(eye);
  }
  const legs = new THREE.Group();
  legs.name = 'legs';
  for (const [x, z] of [[-0.5, 0.85], [0.5, 0.85], [-0.5, -0.85], [0.5, -0.85]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 6), white);
    leg.position.set(x, 0.5, z);
    legs.add(leg);
  }
  g.add(legs);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), std('#ffd60a', { metalness: 0.8 }));
  bell.position.set(0, 1.35, 1.6);
  g.add(bell);
  return g;
}

function boomMesh() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff9f1c', transparent: true, opacity: 0.85 }));
  s.position.y = 1;
  s.name = 'ball';
  g.add(s);
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.9 }));
  s2.position.y = 1;
  s2.name = 'core';
  g.add(s2);
  return g;
}

const BUILDERS = { rocket: rocketMesh, bomb: bombMesh, oil: oilMesh, barrel: barrelMesh, cow: cowMesh, boom: boomMesh };

export function propMesh(kind) {
  const root = new THREE.Group();
  const body = (BUILDERS[kind] || bombMesh)();
  body.name = 'body';
  body.traverse((m) => { if (m.isMesh && kind !== 'oil' && kind !== 'boom') m.castShadow = true; });
  root.add(body);
  // сянка за предметите, които падат от небето
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.09;
  shadow.name = 'shadow';
  shadow.visible = false;
  root.add(shadow);
  root.userData.kind = kind;
  return root;
}

export class PropSync {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
  }

  // list: [[id, kind, x, z, y, h], ...]; smooth > 0 плавно доближава позициите
  sync(list, t, dt = 0, smooth = 0) {
    const seen = new Set();
    for (const [id, kind, x, z, y, h] of list) {
      seen.add(id);
      let m = this.map.get(id);
      if (!m) {
        m = propMesh(kind);
        m.position.set(x, 0, z);
        this.scene.add(m);
        this.map.set(id, m);
      }
      const k = smooth > 0 ? 1 - Math.exp(-dt * smooth) : 1;
      m.position.x += (x - m.position.x) * k;
      m.position.z += (z - m.position.z) * k;
      const body = m.getObjectByName('body');
      const shadow = m.getObjectByName('shadow');
      body.position.y = (kind === 'rocket' ? 1 : 0) + Math.max(0, y);
      shadow.visible = y > 0.3;
      if (y > 0.3) {
        const u = Math.min(1, y / 30);
        shadow.scale.setScalar(1.2 - u * 0.8);
        shadow.material.opacity = 0.55 - u * 0.35;
      }
      if (kind === 'boom') {
        const s = 1 + h * 9;
        body.getObjectByName('ball').scale.setScalar(s);
        body.getObjectByName('core').scale.setScalar(s * 0.7);
        body.getObjectByName('ball').material.opacity = Math.max(0, 0.85 - h * 1.6);
        body.getObjectByName('core').material.opacity = Math.max(0, 0.9 - h * 2);
      } else {
        body.rotation.y = h;
      }
      if (y > 0.3 && kind !== 'boom') body.rotation.z = Math.sin(t * 9 + id) * 0.4; // въртене при падане
      else if (kind !== 'boom') body.rotation.z = 0;
      const blink = body.getObjectByName('blink');
      if (blink) blink.visible = Math.sin(t * 12) > 0;
      const flick = body.getObjectByName('flicker');
      if (flick) flick.scale.set(1, 0.7 + Math.random() * 0.6, 1);
      const legs = body.getObjectByName('legs');
      if (legs && y <= 0.3) legs.children.forEach((l, i) => { l.rotation.x = Math.sin(t * 8 + i * Math.PI) * 0.4; });
    }
    for (const [id, m] of this.map) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        m.traverse((o) => { o.geometry?.dispose(); });
        this.map.delete(id);
      }
    }
  }

  clear() { this.sync([], 0); }
}
