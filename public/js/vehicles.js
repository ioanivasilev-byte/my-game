// Превозни средства: части, статистики и 3D модел.
// Използва се и от гаража на телефона, и от главния екран.
import * as THREE from 'three';
import { HORNS } from './audio.js';

export const BODIES = {
  sport:  { name: 'Спортна',  emoji: '🏎️', speed: 5, accel: 3, handling: 3, mass: 1.0 },
  kart:   { name: 'Картинг',  emoji: '🛞', speed: 3, accel: 5, handling: 5, mass: 0.8 },
  jeep:   { name: 'Джип',     emoji: '🚙', speed: 3, accel: 4, handling: 3, mass: 1.4 },
  truck:  { name: 'Камион',   emoji: '🚚', speed: 4, accel: 2, handling: 2, mass: 2.0 },
  rocket: { name: 'Ракета',   emoji: '🚀', speed: 5, accel: 4, handling: 1, mass: 0.9 },
  // от магазина – различни, но не по-силни
  buggy:  { name: 'Бъги',     emoji: '🏜️', speed: 4, accel: 4, handling: 3, mass: 0.95 },
  bus:    { name: 'Автобус',  emoji: '🚌', speed: 3, accel: 2, handling: 3, mass: 2.3 },
  ufo:    { name: 'НЛО',      emoji: '🛸', speed: 4, accel: 3, handling: 4, mass: 0.85 },
  hotdog: { name: 'Хотдог',   emoji: '🌭', speed: 3, accel: 4, handling: 4, mass: 1.1 },
};

export const WHEELS = {
  standard: { name: 'Стандартни',   desc: 'Балансирани' },
  big:      { name: 'Офроуд',       desc: 'Калта и маслото ти пречат наполовина' },
  slick:    { name: 'Състезателни', desc: '+завиване, но маслото е по-опасно' },
};

export const EXTRAS = {
  none:    { name: 'Нищо' },
  spoiler: { name: 'Спойлер' },
  crown:   { name: 'Корона' },
  horns:   { name: 'Рога' },
  flag:    { name: 'Флагче' },
  duck:    { name: 'Патенце' },
  party:   { name: 'Парти шапка' },
  tophat:  { name: 'Цилиндър' },
  unicorn: { name: 'Еднорог' },
  antenna: { name: 'Антена' },
  propeller: { name: 'Перка' },
};

// следи зад колата
export const TRAILS = {
  none:    { name: 'Без следа', emoji: '➖' },
  fire:    { name: 'Огън',      emoji: '🔥' },
  rainbow: { name: 'Дъга',      emoji: '🌈' },
  hearts:  { name: 'Сърца',     emoji: '💖' },
  stars:   { name: 'Звезди',    emoji: '⭐' },
  bubbles: { name: 'Балончета', emoji: '🫧' },
};

export const COLORS = [
  '#e63946', '#ff8c1a', '#ffd60a', '#2ec4b6', '#3a86ff',
  '#8338ec', '#ff4fa3', '#52b788', '#f1f1f1', '#222831',
];
// специални бои от магазина
export const SPECIAL_COLORS = {
  '#d4af37': { name: 'Злато', metal: true },
  '#c9d1d9': { name: 'Хром', metal: true },
  '#39ff14': { name: 'Неон', neon: true },
  '#ff2bd6': { name: 'Неон розово', neon: true },
  '#00e5ff': { name: 'Неон синьо', neon: true },
};
export const ALL_COLORS = [...COLORS, ...Object.keys(SPECIAL_COLORS)];

// Магазин: цени в монети 🪙. Всичко останало е безплатно.
export const SHOP = {
  body:  { buggy: 350, bus: 400, ufo: 500, hotdog: 450 },
  color: { '#d4af37': 300, '#c9d1d9': 250, '#39ff14': 200, '#ff2bd6': 200, '#00e5ff': 200 },
  extra: { party: 120, tophat: 150, unicorn: 200, antenna: 100, propeller: 180 },
  trail: { fire: 300, rainbow: 400, hearts: 250, stars: 300, bubbles: 250 },
  horn:  { truck: 80, duck: 100, clown: 100, cow: 120, laser: 120, fanfare: 150 },
};
export const isFree = (cat, key) => !(SHOP[cat] && key in SHOP[cat]);

