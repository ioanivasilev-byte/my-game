// Прегледът: камера, светлина, сравнение със снимката и разходка.
import { T, V } from './rooms-kit.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ROOMS as PLACES } from './rooms-places.js';

const $ = (id) => document.getElementById('r-' + id), root = document.getElementById('rooms'), stage = $('stage'), canvas = $('c'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 700;
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.ACESFilmicToneMapping;
const camera = new T.PerspectiveCamera(50, 1, .08, 400), ctl = new OrbitControls(camera, canvas), pmrem = new T.PMREMGenerator(renderer);
Object.assign(ctl, { enableDamping: true, dampingFactor: .08, rotateSpeed: .55, zoomSpeed: .8, minDistance: .6, maxDistance: 26, maxPolarAngle: 1.75 });
let dirty = 2, cur, id, mode = 'free', walkT = 0, move = null; const touch = () => { dirty = Math.max(dirty, 2); };
ctl.addEventListener('change', touch); ctl.addEventListener('start', () => { move = null; if (mode === 'walk') setMode('free'); if (mode === 'free') press(null); });

const sky = () => new T.Mesh(new T.SphereGeometry(300, 40, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float b(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+17.1;a*=.5;}return s;}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.76,.81,.85),vec3(.42,.53,.65),smoothstep(0.,.5,y));vec2 q=vec2(v.x*1.2,v.z)/(y+.18);float k=smoothstep(.36,.72,b(q*vec2(.8,1.5)+4.));c=mix(c,vec3(.86,.88,.9),k*.75);c=mix(c,vec3(.47,.55,.64),smoothstep(.42,.7,b(q*vec2(.5,1.3)+9.))*.75);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));

const built = {};
function build(k) {
  if (built[k]) return built[k];
  const P = PLACES[k], L = P.light, scene = new T.Scene(), place = P.make(touch); scene.add(place.g); scene.background = new T.Color(L.bg); if (L.sky) scene.add(sky()); if (L.fog) scene.fog = new T.Fog(...L.fog);
  const sun = new T.DirectionalLight(L.sunC, L.sunI); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 3072); const c = P.pivot; sun.target.position.set(0, 0, -c); sun.position.set(L.sun[0], L.sun[1], L.sun[2] - c).sub(sun.target.position).normalize().multiplyScalar(40).add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -L.span, right: L.span, top: L.span, bottom: -L.span, near: 4, far: 90 }); Object.assign(sun.shadow, { bias: -.0005, normalBias: .03, radius: 3 }); scene.add(sun, sun.target, new T.HemisphereLight(L.hemi[1], L.hemi[2], L.hemi[0]));
  for (const [x, y, z, col, I] of L.pts) { const l = new T.PointLight(col, I, 13, 1.8); l.position.set(x, y, z); scene.add(l); }
  // околна светлина: проста стая в цвета на мястото със светъл таван
  const e = new T.Scene(), col = new T.Color(L.env[0]); e.add(new T.Mesh(new T.BoxGeometry(20, 10, 20), new T.MeshBasicMaterial({ color: col, side: T.BackSide })));
  for (const [x, z, r] of [[-9.8, 0, 1], [9.8, 0, 1], [0, -9.8, 0]]) { const w = new T.Mesh(new T.PlaneGeometry(6, 5), new T.MeshBasicMaterial({ color: new T.Color('#fff').multiplyScalar(L.env[1]), side: T.DoubleSide })); w.position.set(x, 1, z); w.rotation.y = r * Math.PI / 2; e.add(w); }
  scene.environment = pmrem.fromScene(e, .03).texture; scene.environmentIntensity = .55;
  return built[k] = { P, scene, place };
}

function size() {
  if (!stage.clientWidth) return; // страницата е скрита
  const W = stage.clientWidth, H = stage.clientHeight, A = cur?.P.asp || 1; let w = W, h = H;
  if (mode === 'compare') { w = Math.min(W, H * A); h = w / A; }
  const f = $('frame'); f.style.width = w + 'px'; f.style.height = h + 'px';
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2)); renderer.setSize(w, h, false); camera.aspect = w / h;
  if (cur) { const v = cur.P.vfov; // на тесен екран държим по-широк ъгъл, за да се вижда мястото
    camera.fov = mode === 'compare' || camera.aspect >= A ? v : Math.min(74, 2 * Math.atan(Math.tan(v * Math.PI / 360) * A / camera.aspect * .8) * 180 / Math.PI); if (camera.fov < v) camera.fov = v; }
  camera.updateProjectionMatrix(); touch();
}
const photoView = () => { const P = cur.P, c = V(...P.cam), t = V(...P.look).sub(c).normalize().multiplyScalar(P.pivot).add(c); return [c, t]; };
function fly([c, t], ms = 1100) { if (calm || !ms) { camera.position.copy(c); ctl.target.copy(t); camera.lookAt(t); touch(); return; } move = { a: camera.position.clone(), b: ctl.target.clone(), c, t, s: performance.now(), ms }; }
const press = (m) => root.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === m));
function setMode(m) {
  const was = mode; mode = m; root.dataset.mode = m; ctl.enabled = m !== 'compare' && m !== 'walk'; cur.place.roof.visible = m !== 'top'; renderer.clippingPlanes = m === 'top' && cur.P.cut ? [new T.Plane(V(0, -1, 0), cur.P.cut)] : []; ctl.maxPolarAngle = m === 'top' ? 1.3 : 1.75; ctl.maxDistance = m === 'top' ? 60 : 26; if (m === 'walk') ctl.enabled = true;
  move = null; press(m === 'free' ? null : m); size(); $('hint').hidden = m !== 'free' && m !== 'top';
  if (m === 'photo' || m === 'compare') { fly(photoView(), m === 'compare' || was === 'top' ? 0 : 900); if (m === 'photo') mode = 'free'; }
  if (m === 'top') { const [c, t] = cur.P.top; const k = camera.aspect < 1 ? 1.25 : 1; fly([V(...c).multiplyScalar(k), V(...t)], 0); }
  if (m === 'walk') walkT = 0;
  if (m === 'compare') split(50);
  renderer.shadowMap.needsUpdate = true; touch();
}
function split(v) { v = Math.max(0, Math.min(100, v)); $('frame').style.setProperty('--s', v + '%'); $('split').value = v; }

