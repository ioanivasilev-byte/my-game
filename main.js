import * as T from './vendor/three.module.min.js';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from './vendor/postprocessing/ShaderPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';
import { BARS, buildPark, buildStage, lam, limb, makeNear, merge, phoneScreen, player, standing } from './detail.js';

/* ---------- Данни за залата (всичко е измислено) ---------- */
const HALF = 74 * Math.PI / 180;              // половин ъгъл на ветрилото
const GAP = 0.8;                              // разстояние между седалките, м
const TIERS = [
  { id: 'A', name: 'При сцената', price: 89, color: '#ff6b57', n: 3, rows: 12, r: 17, y: .3, dy: .2 },
  { id: 'B', name: 'Среден пръстен', price: 59, color: '#ffc83d', n: 5, rows: 14, r: 33, y: 4, dy: .42 },
  { id: 'C', name: 'Горен пръстен', price: 35, color: '#43d3c6', n: 7, rows: 15, r: 51, y: 12, dy: .55 },
];
const DR = .95;
let seed = 1707;
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const polar = (r, a, y) => new T.Vector3(r * Math.sin(a), y, r * Math.cos(a));

const sectors = [];
for (const t of TIERS) for (let i = 0; i < t.n; i++) {
  const w = 2 * HALF / t.n, a0 = -HALF + i * w;
  const s = { id: t.id + (i + 1), tier: t, a0, w, mid: a0 + w / 2, rows: [] };
  for (let k = 0; k < t.rows; k++) {
    const r = t.r + k * DR + .5, n = Math.floor((w * r - 1.8) / GAP), row = [];
    let sold = rnd() < .6;
    for (let j = 0; j < n; j++) {
      if (rnd() < .3) sold = rnd() < .62;     // продадените места са на групи
      row.push({ s, k, j, sold, a: s.mid + (j - (n - 1) / 2) * GAP / r, r, y: t.y + k * t.dy });
    }
    s.rows.push(row);
  }
  s.seats = s.rows.flat();
  sectors.push(s);
}
const free = s => s.seats.filter(x => !x.sold).length;

/* ---------- Рендер ---------- */
const $ = id => document.getElementById(id);
const canvas = $('scene'), panel = $('panel'), tip = $('tip');
let gl;
try { gl = new T.WebGLRenderer({ canvas, antialias: true }); }
catch (e) { panel.innerHTML = '<h2>3D изгледът не може да тръгне</h2><p>Включи хардуерното ускорение или отвори страницата в друг браузър.</p>'; throw e; }
let dpr = Math.min(devicePixelRatio, 1.75);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .1, 1500);
gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05;
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const small = matchMedia('(pointer:coarse)').matches;
scene.fog = new T.Fog('#24505a', 130, 620);
const time = { value: 0 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const add = (geo, mat, x = 0, y = 0, z = 0) => { if (geo.isObject3D) { scene.add(geo); return geo; } const m = new T.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
/* Небе, луна, море */
const VS = 'varying vec3 w;varying vec2 u;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const shade = (fs, o = {}, uniforms = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec3 w;varying vec2 u;uniform float t;' + NOISE + fs, uniforms: { t: time, ...uniforms }, ...o });
const moonDir = new T.Vector3(-.42, .3, -1).normalize();
add(new T.SphereGeometry(1000, 32, 24), shade(`uniform vec3 m;void main(){vec3 d=normalize(w);float y=max(d.y,0.);
 float sun=pow(max(0.,-d.z*.6+.4),2.);
 vec3 c=mix(vec3(.05,.17,.21),vec3(.006,.04,.065),smoothstep(0.,.55,y));
 c+=vec3(.75,.2,.1)*exp(-y*13.)*sun; c+=vec3(.3,.12,.12)*exp(-y*5.)*sun*.5;
 float cl=ns(vec2(atan(d.x,-d.z)*7.,y*42.))*ns(vec2(atan(d.x,-d.z)*19.,y*80.));c+=vec3(.5,.16,.12)*cl*exp(-y*8.)*sun*.7;
 vec2 g=vec2(atan(d.x,d.z)*120.,d.y*120.);float s=h(floor(g));c+=step(.993,s)*smoothstep(.45,.0,length(fract(g)-.5))*smoothstep(.06,.4,y);
 float k=dot(d,m);c=mix(c,vec3(1.,.9,.72),smoothstep(.99925,.9994,k));c+=vec3(.5,.4,.27)*pow(max(k,0.),260.)*.5;
 gl_FragColor=vec4(c,1.);${END}}`, { side: T.BackSide, depthWrite: false }, { m: { value: moonDir } })).renderOrder = -2;
const sea = add(new T.CircleGeometry(1000, 64), shade(`uniform vec3 m;void main(){vec3 v=normalize(w-cameraPosition);float d=length(w-cameraPosition);
 vec2 p=w.xz;float a=ns(p*vec2(.12,.35)+vec2(t*.2,t*.5))+.5*ns(p*vec2(.4,1.1)-vec2(t*.3,t*.7));float nr=smoothstep(170.,30.,d);a+=nr*.35*(ns(p*vec2(1.3,2.9)+vec2(t*.8,-t*.6))-.5);
 vec3 c=mix(vec3(.008,.07,.09),vec3(.03,.16,.18),a*.6);float f=smoothstep(60.,650.,d);
 vec2 q=normalize(v.xz),mm=normalize(m.xz);float al=max(dot(q,mm),0.);
 c+=vec3(.5,.17,.1)*f*pow(max(0.,-q.y),2.)*(.55+.4*a);
 c+=vec3(1.,.8,.55)*pow(al,380.)*smoothstep(.75,1.1,a)*1.1;
 float sh=exp(-length(p-vec2(0.,-22.))*.035);c+=vec3(1.,.38,.28)*sh*smoothstep(.7,1.2,a)*.8;
 float r=length(p),an=abs(atan(p.x,p.y));float shore=an<1.571+.18?0.:r*sin(min(an-1.75,1.57));shore=min(shore,max(r-31.5,0.));
 float fo=smoothstep(4.5,.0,shore+2.2*ns(p*.55+t*.25)+.8*sin(t*.7+r*.12))*smoothstep(.3,.75,ns(p*2.1-t*.3)+.35*ns(p*6.));c+=vec3(.5,.56,.55)*fo;
 gl_FragColor=vec4(c,1.);${END}}`, {}, { m: { value: moonDir } }), 0, -1.6);
