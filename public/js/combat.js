// Оръжия (от кутиите 🎁 по пистата) и предмети, които публиката хвърля.
import { SAMPLES, nearestIndex } from './tracks.js';

export const WEAPONS = {
  rocket: { icon: '🚀', name: 'Ракета' },
  bomb:   { icon: '💣', name: 'Бомба' },
  shield: { icon: '🛡️', name: 'Щит' },
  oil:    { icon: '🌀', name: 'Масло' },
};

export const DROPS = {
  barrel: { icon: '🛢️', name: 'Бъчви' },
  oil:    { icon: '🌀', name: 'Масло' },
  cow:    { icon: '🐄', name: 'Крава' },
};

// Колко секунди предметът от публиката пада от небето (видима е само сянката му).
// 0 = пада мигновено, без никакво предупреждение.
export const DROP_WARNING = 0.9;
const DROP_HEIGHT = 30;
const MAX_DROPS = 14;
const CAR_R = 1.4;

const d2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

export class Combat {
  /**
   * g: { state, racers(), ranking(), hit(p, kind, nx, nz, power, src) -> bool,
   *      spin(p, src) -> bool, onBoom(x, z), onDropLanded(drop) }
   */
  constructor(g) {
    this.g = g;
    this.list = [];
    this.nextId = 1;
  }

  reset() { this.list = []; }

  get drops() { return this.list.filter((o) => o.by); }

  // ---------- оръжия ----------
  randomWeapon(p) {
    const ranked = this.g.ranking();
    const i = ranked.indexOf(p);
    const f = ranked.length > 1 ? i / (ranked.length - 1) : 0.5; // 0 = първи, 1 = последен
    const table = [
      ['rocket', 0.6 + 3 * f],
      ['bomb', 2],
      ['shield', 1 + 1.5 * f],
      ['oil', 2.2 - f],
    ];
    const total = table.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    for (const [k, w] of table) { r -= w; if (r <= 0) return k; }
    return 'bomb';
  }

  useWeapon(p) {
    const c = p.car;
    const w = c.weapon;
    if (!w) return null;
    c.weapon = null;
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const id = this.nextId++;
    const t = this.g.state.time;
    if (w === 'rocket') {
      const ranked = this.g.ranking();
      const i = ranked.indexOf(p);
      const mate = (q) => this.g.teams?.() && q.team === p.team;
      const target = ranked.slice(0, Math.max(0, i)).reverse().find((q) => !q.car.finished && !q.car.ghost && !mate(q)) || null;
      this.list.push({
        id, kind: 'rocket', x: c.x + fx * 3, z: c.z + fz * 3, h: c.heading,
        idx: c.idx, owner: p, target, life: 4, speed: Math.max(75, Math.abs(c.speed) + 35),
      });
    } else if (w === 'bomb') {
      this.list.push({ id, kind: 'bomb', x: c.x - fx * 3.5, z: c.z - fz * 3.5, h: 0, owner: p, armAt: t + 0.6, life: 30 });
    } else if (w === 'oil') {
      this.list.push({ id, kind: 'oil', x: c.x - fx * 4.5, z: c.z - fz * 4.5, h: 0, owner: p, safeUntil: t + 1, life: 20, r: 2.8, done: new Set() });
    } else if (w === 'shield') {
      c.shield = 8;
    }
    return w;
  }

  // ---------- публика ----------
  // by: { id, name, kind: 'spec'|'player' }
  drop(by, kind, idx, lateral) {
    if (!DROPS[kind]) return false;
    if (this.drops.length >= MAX_DROPS) {
      const oldest = this.drops[0];
      this.list.splice(this.list.indexOf(oldest), 1);
    }
    const data = this.g.state.track;
    const i = ((Math.round(idx) % SAMPLES) + SAMPLES) % SAMPLES;
    const P = data.pts[i], N = data.normals[i];
    const d = Math.max(-1, Math.min(1, lateral)) * (data.halfWidth - 3);
    const o = {
      id: this.nextId++, kind, by, x: P.x + N.x * d, z: P.z + N.z * d, d, idx: i,
      y: DROP_HEIGHT, landAt: this.g.state.time + DROP_WARNING, landed: false,
      h: Math.atan2(N.x, N.z), dir: Math.random() < 0.5 ? 1 : -1,
      life: kind === 'oil' ? 20 : 24, r: kind === 'oil' ? 3 : kind === 'cow' ? 1.6 : 1.7,
      done: new Set(),
    };
    if (DROP_WARNING <= 0) o.y = 0;
    this.list.push(o);
    return true;
  }