export function defaultVehicle() {
  const keys = Object.keys(BODIES).filter((k) => !(k in SHOP.body));
  return {
    body: keys[Math.floor(Math.random() * keys.length)],
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    wheels: 'standard',
    extra: 'none',
    horn: 'classic',
    trail: 'none',
  };
}

export function sanitizeVehicle(v) {
  v = v || {};
  return {
    body: BODIES[v.body] ? v.body : 'sport',
    color: ALL_COLORS.includes(v.color) ? v.color : COLORS[0],
    wheels: WHEELS[v.wheels] ? v.wheels : 'standard',
    extra: EXTRAS[v.extra] ? v.extra : 'none',
    horn: HORNS[v.horn] ? v.horn : 'classic',
    trail: TRAILS[v.trail] ? v.trail : 'none',
  };
}

// Статистики 1..5 за показване в гаража.
export function displayStats(v) {
  const b = BODIES[v.body];
  let handling = b.handling + (v.wheels === 'slick' ? 1 : 0);
  let speed = b.speed - (v.wheels === 'big' ? 0.5 : 0);
  return {
    speed: Math.min(5, speed),
    accel: b.accel,
    handling: Math.min(5, handling),
    weight: Math.round(b.mass * 2.5),
  };
}

// Физични параметри за симулацията.
export function physicsStats(v) {
  const s = displayStats(v);
  return {
    maxSpeed: 26 + s.speed * 2.3,    // 28.3..37.5 единици/сек
    accel: 12 + s.accel * 4,         // 16..32
    turnRate: 1.5 + s.handling * 0.28,
    grip: 6.5 + s.handling * 1.1,
    mass: BODIES[v.body].mass,
    mudResist: v.wheels === 'big' ? 0.5 : 1,
    oilResist: v.wheels === 'big' ? 0.5 : v.wheels === 'slick' ? 1.5 : 1,
  };
}

// ---------- 3D модел ----------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra });

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function wheel(radius, width, kind) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    mat('#1b1b1b', { roughness: 0.9 })
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 12),
    mat(kind === 'slick' ? '#ffd60a' : '#c9c9c9', { metalness: 0.6 })
  );
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  return g;
}