sea.rotation.x = -Math.PI / 2;

/* Бряг и хълм зад залата */
const lathe = (pts, a0, w, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg, a0, w);
const LAND = 1.75;
add(lathe([[0, -.05], [150, -.05], [420, 4]], -LAND, LAND * 2, 60), lam('#52694f', { grain: 'grass' }));
add(new T.CylinderGeometry(29, 31, 1.7, 64), lam('#a89a88', { grain: 'stone' }), 0, -.87);
const H = HALF + .05, top = TIERS[2].y + 14 * .55;
add(lathe([[65.4, top], [71, top], [80, top - 5], [112, 0]], -H, 2 * H, 80), lam('#5b7a56', { grain: 'grass' }));
add(lathe([[65.4, top + .03], [71, top + .03]], -H, 2 * H, 80), lam('#b5a48c', { grain: 'stone' }));
add(lathe([[65.3, top], [65.3, top + 1.1], [65.8, top + 1.1], [65.8, top]], -H, 2 * H, 80), lam('#d8cbb8'));
const side = new T.Shape(); // странична стена на трибуните
[[16.5, -.1], [16.5, .3], [28.5, 2.6], [32.6, 2.6], [32.6, 4], [46.3, 9.6], [50.6, 9.6], [50.6, 12], [65.4, top], [71, top], [80, top - 5], [112, -.1]].forEach(([x, y], i) => side[i ? 'lineTo' : 'moveTo'](x, y));
for (const s of [-1, 1]) add(new T.ShapeGeometry(side), lam('#8b8174', { grain: 'rock' })).rotation.y = s * H - Math.PI / 2;

/* Пинии, скали, далечен бряг, фар, лодки */
const dummy = new T.Object3D(), col = new T.Color();
function scatter(geo, mat, n, place) {
  const m = new T.InstancedMesh(geo, mat, n);
  for (let i = 0; i < n; i++) { dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); place(dummy, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }
  m.frustumCulled = false; scene.add(m); return m;
}
const hill = r => r < 71 ? top : r < 80 ? top - (r - 71) / 9 * 5 : r < 112 ? (top - 5) * (112 - r) / 32 : 0;
const blob = (r, x, y, z) => { const g = new T.IcosahedronGeometry(r, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + .13 * Math.sin(a * 5 + x) * Math.sin(c * 5.3 + z) + .08 * Math.sin(b * 9 + a * 7); p.setXYZ(i, a * k * 1.3, b * k * .55, c * k * 1.3); } g.computeVertexNormals(); return [g, x, y, z, (_, h) => { const k = .62 + .55 * T.MathUtils.clamp((h - y) / r + .5, 0, 1); return [k, k, k]; }]; };
const bark = () => [1.05, .62, .5];
const pine = merge([limb([0, -.3, 0], [.15, 2.3, .1], .22, bark, 6), limb([.15, 2.2, .1], [-.75, 4.1, .2], .12, bark, 5), limb([.15, 2.2, .1], [.85, 4.4, -.2], .13, bark, 5), limb([.2, 2.4, .1], [.1, 5, .7], .1, bark, 5), blob(1.35, -1, 4.4, .3), blob(1.5, 1, 4.8, -.4), blob(1.2, .1, 5.5, .6), blob(1, -.2, 5, -1.1)]);
scatter(pine, lam('#7a9c74', { vertexColors: true, grain: 'leaf' }), small ? 230 : 380, o => {
  const flank = rnd() < .35; let a = flank ? (rnd() < .5 ? -1 : 1) * (H + .07 + rnd() * .32) : (rnd() * 2 - 1) * H; let r = flank ? 36 + rnd() * 110 : 74 + rnd() * 90;
  if (!flank && r > 109 && r < 121) r += 13; if (Math.abs(a) < .09) a += a < 0 ? -.1 : .1;
  o.position.copy(polar(r, a, hill(r) - .2)); if (flank) o.position.y = -.2; o.scale.setScalar(.7 + rnd() * .8); o.rotation.y = rnd() * 6;
});
scatter(blob(1.5, 0, 0, 0)[0].scale(.8, 1.7, .8), lam('#75807c', { grain: 'rock' }), 170, (o, i) => {
  const shore = i < 90, a = shore ? (i % 2 ? 1 : -1) * (LAND + rnd() * .04) : Math.PI + (rnd() * 2 - 1) * 1.5;
  o.position.copy(polar(shore ? 28 + rnd() * 130 : 30 + rnd() * 3, a, -1.6)); o.scale.set(.6 + rnd() * 1.3, .4 + rnd(), .6 + rnd() * 1.3); o.rotation.set(rnd() * 3, rnd() * 3, 0);
});
const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#ffffffb0'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
function dots(list, size, color, o = {}) {
  const g = new T.BufferGeometry().setFromPoints(list);
  const p = new T.Points(g, new T.PointsMaterial({ size, color, map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...o }));
  p.frustumCulled = false; scene.add(p); return p;
}
const town = [];
for (const [sx, h, col] of [[-1, 46, '#0f3a42'], [1, 62, '#0d343d']]) {
  const g = new T.PlaneGeometry(620, 1, 90, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), k = (x + 310) / 620, e = Math.pow(sx > 0 ? k : 1 - k, .8), y = p.getY(i) > 0 ? h * Math.min(1, (1 - e) * 5) * e * (.75 + .2 * Math.sin(x * .021) + .1 * Math.sin(x * .07)) : -2;
    p.setXYZ(i, x + sx * 390, y, -330 - e * -120);
    if (y > 4) for (let q = 0; q < 3; q++) town.push(new T.Vector3(x + sx * 390 + rnd() * 9, y * (.08 + rnd() * rnd() * .6), -328 + e * 120));
  }
  add(g, new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, fog: false }));
}
dots(town, 3.2, '#ffcf8a', { fog: false });
const light = new T.Group(); light.position.set(78, -1, -105); scene.add(light);
for (const [g, c, y] of [[new T.DodecahedronGeometry(13).scale(1.4, .35, 1), '#3c4d4e', 0], [new T.CylinderGeometry(1.9, 2.9, 17, 14), '#eef3ea', 12], [new T.CylinderGeometry(2.25, 2.5, 4, 14), '#ff6b57', 11], [new T.CylinderGeometry(2.6, 2.6, .5, 14), '#173d45', 20.6], [new T.ConeGeometry(2.1, 2.4, 14), '#ff6b57', 24.6]]) { const m = new T.Mesh(g, lam(c, { emissive: c, emissiveIntensity: .22 })); m.position.y = y; light.add(m); }
const lamp = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 2.6, 12), new T.MeshBasicMaterial({ color: '#fff0c4' })); lamp.position.y = 22; light.add(lamp);
const beamMat = (color, power) => shade(`uniform vec3 c;uniform float k;void main(){float e=pow(clamp(1.-u.y,0.,1.),1.7);gl_FragColor=vec4(c,(1.-u.y)*0.+k*e);${END}}`.replace('(1.-u.y)*0.+', ''), { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }, { c: { value: new T.Color(color) }, k: { value: power } });
const cone = (len, r) => { const g = new T.CylinderGeometry(r, .12, len, 18, 1, true); g.translate(0, len / 2, 0); return g; };
const sweep = new T.Mesh(cone(170, 11), beamMat('#ffe7b0', .28)); sweep.position.y = 22; sweep.rotation.order = 'YXZ'; sweep.rotation.x = Math.PI / 2 - .02; light.add(sweep);
const boats = [[-52, -75], [-95, -140], [28, -160], [-20, -110]].map(([x, z]) => {
  const g = new T.Group(); g.position.set(x, -1.4, z);
  const hull = new T.Mesh(new T.SphereGeometry(2, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.9, .6, .7), lam('#d9e6de')); hull.position.y = 1;
  const s = new T.Shape(); s.moveTo(.2, 1.6); s.lineTo(.2, 9); s.quadraticCurveTo(3.4, 4, 3.6, 1.6);
  g.add(hull, new T.Mesh(new T.ShapeGeometry(s), lam('#f3d9bd', { emissive: '#7a4a35' }))); scene.add(g); return g;
});
dots(boats.map(b => b.position.clone().setY(8)), 3, '#ffe2a8');

