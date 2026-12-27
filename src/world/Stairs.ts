import * as THREE from 'three';
import { Rng } from '../core/math';
import type { StairFlight, StairStyle } from './CollisionWorld';
import type { Ctx } from './Structures';

/** What a flight looks like when the map does not say: by the material it was asked for in. */
const BY_MATERIAL: Record<string, StairStyle> = {
  concrete: 'concrete', floorConcrete: 'station', floorDamaged: 'broken', metalPlate: 'steel', wood: 'wood', timber: 'wood', timberGrey: 'wood',
  sandstone: 'stone', fieldstone: 'stone', terracotta: 'moorish',
};
/** Styles standing on a full block; the others are open underneath. */
const SOLID = new Set<StairStyle>(['station', 'stone', 'moorish']);

export interface StairOpts {
  style?: StairStyle;
  /** Old paint and rust on steel. */
  rust?: boolean;
  /** The map builds its own handrails. */
  rails?: boolean;
}

type Dir = 'x+' | 'x-' | 'z+' | 'z-';

/** Straight stair run; `dir` is the direction of ascent. Collision is added here, the visible stairs in `finishStairs`. */
export function stairs(ctx: Ctx, m: string, x: number, z: number, dir: Dir, width: number, y0: number, y1: number, run: number, o: StairOpts = {}) {
  const col = ctx.wb.col, rise = y1 - y0, n = Math.max(1, Math.ceil(rise / 0.19)), sh = rise / n, sd = run / n;
  let style = o.style ?? BY_MATERIAL[m] ?? 'concrete';
  if (rise < 1.3 && style !== 'station') style = 'stone';
  // on uneven ground the whole flight reaches down into the soil
  const T = col.terrain;
  let base = y0;
  if (T)
    for (let k = 0; k <= run; k += 0.5)
      for (const s of [-0.5, 0, 0.5]) {
        const e = k * (dir[1] === '+' ? 1 : -1), h = dir[0] === 'x' ? T.h(x + e, z + s * width) : T.h(x + s * width, z + e);
        if (y0 - h < 1.2) base = Math.min(base, h - 0.12);
      }
  const f: StairFlight = { x, z, dir, width, y0, y1, run, m, style, n, base, rust: !!o.rust, rails: o.rails !== false };
  col.stairs.push(f);
  const surface = style === 'steel' ? 'metal' : style === 'wood' || style === 'cottage' ? 'wood' : style === 'moorish' ? 'tile' : 'concrete';
  const thick = SOLID.has(style) ? 1e3 : style === 'steel' || style === 'wood' ? 0.22 : 0.36;
  for (let i = 0; i < n; i++) {
    const top = y0 + sh * (i + 1), lo = Math.max(base, top - thick);
    const [a, b] = span(f, i * sd, (i + 1) * sd, -width / 2, width / 2);
    ctx.wb.collider(a[0], lo, a[1], b[0], top, b[1], surface);
    // nobody fits under the lowest steps, bullets do
    if (lo > base + 0.02 && lo - base < (T ? 2.35 : 1.95)) ctx.wb.collider(a[0], base, a[1], b[0], lo, b[1], surface).penetrable = true;
  }
}

/** World XZ corners of a rectangle given along the run (k) and across it (s). */
function span(f: { x: number; z: number; dir: string }, k0: number, k1: number, s0: number, s1: number) {
  const g = f.dir[1] === '+' ? 1 : -1, ax = f.dir[0] === 'x';
  const a = ax ? [f.x + k0 * g, f.z + s0] : [f.x + s0, f.z + k0 * g], b = ax ? [f.x + k1 * g, f.z + s1] : [f.x + s1, f.z + k1 * g];
  return [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]];
}

const V2 = (a: number, b: number) => new THREE.Vector2(a, b);

/** Builds what is seen of every flight, once the walls around them are known. */
export function finishStairs(ctx: Ctx) {
  for (const f of ctx.wb.col.stairs) build(ctx, f);
}

