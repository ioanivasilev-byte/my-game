import * as THREE from 'three';
import type { ModelBuilder } from './builder';
import type { MatName } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export type Side = 'front' | 'back' | 'left' | 'right';

/** Stone plinth that also reaches below ground to hide terrain slope. */
export function foundation(b: ModelBuilder, w: number, d: number, h = 0.3, x = 0, z = 0, mat: MatName = 'stone') {
  b.block(mat, w, h + 3, d, x, -3, z);
}

/**
 * Run `fn` in a wall-local frame: origin on the wall surface at ground
 * level, +z pointing outward, +x along the wall (left→right seen from outside).
 */
export function onSide(b: ModelBuilder, side: Side, w: number, d: number, cx: number, cz: number, fn: () => void) {
  switch (side) {
    case 'front':
      return b.at(cx, 0, cz + d / 2, 0, fn);
    case 'back':
      return b.at(cx, 0, cz - d / 2, Math.PI, fn);
    case 'right':
      return b.at(cx + w / 2, 0, cz, Math.PI / 2, fn);
    case 'left':
      return b.at(cx - w / 2, 0, cz, -Math.PI / 2, fn);
  }
}

export interface WindowOpts {
  w?: number;
  h?: number;
  shutters?: MatName | false;
  frame?: MatName;
  sill?: MatName | false;
  lintel?: MatName | false;
  arch?: boolean;
  box?: boolean;
}

/** Window in wall-local frame, centred at (x, y). */
export function windowAt(b: ModelBuilder, x: number, y: number, o: WindowOpts = {}) {
  const w = o.w ?? 0.5;
  const h = o.h ?? 0.62;
  const frame = o.frame ?? 'timber';
  const t = 0.07;
  b.box('glass', w, h, 0.03, x, y, 0.01);
  // frame
  b.box(frame, w + t * 2, t, 0.09, x, y + h / 2 + t / 2, 0.035);
  b.box(frame, w + t * 2, t, 0.09, x, y - h / 2 - t / 2, 0.035);
  b.box(frame, t, h, 0.09, x - w / 2 - t / 2, y, 0.035);
  b.box(frame, t, h, 0.09, x + w / 2 + t / 2, y, 0.035);
  // mullion + transom (leaded panes)
  b.box(frame, 0.035, h, 0.05, x, y, 0.03);
  b.box(frame, w, 0.035, 0.05, x, y + h * 0.12, 0.03);
  if (o.arch) b.cyl(frame === 'timber' ? 'stoneLight' : frame, w / 2 + t, w / 2 + t, 0.1, x, y + h / 2 + t, 0.04, 10, { rx: Math.PI / 2 });
  if (o.sill !== false) b.box(o.sill ?? 'stoneLight', w + 0.24, 0.07, 0.16, x, y - h / 2 - t - 0.03, 0.07);
  if (o.lintel) b.box(o.lintel, w + 0.3, 0.12, 0.1, x, y + h / 2 + t + 0.06, 0.04);
  if (o.shutters) {
    for (const s of [-1, 1]) {
      b.box(o.shutters, w / 2 + 0.02, h + 0.08, 0.04, x + s * (w * 0.75 + t + 0.03), y, 0.06);
      b.box('iron', 0.02, 0.02, 0.05, x + s * (w / 2 + t + 0.02), y + h * 0.3, 0.06);
    }
  }
  if (o.box) {
    b.box('planks', w + 0.1, 0.12, 0.18, x, y - h / 2 - 0.16, 0.12);
    b.box('leaves', w + 0.02, 0.1, 0.14, x, y - h / 2 - 0.06, 0.12);
  }
}

export interface DoorOpts {
  w?: number;
  h?: number;
  frame?: MatName;
  arch?: boolean;
  step?: boolean;
  double?: boolean;
}