/* Сцена: светеща мидена черупка */
const RIBS = 11, SPAN = 1.5;
function shellGeo(R, u, v) {
  const g = new T.PlaneGeometry(1, 1, u, v), p = g.attributes.position, q = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = (q.getX(i) * 2 - 1) * SPAN, s = .04 + .96 * q.getY(i), rib = Math.abs(Math.cos(q.getX(i) * Math.PI * RIBS));
    const rr = R * s * (1 + .07 * (1 - rib) * s);
    p.setXYZ(i, rr * Math.sin(a) * 1.12, rr * Math.cos(a), -7 + 8.5 * Math.pow(s, 2.4) - (1 - rib) * 1.1 * s);
  }
  return g;
}
const LIGHTS = `vec3 pal(float x){vec3 a=vec3(1.,.13,.07),b=vec3(1.,.36,.035),c=vec3(.02,.5,.47);x=fract(x)*3.;return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):mix(c,a,x-2.);}`;
const shell = add(shellGeo(16, 220, 26), shade(LIGHTS + `void main(){float x=u.x*2.-1.,s=u.y,k=u.x*${RIBS}.;float rib=abs(cos(k*3.14159));float id=floor(k+.5);
 float wave=.5+.5*sin(s*11.-t*1.5+cos(id*1.7)*.9);float foam=smoothstep(.1,.0,abs(fract(s*1.3-t*.11+.05*sin(id*2.1))-.5));
 vec3 c=pal(s*.34+abs(x)*.22-t*.035)*(.22+.95*wave)*(.3+.75*rib);
 c*=.95+.09*sin(s*95.+sin(k*6.28318)*1.2);c*=1.-.35*smoothstep(.93,1.,abs(fract(k)-.5)*2.);c*=1.2;c+=vec3(1.,.85,.68)*foam*.75*rib; c+=vec3(1.,.72,.45)*exp(-s*8.)*.9; c+=vec3(1.,.86,.66)*smoothstep(.975,.99,s)*1.4;
 if(!gl_FrontFacing)c=c*.08+vec3(.05,.08,.09);gl_FragColor=vec4(c,1.);${END}}`, { side: T.DoubleSide }), 0, 1);
