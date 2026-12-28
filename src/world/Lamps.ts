import * as THREE from 'three';
import type { CityInfo } from './CityMap';
import { lantern } from './Moorish';
import type { Ctx } from './Structures';

/** One light in the world: where it shines from, the glowing parts people see, and its colour. */
export interface Lamp {
  pos: THREE.Vector3;
  color: number;
  bulbs: { m: THREE.Matrix4; shape: 'bulb' | 'tube' | 'panel'; at: THREE.Vector3 }[];
  /** Relative brightness and size of the halo. */
  halo: number;
  indoor: boolean;
  /** Ground under an outdoor lamp that gets a pool of light, if it is flat. */
  ground: number | null;
}

const SODIUM = 0xffa45c, TUNGSTEN = 0xffb670, TUBE = 0xdbe8ff, FLOOD = 0xe4edff, RED = 0xff3020;
const UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Gives every light of the map a fitting that belongs there and moves the light to its bulb. */
export function placeLamps(ctx: Ctx, info: CityInfo): Lamp[] {
  const { wb, inst } = ctx, { col, mb } = wb, theme = info.theme, out: Lamp[] = [];
  const street = inst.placed('street_lamp_01#0').map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const hung = inst.placed('lantern').map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const add = (m: string, g: THREE.BufferGeometry, cast = false) => mb.add(m, g, { castShadow: cast });
  const cyl = (m: string, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 10, open = false) => add(m, new THREE.CylinderGeometry(r0, r1, h, seg, 1, open).translate(x, y, z));
  const bulb = (at: THREE.Vector3, r = 1) => ({ m: new THREE.Matrix4().makeScale(r, r, r).setPosition(at), shape: 'bulb' as const, at });
  const solid = (b: { penetrable?: boolean; surface: string }) => !b.penetrable && b.surface !== 'glass';

  /** Shade hanging from a ceiling on a cord or rod. */
  const pendant = (p: THREE.Vector3, top: number, r: number, color: number, m: string) => {
    const y = p.y + r * 0.45;
    cyl('rubber', 0.012, 0.012, top - y, p.x, (top + y) / 2, p.z, 5);
    cyl(m, 0.035, 0.05, 0.1, p.x, y, p.z);
    // outside and inside of the shade
    for (const s of [1, -1]) {
      const g = new THREE.CylinderGeometry(0.045, r, r * 0.62, 18, 1, true);
      if (s < 0) {
        const i = g.index!.array;
        for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
        const n = g.getAttribute('normal');
        for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k));
        g.scale(0.985, 1, 0.985);
      }
      g.translate(p.x, y - r * 0.33, p.z);
      add(s > 0 ? m : 'frameWhite', g);
    }
    const at = V(p.x, y - r * 0.5, p.z);
    p.copy(at).y -= 0.35;
    out.push({ pos: p, color, bulbs: [bulb(at, 1)], halo: 0.8, indoor: true, ground: null });
  };
  /** Under an open roof: a tie beam from wall to wall to hang the lamp from. */
  const tie = (p: THREE.Vector3) => {
    const y = p.y + 0.55, at = V(p.x, y, p.z);
    let best: [number, number, boolean] | null = null;
    for (const X of [true, false]) {
      const a = col.raycast(at, X ? V(-1, 0, 0) : V(0, 0, -1), 9, solid), b = col.raycast(at, X ? V(1, 0, 0) : V(0, 0, 1), 9, solid);
      if (a && b && (!best || a.dist + b.dist < best[0] + best[1])) best = [a.dist, b.dist, X];
    }
    if (!best) return pendant(p, p.y + 0.6, 0.2, TUNGSTEN, 'steelBlue');
    const X = best[2];
    // a pitched roof stops shots in steps: find where the slope itself crosses the beam
    const reach = (d: number, k: number) => {
      const dir = X ? V(k, 0, 0) : V(0, 0, k), hit = col.raycast(at, dir, 9, solid)?.box;
      const over = col.raycast(at.clone().addScaledVector(dir, d - 0.25), V(0, 1, 0), 4, solid)?.box;
      if (!hit || !over || hit === over) return d + 0.1;
      const c = (o: typeof hit) => [k * ((X ? (o.minX + o.maxX) / 2 - p.x : (o.minZ + o.maxZ) / 2 - p.z)), (o.minY + o.maxY) / 2];
      const [u0, v0] = c(over), [u1, v1] = c(hit);
      if (v0 - v1 < 0.05 || u1 - u0 < 0.05) return d + 0.1;
      return THREE.MathUtils.clamp(u0 + ((v0 - y - 0.09) * (u1 - u0)) / (v0 - v1) + 0.05, d - 0.2, d + 1);
    };
    const a = reach(best[0], -1), b = reach(best[1], 1);
    wb.visual('timber', X ? p.x - a : p.x - 0.08, y, X ? p.z - 0.08 : p.z - a, X ? p.x + b : p.x + 0.08, y + 0.18, X ? p.z + 0.08 : p.z + b);
    pendant(p, y + 0.02, 0.2, TUNGSTEN, 'steelBlue');
  };
  /** Fluorescent batten screwed to the ceiling. */
  const batten = (p: THREE.Vector3, top: number, alongX: boolean) => {
    const L = 0.62, box = (m: string, a: number, y0: number, w: number, y1: number) => wb.visual(m, p.x - (alongX ? a : w), y0, p.z - (alongX ? w : a), p.x + (alongX ? a : w), y1, p.z + (alongX ? w : a), false);
    box('frameWhite', L + 0.05, top - 0.055, 0.055, top);
    for (const e of [-1, 1]) {
      const d = e * (L + 0.02), x = p.x + (alongX ? d : 0), z = p.z + (alongX ? 0 : d);
      wb.visual('rubber', x - 0.025, top - 0.11, z - 0.025, x + 0.025, top - 0.05, z + 0.025, false);
    }
    const at = V(p.x, top - 0.085, p.z), m = new THREE.Matrix4();
    if (!alongX) m.makeRotationY(Math.PI / 2);
    m.setPosition(at);
    p.y = top - 0.65;
    out.push({ pos: p, color: TUBE, bulbs: [{ m, shape: 'tube', at }], halo: 0.7, indoor: true, ground: null });
  };
  const pool = (p: THREE.Vector3) => {
    const at = V(p.x, p.y - 0.4, p.z), T = col.terrain, y = col.floorHeight(p.x, p.z, 0.25, at.y);
    if (!T) return Number.isFinite(y) && y > -1 ? y : null;
    // a flat decal only suits level ground
    const h = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].map(([a, b]) => T.h(p.x + a, p.z + b));
    return Math.max(...h) - Math.min(...h) < 0.25 ? Math.max(...h, y) : null;
  };
  const wallNear = (p: THREE.Vector3, max: number) => {
    let best: { p: THREE.Vector3; n: THREE.Vector3; d: number } | null = null;
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const h = col.raycast(p, V(x, 0, z), max, solid);
      if (h && (!best || h.dist < best.d)) best = { p: h.point.clone(), n: V(-x, 0, -z), d: h.dist };
    }
    return best;
  };
  /** Fitting on a wall: caged bulkhead, or an enamel shade on a swan neck. */
  const onWall = (p: THREE.Vector3, w: { p: THREE.Vector3; n: THREE.Vector3 }, swan: boolean, indoor: boolean) => {
    const { n } = w, q = new THREE.Quaternion().setFromUnitVectors(UP, n), at = w.p.clone();
    const plate = new THREE.CylinderGeometry(0.09, 0.09, 0.04, 14);
    plate.applyQuaternion(q);
    plate.translate(at.x + n.x * 0.02, at.y + (swan ? 0.12 : 0), at.z + n.z * 0.02);
    add('darkMetal', plate);
    if (swan) {
      const c = new THREE.CatmullRomCurve3([[0, 0.12], [0.16, 0.2], [0.34, 0.24], [0.44, 0.16], [0.45, 0.06]].map(([a, b]) => V(at.x + n.x * a, at.y + b, at.z + n.z * a)));
      add('darkMetal', new THREE.TubeGeometry(c, 14, 0.014, 6));
      cyl('steelBlue', 0.04, 0.17, 0.11, at.x + n.x * 0.45, at.y + 0.03, at.z + n.z * 0.45, 18, true);
      add('darkMetal', new THREE.CylinderGeometry(0.045, 0.045, 0.07, 10).translate(at.x + n.x * 0.45, at.y + 0.085, at.z + n.z * 0.45));
      at.addScaledVector(n, 0.45).y -= 0.03;
    } else {
      for (const r of [0, Math.PI / 2]) {
        const g = new THREE.TorusGeometry(0.095, 0.007, 5, 14, Math.PI);
        g.rotateZ(-Math.PI / 2);
        g.rotateX(r);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), n));
        g.translate(at.x + n.x * 0.04, at.y, at.z + n.z * 0.04);
        add('darkMetal', g);
      }
      at.addScaledVector(n, 0.085);
    }
    p.copy(at).addScaledVector(n, 0.4).y -= 0.25;
    out.push({ pos: p, color: theme ? TUNGSTEN : SODIUM, bulbs: [bulb(at, 1.1)], halo: 1, indoor, ground: indoor ? null : pool(p) });
  };

  const place = (p: THREE.Vector3, indoor: boolean) => {
    if (!indoor) {
      const s = street.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.7);
      if (s) {
        // gas-style lantern on a cast-iron post
        const at = V(s.x, s.y + 4.9, s.z);
        p.copy(at).y -= 0.2;
        return void out.push({ pos: p, color: SODIUM, bulbs: [bulb(at, 1.7)], halo: 1.25, indoor, ground: pool(V(s.x + 0.9, s.y + 3, s.z + 0.9)) });
      }
      if (p.y > 10 && !theme) {
        const head = col.raycast(V(p.x, p.y - 4, p.z - 1), V(0, 0, 1), 1.2, solid);
        if (!head) {
          // obstruction light on a mast or a roof
          cyl('darkMetal', 0.09, 0.11, 0.08, p.x, p.y, p.z);
          const at = V(p.x, p.y + 0.12, p.z);
          return void out.push({ pos: p, color: RED, bulbs: [bulb(at, 2.2)], halo: 1, indoor, ground: null });
        }
        // floodlights under the head of the mast, tilted outwards
        const top = p.y + 0.4, bulbs: Lamp['bulbs'] = [];
        for (const x of [-0.8, 0, 0.8])
          for (const s of [-1, 1]) {
            const e = new THREE.Euler(s * -0.62, 0, 0), m = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(p.x + x, top - 0.28, p.z + s * 0.42);
            add('darkMetal', new THREE.BoxGeometry(0.56, 0.16, 0.4).applyMatrix4(m), true);
            wb.visual('darkMetal', p.x + x - 0.03, top - 0.25, p.z + s * 0.35 - 0.03, p.x + x + 0.03, top + 0.05, p.z + s * 0.35 + 0.03, false);
            const at = V(0, -0.083, 0).applyMatrix4(m);
            m.setPosition(at);
            bulbs.push({ m, shape: 'panel', at });
          }
        // the frame they are bolted to, on the head of the mast
        for (const s of [-1, 1]) wb.visual('darkMetal', p.x - 0.95, top, p.z + s * 0.35 - 0.04, p.x + 0.95, top + 0.08, p.z + s * 0.35 + 0.04, false);
        for (const x of [-0.5, 0, 0.5]) wb.visual('darkMetal', p.x + x - 0.04, top, p.z - 0.4, p.x + x + 0.04, top + 0.08, p.z + 0.4, false);
        const under = col.raycast(V(p.x, top + 0.02, p.z), V(0, -1, 0), 4, solid);
        if (under && under.dist > 0.05) wb.visual('darkMetal', p.x - 0.09, top - under.dist, p.z - 0.09, p.x + 0.09, top + 0.04, p.z + 0.09, false);
        p.y = top - 0.9;
        return void out.push({ pos: p, color: FLOOD, bulbs, halo: 1, indoor, ground: pool(V(p.x + 1, 4, p.z + 1)) });
      }
    }
    if (theme === 'desert') {
      const l = hung.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.6 && Math.abs(q.y - p.y) < 2.2);
      const up = col.raycast(p, UP, 3, solid);
      let at = l?.clone().setY(l.y - 0.13);
      if (!at && up) {
        lantern(ctx, p.x, p.y + up.dist, p.z, Math.max(0.35, up.dist));
        at = V(p.x, p.y + up.dist - Math.max(0.35, up.dist) + 0.05 - 0.13, p.z);
      }
      if (at) {
        p.copy(at).y -= 0.3;
        return void out.push({ pos: p, color: 0xffa858, bulbs: [bulb(at, 0.9)], halo: 0.9, indoor, ground: indoor ? null : pool(p) });
      }
    }
    const wall = indoor ? null : wallNear(p, 1.3), up = col.raycast(p, UP, indoor ? 3.2 : 1.6, solid);
    if (up && !(wall && wall.d < 0.5)) {
      const top = p.y + up.dist, n = out.length;
      if (info.fitted?.includes(p)) return void out.push({ pos: p, color: TUBE, bulbs: [], halo: 0, indoor, ground: null });
      if (theme === 'alpine' && indoor && up.dist > 0.9) return tie(p);
      if (theme) pendant(p, top, 0.2, TUNGSTEN, 'steelBlue');
      else if (up.dist > 0.75) pendant(p, top, 0.27, FLOOD, 'paintedMetal');
      else {
        const room = (d: THREE.Vector3) => col.raycast(p, d, 9, solid)?.dist ?? 9;
        batten(p, top, room(V(1, 0, 0)) + room(V(-1, 0, 0)) >= room(V(0, 0, 1)) + room(V(0, 0, -1)));
      }
      if (!indoor) Object.assign(out[n], { indoor, ground: pool(p) });
      return;
    }
    const w = wall ?? wallNear(p, indoor ? 2.4 : 1.6);
    if (w) return onWall(p, w, theme === 'alpine', indoor);
    const floor = col.terrain ? Math.max(col.terrain.h(p.x, p.z), col.floorHeight(p.x, p.z, 0.2, p.y)) : col.floorHeight(p.x, p.z, 0.2, p.y);
    if (!indoor && p.y - floor < 5) {
      // out in the open: a post of its own
      wb.solid(theme === 'alpine' ? 'timber' : 'darkMetal', p.x - 0.07, floor - 0.5, p.z - 0.07, p.x + 0.07, p.y + 0.45, p.z + 0.07);
      const n = V(1, 0, 0);
      return onWall(p, { p: V(p.x + 0.07, p.y, p.z), n }, true, false);
    }
    out.push({ pos: p, color: TUNGSTEN, bulbs: [], halo: 0, indoor, ground: null });
  };
  for (const p of info.lamps) place(p, false);
  for (const p of info.interiorLights) place(p, true);
  return out;
}