// Връща THREE.Group; напред е +Z. Колелата са в group.userData.wheels.
export function buildVehicle(v) {
  v = sanitizeVehicle(v);
  const root = new THREE.Group();
  const car = new THREE.Group();
  root.add(car);
  const sp = SPECIAL_COLORS[v.color];
  const paint = mat(v.color, sp?.metal ? { metalness: 0.95, roughness: 0.18 }
    : sp?.neon ? { metalness: 0.1, roughness: 0.3, emissive: v.color, emissiveIntensity: 0.55 }
    : { metalness: 0.3, roughness: 0.35 });
  const dark = mat('#2b2d42');
  const glass = mat('#9ad1ff', { metalness: 0.5, roughness: 0.1, transparent: true, opacity: 0.85 });
  const light = mat('#fff6b0', { emissive: '#fff2a0', emissiveIntensity: 0.6 });

  const big = v.wheels === 'big';
  let wr = big ? 0.55 : 0.42;
  let ww = big ? 0.45 : 0.35;
  let wheelPos = [];
  let topY = 1.2;

  switch (v.body) {
    case 'sport': {
      car.add(box(1.8, 0.5, 3.6, paint, 0, 0.55, 0));
      car.add(box(1.5, 0.35, 1.5, glass, 0, 0.95, -0.2));
      car.add(box(1.7, 0.18, 0.9, paint, 0, 0.88, 1.2));
      car.add(box(0.4, 0.15, 0.05, light, -0.55, 0.6, 1.8));
      car.add(box(0.4, 0.15, 0.05, light, 0.55, 0.6, 1.8));
      wheelPos = [[-0.95, 1.2], [0.95, 1.2], [-0.95, -1.2], [0.95, -1.2]];
      topY = 1.15;
      break;
    }
    case 'kart': {
      car.add(box(1.4, 0.25, 2.6, paint, 0, 0.4, 0));
      car.add(box(0.7, 0.5, 0.6, dark, 0, 0.75, -0.4));
      car.add(box(1.6, 0.15, 0.4, paint, 0, 0.45, 1.35));
      const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 16), dark);
      wheelRing.position.set(0, 0.9, 0.35);
      wheelRing.rotation.x = -0.6;
      car.add(wheelRing);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), paint);
      helmet.position.set(0, 1.25, -0.35);
      helmet.castShadow = true;
      car.add(helmet);
      wr = big ? 0.5 : 0.36; ww = big ? 0.45 : 0.4;
      wheelPos = [[-0.85, 0.95], [0.85, 0.95], [-0.85, -0.95], [0.85, -0.95]];
      topY = 1.55;
      break;
    }
    case 'jeep': {
      car.add(box(1.9, 0.8, 3.3, paint, 0, 0.85, 0));
      car.add(box(1.8, 0.7, 1.8, paint, 0, 1.55, -0.4));
      car.add(box(1.82, 0.45, 1.3, glass, 0, 1.6, -0.3));
      car.add(box(2.0, 0.2, 0.3, dark, 0, 0.6, 1.7));
      car.add(box(0.35, 0.2, 0.05, light, -0.6, 1.0, 1.66));
      car.add(box(0.35, 0.2, 0.05, light, 0.6, 1.0, 1.66));
      const spare = wheel(0.4, 0.3, v.wheels);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 1.0, -1.8);
      car.add(spare);
      wr = big ? 0.65 : 0.52; ww = big ? 0.5 : 0.42;
      wheelPos = [[-1.0, 1.1], [1.0, 1.1], [-1.0, -1.1], [1.0, -1.1]];
      topY = 1.95;
      break;
    }
    case 'truck': {
      car.add(box(2.0, 1.3, 1.4, paint, 0, 1.2, 1.3));
      car.add(box(1.9, 0.55, 0.1, glass, 0, 1.45, 2.0));
      car.add(box(2.0, 1.6, 2.6, mat('#eeeeee'), 0, 1.35, -0.8));
      car.add(box(2.1, 0.3, 4.2, dark, 0, 0.5, 0));
      car.add(box(0.35, 0.2, 0.05, light, -0.65, 0.95, 2.02));
      car.add(box(0.35, 0.2, 0.05, light, 0.65, 0.95, 2.02));
      const stripe = box(2.02, 0.3, 2.62, paint, 0, 1.6, -0.8);
      stripe.castShadow = false;
      car.add(stripe);
      wr = big ? 0.62 : 0.5; ww = big ? 0.5 : 0.4;
      wheelPos = [[-1.05, 1.4], [1.05, 1.4], [-1.05, -0.6], [1.05, -0.6], [-1.05, -1.6], [1.05, -1.6]];
      topY = 2.2;
      break;
    }
    case 'buggy': {
      car.add(box(1.6, 0.3, 3.0, paint, 0, 0.6, 0));
      const cage = mat('#2b2d42');
      for (const sx of [-0.6, 0.6]) {
        car.add(box(0.1, 0.9, 0.1, cage, sx, 1.2, 0.5));
        car.add(box(0.1, 0.9, 0.1, cage, sx, 1.2, -0.7));
        car.add(box(0.1, 0.1, 1.3, cage, sx, 1.65, -0.1));
      }
      car.add(box(1.3, 0.1, 0.1, cage, 0, 1.65, 0.5));
      car.add(box(1.3, 0.1, 0.1, cage, 0, 1.65, -0.7));
      car.add(box(0.7, 0.5, 0.7, dark, 0, 0.95, -0.2));
      car.add(box(1.0, 0.5, 0.8, mat('#555'), 0, 0.9, -1.25));
      car.add(box(0.3, 0.15, 0.05, light, -0.5, 0.7, 1.52));
      car.add(box(0.3, 0.15, 0.05, light, 0.5, 0.7, 1.52));
      wr = big ? 0.62 : 0.55; ww = big ? 0.5 : 0.45;
      wheelPos = [[-1.0, 1.05], [1.0, 1.05], [-1.0, -1.05], [1.0, -1.05]];
      topY = 1.75;
      break;
    }
    case 'bus': {
      car.add(box(2.1, 1.9, 4.8, paint, 0, 1.45, 0));
      car.add(box(2.12, 0.6, 4.2, glass, 0, 1.85, -0.2));
      car.add(box(1.9, 0.6, 0.06, glass, 0, 1.85, 2.41));
      car.add(box(2.14, 0.15, 4.82, mat('#ffffff'), 0, 1.0, 0));
      car.add(box(0.35, 0.2, 0.05, light, -0.7, 0.85, 2.42));
      car.add(box(0.35, 0.2, 0.05, light, 0.7, 0.85, 2.42));
      wr = big ? 0.62 : 0.5; ww = big ? 0.5 : 0.4;
      wheelPos = [[-1.05, 1.6], [1.05, 1.6], [-1.05, -1.6], [1.05, -1.6]];
      topY = 2.4;
      break;
    }
    case 'ufo': {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.2, 0.45, 24), paint);
      disc.position.y = 0.9;
      disc.castShadow = true;
      car.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.08, 8, 32), mat('#c9d1d9', { metalness: 0.9, roughness: 0.2 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.95;
      car.add(rim);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      dome.position.y = 1.1;
      car.add(dome);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), light);
        l.position.set(Math.cos(a) * 1.45, 0.75, Math.sin(a) * 1.45);
        car.add(l);
      }
      wr = big ? 0.45 : 0.35; ww = big ? 0.4 : 0.3;
      wheelPos = [[-0.8, 0.8], [0.8, 0.8], [-0.8, -0.8], [0.8, -0.8]];
      topY = 1.85;
      break;
    }
    case 'hotdog': {
      const bun = mat('#e9a55b', { roughness: 0.8 });
      for (const sx of [-0.45, 0.45]) {
        const half = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 2.6, 6, 14), bun);
        half.rotation.x = Math.PI / 2;
        half.position.set(sx, 0.85, 0);
        half.castShadow = true;
        car.add(half);
      }
      const sausage = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 3.1, 6, 14), paint);
      sausage.rotation.x = Math.PI / 2;
      sausage.position.set(0, 1.2, 0);
      sausage.castShadow = true;
      car.add(sausage);
      const mustard = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12), mat('#ffd60a'));
      mustard.rotation.y = Math.PI / 2;
      mustard.position.set(0, 1.52, 0.6);
      car.add(mustard);
      wheelPos = [[-0.9, 1.15], [0.9, 1.15], [-0.9, -1.15], [0.9, -1.15]];
      topY = 1.6;
      break;
    }
    case 'rocket': {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 3.2, 16), paint);
      hull.rotation.x = Math.PI / 2;
      hull.position.set(0, 0.85, -0.1);
      hull.castShadow = true;
      car.add(hull);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.2, 16), mat('#f1f1f1'));
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.85, 2.1);
      nose.castShadow = true;
      car.add(nose);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      cockpit.position.set(0, 1.45, 0.4);
      car.add(cockpit);
      for (const s of [-1, 1]) car.add(box(0.12, 0.8, 0.9, mat('#f1f1f1'), s * 0.8, 1.2, -1.3));
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.5, 1.0, 12),
        new THREE.MeshBasicMaterial({ color: '#ff9f1c', transparent: true, opacity: 0.85 })
      );
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0, 0.85, -2.2);
      flame.name = 'flame';
      car.add(flame);
      wheelPos = [[-0.9, 1.0], [0.9, 1.0], [-0.9, -1.1], [0.9, -1.1]];
      topY = 1.9;
      break;
    }
  }

  const wheels = [];
  for (const [x, z] of wheelPos) {
    const w = wheel(wr, ww, v.wheels);
    w.position.set(x, wr, z);
    car.add(w);
    wheels.push(w);
  }
  // повдигаме каросерията, ако гумите са големи
  if (big) car.children.forEach((c) => { if (!wheels.includes(c)) c.position.y += 0.2; });

  addExtra(car, v.extra, topY + (big ? 0.2 : 0), paint);

  root.userData.trail = v.trail;
  root.userData.wheels = wheels;
  root.userData.wheelRadius = wr;
  root.userData.car = car;
  return root;
}