const deck = lam('#3d6670', { grain: 'wood' });
add(new T.CylinderGeometry(11.5, 12, 1.4, 48), deck, 0, .7, -.5);
add(new T.TorusGeometry(11.6, .09, 6, 90), new T.MeshBasicMaterial({ color: '#ffd9a0' }), 0, 1.42, -.5).rotation.x = Math.PI / 2;
add(new T.CylinderGeometry(2.7, 2.9, .7, 24), lam('#285660'), 0, 1.75, -4);
/* Платна-екрани на мачти */
for (const s of [-1, 1]) {
  add(new T.CylinderGeometry(.16, .26, 21, 8), lam('#e9dfcf'), s * 18.5, 10, -5);
  const g = new T.PlaneGeometry(1, 1, 14, 20), p = g.attributes.position, q = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const v = q.getY(i), x = q.getX(i), wd = 9.5 * Math.pow(1 - v, .65) + .2; p.setXYZ(i, s * (18.8 + x * wd), 3 + v * 17, -5 + Math.sin(x * Math.PI) * 1.5 * (1 - v)); }
  add(g, shade(LIGHTS + `void main(){float y=u.y*9.+sin(u.x*5.+t)*.5-t*.6;float b=smoothstep(.35,.5,abs(fract(y)-.5));
   vec3 c=mix(pal(u.y*.3-t*.035+.62)*.55,pal(u.y*.4-t*.035)*1.1,b);gl_FragColor=vec4(c,1.);${END}}`, { side: T.DoubleSide }));
}
{ // крушки по ръба, подпори отзад
  const rim = i => { const u = i / 132, a = (u * 2 - 1) * SPAN, rib = Math.abs(Math.cos(u * Math.PI * RIBS)), q = 16 * (1 + .07 * (1 - rib)); return new T.Vector3(q * Math.sin(a) * 1.12, q * Math.cos(a) + 1, 1.6 - (1 - rib) * 1.1); };
  scatter(new T.SphereGeometry(.11, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.3, 1.3) }), 133, (o, i) => o.position.copy(rim(i)));
  const S = []; for (let i = 0; i < 12; i++) { const a = -1.35 + i * 2.7 / 11, x = Math.sin(a) * 1.12, y = Math.cos(a); S.push(limb([x * 14.4, y * 14.4 + 1, -1.7], [x * 9, .1, -13 - y * 2], .11, null, 6), limb([x * 8, y * 8 + 1, -6.2], [x * 9, .1, -13 - y * 2], .08, null, 6)); }
  add(merge(S), lam('#6f8a8c'));
}
buildStage({ add, scatter, mat: lam('#fff', { vertexColors: true, flatShading: false }) });
const band = [['#fff1dc', 'sing', { hair: '#7a2f1a', long: 1, skin: '#e2ad88' }, 0, 5, 1.4], ['#43d3c6', 'guitar', { hair: '#19100c' }, -4.5, 3, 1.4], ['#ffc83d', 'bass', { hair: '#c49a5a', long: 1, skin: '#edc3a3', legs: '#5b2a24' }, 4.5, 3, 1.4], ['#ff6b57', 'keys', { skin: '#7d4d33' }, -5.5, -1, 1.4], ['#dfe9e2', 'drums', { hair: '#3a2417' }, 0, -4, 2.1]].map(([c, kind, look, x, z, y]) => { const m = add(player(c, kind, look), new T.MeshLambertMaterial({ vertexColors: true, emissive: '#3a2620', side: T.DoubleSide }), x, y, z); m.scale.setScalar(1.12); return m; });
const crew = scatter(standing, lam('#fff', { vertexColors: true, flatShading: false }), 9, (o, i) => { if (i < 7) { const a = -.95 + i * .317; o.position.copy(polar(13.8, a, 0)); o.rotation.y = a; } else { o.position.set(i * 1.8 - 13.5, 2.6, 30.8); o.rotation.y = Math.PI; } });
for (let i = 0; i < 9; i++) crew.setColorAt(i, col.set(i < 7 ? '#ffc83d' : '#1b2d33'));
buildPark({ add, scatter, dots, polar, rnd, top, hill, half: H });
const beams = [];
for (let i = 0; i < 12; i++) {
  const x = (i - 5.5) / 5.5, m = new T.Mesh(cone(58, 2.6), beamMat(TIERS[i % 3].color, .3));
  m.position.set(x * 13, 1.6, -7.5 - (1 - x * x) * 3); m.userData = { x, i }; scene.add(m); beams.push(m);
}

/* ---------- Сектори, седалки, публика ---------- */
const picks = [], lanterns = [];
for (const s of sectors) {
  const t = s.tier, pts = [[t.r, t.y - (t.id === 'A' ? .4 : t.id === 'B' ? 1.6 : 2.6)]];
  for (let k = 0; k < t.rows; k++) pts.push([t.r + k * DR, t.y + k * t.dy], [t.r + (k + 1) * DR, t.y + k * t.dy]);
  const ye = t.y + (t.rows - 1) * t.dy, re = t.r + t.rows * DR;
  if (t.id !== 'C') pts.push([re + 5, ye]);
  add(lathe(pts, s.a0, s.w, 20), lam('#b9a791', { grain: 'stone' }));
  const over = add(lathe([[t.r - .2, t.y + 1.5], [re, ye + 1.7]], s.a0 + .5 / t.r, s.w - 1 / t.r, 20), new T.MeshBasicMaterial({ color: t.color, transparent: true, opacity: .03, side: T.DoubleSide, depthWrite: false }));
  over.userData = s; s.over = over; picks.push(over);
  add(lathe([[t.r - .12, t.y + .02], [t.r - .12, t.y + .2]], s.a0 + .3 / t.r, s.w - .6 / t.r, 20), new T.MeshBasicMaterial({ color: t.color, side: T.DoubleSide }));
  for (let k = 0; k < t.rows; k += 2) lanterns.push(polar(t.r + k * DR, s.a0, t.y + k * t.dy + .35));
  s.center = polar((t.r + re) / 2, s.mid, (t.y + ye) / 2);
}
for (let i = 0; i <= 60; i++) lanterns.push(polar(68, -H + 2 * H * i / 60, top + 2.4));
dots(lanterns, .9, '#ffcb7d');