function build(ctx: Ctx, f: StairFlight) {
  const { wb } = ctx, { mb, col } = wb, { n, run, y0, y1, width: W, base, style } = f;
  const rise = y1 - y0, sh = rise / n, sd = run / n, slope = rise / run, ang = Math.atan(slope), rng = new Rng(Math.abs(Math.round(f.x * 131 + f.z * 717 + y0 * 97)) + 5);
  const H = W / 2;
  // local frame: k along the run, y up, s across
  const X = new THREE.Vector3(f.dir === 'x+' ? 1 : f.dir === 'x-' ? -1 : 0, 0, f.dir === 'z+' ? 1 : f.dir === 'z-' ? -1 : 0), Y = new THREE.Vector3(0, 1, 0);
  const M = new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y)).setPosition(f.x, 0, f.z);
  const put = (m: string, g: THREE.BufferGeometry, cast = true) => mb.add(m, g.applyMatrix4(M), { castShadow: cast });
  const box = (m: string, k0: number, a: number, s0: number, k1: number, b: number, s1: number, cast = true) => {
    const g = new THREE.BoxGeometry(k1 - k0, b - a, s1 - s0);
    g.translate((k0 + k1) / 2, (a + b) / 2, (s0 + s1) / 2);
    put(m, g, cast);
  };
  /** Bar along the slope between two distances, centred `up` above the line of the step edges. */
  const bar = (m: string, k0: number, k1: number, up: number, h: number, s0: number, s1: number, cast = true) => {
    const g = new THREE.BoxGeometry((k1 - k0) / Math.cos(ang), h, s1 - s0);
    g.rotateZ(ang);
    g.translate((k0 + k1) / 2, edge((k0 + k1) / 2) + up, (s0 + s1) / 2);
    put(m, g, cast);
  };
  const rod = (m: string, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6) => {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    put(m, g, false);
  };
  const edge = (k: number) => y0 + sh + slope * k, top = (i: number) => y0 + sh * (i + 1);
  /** Body with a sawtooth top; `under` is the thickness of the sloping slab, Infinity for a full block. */
  const body = (m: string, under: number, s0: number, s1: number, drop = 0, back = 0) => {
    const p = [V2(back, y0 - (under > 9 ? y0 - base : 0))];
    for (let i = 0; i < n; i++) p.push(V2(i * sd + back, i ? top(i - 1) - drop : Math.max(p[0].y + 0.001, y0)), V2(i * sd + back, top(i) - drop));
    p.push(V2(run, y1 - drop));
    if (under > 9) p.push(V2(run, base));
    else p.push(V2(run, y1 - under), V2(Math.min(run * 0.6, under / slope), y0));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(p), { depth: s1 - s0, bevelEnabled: false });
    g.translate(0, 0, s0);
    put(m, g);
  };

  // ---- what stands beside the flight
  const wallAt = (side: number, k: number) => {
    const [a, b] = span(f, k - 0.05, k + 0.05, side > 0 ? H + 0.03 : -H - 0.3, side > 0 ? H + 0.3 : -H - 0.03), y = edge(k) + 0.5;
    let hit = false;
    col.query(a[0], a[1], b[0], b[1], (c) => {
      if (!c.penetrable && c.minY < y && c.maxY > y + 0.4) hit = true;
    });
    return hit;
  };
  const free = (k: number, y: number) => {
    const [a] = span(f, k, k, 0, 0);
    return col.capsuleFree(a[0], y + 0.55, a[1], 0.3, 1);
  };
  const from = free(-0.55, y0) ? 0.12 : 1.05, to = free(run + 0.45, y1) ? run - 0.05 : run - 1.1;
  const sides = [-1, 1].map((s) => ({ s, wall: [0.2, 0.5, 0.8].filter((k) => wallAt(s, run * k)).length >= 2 }));
  /** Stops people on an open side, not bullets. Outside the width, so that the way stays as wide. */
  const guard = (s: number, h: number, t = 0.05, penetrable = true) => {
    for (let k = from; k < to - 0.02; k += sd * 2) {
      const e = Math.min(to, k + sd * 2), [a, b] = span(f, k, e, s > 0 ? H + 0.005 : -H - 0.005 - t, s > 0 ? H + 0.005 + t : -H - 0.005);
      wb.collider(a[0], edge(k) - 0.3, a[1], b[0], edge(e) + h - 0.1, b[1], style === 'wood' || style === 'cottage' ? 'wood' : style === 'stone' ? 'concrete' : 'metal').penetrable = penetrable;
    }
  };
  const railed = f.rails && rise > 1.3 && to - from > 1;

  /** Tube handrail with posts, knee rail and rounded ends. */
  const tubeRail = (m: string, s: number, posts: number) => {
    const c = s * (H + 0.03), at = (k: number, h: number) => new THREE.Vector3(k, edge(k) + h, c);
    rod(m, at(from, 0.95), at(to, 0.95), 0.024, 8);
    rod(m, at(from, 0.5), at(to, 0.5), 0.015);
    const q = Math.max(1, Math.round((to - from) / posts));
    for (let i = 0; i <= q; i++) {
      const k = from + ((to - from) * i) / q;
      rod(m, at(k, -0.2), at(k, 0.95), 0.02);
    }
    guard(s, 1);
  };
  /** Rail on brackets along a wall. */
  const wallRail = (m: string, s: number) => {
    const c = s * (H - 0.045), at = (k: number, h: number, d = 0) => new THREE.Vector3(k, edge(k) + h, c + s * d);
    rod(m, at(0.25, 0.9), at(run - 0.25, 0.9), 0.021, 8);
    for (let k = 0.5; k < run - 0.3; k += 1.4) rod(m, at(k, 0.87), at(k, 0.8, 0.08), 0.01, 5);
  };
  const legs = (m: string, t: number) => {
    // carried by posts where the flight is high
    if (y1 - y0 < 2.2) return;
    for (const q of y1 - y0 > 4.6 ? [0.45, 0.8] : [0.72]) {
      const k = run * q, y = edge(k) - 0.3;
      const [p] = span(f, k, k, 0, 0);
      if (!free(k, y0) || (col.terrain && y0 - col.terrain.h(p[0], p[1]) > 1)) continue;
      for (const s of [-1, 1]) box(m, k - t, base, s * (H - 0.06) - t, k + t, y, s * (H - 0.06) + t);
      box(m, k - t * 0.7, y - 0.28, -H + 0.06, k + t * 0.7, y - 0.16, H - 0.06);
    }
  };

  // the foot of an open flight on sloping ground stands on a sill
  if (!SOLID.has(style) && base < y0 - 0.01) box(style === 'steel' ? 'concrete' : style === 'broken' ? 'floorDamaged' : f.m, -0.04, base, -H - 0.02, Math.min(run, sd * 1.5), style === 'concrete' || style === 'broken' ? y0 + 0.02 : top(0) - 0.045, H + 0.02);

  if (style === 'concrete') {
    body(f.m === 'floorDamaged' ? 'concrete' : f.m, 0.34, -H, H);
    // steel angles let into the edges
    if (rng.chance(0.6)) for (let i = 0; i < n; i++) box('darkMetal', i * sd - 0.012, top(i) - 0.03, -H + 0.06, i * sd + 0.035, top(i) + 0.004, H - 0.06, false);
    if (railed) for (const { s, wall } of sides) wall ? wallRail('rail', s) : tubeRail('paintedMetal', s, 1.5);
  } else if (style === 'broken') {
    // an inner core keeps it closed where pieces have broken out
    body('floorDamaged', 0.32, -H + 0.01, H - 0.01, 0.07, 0.09);
    for (let i = 0; i < n; i++) {
      let s = -H;
      while (s < H - 0.01) {
        let w = rng.range(0.5, 1.5);
        if (H - s - w < 0.3) w = H - s;
        const side = s === -H || s + w > H - 0.01, inner = i > 0 && i < n - 1;
        if (inner && w < 0.9 && rng.chance(side ? 0.22 : 0.07)) {
          // a lump has broken off: the bars show
          for (const d of [0.04, 0.12]) rod('rust', new THREE.Vector3(i * sd + d, top(i) - 0.035, s - 0.03), new THREE.Vector3(i * sd + d + rng.range(-0.02, 0.02), top(i) - 0.03, s + w + 0.03), 0.007, 5);
          box('floorDamaged', i * sd + 0.17, top(i) - 0.12, s, (i + 1) * sd + 0.02, top(i), s + w);
        } else box('floorDamaged', i * sd + (rng.chance(0.35) ? rng.range(0.008, 0.035) : 0), top(i) - 0.3, s, (i + 1) * sd + 0.02, top(i) - (rng.chance(0.3) ? rng.range(0.002, 0.008) : 0), s + w);
        s += w;
      }
      for (let j = rng.int(0, 2); j > 0; j--) {
        const r = rng.range(0.02, 0.06), g = new THREE.IcosahedronGeometry(r, 0);
        g.scale(1, 0.65, rng.range(0.7, 1.3));
        g.rotateY(rng.range(0, 6));
        g.translate(i * sd + rng.range(0.08, Math.max(0.1, sd - 0.03)), top(i) + r * 0.4, rng.range(-H, H) * (rng.chance(0.6) ? 0.95 : 0.5));
        put('floorDamaged', g, false);
      }
    }
    // reinforcement torn out of the side
    for (const { s, wall } of sides)
      if (!wall)
        for (let j = 0; j < 4; j++) {
          const k = rng.range(0.6, run - 0.6), a = new THREE.Vector3(k, edge(k) - 0.22, s * (H - 0.05)), b = a.clone().add(new THREE.Vector3(rng.range(-0.1, 0.1), rng.range(-0.08, 0.05), s * rng.range(0.12, 0.24)));
          rod('rust', a, b, 0.009, 5);
          rod('rust', b, b.clone().add(new THREE.Vector3(rng.range(-0.08, 0.1), -rng.range(0.05, 0.16), s * 0.04)), 0.009, 5);
        }
    if (railed) for (const { s, wall } of sides) if (!wall) tubeRail('rust', s, 1.7);
  } else if (style === 'station') {
    body(f.m === 'concrete' ? 'floorConcrete' : f.m, 99, -H, H);
    for (let i = 0; i < n; i++) {
      const last = i === 0 || i === n - 1;
      box(last ? 'safety' : 'rubber', i * sd + 0.03, top(i), -H + 0.05, i * sd + (last ? 0.1 : 0.065), top(i) + 0.004, H - 0.05, false);
    }
    if (railed) for (const { s, wall } of sides) wall ? wallRail('rail', s) : tubeRail('rail', s, 1.5);
  } else if (style === 'steel') {
    const paint = f.rust ? 'rust' : rng.pick(['paintedMetal', 'darkMetal', 'steelBlue']);
    for (const s of [-1, 1]) {
      const a = s > 0 ? H - 0.012 : -H, i0 = s > 0 ? H - 0.06 : -H;
      bar(paint, -0.08, run, -0.1, 0.24, a, a + 0.012);
      for (const u of [0.014, -0.214]) bar(paint, -0.08, run, u, 0.012, i0, i0 + 0.06, false);
    }
    for (let i = 0; i < n; i++) {
      box('metalPlate', i * sd - 0.02, top(i) - 0.03, -H + 0.012, (i + 1) * sd + 0.01, top(i), H - 0.012);
      box(i === 0 || i === n - 1 ? 'safety' : 'darkMetal', i * sd - 0.026, top(i) - 0.045, -H + 0.012, i * sd + 0.03, top(i) + 0.003, H - 0.012, false);
    }
    legs(paint, 0.045);
    if (railed) for (const { s, wall } of sides) wall ? wallRail('rail', s) : tubeRail(f.rust ? 'rust' : rng.chance(0.5) ? 'safety' : 'rail', s, 1.3);
  } else if (style === 'wood' || style === 'cottage') {
    const closed = style === 'cottage';
    for (const s of [-1, 1]) {
      const a = s > 0 ? H - 0.055 : -H;
      bar(f.m, -0.06, run, -0.11, closed ? 0.32 : 0.26, a, a + 0.055);
    }
    for (let i = 0; i < n; i++) {
      const e = closed ? 0.02 : 0;
      if (closed || W < 1) box(f.m, i * sd - 0.03, top(i) - 0.042, -H - e, (i + 1) * sd + 0.01, top(i), H + e);
      else {
        // two boards a step, no two quite alike
        const c = (i + 0.5) * sd;
        for (const [a, b] of [[i * sd - 0.03, c - 0.006], [c + 0.006, (i + 1) * sd + 0.012]]) box(f.m, a, top(i) - 0.048 + rng.range(-0.004, 0.004), -H - rng.range(0, 0.035), b, top(i) - rng.range(0, 0.006), H + rng.range(0, 0.035));
      }
      if (closed) box(f.m, i * sd, top(i) - sh, -H + 0.05, i * sd + 0.02, top(i) - 0.04, H - 0.05, false);
    }
    if (!closed) legs(f.m, 0.06);
    if (railed)
      for (const { s, wall } of sides) {
        if (wall) continue;
        const c0 = s > 0 ? H + 0.005 : -H - 0.055, c1 = c0 + 0.05;
        bar(f.m, from, to, 0.95, 0.065, c0 - 0.015, c1 + 0.015);
        for (const k of [from, to]) box(f.m, k - 0.045, edge(k) - 0.3, c0 - 0.02, k + 0.045, edge(k) + 1.06, c1 + 0.02);
        if (closed) for (let k = from + 0.2; k < to - 0.1; k += 0.2) box(f.m, k - 0.014, edge(k) - 0.02, c0 + 0.011, k + 0.014, edge(k) + 0.94, c1 - 0.011, false);
        else {
          bar(f.m, from, to, 0.5, 0.09, c0 + 0.01, c1 - 0.01);
          for (let k = from + 1.4; k < to - 0.6; k += 1.4) box(f.m, k - 0.035, edge(k) - 0.28, c0, k + 0.035, edge(k) + 0.94, c1);
        }
        guard(s, 1);
      }
  } else if (style === 'moorish') {
    // clay body, tiled risers, treads edged with cedar
    body('claySmooth', 99, -H, H);
    for (let i = 0; i < n; i++) {
      box('zellige', i * sd - 0.012, top(i) - sh, -H + 0.02, i * sd, top(i) - 0.045, H - 0.02, false);
      box('terracotta', i * sd + 0.02, top(i) - 0.02, -H, (i + 1) * sd, top(i) + 0.004, H, false);
      box('cedar', i * sd - 0.03, top(i) - 0.048, -H, i * sd + 0.03, top(i) + 0.006, H, false);
    }
    if (railed) for (const { s, wall } of sides) if (!wall) guardWall('claySmooth', s, 0.14);
  } else {
    // masonry: a rough block with worn slabs on top
    const slab = f.m === 'concrete' || f.m === 'floorDamaged' ? 'floorConcrete' : f.m;
    body(f.m, 99, -H, H, 0.02, 0.01);
    for (let i = 0; i < n; i++) {
      let s = -H - 0.01;
      const end = H + 0.01;
      while (s < end - 0.01) {
        let w = slab === 'floorConcrete' ? 9 : rng.range(0.45, 1.05);
        if (end - s - w < 0.35) w = end - s;
        box(slab, i * sd - rng.range(0.008, 0.035), top(i) - 0.11, s, (i + 1) * sd + 0.012, top(i) + rng.range(-0.012, 0.006), s + w - 0.008);
        s += w;
      }
    }
    if (railed) for (const { s, wall } of sides) if (!wall) guardWall(f.m, s, 0.2);
  }

  /** Low sloping parapet. */
  function guardWall(m: string, s: number, t: number) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([V2(from, base), V2(to, base), V2(to, edge(to) + 0.42), V2(from, edge(from) + 0.42)]), { depth: t, bevelEnabled: false });
    g.translate(0, 0, s > 0 ? H + 0.004 : -H - 0.004 - t);
    put(m, g);
    guard(s, 0.45, t, false);
  }
}