function addExtra(car, extra, topY, paint) {
  switch (extra) {
    case 'spoiler': {
      const g = new THREE.Group();
      g.add(box(1.9, 0.08, 0.5, mat('#222'), 0, 0.5, 0));
      g.add(box(0.1, 0.5, 0.1, mat('#222'), -0.6, 0.25, 0));
      g.add(box(0.1, 0.5, 0.1, mat('#222'), 0.6, 0.25, 0));
      g.position.set(0, topY - 0.4, -1.55);
      car.add(g);
      break;
    }
    case 'crown': {
      const gold = mat('#ffd60a', { metalness: 0.8, roughness: 0.25 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12, 1, true), gold);
      ring.position.set(0, topY + 0.12, -0.2);
      car.add(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 6), gold);
        spike.position.set(Math.cos(a) * 0.33, topY + 0.38, -0.2 + Math.sin(a) * 0.33);
        car.add(spike);
      }
      break;
    }
    case 'horns': {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.8, 10), mat('#f5ebe0'));
        horn.position.set(s * 0.55, topY + 0.25, 0.1);
        horn.rotation.z = -s * 0.7;
        horn.castShadow = true;
        car.add(horn);
      }
      break;
    }
    case 'flag': {
      const pole = box(0.05, 1.4, 0.05, mat('#ddd'), 0.6, topY + 0.6, -1.2);
      car.add(pole);
      const flag = box(0.03, 0.4, 0.6, paint, 0.6, topY + 1.1, -1.5);
      flag.name = 'flag';
      car.add(flag);
      break;
    }
    case 'party': {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 14), mat('#ff4fa3'));
      hat.position.set(0, topY + 0.45, -0.2);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat('#ffd60a'));
      pom.position.set(0, topY + 0.95, -0.2);
      [hat, pom].forEach((m) => { m.castShadow = true; car.add(m); });
      break;
    }
    case 'tophat': {
      const black = mat('#111111');
      car.add(box(0.9, 0.06, 0.9, black, 0, topY + 0.03, -0.2));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.7, 16), black);
      top.position.set(0, topY + 0.4, -0.2);
      top.castShadow = true;
      car.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 16), mat('#e63946'));
      band.position.set(0, topY + 0.15, -0.2);
      car.add(band);
      break;
    }
    case 'unicorn': {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.1, 12), mat('#ffd6ff', { emissive: '#ff9bf2', emissiveIntensity: 0.3 }));
      horn.position.set(0, topY + 0.5, 0.5);
      horn.rotation.x = 0.5;
      horn.castShadow = true;
      car.add(horn);
      break;
    }
    case 'antenna': {
      car.add(box(0.04, 1.6, 0.04, mat('#999'), -0.6, topY + 0.8, -1.2));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat('#ff8c1a'));
      ball.position.set(-0.6, topY + 1.65, -1.2);
      car.add(ball);
      break;
    }
    case 'propeller': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint);
      cap.position.set(0, topY, -0.2);
      car.add(cap);
      const prop = new THREE.Group();
      prop.name = 'propeller';
      prop.position.set(0, topY + 0.38, -0.2);
      prop.add(box(1.2, 0.03, 0.14, mat('#3a86ff'), 0, 0, 0));
      prop.add(box(0.14, 0.03, 1.2, mat('#ffd60a'), 0, 0, 0));
      car.add(prop);
      break;
    }
    case 'duck': {
      const yellow = mat('#ffd60a');
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), yellow);
      body.scale.set(1, 0.8, 1.25);
      body.position.set(0, topY + 0.25, -0.2);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), yellow);
      head.position.set(0, topY + 0.6, 0.05);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 8), mat('#ff8c1a'));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, topY + 0.58, 0.32);
      [body, head, beak].forEach((m) => { m.castShadow = true; car.add(m); });
      break;
    }
  }
}