const seatGeo = (() => {
  const back = new T.BoxGeometry(.56, .5, .05, 4, 3, 1), p = back.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + .04 * (y + .25) - x * x * .55); if (y > .24 && Math.abs(x) > .27) p.setXYZ(i, x * .88, y - .04, p.getZ(i)); } back.computeVertexNormals();
  const metal = () => [.35, .4, .42], P = [[new T.BoxGeometry(.54, .07, .46, 2, 1, 1), 0, .43, -.01], [back, 0, .78, .27]];
  for (const s of [-1, 1]) P.push([new T.BoxGeometry(.05, .04, .36), s * .335, .64, .06, () => [.55, .4, .28]], [new T.BoxGeometry(.035, .62, .05), s * .335, .32, .17, metal], [new T.BoxGeometry(.05, .03, .4), s * .335, .015, .08, metal]);
  return merge(P);
})();
const NEUTRAL = new T.Color('#2b444a'), PICK = new T.Color('#ffffff');
const put = (o, p, dy = 0) => { o.position.copy(polar(p.r, p.a, p.y + dy)); o.rotation.y = p.a; };
for (const s of sectors) {
  s.mesh = scatter(seatGeo, new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: .0 }), s.seats.length, (o, i) => put(o, s.seats[i]));
  s.mesh.frustumCulled = true; s.base = new T.Color(s.tier.color);
  s.seats.forEach((p, i) => { p.i = i; s.mesh.setColorAt(i, p.sold ? NEUTRAL : s.base); });
}
const bob = m => { m.onBeforeCompile = sh => { sh.uniforms.t = time; sh.vertexShader = 'uniform float t;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;transformed.y+=abs(sin(t*2.6+ph*.12))*.07*step(.5,position.y);transformed.x+=sin(t*1.3+ph)*.035*position.y;'); }; return m; };
const all = [...sectors.flatMap(s => s.seats)].sort((a, b) => b.sold - a.sold), soldN = all.filter(p => p.sold).length;
all.forEach((p, i) => p.n = i);
const bodyGeo = merge([[new T.CylinderGeometry(.2, .19, .5, small ? 6 : 8, 1, true), 0, .78, .02], [new T.SphereGeometry(.205, small ? 6 : 8, 2, 0, 6.3, 0, 1.57).scale(1.15, .5, .85), 0, 1.02, .02], [new T.BoxGeometry(.36, .16, .45), 0, .54, -.18, () => [.35, .4, .5]], [new T.CylinderGeometry(.07, .08, .14, 5, 1, true), 0, 1.13, .02], ...[-1, 1].map(s => [new T.CylinderGeometry(.045, .05, .42, 5, 1, true).rotateX(-.5).rotateZ(s * .12), s * .25, .82, -.06])]);
const headGeo = merge([[new T.SphereGeometry(.135, small ? 6 : 8, small ? 5 : 6).scale(.92, 1.12, 1), 0, 1.31, .01, (x, y, z) => z < -.03 && y < 1.38 ? [4, 3.4, 3] : [1, 1, 1]]]);
const CLOTH = ['#e8dccb', '#ff8573', '#2f6e78', '#f1bd4b', '#7fbdb2', '#33464d', '#b9514a', '#dce8e4', '#54707a', '#18313a'], HAIR = ['#2a1c16', '#3b261a', '#17130f', '#6d4a2c', '#a87c48', '#4d3021'];
const crowd = [[bodyGeo, CLOTH], [headGeo, HAIR]].map(([g, cs]) => {
  seed = 99;
  const m = scatter(g, bob(new T.MeshLambertMaterial({ vertexColors: true })), all.length, (o, i) => { put(o, all[i]); o.rotation.y += Math.sin(i * 7.3) * .25; o.scale.setScalar(.95 + Math.sin(i * 3.7) * .06); });
  all.forEach((_, i) => m.setColorAt(i, col.set(cs[Math.floor(rnd() * cs.length)]))); return m;
});
const phones = dots(all.filter((_, i) => i % 9 === 0).map(p => polar(p.r - .3, p.a, p.y + 1.55)), .34, '#e6fbff');

const near = makeNear(scene, time, phoneScreen());
scene.add(new T.HemisphereLight('#8cc3cc', '#5a4538', 1.0));
const moonL = new T.DirectionalLight('#ffd9b0', .8); moonL.position.set(-90, 95, -80); moonL.intensity = 1.5; moonL.castShadow = true; moonL.shadow.mapSize.setScalar(small ? 2048 : 4096); moonL.shadow.bias = -.0006; moonL.shadow.normalBias = .06;
Object.assign(moonL.shadow.camera, { left: -105, right: 105, top: 90, bottom: -90, near: 10, far: 330 }); moonL.target.position.set(0, 0, 40); scene.add(moonL, moonL.target);
scene.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.isMeshLambertMaterial) o.receiveShadow = o.castShadow = true; if (o === shell) o.castShadow = true; });
const spots = [['#ff6b57', -9], ['#ffc06a', 9]].map(([c, x]) => { const l = new T.PointLight(c, 26, 0, 1); l.position.set(x, 12, 6); scene.add(l); return l; });
const house = new T.DirectionalLight('#fff4e2', 0); house.position.set(0, 60, 0); scene.add(house, house.target);

/* ---------- Състояние ---------- */
let mode = 'all', count = 2, sector = null, group = null, hover = null;
let yaw = 0, pitch = 0, fov = 58, orbit = { a: .2, e: .6, d: 1 };
const view = { pos: new T.Vector3(), look: new T.Vector3(), fov: 45 }, from = { pos: new T.Vector3(), look: new T.Vector3(), fov: 45 }, now = { pos: new T.Vector3(), look: new T.Vector3(), fov: 45 };
let move = 1;
const letter = k => k + 1;
const seatsText = g => g.length > 1 ? `места ${g[0].j + 1}–${g.at(-1).j + 1}` : `място ${g[0].j + 1}`;
const tickets = n => n === 1 ? '1 билет' : n + ' билета';
const wide = () => innerWidth > 720;

function around(p) { // най-близката свободна група, която включва мястото
  if (!p || p.sold) return null;
  const row = p.s.rows[p.k];
  for (let o = 0; o < count; o++) { const st = p.j - ((count - 1) >> 1) + (o % 2 ? (o + 1) / 2 : -o / 2); for (const b of [st, p.j - o]) if (b >= 0 && b <= p.j && b + count > p.j && b + count <= row.length) { const g = row.slice(b, b + count); if (g.every(x => !x.sold)) return g; } }
  return null;
}
function groups(s) { const out = []; for (const row of s.rows) for (let j = 0; j + count <= row.length;) { const g = row.slice(j, j + count); if (g.every(x => !x.sold)) { out.push(g); j += count; } else j++; } return out; }
const cost = g => Math.abs(g[0].k - g[0].s.tier.rows * .4) * 1.2 + Math.abs(g[0].a - g[0].s.mid) * g[0].r;
const best = s => groups(s).sort((a, b) => cost(a) - cost(b))[0] || null;

