// Писти. Всичко по трасето се задава със:
//   s – позиция по пистата (0..1, 0 е стартът)
//   d – отместване настрани от средата (в метри, + е наляво по посоката на движение)
//
// Предмети (правят те по-бърз):
//   engine – Двигател: +макс. скорост (до 5 нива)
//   tires  – Гуми: +ускорение и завиване (до 5 нива)
//   turbo  – Турбо: заряд за мощен тласък (до 3)
//   box    – Кутия с изненада: случайно оръжие (ракета, бомба, щит, масло)
// Препятствия:
//   hammer  – въртящ се чук през пистата
//   slider  – бутало, което се движи наляво-надясно
//   oil     – петно масло: завърта те
//   mud     – кал: забавя те
//   barrels – бъчви/стена: спират те
//   boost   – стрелки на пътя: безплатно ускорение
import * as THREE from 'three';

export const TRACKS = {
  valley: {
    name: 'Зелена долина',
    desc: 'Лесна писта за загрявка',
    emoji: '🌳',
    theme: 'valley',
    width: 18,
    grip: 1,
    points: [
      [0, 0], [100, -10], [180, 35], [195, 120], [140, 175], [60, 150],
      [0, 200], [-90, 195], [-150, 120], [-130, 30], [-65, -5],
    ],
    obstacles: [
      { type: 'boost', s: 0.04, d: 0 },
      { type: 'hammer', s: 0.12, speed: 1.6 },
      { type: 'oil', s: 0.21, d: 4 }, { type: 'oil', s: 0.215, d: -4 }, { type: 'oil', s: 0.225, d: 0 },
      { type: 'barrels', s: 0.3, d: -5 }, { type: 'barrels', s: 0.3, d: 5 },
      { type: 'slider', s: 0.38, speed: 1.4 },
      { type: 'mud', s: 0.47, d: 4, r: 6 },
      { type: 'boost', s: 0.55, d: -5 },
      { type: 'hammer', s: 0.63, speed: -1.9 },
      { type: 'oil', s: 0.72, d: -5 }, { type: 'oil', s: 0.73, d: 3 },
      { type: 'slider', s: 0.81, speed: 1.8 },
      { type: 'barrels', s: 0.88, d: 0 },
      { type: 'mud', s: 0.94, d: -4, r: 5 },
    ],
    items: [
      { type: 'box', s: 0.07, d: -5 },
      { type: 'box', s: 0.07, d: 0 },
      { type: 'box', s: 0.07, d: 5 },
      { type: 'box', s: 0.43, d: -5 },
      { type: 'box', s: 0.43, d: 0 },
      { type: 'box', s: 0.43, d: 5 },
      { type: 'box', s: 0.77, d: -5 },
      { type: 'box', s: 0.77, d: 0 },
      { type: 'box', s: 0.77, d: 5 },
      { type: 'engine', s: 0.12, d: 0 },
      { type: 'turbo', s: 0.218, d: 0 },
      { type: 'tires', s: 0.3, d: 0 },
      { type: 'engine', s: 0.38, d: -6 },
      { type: 'tires', s: 0.47, d: 4 },
      { type: 'engine', s: 0.63, d: 0 },
      { type: 'turbo', s: 0.725, d: -1 },
      { type: 'tires', s: 0.81, d: 6 },
      { type: 'engine', s: 0.885, d: 0 },
      { type: 'turbo', s: 0.94, d: -4 },
    ],
  },

  canyon: {
    name: 'Пустинен каньон',
    desc: 'Много завои и повече капани',
    emoji: '🌵',
    theme: 'desert',
    width: 16,
    grip: 0.9,
    points: [
      [0, 0], [100, 0], [170, -45], [230, 10], [210, 90], [130, 100], [110, 165],
      [170, 220], [95, 280], [0, 245], [-45, 170], [-115, 140], [-140, 50], [-70, 8],
    ],
    obstacles: [
      { type: 'boost', s: 0.03, d: 0 },
      { type: 'slider', s: 0.09, speed: 1.6 },
      { type: 'hammer', s: 0.17, speed: 2.0 },
      { type: 'mud', s: 0.25, d: 0, r: 7 },
      { type: 'barrels', s: 0.31, d: 4 }, { type: 'barrels', s: 0.315, d: -4 },
      { type: 'oil', s: 0.38, d: 3 }, { type: 'oil', s: 0.385, d: -3 },
      { type: 'hammer', s: 0.46, speed: -2.2 },
      { type: 'slider', s: 0.53, speed: 2.0 },
      { type: 'boost', s: 0.6, d: 4 },
      { type: 'mud', s: 0.66, d: -3, r: 6 },
      { type: 'hammer', s: 0.74, speed: 1.8 },
      { type: 'oil', s: 0.82, d: 0 }, { type: 'oil', s: 0.83, d: 5 }, { type: 'oil', s: 0.83, d: -5 },
      { type: 'slider', s: 0.9, speed: 2.3 },
    ],
    items: [
      { type: 'box', s: 0.06, d: -5 },
      { type: 'box', s: 0.06, d: 0 },
      { type: 'box', s: 0.06, d: 5 },
      { type: 'box', s: 0.35, d: -5 },
      { type: 'box', s: 0.35, d: 0 },
      { type: 'box', s: 0.35, d: 5 },
      { type: 'box', s: 0.7, d: -5 },
      { type: 'box', s: 0.7, d: 0 },
      { type: 'box', s: 0.7, d: 5 },
      { type: 'tires', s: 0.09, d: 5 },
      { type: 'engine', s: 0.17, d: 0 },
      { type: 'turbo', s: 0.25, d: 0 },
      { type: 'engine', s: 0.312, d: 0 },
      { type: 'tires', s: 0.383, d: 0 },
      { type: 'engine', s: 0.46, d: 0 },
      { type: 'turbo', s: 0.53, d: -5 },
      { type: 'tires', s: 0.66, d: -3 },
      { type: 'engine', s: 0.74, d: 0 },
      { type: 'turbo', s: 0.828, d: 0 },
      { type: 'engine', s: 0.9, d: 5 },
    ],
  },

  ice: {
    name: 'Ледена писта',
    desc: 'Хлъзгаво! Внимавай в завоите',
    emoji: '❄️',
    theme: 'snow',
    width: 20,
    grip: 0.4,
    points: [
      [0, 0], [110, 0], [175, 60], [135, 135], [175, 200], [105, 255], [20, 215],
      [-45, 255], [-120, 200], [-100, 115], [-150, 50], [-75, 0],
    ],
    obstacles: [
      { type: 'boost', s: 0.04, d: 0 },
      { type: 'hammer', s: 0.11, speed: 1.5 },
      { type: 'barrels', s: 0.19, d: 0 },
      { type: 'slider', s: 0.27, speed: 1.3 },
      { type: 'mud', s: 0.35, d: 5, r: 6 },
      { type: 'hammer', s: 0.44, speed: -1.7 },
      { type: 'oil', s: 0.52, d: 0 }, { type: 'oil', s: 0.53, d: 6 },
      { type: 'boost', s: 0.6, d: -5 },
      { type: 'slider', s: 0.68, speed: 1.6 },
      { type: 'barrels', s: 0.76, d: 6 }, { type: 'barrels', s: 0.76, d: -6 },
      { type: 'hammer', s: 0.85, speed: 2.0 },
      { type: 'mud', s: 0.93, d: -5, r: 6 },
    ],
    items: [
      { type: 'box', s: 0.075, d: -6 },
      { type: 'box', s: 0.075, d: 0 },
      { type: 'box', s: 0.075, d: 6 },
      { type: 'box', s: 0.4, d: -6 },
      { type: 'box', s: 0.4, d: 0 },
      { type: 'box', s: 0.4, d: 6 },
      { type: 'box', s: 0.72, d: -6 },
      { type: 'box', s: 0.72, d: 0 },
      { type: 'box', s: 0.72, d: 6 },
      { type: 'engine', s: 0.11, d: 0 },
      { type: 'tires', s: 0.195, d: 0 },
      { type: 'turbo', s: 0.27, d: 7 },
      { type: 'tires', s: 0.35, d: 5 },
      { type: 'engine', s: 0.44, d: 0 },
      { type: 'turbo', s: 0.525, d: 0 },
      { type: 'engine', s: 0.68, d: -7 },
      { type: 'tires', s: 0.76, d: 0 },
      { type: 'engine', s: 0.85, d: 0 },
      { type: 'turbo', s: 0.93, d: -5 },
    ],
  },
};