const QUAD = new THREE.PlaneGeometry(2, 2);

/** Glowing bulbs, their halos and the pools of light on the ground: five draw calls for the whole map. */
export class LampGlow {
  readonly root = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; owner: number[] }[] = [];
  private readonly level: Float32Array;
  private readonly halo: THREE.InstancedBufferAttribute;
  private readonly haloOwner: number[] = [];
  private readonly pool: THREE.InstancedBufferAttribute;
  private readonly poolOwner: number[] = [];
  private readonly haloMat: THREE.ShaderMaterial;
  private readonly poolMat: THREE.ShaderMaterial;
  private readonly tint: THREE.Color[];

  constructor(private readonly lamps: Lamp[]) {
    this.level = new Float32Array(lamps.length).fill(-1);
    this.tint = lamps.map((l) => new THREE.Color(l.color));
    const shapes = { bulb: new THREE.SphereGeometry(0.05, 12, 8), tube: new THREE.CylinderGeometry(0.019, 0.019, 1.2, 8).rotateZ(Math.PI / 2), panel: new THREE.PlaneGeometry(0.5, 0.34).rotateX(Math.PI / 2) };
    for (const [shape, geo] of Object.entries(shapes)) {
      const own: number[] = [], ms: THREE.Matrix4[] = [];
      lamps.forEach((l, i) => l.bulbs.forEach((b) => b.shape === shape && (own.push(i), ms.push(b.m))));
      if (!own.length) continue;
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), own.length);
      ms.forEach((m, i) => (mesh.setMatrixAt(i, m), mesh.setColorAt(i, this.tint[own[i]])));
      mesh.frustumCulled = false;
      this.meshes.push({ mesh, owner: own });
      this.root.add(mesh);
    }
    const quads = (at: THREE.Vector4[], mat: THREE.ShaderMaterial) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = QUAD.index;
      g.setAttribute('position', QUAD.getAttribute('position'));
      g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap((v) => v.toArray())), 4));
      const c = new THREE.InstancedBufferAttribute(new Float32Array(at.length * 3), 3);
      c.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aCol', c);
      g.instanceCount = at.length;
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      m.visible = at.length > 0;
      this.root.add(m);
      return c;
    };
    const halos: THREE.Vector4[] = [], pools: THREE.Vector4[] = [];
    lamps.forEach((l, i) => {
      for (const b of l.bulbs) {
        halos.push(new THREE.Vector4(b.at.x, b.at.y, b.at.z, (b.shape === 'panel' ? 1.5 : 0.95) * l.halo));
        this.haloOwner.push(i);
      }
      if (l.ground !== null) {
        const h = Math.max(2, l.pos.y - l.ground);
        pools.push(new THREE.Vector4(l.pos.x, l.ground + 0.035, l.pos.z, h));
        this.poolOwner.push(i);
      }
    });
    this.haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uFog: { value: 0.01 }, uLevel: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec3 aCol; varying vec2 vP; varying vec3 vC; uniform float uFog;
        void main() {
          vP = position.xy; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float d = length(mv.xyz);
          vC = aCol * exp(-d * uFog * 0.7);
          // a far lamp stays a point of light, and haze spreads the halo
          float s = max(aAt.w * (1.0 + uFog * 12.0), d * 0.011);
          mv.xyz *= 1.0 - min(0.3, d * 0.5) / d;
          mv.xy += position.xy * s;
          gl_Position = projectionMatrix * mv;
        }`,
      // falls to nothing long before the edge, so no disc shows
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; uniform float uLevel;
        void main() {
          float r = dot(vP, vP); if (r >= 1.0) discard;
          float w = (1.0 - r) * (1.0 - r);
          gl_FragColor = vec4(vC * w * (0.85 * exp(-r * 110.0) + 0.16 * exp(-r * 14.0) + 0.03 * exp(-r * 3.0)) * uLevel, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.halo = quads(halos, this.haloMat);
    this.poolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      // brightens what is already there, so the ground keeps its texture
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.OneFactor,
      uniforms: { uFog: { value: 0.01 } },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec3 aCol; varying vec2 vP; varying vec3 vC; uniform float uFog;
        void main() {
          vP = position.xy; vec3 p = aAt.xyz + vec3(position.x, 0.0, -position.y) * aAt.w * 2.6;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vC = aCol * exp(-length(mv.xyz) * uFog * 1.4);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC;
        void main() {
          float r = dot(vP, vP); if (r >= 1.0) discard;
          float w = (1.0 - r) * (1.0 - r);
          gl_FragColor = vec4(vC * w / pow(1.0 + r * 6.76, 1.5), 1.0);
        }`,
    });
    this.pool = quads(pools, this.poolMat);
    this.root.children.at(-1)!.renderOrder = -1;
  }

  /** `on` is how bright each lamp burns now, `real` how much of its light on the ground a real light already gives. */
  update(on: Float32Array, real: Float32Array, scale: number, fog: number) {
    this.haloMat.uniforms.uFog.value = this.poolMat.uniforms.uFog.value = fog;
    this.haloMat.uniforms.uLevel.value = Math.min(1.6, 0.35 + scale * 0.6);
    const dark = THREE.MathUtils.clamp((scale - 0.9) * 5.5, 0, 6);
    for (let i = 0; i < this.poolOwner.length; i++) {
      const o = this.poolOwner[i], c = this.tint[o], k = on[o] * (1 - real[o]) * dark;
      this.pool.setXYZ(i, c.r * k, c.g * k, c.b * k);
    }
    this.pool.needsUpdate = this.poolOwner.length > 0;
    let changed = false;
    for (let i = 0; i < on.length; i++) if (Math.abs(on[i] - this.level[i]) > 0.01) changed = true;
    if (!changed) return;
    this.level.set(on);
    for (const { mesh, owner } of this.meshes) {
      owner.forEach((o, i) => mesh.setColorAt(i, _c.copy(this.tint[o]).lerp(WHITE, 0.35).multiplyScalar(on[o] > 0.05 ? 0.4 + on[o] * 2.4 : 0.12)));
      mesh.instanceColor!.needsUpdate = true;
    }
    this.haloOwner.forEach((o, i) => this.halo.setXYZ(i, this.tint[o].r * on[o], this.tint[o].g * on[o], this.tint[o].b * on[o]));
    this.halo.needsUpdate = true;
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
const _c = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