function paint(s) {
  if (!s) return;
  s.seats.forEach((p, i) => s.mesh.setColorAt(i, col.copy(p.sold ? NEUTRAL : s.base)));
  if (hover && mode === 'sector') hover.forEach(p => s.mesh.setColorAt(p.i, col.copy(s.base).lerp(PICK, .65)));
  if (group && group[0].s === s) group.forEach(p => s.mesh.setColorAt(p.i, PICK));
  s.mesh.instanceColor.needsUpdate = true;
}
function aim() { // целева камера за текущия екран
  const w = wide(), aspect = w ? (innerWidth - 364) / innerHeight : innerWidth / (innerHeight * .56), far = Math.max(1, 1.25 / aspect);
  if (mode === 'all') {
    const d = 126 * Math.min(far, 2.1) * orbit.d; view.look.set(9, 3, 15); view.fov = 42;
    view.pos.set(Math.sin(orbit.a) * Math.cos(orbit.e), Math.sin(orbit.e), Math.cos(orbit.a) * Math.cos(orbit.e)).multiplyScalar(d).add(view.look);
  } else if (mode === 'sector') {
    const c = sector.center, width = sector.w * sector.tier.r + 9, d = Math.max(20, width * .82 * Math.max(1, 1.5 / aspect)) * orbit.d;
    view.look.copy(c); view.fov = 45;
    view.pos.copy(polar(-Math.cos(.85) * d, sector.mid + orbit.a, Math.sin(.85) * d)).add(c);
  } else {
    const p = polar(group.reduce((a, x) => a + x.r, 0) / group.length, group.reduce((a, x) => a + x.a, 0) / group.length, group[0].y + 1.42);
    const y0 = Math.atan2(-p.x, -p.z) + yaw, d = Math.hypot(p.x, p.z), p0 = Math.atan2(6.5 - p.y, d) + pitch;
    view.pos.copy(p); view.fov = w ? fov : Math.min(80, fov + 6);
    view.look.set(Math.sin(y0) * Math.cos(p0), Math.sin(p0), Math.cos(y0) * Math.cos(p0)).multiplyScalar(20).add(p);
  }
}
function fly() { from.pos.copy(now.pos); from.look.copy(now.look); from.fov = now.fov; move = calm.matches ? 1 : 0; aim(); }
const signs = new T.Group(); scene.add(signs);
function rowSigns() { // номера на редовете край пътеката
  signs.children.forEach(o => { o.material.map.dispose(); o.material.dispose(); }); signs.clear(); if (mode !== 'sector') return;
  sector.rows.forEach((row, k) => { for (const e of [row[0], row.at(-1)]) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#06252d'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '700 34px "Golos Text",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k + 1, 32, 34);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Sprite(new T.SpriteMaterial({ map: t })); m.scale.setScalar(.62); m.position.copy(polar(e.r, e.a + (e === row[0] ? -.75 : .75) / e.r, e.y + .75)); signs.add(m);
  } });
}
const hidden = new T.Matrix4().makeScale(0, 0, 0); let gone = [];
function dress() { // кой е в залата според изгледа
  const seat = mode === 'seat' || mode === 'done';
  crowd.forEach(m => { m.visible = mode !== 'sector'; m.count = seat ? all.length : soldN; });
  phones.visible = mode !== 'sector'; house.intensity = mode === 'sector' ? 1.7 : 0;
  spots.forEach(l => l.intensity = mode === 'sector' ? 5 : 26);
  gone.forEach(([m, i, x]) => { m.setMatrixAt(i, x); m.instanceMatrix.needsUpdate = true; }); gone = []; near.clear();
  const close = seat ? all.filter(p => !group.includes(p) && Math.hypot(p.r * Math.sin(p.a) - group[0].r * Math.sin(group[0].a), p.r * Math.cos(p.a) - group[0].r * Math.cos(group[0].a)) < (small ? 6 : 9)) : [];
  const model = near.fill(close, put, group?.[0]); rowSigns();
  if (seat) for (const m of crowd) for (const p of [...group, ...model]) { const x = new T.Matrix4(); m.getMatrixAt(p.n, x); gone.push([m, p.n, x]); m.setMatrixAt(p.n, hidden); m.instanceMatrix.needsUpdate = true; }
  gl.shadowMap.needsUpdate = true;
  sectors.forEach(s => s.over.visible = mode === 'all');
  $('labels').hidden = mode !== 'all'; tip.hidden = true;
  $('hint').textContent = { all: 'Влачи, за да обиколиш. Избери сектор.', sector: 'Цветните места са свободни.', seat: 'Влачи, за да се огледаш. Превърти за приближаване.', done: 'Влачи, за да се огледаш.' }[mode];
}
function go(m, o = {}) {
  const old = sector; mode = m; hover = null;
  if ('sector' in o) sector = o.sector; if ('group' in o) group = o.group;
  if (m === 'sector') orbit = { a: 0, e: 0, d: 1 }; if (m === 'all') orbit = { a: .2, e: .6, d: 1 };
  if (m === 'seat') { yaw = pitch = 0; fov = 58; }
  paint(old); paint(sector); dress(); draw(); if (m !== 'done') fly(); panel.scrollTop = 0;
}