export const SAMPLES = 1200;

// Изчислява точки по средата на пистата, посоки и нормали.
export function buildTrackData(def) {
  const curve = new THREE.CatmullRomCurve3(
    def.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'centripetal'
  );
  const pts = curve.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
  const tangents = [];
  const normals = []; // сочи наляво по посоката на движение
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[(i - 1 + SAMPLES) % SAMPLES];
    const b = pts[(i + 1) % SAMPLES];
    const t = new THREE.Vector3().subVectors(b, a).normalize();
    tangents.push(t);
    normals.push(new THREE.Vector3(t.z, 0, -t.x));
  }
  const length = curve.getLength();
  return { def, curve, pts, tangents, normals, length, halfWidth: def.width / 2 };
}

export function trackPoint(data, s, d = 0) {
  const i = ((Math.round(s * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  return {
    index: i,
    pos: data.pts[i].clone().addScaledVector(data.normals[i], d),
    tangent: data.tangents[i],
    normal: data.normals[i],
    angle: Math.atan2(data.tangents[i].x, data.tangents[i].z),
  };
}

// Най-близката точка от средата, търси около предишния индекс.
export function nearestIndex(data, x, z, hint = -1, window = 60) {
  let best = -1;
  let bestD = Infinity;
  const check = (i) => {
    const p = data.pts[i];
    const dd = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (dd < bestD) { bestD = dd; best = i; }
  };
  if (hint < 0) {
    for (let i = 0; i < SAMPLES; i++) check(i);
  } else {
    for (let k = -window; k <= window; k++) check((hint + k + SAMPLES) % SAMPLES);
  }
  return best;
}