export function doorAt(b: ModelBuilder, x: number, o: DoorOpts = {}, y0 = 0) {
  const w = o.w ?? 0.62;
  const h = o.h ?? 1.1;
  const frame = o.frame ?? 'stoneLight';
  b.box('planks', w, h, 0.06, x, y0 + h / 2, 0.02);
  // iron straps & handle
  b.box('iron', w * 0.9, 0.04, 0.02, x, y0 + h * 0.25, 0.055);
  b.box('iron', w * 0.9, 0.04, 0.02, x, y0 + h * 0.75, 0.055);
  if (o.double) b.box('timber', 0.04, h, 0.04, x, y0 + h / 2, 0.06);
  b.box('iron', 0.04, 0.06, 0.03, x + w * 0.3, y0 + h * 0.5, 0.07);
  // frame
  const t = 0.1;
  b.box(frame, t, h + t, 0.12, x - w / 2 - t / 2, y0 + (h + t) / 2, 0.04);
  b.box(frame, t, h + t, 0.12, x + w / 2 + t / 2, y0 + (h + t) / 2, 0.04);
  if (o.arch) {
    b.cyl(frame, w / 2 + t, w / 2 + t, 0.12, x, y0 + h, 0.04, 12, { rx: Math.PI / 2 });
    b.cyl('planks', w / 2, w / 2, 0.06, x, y0 + h, 0.045, 12, { rx: Math.PI / 2 });
  } else b.box(frame, w + t * 2 + 0.1, 0.14, 0.14, x, y0 + h + 0.07, 0.05);
  if (o.step !== false) b.block('stoneLight', w + 0.35, 0.12, 0.35, x, y0 - 0.06, 0.17);
}

/** Exposed timber framing on a wall face, in wall-local frame. */
export function halfTimber(b: ModelBuilder, len: number, y0: number, h: number, o: { spacing?: number; braces?: boolean; mid?: boolean; skip?: number[] } = {}) {
  const t = 0.11;
  const spacing = o.spacing ?? 0.85;
  const n = Math.max(2, Math.round(len / spacing));
  const step = len / n;
  b.box('timber', len + 0.06, t, 0.07, 0, y0 + t / 2, 0.03);
  b.box('timber', len + 0.06, t, 0.07, 0, y0 + h - t / 2, 0.03);
  if (o.mid !== false) b.box('timber', len, t * 0.8, 0.06, 0, y0 + h * 0.48, 0.028);
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + i * step;
    b.box('timber', t, h, 0.07, x, y0 + h / 2, 0.03);
  }
  if (o.braces !== false) {
    const panelH = h * 0.48;
    const ang = Math.atan2(panelH, step);
    const l = Math.hypot(panelH, step);
    for (const i of [0, n - 1]) {
      if (o.skip?.includes(i)) continue;
      const cx = -len / 2 + (i + 0.5) * step;
      b.box('timber', l, t * 0.8, 0.06, cx, y0 + panelH / 2 + 0.02, 0.028, { rz: i === 0 ? ang : -ang });
    }
  }
}

export interface RoofOpts {
  w: number;
  d: number;
  /** eave height (top of walls) */
  y: number;
  rise: number;
  over?: number;
  mat: MatName;
  gable?: MatName;
  gableTimber?: boolean;
  soffit?: MatName;
  /** Ridge direction. */
  along?: 'x' | 'z';
  x?: number;
  z?: number;
}