/* ---------- Панел ---------- */
const xy = (r, a) => `${(150 + r * 1.95 * Math.sin(a)).toFixed(1)} ${(28 + r * 1.55 * Math.cos(a)).toFixed(1)}`;
function plan() { // малък план на залата с мястото
  const arc = s => { const r0 = s.tier.r, r1 = r0 + s.tier.rows * DR, a = s.a0 + .02, b = s.a0 + s.w - .02, n = [0, .25, .5, .75, 1]; return 'M' + [...n.map(k => xy(r0, a + (b - a) * k)), ...n.map(k => xy(r1, b + (a - b) * k))].join('L') + 'Z'; };
  const g = group[0], [px, py] = xy(g.r, g.a).split(' ');
  return `<svg class="plan" viewBox="0 0 300 138" role="img" aria-label="Мястото на плана на залата"><path d="M150 28L128 20A24 18 0 0 1 172 20Z" fill="#06252d"/>${sectors.map(s => `<path d="${arc(s)}" fill="${s.tier.color}" opacity="${s === sector ? 1 : .32}"/>`).join('')}<path d="M${px} ${py}L150 26" stroke="#06252d" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="${px}" cy="${py}" r="5.5" fill="#06252d" stroke="#fff" stroke-width="2"/></svg>`;
}
const barAt = g => Math.round(Math.min(...BARS.filter(b => b[1] !== 'СУВЕНИРИ').map(([a]) => polar(69.3, a, top).distanceTo(polar(g.r, g.a, g.y)))) * 1.25 / 5) * 5;
const counter = () => `<div class="row count"><span class="grow">Брой билети</span><button data-do="less" aria-label="По-малко" ${count < 2 ? 'disabled' : ''}>−</button><b>${count}</b><button data-do="more" aria-label="Повече" ${count > 5 ? 'disabled' : ''}>+</button></div>`;
function draw() {
  panel.style.setProperty('--t', sector ? sector.tier.color : '');
  const g = group, s = sector, sum = s && s.tier.price * count;
  if (mode === 'all') panel.innerHTML = `<h2>Къде ще седнеш?</h2>${counter()}` + TIERS.map(t => `<section class="tier" style="--t:${t.color}"><div><strong>${t.name}</strong><span>${t.price} €</span></div><div class="chips">${sectors.filter(x => x.tier === t).map(x => `<button data-sec="${x.id}" aria-label="Сектор ${x.id}, ${free(x)} свободни места">${x.id}</button>`).join('')}</div></section>`).join('') + '<small>Измислен концерт. Нищо не се плаща.</small>';
  if (mode === 'sector') panel.innerHTML = `<h2>Сектор ${s.id}</h2><p>${s.tier.name}, ${free(s)} свободни места по ${s.tier.price} €</p>${counter()}` +
    (g ? `<div class="row"><button data-do="prev" aria-label="Предишни свободни места">←</button><strong class="grow" style="text-align:center">Ред ${letter(g[0].k)}, ${seatsText(g)}</strong><button data-do="next" aria-label="Следващи свободни места">→</button></div><button class="main" data-do="sit">Седни тук, ${sum} €</button>` : `<p>Няма ${count} свободни съседни места. Намали броя или смени сектора.</p>`) + `<div class="row"><button class="grow" data-do="all">Към цялата зала</button></div>`;
  if (mode === 'seat') {
    const m = Math.round(Math.hypot(g[0].r, g[0].y)), deg = Math.abs(g[0].a) * 57.3, side = deg < 15 ? 'Право срещу сцената' : deg < 45 ? 'Леко встрани' : 'Отстрани';
    panel.innerHTML = `<h2>${s.id}, ред ${letter(g[0].k)}</h2><p>${seatsText(g)[0].toUpperCase() + seatsText(g).slice(1)}, ${s.tier.name.toLowerCase()}</p>${plan()}<dl class="facts"><div><dt>До сцената</dt><dd>${m} м</dd></div><div><dt>Ъгъл</dt><dd>${side}</dd></div><div><dt>До напитки</dt><dd>около ${barAt(g[0])} м</dd></div><div><dt>${tickets(count)}</dt><dd class="price">${sum} €</dd></div></dl><button class="main" data-do="buy">Вземи ${tickets(count)}</button><div class="row"><button class="grow" data-do="back">Други места</button><button class="grow" data-do="all">Залата</button></div>`;
  }
  if (mode === 'done') {
    let d = ''; for (let i = 0; i < 58; i++) { const h = 8 + 40 * Math.abs(Math.sin(i * .33) * Math.cos(i * 1.7 + g[0].j + g[0].k)); d += `M${i * 5 + 3} ${28 - h / 2}v${h}`; }
    panel.innerHTML = `<h2>Местата са твои</h2><div class="ticket"><strong>Вълнолом, Нощен прилив</strong><div class="num">${s.id}</div><div>Ред ${letter(g[0].k)}, ${seatsText(g)}<br>17 юли 2027, начало 20:30</div><svg viewBox="0 0 291 56" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" stroke="#06252d" stroke-width="2.6" stroke-linecap="round"/></svg></div><small>Примерен билет за ${sum} €. Не е истинска покупка.</small><button class="main" data-do="again">Избери още места</button>`;
  }
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sec) return open(sectors.find(s => s.id === b.dataset.sec));
  const d = b.dataset.do;
  if (d === 'less' || d === 'more') { count += d === 'more' ? 1 : -1; if (sector) { group = (group && around(group[0])) || best(sector); hover = null; paint(sector); } draw(); }
  if (d === 'prev' || d === 'next') { const l = groups(sector), at = g => g[0].k * 1000 + g[0].j, c = at(group); group = d === 'next' ? l.find(g => at(g) > c) || l[0] : l.findLast(g => at(g) < c) || l.at(-1); paint(sector); draw(); }
  if (d === 'sit') go('seat'); if (d === 'back') go('sector'); if (d === 'all') go('all', { sector: null, group: null });
  if (d === 'buy') { group.forEach(p => p.sold = true); go('done'); }
  if (d === 'again') go('all', { sector: null, group: null });
  (panel.querySelector(`[data-do="${d}"]:not(:disabled)`) || panel.querySelector('button'))?.focus({ preventScroll: true });
});
const open = s => go('sector', { sector: s, group: best(s) });

