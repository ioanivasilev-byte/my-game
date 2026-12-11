// Снимка от финала: подиум с първите три коли, имена и времена.
// Прави се на главния екран и се изпраща на телефоните за споделяне.
import * as THREE from 'three';
import { buildVehicle } from './vehicles.js';

const W = 1280, H = 720;
let renderer = null;

export async function makePodiumPhoto({ ranked, title, subtitle, sky = '#8ecae6', teamLine = '' }) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(W, H, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky);
  scene.add(new THREE.HemisphereLight('#ffffff', '#445566', 1.3));
  const sun = new THREE.DirectionalLight('#fff4dd', 2.4);
  sun.position.set(6, 14, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);
  const disposables = [];

  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: '#2b2d42' }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // подиум: 2 – 1 – 3
  const slots = [
    { i: 1, x: -4.6, h: 1.6, color: '#c0c7d0' },
    { i: 0, x: 0, h: 2.4, color: '#ffd60a' },
    { i: 2, x: 4.6, h: 1.0, color: '#cd7f32' },
  ];
  for (const sl of slots) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(4.4, sl.h, 3.6), new THREE.MeshStandardMaterial({ color: sl.color, roughness: 0.4 }));
    block.position.set(sl.x, sl.h / 2, 0);
    block.castShadow = block.receiveShadow = true;
    scene.add(block);
    const num = numberPlate(String(sl.i + 1));
    disposables.push(num.material.map);
    num.position.set(sl.x, sl.h / 2, 1.81);
    scene.add(num);
    const r = ranked[sl.i];
    if (!r) continue;
    const car = buildVehicle(r.vehicle);
    car.position.set(sl.x, sl.h, 0);
    car.rotation.y = sl.i === 0 ? 0.35 : sl.i === 1 ? 0.6 : 0.1;
    car.scale.setScalar(1.05);
    car.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(car);
  }

  // конфети
  const colors = ['#e63946', '#ffd60a', '#3a86ff', '#52b788', '#ff4fa3', '#ffffff'];
  for (let i = 0; i < 160; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.3), new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
    m.position.set((Math.random() - 0.5) * 22, 1 + Math.random() * 9, (Math.random() - 0.5) * 10 - 2);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    scene.add(m);
  }

  const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);
  cam.position.set(0, 5.4, 15.5);
  cam.lookAt(0, 2.4, 0);
  renderer.render(scene, cam);

  // надписи отгоре в 2D
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d');
  g.drawImage(renderer.domElement, 0, 0);
  const grad = g.createLinearGradient(0, 0, 0, 150);
  grad.addColorStop(0, 'rgba(13,27,42,0.85)');
  grad.addColorStop(1, 'rgba(13,27,42,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, 150);
  g.textAlign = 'center';
  g.fillStyle = '#ffd60a';
  g.font = 'italic 900 54px Segoe UI, sans-serif';
  g.fillText('TURBO PARTY RACE', W / 2, 62);
  g.fillStyle = '#fff';
  g.font = 'bold 28px Segoe UI, sans-serif';
  g.fillText(`${title} · ${subtitle}`, W / 2, 102);
  if (teamLine) {
    g.font = 'bold 24px Segoe UI, sans-serif';
    g.fillText(teamLine, W / 2, 136);
  }
  // имена под подиума
  const bottom = g.createLinearGradient(0, H - 150, 0, H);
  bottom.addColorStop(0, 'rgba(13,27,42,0)');
  bottom.addColorStop(1, 'rgba(13,27,42,0.9)');
  g.fillStyle = bottom;
  g.fillRect(0, H - 150, W, 150);
  const xs = { 1: W * 0.24, 0: W / 2, 2: W * 0.76 };
  const medals = ['🥇', '🥈', '🥉'];
  ranked.slice(0, 3).forEach((r, i) => {
    g.font = 'bold 34px Segoe UI, sans-serif';
    g.fillStyle = '#fff';
    g.fillText(`${medals[i]} ${r.name}`, xs[i], H - 58);
    if (r.time) {
      g.font = '24px Segoe UI, sans-serif';
      g.fillStyle = '#ffd60a';
      g.fillText(r.time, xs[i], H - 24);
    }
  });

  // почистване
  scene.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
  disposables.forEach((d) => d.dispose());
  return out.toDataURL('image/jpeg', 0.82);
}

function numberPlate(text) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.font = 'bold 96px Segoe UI, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
}
