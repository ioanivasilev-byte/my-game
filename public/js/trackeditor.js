// Редактор на писти: рисуваш затворен кръг с пръст или мишка.
// Ползва се и на главния екран, и на телефона на 👑 водача.
import { strokeToPoints, makeCustomDef, validateTrack, THEME_INFO } from './tracks.js';

const ROAD = { valley: '#5c677d', desert: '#8d6e63', snow: '#90a4ae' };
const GROUND = { valley: '#4f8a3c', desert: '#d6a461', snow: '#e8f1f7' };

export class TrackEditor {
  /** onChange({ ok, reason, def }) */
  constructor(canvas, onChange) {
    this.canvas = canvas;
    this.onChange = onChange;
    this.theme = 'valley';
    this.name = '';
    this.stroke = [];
    this.result = null;
    this.drawing = false;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', () => this.up());
    canvas.addEventListener('pointercancel', () => this.up());
    this.resize();
    this.draw();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(50, Math.round(r.width * dpr)), h = Math.max(50, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * (this.canvas.width / r.width), (e.clientY - r.top) * (this.canvas.height / r.height)];
  }

  down(e) {
    e.preventDefault();
    this.resize();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.drawing = true;
    this.stroke = [this.pos(e)];
    this.result = null;
    this.draw();
  }

  move(e) {
    if (!this.drawing) return;
    const p = this.pos(e);
    const l = this.stroke[this.stroke.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 4) {
      this.stroke.push(p);
      this.draw();
    }
  }

  up() {
    if (!this.drawing) return;
    this.drawing = false;
    this.build();
  }

  setTheme(t) { this.theme = t; if (this.result) this.build(); else this.draw(); }
  setName(n) { this.name = n; if (this.result?.def) this.result.def.name = n || 'Моята писта'; }

  clear() {
    this.stroke = [];
    this.result = null;
    this.draw();
    this.onChange?.({ ok: false, reason: '', def: null });
  }

  build() {
    const s = this.stroke;
    let res;
    if (s.length < 25) {
      res = { ok: false, reason: 'Нарисувай по-голям затворен кръг.', def: null };
    } else {
      const [x0, y0] = s[0], [x1, y1] = s[s.length - 1];
      const size = Math.max(this.canvas.width, this.canvas.height);
      const points = strokeToPoints(s);
      const def = makeCustomDef({ points, theme: this.theme, name: this.name || 'Моята писта' });
      const v = validateTrack(def);
      res = { ok: v.ok, reason: v.reason, def, data: v.data, bad: v.bad };
      if (v.ok && Math.hypot(x1 - x0, y1 - y0) > size * 0.3) {
        res.note = 'Свързах края с началото автоматично.';
      }
    }
    this.result = res;
    this.draw();
    this.onChange?.(res);
  }

  draw() {
    const c = this.canvas, g = c.getContext('2d');
    g.fillStyle = GROUND[this.theme];
    g.fillRect(0, 0, c.width, c.height);
    const r = this.result;
    if (r?.data) {
      // готовата писта, вписана в платното
      const pts = r.data.pts;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
      const pad = 30;
      const sc = Math.min((c.width - pad * 2) / (maxX - minX), (c.height - pad * 2) / (maxZ - minZ));
      const ox = (c.width - (maxX - minX) * sc) / 2, oz = (c.height - (maxZ - minZ) * sc) / 2;
      const tf = (p) => [ox + (p.x - minX) * sc, oz + (p.z - minZ) * sc];
      g.lineJoin = 'round';
      g.beginPath();
      pts.forEach((p, i) => { const [x, y] = tf(p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.closePath();
      g.strokeStyle = '#ffffff'; g.lineWidth = r.def.width * sc + 6; g.stroke();
      g.strokeStyle = ROAD[this.theme]; g.lineWidth = r.def.width * sc; g.stroke();
      // проблемни места
      g.fillStyle = 'rgba(230,57,70,.85)';
      for (const i of r.bad || []) { const [x, y] = tf(pts[i]); g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); }
      // старт и посока
      const [sx, sy] = tf(pts[0]);
      const [ax, ay] = tf(pts[25]);
      g.fillStyle = '#fff';
      g.fillRect(sx - 7, sy - 7, 14, 14);
      g.strokeStyle = '#ffd60a'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ax, ay); g.stroke();
      g.beginPath(); g.arc(ax, ay, 6, 0, Math.PI * 2); g.fillStyle = '#ffd60a'; g.fill();
    } else if (this.stroke.length) {
      g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,.9)';
      g.lineWidth = 10;
      g.beginPath();
      this.stroke.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      const [x0, y0] = this.stroke[0];
      g.fillStyle = '#ffd60a';
      g.beginPath(); g.arc(x0, y0, 10, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.textAlign = 'center';
      g.font = `bold ${Math.round(c.width / 22)}px Segoe UI, sans-serif`;
      g.fillText('✏️ Нарисувай затворен кръг', c.width / 2, c.height / 2 - 10);
      g.font = `${Math.round(c.width / 32)}px Segoe UI, sans-serif`;
      g.fillText(`${THEME_INFO[this.theme].emoji} Без пресичане · завърши близо до началото`, c.width / 2, c.height / 2 + 26);
    }
  }
}