/* ---------- Мишка и докосване ---------- */
const ray = new T.Raycaster(), ptr = new T.Vector2(), touches = new Map(); let lit = null, drag = 0, dirty = null, pinch = 0;
function hit(e) {
  ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, cam);
  if (mode === 'all') return ray.intersectObjects(picks)[0]?.object.userData;
  if (mode === 'sector') { const h = ray.intersectObject(sector.mesh)[0]; return h && around(sector.seats[h.instanceId]); }
}
function point(e) {
  const h = move >= 1 ? hit(e) : null; canvas.classList.toggle('hit', !!h);
  if (mode === 'all') lit = h || null;
  if (mode === 'sector' && (h?.[0] !== hover?.[0])) { hover = h || null; paint(sector); }
  tip.hidden = !h || e.pointerType === 'touch';
  if (h) { tip.textContent = mode === 'all' ? `Сектор ${h.id}: ${free(h)} свободни, ${h.tier.price} €` : `Ред ${letter(h[0].k)}, ${seatsText(h)}`; tip.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8)}px,${e.clientY + 18}px)`; }
}
function zoom(k) { if (mode === 'seat' || mode === 'done') fov = T.MathUtils.clamp(fov * k, 18, 72); else orbit.d = T.MathUtils.clamp(orbit.d * k, .5, 1.3); aim(); }
canvas.addEventListener('pointerdown', e => { touches.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (touches.size === 1) drag = 0; else drag = 99; pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const o = touches.get(e.pointerId); if (!o) { dirty = e; return; }
  const dx = e.clientX - o[0], dy = e.clientY - o[1]; touches.set(e.pointerId, [e.clientX, e.clientY]); drag += Math.abs(dx) + Math.abs(dy);
  if (touches.size > 1) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (drag < 6) return; tip.hidden = true;
  const C = T.MathUtils.clamp;
  if (mode === 'all') { orbit.a = C(orbit.a - dx * .005, -1.25, 1.25); orbit.e = C(orbit.e + dy * .004, .32, 1.3); }
  else if (mode === 'sector') orbit.a = C(orbit.a - dx * .003, -.5, .5);
  else { const k = fov / 58 * .0032; yaw = yaw + dx * k; pitch = C(pitch + dy * k, -.9, .9); }
  aim();
});
const up = e => { const ok = touches.delete(e.pointerId) && drag < 6 && e.type === 'pointerup' && move >= 1; if (!ok) return; const h = hit(e); if (!h) return;
  if (mode === 'all') open(h); else if (mode === 'sector') { if (group && h[0] === group[0]) go('seat'); else { group = h; paint(sector); draw(); } } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', () => { dirty = null; lit = null; tip.hidden = true; });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'Escape') { if (mode === 'seat') go('sector'); else if (mode !== 'all') go('all', { sector: null, group: null }); } });

/* ---------- Кадри ---------- */
const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), fx = new EffectComposer(gl, rt);
fx.addPass(new RenderPass(scene, cam)); 
// невалиден пиксел (NaN или безкрайност) би се размазал от сиянието в черен правоъгълник, затова се чисти преди него
const clean = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;
  bool bad(vec4 c){return any(equal(floatBitsToUint(c)&uvec4(0x7f800000u),uvec4(0x7f800000u)));}
  void main(){vec4 c=texture2D(tDiffuse,u);vec2 q=1./vec2(textureSize(tDiffuse,0));
  if(bad(c))c=texture2D(tDiffuse,u+vec2(q.x*2.,0.));if(bad(c))c=texture2D(tDiffuse,u-vec2(0.,q.y*2.));if(bad(c))c=vec4(0.,0.,0.,1.);
  gl_FragColor=vec4(clamp(c.rgb,0.,40.),1.);}` });
fx.addPass(clean); const bloom = new UnrealBloomPass(new T.Vector2(4, 4), .38, .55, .92); fx.addPass(bloom); fx.addPass(new OutputPass());
let glowing = !small; // на телефон се рисува направо: по-леко и по-сигурно
$('labels').innerHTML = sectors.map(s => `<span style="--t:${s.tier.color}">${s.id}</span>`).join('');
sectors.forEach((s, i) => s.label = $('labels').children[i]);
function size() {
  gl.setPixelRatio(dpr); gl.setSize(innerWidth, innerHeight, false); fx.setPixelRatio(dpr); fx.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight;
  // измества центъра на кадъра извън панела
  if (wide()) cam.setViewOffset(innerWidth, innerHeight, -182, 0, innerWidth, innerHeight); else cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .17, innerWidth, innerHeight);
  aim(); if (move >= 1) copy();
}
const copy = () => { now.pos.copy(view.pos); now.look.copy(view.look); now.fov = view.fov; };
const v = new T.Vector3(); let last = performance.now(), slow = 0;
function frame(ts) {
  const raw = (ts - last) / 1000, dt = Math.min(.05, Math.max(0, raw)); last = ts;
  if (raw > .034 && raw < .5) slow++; else slow = Math.max(0, slow - 1);
  if (slow > 40) { slow = 0; if (dpr > 1) dpr = Math.max(1, dpr * .8); else if (glowing) glowing = false; else dpr = Math.max(.7, dpr * .85); size(); }
  if (!calm.matches) time.value += dt;
  const t = time.value;
  if (move < 1) { move = Math.min(1, move + dt / 1.7); const k = move * move * move * (move * (move * 6 - 15) + 10); now.pos.lerpVectors(from.pos, view.pos, k); now.pos.y += Math.sin(k * Math.PI) * (mode === 'sector' ? 6 : 4); now.look.lerpVectors(from.look, view.look, k); now.fov = from.fov + (view.fov - from.fov) * k; }
  else { const k = calm.matches ? 1 : 1 - Math.exp(-dt * 14); now.pos.lerp(view.pos, k); now.look.lerp(view.look, k); now.fov += (view.fov - now.fov) * k; }
  cam.position.copy(now.pos); cam.lookAt(now.look); cam.fov = now.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sweep.rotation.y = t * .35;
  beams.forEach(b => { const { x, i } = b.userData; b.rotation.set(-.1 + .22 * Math.sin(t * .5 + i * .6), 0, -x * .75 + .18 * Math.sin(t * .7 + i)); });
  band.forEach((b, i) => { b.rotation.y = Math.sin(t * 1.4 + i * 2) * (i < 3 ? .25 : .04); b.position.y = (i === 4 ? 2.1 : 1.4) + (i < 3 ? Math.abs(Math.sin(t * 2.6 + i)) * .06 : 0); });
  boats.forEach((b, i) => { b.rotation.z = Math.sin(t * .8 + i) * .05; });
  phones.material.opacity = .75 + .2 * Math.sin(t * 2);
  if (dirty) { point(dirty); dirty = null; }
  if (mode === 'all') for (const s of sectors) {
    const m = s.over.material; m.opacity += ((lit === s ? .42 : .03) - m.opacity) * .25;
    v.copy(s.center); v.y += 3; v.project(cam); s.label.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
  }
  if (glowing) fx.render(dt); else gl.render(scene, cam);
}
addEventListener('resize', size);
dress(); draw(); size(); copy();
gl.setAnimationLoop(frame);