let on = false; const order = [];
export const leave = () => { on = false; if (mode === 'walk') setMode('photo'); };
// пазим най-много две места в паметта, за да не тежи на телефона
function keep(k) { const i = order.indexOf(k); if (i >= 0) order.splice(i, 1); order.push(k); while (order.length > 2) { const old = order.shift(), b = built[old]; delete built[old]; b.scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.shadow) o.shadow.dispose(); }); b.scene.environment.dispose(); } }
export async function open(k) {
  on = true; if (!PLACES[k]) k = id || 'copsa'; if (k === id) { size(); return; } id = k; const P = PLACES[k];
  root.querySelectorAll('[data-p]').forEach((b) => { if (b.dataset.p === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  $('name').textContent = P.name; $('what').textContent = `${P.what}, ${P.where}`; $('seen').textContent = P.seen; $('guess').textContent = P.guess; $('link').href = P.url; $('photo').src = `img/${P.photo}`; $('photo').alt = `Снимка: ${P.name}, ${P.what.toLowerCase()}`;
  $('load').hidden = false; await new Promise((r) => setTimeout(r, 40)); if (id !== k) return;
  cur = build(k); keep(k); renderer.toneMappingExposure = P.light.exp; setMode('free'); fly(photoView(), 0); press('photo'); renderer.shadowMap.needsUpdate = true; renderer.render(cur.scene, camera); $('load').hidden = true; touch();
}

const curve = {}; const tmp = V(0, 0, 0);
let last = performance.now();
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!cur || !on || document.hidden) return;
  if (move) { const u = Math.min(1, (now - move.s) / move.ms), e = u * u * (3 - 2 * u); camera.position.lerpVectors(move.a, move.c, e); ctl.target.lerpVectors(move.b, move.t, e); if (u === 1) move = null; touch(); }
  if (mode === 'walk') { const w = curve[id] ||= [0, 3].map((o) => new T.CatmullRomCurve3(cur.P.walk.map((a) => V(a[o], a[o + 1], a[o + 2])), false, 'centripetal')); walkT += dt / 26; const u = Math.min(1, walkT), e = u * u * (3 - 2 * u) * .5 + u * .5; w[0].getPoint(e, camera.position); w[1].getPoint(e, ctl.target); camera.lookAt(ctl.target); if (u === 1) { setMode('free'); fly(photoView(), 0); press('photo'); } touch(); }
  else if (mode !== 'compare') { ctl.update();
    if (mode === 'free') { const b = cur.P.box, p = camera.position; tmp.copy(p); p.set(Math.max(b[0], Math.min(b[3], p.x)), Math.max(b[1], Math.min(b[4], p.y)), Math.max(b[2], Math.min(b[5], p.z))); if (!tmp.equals(p)) { camera.lookAt(ctl.target); touch(); } const t = ctl.target; t.set(Math.max(b[0], Math.min(b[3], t.x)), Math.max(0, Math.min(b[4], t.y)), Math.max(b[2] - 2, Math.min(b[5], t.z))); } }
  if (dirty) { dirty--; renderer.render(cur.scene, camera); }
}
root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m && cur) setMode(b.dataset.m === mode && (mode === 'walk' || mode === 'compare' || mode === 'top') ? 'photo' : b.dataset.m); });
$('split').addEventListener('input', (e) => split(+e.target.value));
let drag = false; const at = (e) => { const r = $('frame').getBoundingClientRect(); split((e.clientX - r.left) / r.width * 100); };
$('photo').parentElement.addEventListener('pointerdown', (e) => { if (mode !== 'compare') return; drag = true; e.currentTarget.setPointerCapture(e.pointerId); at(e); });
$('photo').parentElement.addEventListener('pointermove', (e) => drag && at(e)); for (const n of ['pointerup', 'pointercancel']) $('photo').parentElement.addEventListener(n, () => { drag = false; });
new ResizeObserver(size).observe(stage);
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('load').hidden = false; $('load').textContent = 'Сцената спря. Презаредете страницата.'; });
window.__d = { open, built, setMode, camera, ctl, renderer, get cur() { return cur; }, at: (u) => { setMode('walk'); walkT = u; } };
$('photo').addEventListener('error', () => { root.querySelector('[data-m=compare]').hidden = true; });
requestAnimationFrame(tick);
