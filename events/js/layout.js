// Подредба в метри. Олтарът е в далечния край (отрицателно z), камерата гледа към него.
export const ALTAR = { x: 0, z: -14.5 };
export const BOUNDS = { x: 19, z0: -12.5, z1: 15 };

export const tableRadius = (s) => s.table === 'round' ? 0.45 + s.size * 0.055 : 0.5;
export const tableLength = (s) => s.size / 2 * 0.62 + 0.1;

// Полуразмери на отпечатъка заедно със столовете
export function tableFoot(s) {
  if (s.table === 'round') { const r = tableRadius(s) + 0.62; return { hx: r, hz: r, round: true }; }
  return { hx: 1.15, hz: tableLength(s) / 2 + 0.05 };
}

export const ITEM_FOOT = {
  dance: { hx: 3, hz: 3 }, dj: { hx: 1.3, hz: 0.8 }, speaker: { hx: 0.4, hz: 0.4 }, bar: { hx: 1.9, hz: 1 },
  cake: { hx: 0.65, hz: 0.65 }, tower: { hx: 0.6, hz: 0.6 }, photo: { hx: 1.5, hz: 0.8 }, lounge: { hx: 1.9, hz: 1.3 },
  couple: { hx: 1.5, hz: 0.9 },
  band: { hx: 2.7, hz: 1.7 }, letters: { hx: 2.1, hz: 0.35 }, sparks: { hx: 0.25, hz: 0.25 }, coffee: { hx: 1.1, hz: 0.8 }, icecream: { hx: 1.1, hz: 0.8 },
  grill: { hx: 1.5, hz: 0.9 }, booth: { hx: 1.2, hz: 1.2 }, balloons: { hx: 1.9, hz: 0.45 }, welcome: { hx: 0.6, hz: 0.5 }, gifts: { hx: 0.95, hz: 0.6 },
  car: { hx: 2.25, hz: 0.95 }, castle: { hx: 2.2, hz: 2.05 }, screen: { hx: 2, hz: 0.55 }, popcorn: { hx: 1.1, hz: 0.8 }, hightop: { hx: 0.55, hz: 0.55 }, olive: { hx: 0.45, hz: 0.45 },
  buffet: { hx: 1.75, hz: 0.75 }, piano: { hx: 0.95, hz: 1.5 }, lectern: { hx: 0.5, hz: 0.45 },
  kids: { hx: 1.7, hz: 1.4 }, swing: { hx: 1.4, hz: 0.7 }, firepit: { hx: 1.3, hz: 1.3 }, heater: { hx: 0.3, hz: 0.3 }, parasol: { hx: 0.35, hz: 0.35 },
};

const ITEM_POS = {
  couple: [[0, -9.6, 0]],
  dance: [[0, -2.6, 0]],
  dj: [[-8, -11.4, 0]],
  speaker: [[-6, -11.5, 0.2], [-10, -11.5, 0], [6, -11.5, -0.2], [15.8, -11.5, -0.4]],
  bar: [[9.3, -11.3, 0], [13.8, -11.3, 0]],
  cake: [[-3.6, -9.9, 0]],
  tower: [[3.6, -9.9, 0]],
  photo: [[-13.6, -11.6, 0.25]],
  band: [[-17.4, -4.4, Math.PI / 2]], letters: [[16.6, -7.4, -0.8]], sparks: [[-3.5, -6.1, 0], [3.5, -6.1, 0], [-3.5, 1, 0], [3.5, 1, 0]],
  icecream: [[17.8, -2.6, -Math.PI / 2]], coffee: [[17.8, 0.4, -Math.PI / 2]], grill: [[17.7, 4, -Math.PI / 2]], booth: [[17.6, 11, -Math.PI / 2]],
  car: [[-14, 14, 0.35]], castle: [[16.4, 14, -0.9]], screen: [[-13.4, -11.4, 0.3]], popcorn: [[17.8, 7.4, -Math.PI / 2]], piano: [[-3.8, -7.4, 0.5]], lectern: [[2.9, -7.6, -0.2]],
  hightop: [[-2.4, 6.2, 0], [2.4, 6.2, 0], [0, 8, 0], [-2.4, 9.8, 0], [2.4, 9.8, 0], [0, 11.6, 0], [-2.4, 13, 0], [2.4, 13, 0]], olive: [[-4.6, -12, 0], [4.6, -12, 0], [-3.6, -8.4, 0], [3.6, -8.4, 0], [-3.7, 1.6, 0], [3.7, 1.6, 0]],
  buffet: [[-12, -11.5, 0], [12.4, -11.5, 0], [0, 13.6, 0]],
  kids: [[-17.4, 2, Math.PI / 2]], swing: [[-17.8, 5.6, Math.PI / 2]], firepit: [[-17.4, 12, 0]], balloons: [[0, 14.4, 0]], welcome: [[-2.9, 13.6, 0.3]], gifts: [[3.1, 13.4, -0.2]],
  heater: [[-3.4, 3, 0], [3.4, 3, 0], [-3.4, 6.6, 0], [3.4, 6.6, 0], [-3.4, 10.6, 0], [3.4, 10.6, 0]], parasol: [[-2.6, 4.8, 0], [2.6, 4.8, 0], [-2.6, 9.4, 0], [2.6, 9.4, 0]],
  lounge: [[0, 7.2, Math.PI], [0, 11.2, Math.PI]],
};