  // ---------- обновяване ----------
  update(dt) {
    const t = this.g.state.time;
    const data = this.g.state.track;
    const mps = data.length / SAMPLES;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      o.life -= dt;
      if (o.kind === 'boom') {
        o.h = 0.5 - o.life; // възраст – за анимацията
      } else if (o.kind === 'rocket') {
        this.moveRocket(o, dt, mps);
      } else if (o.by && !o.landed) {
        const u = DROP_WARNING > 0 ? Math.min(1, 1 - (o.landAt - t) / DROP_WARNING) : 1;
        o.y = DROP_HEIGHT * (1 - u * u);
        if (u >= 1) {
          o.landed = true;
          o.y = 0;
          this.g.onDropLanded?.(o);
        }
      } else if (o.kind === 'cow' && o.landed) {
        // кравата бавно пресича пистата напред-назад
        o.d += o.dir * 2.2 * dt;
        const lim = data.halfWidth - 2;
        if (Math.abs(o.d) > lim) { o.d = Math.sign(o.d) * lim; o.dir *= -1; }
        const P = data.pts[o.idx], N = data.normals[o.idx];
        o.x = P.x + N.x * o.d; o.z = P.z + N.z * o.d;
        o.h = Math.atan2(N.x * o.dir, N.z * o.dir);
      }
      if (o.life <= 0) {
        if (o.kind === 'rocket') this.explode(o.x, o.z, o.owner, 'rocket');
        this.list.splice(this.list.indexOf(o), 1);
      }
    }
  }

  moveRocket(o, dt, mps) {
    const data = this.g.state.track;
    const tc = o.target?.car;
    const homing = tc && !tc.finished && d2(o.x, o.z, tc.x, tc.z) < 35 * 35;
    let nx, nz;
    if (homing) {
      // последните метри: право към целта
      nx = tc.x; nz = tc.z;
    } else {
      // по пистата, плавно към платното на целта
      o.idx = nearestIndex(data, o.x, o.z, o.idx);
      const ahead = (o.idx + Math.round(12 / mps)) % SAMPLES;
      let lane = 0;
      if (tc) {
        const P = data.pts[tc.idx], N = data.normals[tc.idx];
        lane = (tc.x - P.x) * N.x + (tc.z - P.z) * N.z;
      }
      const A = data.pts[ahead], N = data.normals[ahead];
      nx = A.x + N.x * lane; nz = A.z + N.z * lane;
    }
    const want = Math.atan2(nx - o.x, nz - o.z);
    const diff = Math.atan2(Math.sin(want - o.h), Math.cos(want - o.h));
    o.h += Math.max(-1, Math.min(1, diff)) * Math.min(1, dt * 9);
    o.x += Math.sin(o.h) * o.speed * dt;
    o.z += Math.cos(o.h) * o.speed * dt;
  }

  explode(x, z, owner, cause, by = null) {
    this.list.push({ id: this.nextId++, kind: 'boom', x, z, h: 0, life: 0.5 });
    this.g.onBoom?.(x, z);
    for (const p of this.g.racers()) {
      const c = p.car;
      if (c.finished || c.ghost) continue;
      const dd = d2(c.x, c.z, x, z);
      if (dd < 5.5 * 5.5) {
        const d = Math.sqrt(dd) || 1;
        this.g.hit(p, cause, (c.x - x) / d, (c.z - z) / d, 14 / c.stats.mass, { owner, by });
      }
    }
  }

  // проверка за една кола (вика се от физиката)
  collide(p) {
    const c = p.car;
    const t = this.g.state.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      if (!o || o.kind === 'boom') continue;
      const dd = d2(c.x, c.z, o.x, o.z);
      switch (o.kind) {
        case 'rocket':
          if (p !== o.owner && dd < 2.6 * 2.6) {
            this.list.splice(i, 1);
            this.explode(o.x, o.z, o.owner, 'rocket');
          }
          break;
        case 'bomb':
          if (t >= o.armAt && dd < (CAR_R + 1) ** 2) {
            this.list.splice(i, 1);
            this.explode(o.x, o.z, o.owner, 'bomb');
          }
          break;
        case 'oil':
          if (o.by && !o.landed) break;
          if (dd < o.r * o.r && !o.done.has(p.id) && !(p === o.owner && t < o.safeUntil) && Math.abs(c.speed) > 6) {
            if (this.g.spin(p, { owner: o.owner, by: o.by })) o.done.add(p.id);
          }
          break;
        case 'barrel':
        case 'cow': {
          if (!o.landed) break;
          const r = o.r + CAR_R;
          if (dd < r * r) {
            const d = Math.sqrt(dd) || 1;
            const nx = (c.x - o.x) / d, nz = (c.z - o.z) / d;
            c.x = o.x + nx * r; c.z = o.z + nz * r;
            const vn = c.vx * nx + c.vz * nz;
            if (vn < 0) { c.vx -= nx * vn * 1.6; c.vz -= nz * vn * 1.6; }
            const first = !o.done.has(p.id);
            o.done.add(p.id);
            this.g.hit(p, o.kind, nx, nz, o.kind === 'cow' ? 12 : 6, first ? { by: o.by } : null);
          }
          break;
        }
      }
    }
  }

  // приземяване върху кола – пряко попадение
  landingHits(o) {
    for (const p of this.g.racers()) {
      const c = p.car;
      if (c.finished || c.ghost) continue;
      const r = (o.kind === 'oil' ? 0 : o.r) + CAR_R;
      if (o.kind !== 'oil' && d2(c.x, c.z, o.x, o.z) < r * r) {
        o.done.add(p.id);
        this.g.hit(p, 'direct', 0, 0, 0, { by: o.by, direct: true });
      }
    }
  }

  // за мрежата, повторенията и рисуването
  snapshot() {
    const r1 = (v) => Math.round(v * 10) / 10;
    return this.list.map((o) => [o.id, o.kind, r1(o.x), r1(o.z), r1(o.y || 0), Math.round(o.h * 100) / 100]);
  }
}