/** Pitched gable roof with tiled slopes, gable walls, fascia boards and a ridge cap. */
export function gableRoof(b: ModelBuilder, o: RoofOpts) {
  const ry = o.along === 'z' ? Math.PI / 2 : 0;
  const w = o.along === 'z' ? o.d : o.w;
  const d = o.along === 'z' ? o.w : o.d;
  b.at(o.x ?? 0, 0, o.z ?? 0, ry, () => {
    const hw = w / 2;
    const hd = d / 2;
    const ov = o.over ?? 0.3;
    const slope = o.rise / hd;
    const ey = o.y - ov * slope;
    const top = o.y + o.rise;
    const W = hw + ov * 0.7;
    const soffit = o.soffit ?? 'planks';
    b.poly(o.mat, [V(-W, ey, hd + ov), V(W, ey, hd + ov), V(W, top, 0), V(-W, top, 0)], V(1, 0, 0), soffit);
    b.poly(o.mat, [V(W, ey, -hd - ov), V(-W, ey, -hd - ov), V(-W, top, 0), V(W, top, 0)], V(1, 0, 0), soffit);
    // fascia / barge boards
    b.box('timber', W * 2, 0.1, 0.06, 0, ey - 0.03, hd + ov);
    b.box('timber', W * 2, 0.1, 0.06, 0, ey - 0.03, -hd - ov);
    const sl = Math.hypot(hd + ov, top - ey);
    const ang = Math.atan2(top - ey, hd + ov);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.box('timber', 0.06, 0.14, sl, sx * W, (top + ey) / 2 - 0.02, (sz * (hd + ov)) / 2, { rx: sz * ang, uv: 'local' });
    // ridge cap
    b.box(o.mat, W * 2 + 0.05, 0.13, 0.13, 0, top + 0.01, 0, { rx: Math.PI / 4, uv: 'local' });
    // gable walls
    const g = o.gable ?? 'plaster';
    b.poly(g, [V(hw, o.y - 0.01, hd), V(hw, o.y - 0.01, -hd), V(hw, top, 0)], V(0, 0, -1));
    b.poly(g, [V(-hw, o.y - 0.01, -hd), V(-hw, o.y - 0.01, hd), V(-hw, top, 0)], V(0, 0, 1));
    if (o.gableTimber) {
      for (const sx of [-1, 1]) {
        b.box('timber', 0.07, 0.1, d, sx * (hw + 0.03), o.y + 0.05, 0);
        b.box('timber', 0.07, o.rise * 0.9, 0.1, sx * (hw + 0.03), o.y + o.rise * 0.45, 0);
        const l = Math.hypot(hd * 0.55, o.rise * 0.55);
        const a = Math.atan2(o.rise * 0.55, hd * 0.55);
        b.box('timber', 0.07, 0.09, l, sx * (hw + 0.03), o.y + o.rise * 0.27, hd * 0.28, { rx: a, uv: 'local' });
        b.box('timber', 0.07, 0.09, l, sx * (hw + 0.03), o.y + o.rise * 0.27, -hd * 0.28, { rx: -a, uv: 'local' });
      }
    }
  });
}

/** Hip roof (pyramid when w == d). */
export function hipRoof(b: ModelBuilder, o: RoofOpts) {
  const ry = o.along === 'z' ? Math.PI / 2 : 0;
  const w = o.along === 'z' ? o.d : o.w;
  const d = o.along === 'z' ? o.w : o.d;
  b.at(o.x ?? 0, 0, o.z ?? 0, ry, () => {
    const hw = w / 2 + (o.over ?? 0.3);
    const hd = d / 2 + (o.over ?? 0.3);
    const ov = o.over ?? 0.3;
    const slope = o.rise / (d / 2);
    const ey = o.y - ov * slope;
    const top = o.y + o.rise;
    const rx = Math.max(0, w / 2 - d / 2);
    const soffit = o.soffit ?? 'planks';
    b.poly(o.mat, [V(-hw, ey, hd), V(hw, ey, hd), V(rx, top, 0), V(-rx - 1e-3, top, 0)], V(1, 0, 0), soffit);
    b.poly(o.mat, [V(hw, ey, -hd), V(-hw, ey, -hd), V(-rx - 1e-3, top, 0), V(rx, top, 0)], V(-1, 0, 0), soffit);
    b.poly(o.mat, [V(hw, ey, hd), V(hw, ey, -hd), V(rx, top, 0)], V(0, 0, -1), soffit);
    b.poly(o.mat, [V(-hw, ey, -hd), V(-hw, ey, hd), V(-rx, top, 0)], V(0, 0, 1), soffit);
    if (rx > 0.05) b.box(o.mat, rx * 2 + 0.1, 0.12, 0.12, 0, top + 0.01, 0, { rx: Math.PI / 4, uv: 'local' });
    b.box('timber', hw * 2, 0.09, 0.05, 0, ey - 0.03, hd);
    b.box('timber', hw * 2, 0.09, 0.05, 0, ey - 0.03, -hd);
    b.box('timber', 0.05, 0.09, hd * 2, hw, ey - 0.03, 0);
    b.box('timber', 0.05, 0.09, hd * 2, -hw, ey - 0.03, 0);
  });
}