const SLOTS = (() => {
  const out = [];
  for (let row = 0; row < 5; row++) [5.7, 9.9, 14.1].forEach((x, c) => {
    const z = -7.2 + row * 4.25 + (c === 1 ? 1.6 : 0);
    out.push({ x: -x, z, r: 0 }, { x, z, r: 0 });
  });
  // Първо масите около дансинга
  return out.map((p, i) => [p, Math.hypot(p.x * 0.8, p.z + 2.6), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((a) => a[0]).concat([[0, 4.6], [0, 8.8], [0, 13]].map(([x, z]) => ({ x, z, r: 0 })));
})();

export const tablesNeeded = (s) => Math.ceil(s.guests / s.size);

export function tablesFor(s) {
  if (s.tables) return s.tables;
  const things = itemsFor(s), f = tableFoot(s);
  return SLOTS.filter((p) => !things.some((o) => hits({ ...p, f }, o))).slice(0, tablesNeeded(s)).map((p) => ({ ...p }));
}

// Първото свободно място за нова маса при ръчна подредба
export function freeSlot(s, tables) {
  const solid = [...tables.map((t) => ({ ...t, f: tableFoot(s) })), ...itemsFor(s)];
  for (const p of SLOTS) if (!solid.some((o) => hits({ ...p, f: tableFoot(s) }, o))) return { ...p };
  return null;
}

export function itemsFor(s) {
  const out = [];
  const add = (type, n) => { for (let i = 0; i < n; i++) {
    const id = type + i, [x, z, r] = ITEM_POS[type][i];
    out.push({ id, type, f: ITEM_FOOT[type], x, z, r, ...s.moved[id] });
  } };
  add('couple', 1);
  for (const [k, n] of Object.entries(s.items)) add(k, n);
  return out;
}

// Най-близкото свободно място до желаното за нов елемент
export function findSpot(s, tables, id) {
  const all = itemsFor(s), me = all.find((t) => t.id === id), tf = tableFoot(s), o = [...tables.map((t) => ({ ...t, f: tf })), ...all.filter((t) => t.id !== id)];
  const free = (x, z) => !o.some((q) => hits({ ...me, x, z }, q)); if (free(me.x, me.z)) return { x: me.x, z: me.z, r: me.r };
  let best = null, bd = 1e9;
  for (let x = -BOUNDS.x + 0.8; x <= BOUNDS.x - 0.8; x += 0.4) for (let z = BOUNDS.z0; z <= BOUNDS.z1; z += 0.4) { const X = +x.toFixed(2), Z = +z.toFixed(2), d = Math.hypot(X - me.x, Z - me.z); if (d < bd && free(X, Z)) { bd = d; best = { x: X, z: Z, r: me.r }; } }
  return best;
}

export function hits(a, b) {
  const box = (o) => { const c = Math.abs(Math.cos(o.r)), n = Math.abs(Math.sin(o.r));
    return o.f.round ? [o.f.hx, o.f.hz] : [o.f.hx * c + o.f.hz * n, o.f.hx * n + o.f.hz * c]; };
  const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z);
  if (a.f.round && b.f.round) return Math.hypot(dx, dz) < a.f.hx + b.f.hx - 0.15;
  const [ax, az] = box(a), [bx, bz] = box(b);
  return dx < ax + bx - 0.1 && dz < az + bz - 0.1;
}

// Гостите се разпределят равномерно по масите
export function seatCounts(s, n) {
  const g = Math.min(s.guests, n * s.size), base = Math.floor(g / n), extra = g - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

// Локални места около една маса; r е накъде гледа столът
export function seatsAround(s, k) {
  const out = [];
  if (s.table === 'round') {
    const R = tableRadius(s) + 0.28;
    for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2 + Math.PI / k; out.push({ x: Math.sin(a) * R, z: Math.cos(a) * R, r: a + Math.PI }); }
  } else {
    const L = Math.ceil(k / 2), R = k - L, len = tableLength(s) - 0.1;
    for (const [n, side] of [[L, -1], [R, 1]]) for (let i = 0; i < n; i++)
      out.push({ x: side * 0.78, z: ((i + 0.5) / n - 0.5) * len, r: side < 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  return out;
}

export function ceremonySeats(g) {
  const per = g <= 90 ? 5 : g <= 150 ? 7 : g <= 200 ? 8 : 9, out = [];
  for (let i = 0; i < g; i++) {
    const row = Math.floor(i / (per * 2)), side = i % 2 ? 1 : -1, c = Math.floor((i % (per * 2)) / 2);
    out.push({ x: side * (1.75 + c * 0.6), z: -9.2 + row * 1.05, r: Math.PI });
  }
  return out;
}
export const ceremonyRows = (g) => Math.ceil(g / ((g <= 90 ? 5 : g <= 150 ? 7 : g <= 200 ? 8 : 9) * 2));