export function chimney(b: ModelBuilder, x: number, z: number, y0: number, top: number, mat: MatName = 'brick', w = 0.42) {
  b.block(mat, w, top - y0, w, x, y0, z);
  b.block('stoneLight', w + 0.1, 0.08, w + 0.1, x, top, z);
  b.block(mat, w * 0.8, 0.12, w * 0.8, x, top + 0.08, z);
  b.cyl('brickDark', 0.07, 0.08, 0.2, x - w * 0.18, top + 0.3, z, 8);
  b.cyl('brickDark', 0.07, 0.08, 0.16, x + w * 0.18, top + 0.28, z, 8);
  b.smoke.push(new THREE.Vector3(x, top + 0.45, z));
}

/** Crenellated wall top. */
export function battlements(b: ModelBuilder, len: number, y: number, z: number, thick: number, mat: MatName = 'stone', ry = 0, x = 0) {
  b.at(x, 0, z, ry, () => {
    const n = Math.max(2, Math.floor(len / 0.5));
    const step = len / n;
    for (let i = 0; i < n; i += 2) b.block(mat, step, 0.32, thick, -len / 2 + step * (i + 0.5), y, 0);
  });
}

export function barrel(b: ModelBuilder, x: number, z: number, y = 0, r = 0.17) {
  b.cyl('planks', r, r * 0.9, r * 2.6, x, y + r * 1.3, z, 12);
  b.cyl('iron', r * 1.02, r * 1.02, 0.03, x, y + r * 0.5, z, 12);
  b.cyl('iron', r * 1.02, r * 1.02, 0.03, x, y + r * 2.1, z, 12);
}

export function crate(b: ModelBuilder, x: number, z: number, s = 0.32, y = 0, ry = 0) {
  b.box('planks', s, s, s, x, y + s / 2, z, { ry });
  b.box('timber', s + 0.02, 0.04, s + 0.02, x, y + s - 0.02, z, { ry });
  b.box('timber', s + 0.02, 0.04, s + 0.02, x, y + 0.02, z, { ry });
}

export function logPile(b: ModelBuilder, x: number, z: number, n = 3, len = 1.2, r = 0.12, ry = 0) {
  b.at(x, 0, z, ry, () => {
    let y = r;
    let row = n;
    while (row > 0) {
      for (let i = 0; i < row; i++) b.cyl('timber', r, r, len, (i - (row - 1) / 2) * r * 2.05, y, 0, 8, { rx: Math.PI / 2 });
      y += r * 1.75;
      row--;
    }
  });
}

export function fenceLine(b: ModelBuilder, x0: number, z0: number, x1: number, z1: number, h = 0.5) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.9));
  const ang = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.block('timber', 0.08, h + 0.05, 0.08, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t);
  }
  b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, ang, () => {
    b.box('planks', len, 0.06, 0.04, 0, h * 0.45, 0);
    b.box('planks', len, 0.06, 0.04, 0, h * 0.85, 0);
  });
}

export function flagPole(b: ModelBuilder, x: number, y: number, z: number, h: number, cloth: MatName = 'cloth') {
  b.cyl('timber', 0.035, 0.045, h, x, y + h / 2, z, 6);
  b.sphere('gold', 0.06, x, y + h + 0.03, z, { seg: 8 });
  b.box(cloth, 0.6, 0.38, 0.015, x + 0.31, y + h - 0.25, z);
}
