import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KINDS, CATEGORIES, DEFAULT_CATALOG, buildObject, extentX, defaultY } from './catalog.js';

const DEG = Math.PI / 180;
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const r3 = (v) => Math.round(v * 1000) / 1000;
const fmt = (v) => (Math.round(v * 100) / 100).toFixed(2);

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden'].includes(k)) e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), ms);
}

// ======================= Съхранение =======================
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Няма място за запис: ' + e.message); } },
  del(k) { localStorage.removeItem(k); },
};

const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('stageplanner', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('venues');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('venues', mode);
      const req = fn(t.objectStore('venues'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    get: (k) => tx('readonly', (s) => s.get(k)),
    put: (k, v) => tx('readwrite', (s) => s.put(v, k)),
    del: (k) => tx('readwrite', (s) => s.delete(k)),
  };
})();

let catalog = LS.get('sp.catalog', null) || structuredClone(DEFAULT_CATALOG);
const saveCatalog = () => LS.set('sp.catalog', catalog);

function newProject(name = 'Нов проект') {
  return {
    id: uid(), name, items: [], measures: [],
    venue: { name: '', scale: 1, rotX: 0, rotY: 0, x: 0, y: 0, z: 0, opacity: 1, visible: true },
    settings: { beams: true, snap: true, grid: true },
    updated: Date.now(),
  };
}
let project;
let saveTimer;
function saveProject() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    project.updated = Date.now();
    LS.set('sp.project.' + project.id, project);
    const idx = LS.get('sp.projects', []).filter((p) => p.id !== project.id);
    idx.unshift({ id: project.id, name: project.name, updated: project.updated });
    LS.set('sp.projects', idx);
    LS.set('sp.last', project.id);
  }, 300);
}

// ======================= Undo =======================
const undoStack = [], redoStack = [];
function pushUndo() {
  undoStack.push(JSON.stringify(project.items));
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
  updateUndoButtons();
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(project.items));
  project.items = JSON.parse(undoStack.pop());
  rebuildAll(); saveProject(); updateUndoButtons();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(project.items));
  project.items = JSON.parse(redoStack.pop());
  rebuildAll(); saveProject(); updateUndoButtons();
}
function updateUndoButtons() {
  $('#btnUndo').disabled = !undoStack.length;
  $('#btnRedo').disabled = !redoStack.length;
}

// ======================= 3D сцена =======================
const view = $('#view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1d2128');
scene.fog = new THREE.Fog('#1d2128', 60, 160);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 500);
camera.position.set(9, 7, 14);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1, 0);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.update();

scene.add(new THREE.HemisphereLight('#dfe8ff', '#30343a', 0.9));
const sun = new THREE.DirectionalLight('#ffffff', 1.6);
sun.position.set(12, 25, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.userData.isGround = true;
scene.add(ground);

const grid = new THREE.Group();
const g1 = new THREE.GridHelper(60, 60, '#5d6672', '#4a525c'); g1.position.y = 0.002;
const g10 = new THREE.GridHelper(60, 6, '#7d8896', '#7d8896'); g10.position.y = 0.003;
grid.add(g1, g10);
{ // надпис „ПУБЛИКА“ на земята
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,0.55)'; x.font = 'bold 56px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('▼  ПУБЛИКА  ▼', 256, 48);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.94), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  lbl.rotation.x = -Math.PI / 2; lbl.position.set(0, 0.004, 7);
  grid.add(lbl);
}
scene.add(grid);

const itemsGroup = new THREE.Group();
const venueRoot = new THREE.Group();
const measuresGroup = new THREE.Group();
scene.add(itemsGroup, venueRoot, measuresGroup);
let venueObj = null;

const selBox = new THREE.Box3Helper(new THREE.Box3(), '#ffb020');
selBox.visible = false;
scene.add(selBox);

const tc = new TransformControls(camera, renderer.domElement);
tc.setSize(window.matchMedia('(pointer: coarse)').matches ? 1.25 : 0.9);
tc.setRotationSnap(15 * DEG);
scene.add(tc.getHelper());
let tcDragged = false;
tc.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) { tcDragged = true; pushUndo(); } else { commitSelectedTransform(); }
});
tc.addEventListener('objectChange', () => {
  updateSelBox();
  updateSelInfo();
});

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
resize();

// ======================= Обекти =======================
const objs = new Map(); // uid -> Object3D
let selectedId = null;

function applyTransform(item, obj) {
  obj.position.fromArray(item.p);
  obj.rotation.set(item.r[0] * DEG, item.r[1] * DEG, item.r[2] * DEG);
}
function setBeamsVisible(obj) {
  obj.traverse((o) => { if (o.userData.isBeam) o.visible = project.settings.beams; });
}
function syncItem(item) {
  const old = objs.get(item.uid);
  if (old) { itemsGroup.remove(old); disposeLocal(old); }
  const obj = buildObject(item.kind, item.params);
  obj.userData.uid = item.uid;
  applyTransform(item, obj);
  setBeamsVisible(obj);
  itemsGroup.add(obj);
  objs.set(item.uid, obj);
  if (selectedId === item.uid) { tc.attach(obj); updateSelBox(); }
  return obj;
}
function disposeLocal(obj) {
  // материалите са споделени (кеш) – освобождаваме само геометриите
  obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}
function rebuildAll() {
  for (const o of objs.values()) { itemsGroup.remove(o); disposeLocal(o); }
  objs.clear();
  for (const it of project.items) syncItem(it);
  if (selectedId && !objs.has(selectedId)) deselect();
  else if (selectedId) select(selectedId);
  rebuildMeasures();
}
const itemById = (id) => project.items.find((i) => i.uid === id);

function solidBox(obj) {
  const b = new THREE.Box3();
  obj.updateWorldMatrix(true, true);
  obj.traverse((o) => { if (o.isMesh && !o.userData.isBeam && o.visible !== false) b.expandByObject(o); });
  return b;
}

function addFromCatalog(entry) {
  pushUndo();
  const t = orbit.target;
  const snap = (v) => Math.round(v * 2) / 2;
  const item = {
    uid: uid(), name: entry.name, kind: entry.kind, cat: entry.cat,
    params: structuredClone(entry.params),
    p: [snap(t.x), defaultY(entry.kind, entry.params), snap(t.z)], r: [0, 0, 0],
  };
  project.items.push(item);
  syncItem(item);
  select(item.uid);
  saveProject();
  toast('Добавено: ' + entry.name);
}

// ======================= Избор =======================
function select(id) {
  selectedId = id;
  const obj = objs.get(id);
  if (!obj) return deselect();
  tc.attach(obj);
  tc.setTranslationSnap(project.settings.snap ? 0.05 : null);
  updateSelBox();
  showSelPanel();
}
function deselect() {
  selectedId = null;
  tc.detach();
  selBox.visible = false;
  $('#selPanel').hidden = true;
  $('#toolbar').hidden = false;
}
function updateSelBox() {
  const obj = selectedId && objs.get(selectedId);
  if (!obj) { selBox.visible = false; return; }
  selBox.box.copy(solidBox(obj));
  selBox.visible = true;
}
function commitSelectedTransform() {
  const item = itemById(selectedId), obj = objs.get(selectedId);
  if (!item || !obj) return;
  item.p = obj.position.toArray().map(r3);
  item.r = [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((v) => r3(v / DEG));
  saveProject();
  updateSelFields();
}
function setTcMode(mode) {
  tc.setMode(mode);
  const rot = mode === 'rotate';
  tc.showX = !rot || $('#allAxes')?.checked;
  tc.showZ = !rot || $('#allAxes')?.checked;
  document.querySelectorAll('[data-tcmode]').forEach((b) => b.classList.toggle('on', b.dataset.tcmode === mode));
}

function showSelPanel() {
  const item = itemById(selectedId);
  if (!item) return;
  $('#toolbar').hidden = true;
  const panel = $('#selPanel');
  panel.hidden = false;
  panel.replaceChildren();
  const mod = (fn) => () => { pushUndo(); fn(item); applyTransform(item, objs.get(item.uid)); commitAfterEdit(item); };

  const actions = [
    el('button', { class: 'chip', 'data-tcmode': 'translate', onclick: () => setTcMode('translate'), text: '✥ Мести' }),
    el('button', { class: 'chip', 'data-tcmode': 'rotate', onclick: () => setTcMode('rotate'), text: '⟳ Върти' }),
    el('button', { class: 'chip', onclick: () => appendNext(item), text: '➜ Продължи' }),
    el('button', { class: 'chip', onclick: () => duplicate(item), text: '⧉ Копие' }),
    el('button', { class: 'chip', onclick: mod((it) => { it.r[1] = norm(it.r[1] + 90); }), text: '↻ 90°' }),
    el('button', { class: 'chip', onclick: () => dropToFloor(item), text: '⤓ На пода' }),
    item.kind === 'truss' ? el('button', { class: 'chip', onclick: () => toggleVertical(item), text: '↕ Изправи' }) : null,
    ['movinghead', 'par', 'ledbar', 'blinder'].includes(item.kind)
      ? el('button', { class: 'chip', onclick: mod((it) => { it.r[0] = it.r[0] === 180 ? 0 : 180; }), text: '⇅ Окачи' }) : null,
    el('button', { class: 'chip danger', onclick: () => removeItem(item), text: '🗑' }),
  ];
  const head = el('div', { class: 'sel-head' },
    el('div', { class: 'sel-title' }, el('b', { text: item.name }), el('small', { id: 'selInfo' })),
    el('button', { class: 'icon', onclick: () => { const d = $('#selDetails'); d.hidden = !d.hidden; }, text: '⚙', title: 'Детайли' }),
    el('button', { class: 'icon', onclick: deselect, text: '✕', title: 'Затвори' }),
  );
  const details = el('div', { id: 'selDetails', class: 'details', hidden: true });
  panel.append(head, el('div', { class: 'chips' }, actions), details);
  buildSelDetails(item, details);
  setTcMode(tc.mode || 'translate');
  updateSelInfo();
}
const norm = (a) => { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; };

function numField(label, value, onchange, step = 0.05) {
  const inp = el('input', { type: 'number', inputmode: 'decimal', step, value });
  inp.addEventListener('change', () => { const v = parseFloat(inp.value.replace(',', '.')); if (!isNaN(v)) onchange(v); });
  return el('label', { class: 'field' }, el('span', { text: label }), inp);
}

function buildSelDetails(item, box) {
  box.replaceChildren();
  const tf = (idx, arr, label, step) => numField(label, arr === 'p' ? fmt(item.p[idx]) : Math.round(item.r[idx]), (v) => {
    pushUndo(); item[arr][idx] = v; applyTransform(item, objs.get(item.uid)); commitAfterEdit(item);
  }, step);
  box.append(
    el('div', { class: 'grid3' }, tf(0, 'p', 'X (м)', 0.05), tf(1, 'p', 'Височина Y (м)', 0.05), tf(2, 'p', 'Z (м)', 0.05)),
    el('div', { class: 'grid3' }, tf(0, 'r', 'Наклон X (°)', 15), tf(1, 'r', 'Завъртане Y (°)', 15), tf(2, 'r', 'Наклон Z (°)', 15)),
  );
  const nameInp = el('input', { type: 'text', value: item.name });
  nameInp.addEventListener('change', () => { item.name = nameInp.value || item.name; saveProject(); showSelPanel(); $('#selDetails').hidden = false; });
  box.append(el('label', { class: 'field wide' }, el('span', { text: 'Име' }), nameInp));
  box.append(paramForm(item.kind, item.params, () => {
    pushUndo(); syncItem(item); updateSelBox(); updateSelInfo(); saveProject();
  }, true));
  box.append(el('label', { class: 'check' }, el('input', { type: 'checkbox', id: 'allAxes', onchange: () => setTcMode(tc.mode) }), ' Въртене по всички оси'));
}
function updateSelFields() {
  const item = itemById(selectedId);
  const d = $('#selDetails');
  if (!item || !d) return;
  const wasOpen = !d.hidden;
  buildSelDetails(item, d);
  d.hidden = !wasOpen;
  updateSelInfo();
}
function updateSelInfo() {
  const obj = selectedId && objs.get(selectedId);
  const info = $('#selInfo');
  if (!obj || !info) return;
  const b = solidBox(obj), s = b.getSize(new THREE.Vector3());
  info.textContent = `${fmt(s.x)} × ${fmt(s.z)} м, h ${fmt(s.y)} м · от ${fmt(b.min.y)} до ${fmt(b.max.y)} м`;
}
function commitAfterEdit(item) {
  updateSelBox(); updateSelFields(); saveProject();
}

function duplicate(item) {
  pushUndo();
  const c = structuredClone(item);
  c.uid = uid();
  c.p = [r3(c.p[0] + 0.5), c.p[1], r3(c.p[2] + 0.5)];
  project.items.push(c); syncItem(c); select(c.uid); saveProject();
}
function appendNext(item) {
  pushUndo();
  const c = structuredClone(item);
  c.uid = uid();
  const d = extentX(item.kind, item.params);
  const dir = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(item.r[0] * DEG, item.r[1] * DEG, item.r[2] * DEG));
  c.p = item.p.map((v, i) => r3(v + dir.getComponent(i) * d));
  project.items.push(c); syncItem(c); select(c.uid); saveProject();
}
function dropToFloor(item) {
  pushUndo();
  const obj = objs.get(item.uid);
  const b = solidBox(obj);
  item.p[1] = r3(item.p[1] - b.min.y);
  applyTransform(item, obj); commitAfterEdit(item);
}
function toggleVertical(item) {
  pushUndo();
  const vert = Math.abs(item.r[2]) === 90;
  item.r = [0, item.r[1], vert ? 0 : 90];
  const obj = objs.get(item.uid);
  applyTransform(item, obj);
  const b = solidBox(obj);
  item.p[1] = r3(item.p[1] - b.min.y);
  applyTransform(item, obj); commitAfterEdit(item);
}
function removeItem(item) {
  pushUndo();
  project.items = project.items.filter((i) => i !== item);
  const o = objs.get(item.uid);
  if (o) { itemsGroup.remove(o); disposeLocal(o); objs.delete(item.uid); }
  deselect(); saveProject();
}

// ======================= Форма за параметри =======================
function paramForm(kind, params, onChange, live = false) {
  const wrap = el('div', { class: 'params' });
  for (const p of (KINDS[kind]?.params || [])) {
    let input;
    const v = params[p.k];
    if (p.t === 'num') {
      input = el('input', { type: 'number', inputmode: 'decimal', step: p.step ?? 0.01, value: v ?? 0 });
      input.addEventListener('change', () => {
        let n = parseFloat(String(input.value).replace(',', '.'));
        if (isNaN(n)) return;
        if (p.min != null) n = Math.max(p.min, n);
        params[p.k] = n; onChange();
      });
    } else if (p.t === 'color') {
      input = el('input', { type: 'color', value: v || '#c9cdd2' });
      input.addEventListener(live ? 'input' : 'change', () => { params[p.k] = input.value; onChange(); });
    } else if (p.t === 'bool') {
      input = el('input', { type: 'checkbox', checked: !!v });
      input.addEventListener('change', () => { params[p.k] = input.checked; onChange(); });
    } else if (p.t === 'sel') {
      input = el('select', {}, p.opts.map(([val, lab]) => el('option', { value: val, text: lab, selected: v === val })));
      input.addEventListener('change', () => { params[p.k] = input.value; onChange(); });
    }
    wrap.append(el('label', { class: 'field' + (p.t === 'bool' ? ' boolf' : '') }, el('span', { text: p.l }), input));
  }
  return wrap;
}

// ======================= Докосване / избор / мерки =======================
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let mode = 'select'; // select | measure | floorpick
let downPos = null;
let measurePts = [];

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY, t: performance.now() };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  const wasDrag = tcDragged;
  tcDragged = false;
  downPos = null;
  if (moved > 8 || wasDrag) return;
  onTap(e);
});

function pick(e, targets) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObjects(targets, true).filter((h) => !h.object.userData.isBeam && h.object.visible);
}
function rootOf(o) { while (o && !o.userData.uid) o = o.parent; return o; }

function onTap(e) {
  if (mode === 'select') {
    const hits = pick(e, [itemsGroup]);
    if (hits.length) { select(rootOf(hits[0].object).userData.uid); }
    else deselect();
  } else if (mode === 'measure') {
    const hits = pick(e, [itemsGroup, venueRoot, ground]);
    if (!hits.length) return;
    const pt = hits[0].point.clone();
    measurePts.push(pt);
    drawPendingPoint(pt);
    if (measurePts.length === 2) {
      project.measures.push({ id: uid(), a: measurePts[0].toArray().map(r3), b: measurePts[1].toArray().map(r3) });
      measurePts = [];
      rebuildMeasures(); saveProject();
    }
    updateModeBar();
  } else if (mode === 'floorpick') {
    const hits = pick(e, [venueRoot]);
    if (!hits.length) return toast('Докосни сканирания модел (пода)');
    project.venue.y = r3(project.venue.y - hits[0].point.y);
    applyVenueTransform(); saveProject();
    toast('Подът е изравнен');
    setMode('select');
  }
}

// ---- Мерки ----
const pendingMarker = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd400', depthTest: false }));
pendingMarker.renderOrder = 20; pendingMarker.visible = false;
scene.add(pendingMarker);
function drawPendingPoint(p) { pendingMarker.position.copy(p); pendingMarker.visible = measurePts.length === 1; }

const labels = []; // {div, pos}
function rebuildMeasures() {
  measuresGroup.clear();
  for (const l of labels) l.div.remove();
  labels.length = 0;
  pendingMarker.visible = measurePts.length === 1;
  const lineMat = new THREE.LineBasicMaterial({ color: '#ffd400', depthTest: false });
  const dotMat = new THREE.MeshBasicMaterial({ color: '#ffd400', depthTest: false });
  for (const m of project.measures) {
    const a = new THREE.Vector3().fromArray(m.a), b = new THREE.Vector3().fromArray(m.b);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), lineMat);
    line.renderOrder = 20;
    measuresGroup.add(line);
    for (const p of [a, b]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), dotMat);
      d.position.copy(p); d.renderOrder = 20; measuresGroup.add(d);
    }
    const dist = a.distanceTo(b);
    const dy = Math.abs(b.y - a.y);
    const dh = Math.hypot(b.x - a.x, b.z - a.z);
    const div = el('div', { class: 'mlabel', title: 'Докосни за изтриване' },
      el('b', { text: fmt(dist) + ' м' }),
      dy > 0.05 && dh > 0.05 ? el('small', { text: `↔ ${fmt(dh)}  ↕ ${fmt(dy)}` }) : null);
    div.addEventListener('click', () => {
      if (confirm('Изтрий тази мярка?')) { project.measures = project.measures.filter((x) => x !== m); rebuildMeasures(); saveProject(); }
    });
    $('#labels').append(div);
    labels.push({ div, pos: a.clone().add(b).multiplyScalar(0.5) });
  }
}
const tmpV = new THREE.Vector3();
function updateLabels() {
  const w = view.clientWidth, h = view.clientHeight;
  for (const l of labels) {
    tmpV.copy(l.pos).project(camera);
    const vis = tmpV.z < 1 && Math.abs(tmpV.x) < 1.2 && Math.abs(tmpV.y) < 1.2;
    l.div.style.display = vis ? '' : 'none';
    if (vis) l.div.style.transform = `translate(${(tmpV.x * 0.5 + 0.5) * w}px, ${(-tmpV.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
  }
}

function setMode(m) {
  mode = m;
  measurePts = [];
  pendingMarker.visible = false;
  if (m !== 'select') deselect();
  updateModeBar();
}
function updateModeBar() {
  const bar = $('#modeBar');
  if (mode === 'select') { bar.hidden = true; return; }
  bar.hidden = false;
  bar.replaceChildren();
  const txt = mode === 'measure'
    ? (measurePts.length ? 'Докосни втората точка' : 'Докосни първата точка (техника, място или под)')
    : 'Докосни пода на сканираното място';
  bar.append(el('span', { text: txt }));
  if (mode === 'measure' && project.measures.length) {
    bar.append(el('button', { class: 'chip', text: 'Изчисти всички', onclick: () => { if (confirm('Изтрий всички мерки?')) { project.measures = []; rebuildMeasures(); saveProject(); } } }));
  }
  bar.append(el('button', { class: 'chip primary', text: 'Готово', onclick: () => setMode('select') }));
}

// ======================= Изгледи =======================
function contentBox() {
  const b = new THREE.Box3();
  for (const o of objs.values()) b.union(solidBox(o));
  if (b.isEmpty() && venueObj && venueRoot.visible) b.setFromObject(venueRoot);
  if (b.isEmpty()) b.set(new THREE.Vector3(-3, 0, -2), new THREE.Vector3(3, 2, 2));
  return b;
}
function setView(kind) {
  const b = contentBox();
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getSize(new THREE.Vector3());
  const R = Math.max(4, s.length() * 0.55);
  if (kind === 'top') {
    orbit.target.set(c.x, 0, c.z);
    camera.position.set(c.x, R * 2.2, c.z + 0.01);
  } else if (kind === 'audience') {
    orbit.target.set(c.x, Math.max(1.2, c.y), c.z);
    camera.position.set(c.x, 1.7, b.max.z + Math.max(8, R * 1.4));
  } else {
    orbit.target.copy(c);
    camera.position.set(c.x + R * 0.9, c.y + R * 0.7, c.z + R * 1.5);
  }
  orbit.update();
}

// ======================= Мястото (сканиране) =======================
function applyVenueTransform() {
  const v = project.venue;
  venueRoot.position.set(v.x, v.y, v.z);
  venueRoot.rotation.set(v.rotX * DEG, v.rotY * DEG, 0);
  venueRoot.scale.setScalar(v.scale || 1);
  venueRoot.visible = v.visible !== false;
  if (venueObj) venueObj.traverse((o) => {
    if (o.isMesh) for (const m of [].concat(o.material)) {
      m.transparent = v.opacity < 1; m.opacity = v.opacity; m.depthWrite = v.opacity >= 1; m.needsUpdate = true;
    }
  });
}
async function parseVenue(name, buf) {
  const ext = name.split('.').pop().toLowerCase();
  let obj;
  if (ext === 'glb' || ext === 'gltf') {
    obj = (await new GLTFLoader().parseAsync(buf, '')).scene;
  } else if (ext === 'obj') {
    obj = new OBJLoader().parse(new TextDecoder().decode(buf));
  } else if (ext === 'ply') {
    const geo = new PLYLoader().parse(buf);
    if (!geo.index && !geo.attributes.normal) geo.computeVertexNormals();
    const hasColor = !!geo.attributes.color;
    obj = geo.index || geo.attributes.normal
      ? new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: hasColor, color: hasColor ? '#fff' : '#9aa3ad', roughness: 1, side: THREE.DoubleSide }))
      : new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.02, vertexColors: hasColor }));
  } else {
    throw new Error('Неподдържан формат: .' + ext + ' (ползвай GLB, OBJ или PLY)');
  }
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = false;
    o.material = [].concat(o.material).map((m) => m.isMeshStandardMaterial ? m : new THREE.MeshStandardMaterial({
      color: m.map || !m.color || m.color.getHex() !== 0xffffff ? (m.color || '#9aa3ad') : '#aeb5be', map: m.map || null, vertexColors: !!m.vertexColors, roughness: 1, side: THREE.DoubleSide,
    }));
    if (o.material.length === 1) o.material = o.material[0];
  });
  return obj;
}
function setVenueObject(obj) {
  if (venueObj) { venueRoot.remove(venueObj); venueObj.traverse((o) => { o.geometry?.dispose(); }); }
  venueObj = obj;
  if (obj) venueRoot.add(obj);
  applyVenueTransform();
}
async function importVenueFile(file) {
  toast('Зареждам ' + file.name + '…', 10000);
  try {
    const buf = await file.arrayBuffer();
    const obj = await parseVenue(file.name, buf);
    setVenueObject(obj);
    Object.assign(project.venue, { name: file.name, scale: 1, rotX: 0, rotY: 0, x: 0, y: 0, z: 0, opacity: 1, visible: true });
    // центрираме модела около началото и го слагаме на земята
    const b = new THREE.Box3().setFromObject(venueRoot);
    const c = b.getCenter(new THREE.Vector3());
    project.venue.x = r3(-c.x); project.venue.z = r3(-c.z); project.venue.y = r3(-b.min.y);
    applyVenueTransform();
    await idb.put(project.id, { name: file.name, buf });
    saveProject();
    setView('3d');
    toast('Мястото е заредено. Ако подът е наклонен, ползвай „Изравни пода“.', 4000);
    openVenueSheet();
  } catch (err) {
    console.error(err);
    toast('Грешка: ' + err.message, 5000);
  }
}
async function loadVenueForProject() {
  setVenueObject(null);
  try {
    const rec = await idb.get(project.id);
    if (rec) setVenueObject(await parseVenue(rec.name, rec.buf));
  } catch (e) { console.warn(e); }
}

// ======================= Листове (панели) =======================
function openSheet(title, ...content) {
  const s = $('#sheet');
  $('#sheetTitle').textContent = title;
  $('#sheetBody').replaceChildren(...content);
  s.hidden = false;
  $('#sheetBody').scrollTop = 0;
}
function closeSheet() { $('#sheet').hidden = true; }
$('#sheetClose').addEventListener('click', closeSheet);

// ---- Каталог ----
let catTab = 'truss';
function openCatalog() {
  const tabs = el('div', { class: 'tabs' }, CATEGORIES.map(([id, name]) =>
    el('button', { class: 'tab' + (id === catTab ? ' on' : ''), text: name, onclick: () => { catTab = id; openCatalog(); } })));
  const list = el('div', { class: 'list' }, catalog.filter((c) => c.cat === catTab).map((entry) =>
    el('div', { class: 'row' },
      el('button', { class: 'row-main', onclick: () => { closeSheet(); addFromCatalog(entry); } },
        el('b', { text: entry.name }), el('small', { text: KINDS[entry.kind]?.label || entry.kind })),
      el('button', { class: 'icon', text: '✎', title: 'Редактирай', onclick: () => editCatalogEntry(entry) }))));
  openSheet('Добави техника', tabs, list,
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '+ Нова техника', onclick: () => editCatalogEntry(null) }),
      el('button', { class: 'btn', text: 'Върни каталога по подразбиране', onclick: () => {
        if (confirm('Изтриваш всички промени в каталога?')) { catalog = structuredClone(DEFAULT_CATALOG); saveCatalog(); openCatalog(); }
      } })));
}
function editCatalogEntry(entry) {
  const isNew = !entry;
  const draft = entry ? structuredClone(entry) : { id: uid(), cat: catTab, name: '', kind: 'box', params: structuredClone(kindDefaults('box')) };
  const render = () => {
    const nameInp = el('input', { type: 'text', value: draft.name, placeholder: 'напр. Ферма F34 3 м' });
    nameInp.addEventListener('input', () => (draft.name = nameInp.value));
    const catSel = el('select', { onchange: (e) => (draft.cat = e.target.value) },
      CATEGORIES.map(([id, n]) => el('option', { value: id, text: n, selected: draft.cat === id })));
    const kindSel = el('select', { onchange: (e) => { draft.kind = e.target.value; draft.params = structuredClone(kindDefaults(draft.kind)); render(); } },
      Object.entries(KINDS).map(([k, d]) => el('option', { value: k, text: d.label, selected: draft.kind === k })));
    openSheet(isNew ? 'Нова техника' : 'Редакция',
      el('label', { class: 'field wide' }, el('span', { text: 'Име' }), nameInp),
      el('div', { class: 'grid2' },
        el('label', { class: 'field' }, el('span', { text: 'Категория' }), catSel),
        el('label', { class: 'field' }, el('span', { text: 'Вид (3D форма)' }), kindSel)),
      el('p', { class: 'hint', text: 'Размерите са в метри. Пример: 2.5 = 2 м 50 см.' }),
      paramForm(draft.kind, draft.params, () => {}),
      el('div', { class: 'btnrow' },
        el('button', { class: 'btn primary', text: 'Запази', onclick: () => {
          if (!draft.name.trim()) return toast('Въведи име');
          const i = catalog.findIndex((c) => c.id === draft.id);
          if (i >= 0) catalog[i] = draft; else catalog.push(draft);
          saveCatalog(); catTab = draft.cat; openCatalog();
        } }),
        !isNew ? el('button', { class: 'btn danger', text: 'Изтрий', onclick: () => {
          if (confirm('Изтрий „' + draft.name + '“ от каталога?')) { catalog = catalog.filter((c) => c.id !== draft.id); saveCatalog(); openCatalog(); }
        } }) : null,
        el('button', { class: 'btn', text: 'Назад', onclick: openCatalog })));
  };
  render();
}
function kindDefaults(kind) {
  const e = DEFAULT_CATALOG.find((c) => c.kind === kind);
  if (e) return e.params;
  const p = {};
  for (const d of KINDS[kind].params) p[d.k] = d.t === 'num' ? 1 : d.t === 'bool' ? false : d.t === 'color' ? '#888888' : d.opts?.[0][0];
  return p;
}

// ---- Място ----
function openVenueSheet() {
  const v = project.venue;
  const upd = (k) => (val) => { v[k] = val; applyVenueTransform(); saveProject(); };
  const hasVenue = !!venueObj;
  openSheet('Място',
    el('p', { class: 'hint' },
      'Браузърът няма достъп до LiDAR сензора, затова мястото се сканира с безплатно приложение за сканиране с LiDAR ',
      '(например Scaniverse, Polycam или 3d Scanner App) и се изнася като ', el('b', { text: 'GLB' }), ', OBJ или PLY. После го зареди тук.'),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: hasVenue ? 'Смени сканирания модел' : 'Зареди сканиран модел', onclick: () => $('#fileVenue').click() }),
      hasVenue ? el('button', { class: 'btn danger', text: 'Премахни', onclick: async () => {
        setVenueObject(null); await idb.del(project.id); v.name = ''; saveProject(); openVenueSheet();
      } }) : null),
    hasVenue ? el('div', {},
      el('p', { class: 'hint', text: 'Файл: ' + (v.name || '—') }),
      el('div', { class: 'btnrow' },
        el('button', { class: 'btn', text: 'Изравни пода (докосни пода)', onclick: () => { closeSheet(); setMode('floorpick'); } }),
        el('button', { class: 'btn', text: 'Завърти 90° по X (ако е легнал)', onclick: () => { upd('rotX')(v.rotX === 0 ? -90 : 0); } })),
      el('div', { class: 'grid3' },
        numField('Завъртане (°)', v.rotY, upd('rotY'), 5),
        numField('Мащаб', v.scale, upd('scale'), 0.01),
        numField('Прозрачност 0–1', v.opacity, (x) => upd('opacity')(Math.min(1, Math.max(0.05, x))), 0.1)),
      el('div', { class: 'grid3' },
        numField('Отмести X', v.x, upd('x')), numField('Отмести Y', v.y, upd('y')), numField('Отмести Z', v.z, upd('z'))),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: v.visible !== false, onchange: (e) => upd('visible')(e.target.checked) }), ' Покажи мястото'),
      el('p', { class: 'hint', text: 'Проверка на мащаба: измери нещо познато (врата, стена) с инструмента „Мярка“. Ако не съвпада, коригирай „Мащаб“.' }),
    ) : el('p', { class: 'hint', text: 'Без сканиране можеш да работиш върху мрежата – всяко квадратче е 1 × 1 м, дебелите линии са през 10 м.' }),
  );
}
$('#fileVenue').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { closeSheet(); importVenueFile(f); } });

// ---- AR ----
const arSupported = (() => { const a = document.createElement('a'); return !!(a.relList && a.relList.supports && a.relList.supports('ar')); })();
let lastArUrl = null;
async function exportUSDZ({ includeVenue }) {
  const wrapper = new THREE.Group();
  const content = new THREE.Group();
  wrapper.add(content);
  for (const o of objs.values()) content.add(o.clone(true));
  if (includeVenue && venueObj && venueRoot.visible) content.add(venueRoot.clone(true));
  const b = new THREE.Box3();
  for (const o of objs.values()) b.union(solidBox(o));
  const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
  content.position.set(-c.x, 0, -c.z);
  wrapper.updateMatrixWorld(true);
  const ab = await new USDZExporter().parseAsync(wrapper, {
    quickLookCompatible: true,
    ar: { anchoring: { type: 'plane' }, planeAnchoring: { alignment: 'horizontal' } },
  });
  return new Blob([ab], { type: 'model/vnd.usdz+zip' });
}
function snapshotDataURL(w = 640) {
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const c = document.createElement('canvas');
  c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
function openARSheet() {
  if (!project.items.length) return toast('Първо добави техника');
  const opts = { real: true, venue: false };
  const status = el('p', { class: 'hint' });
  const holder = el('div', { class: 'arholder' });
  const prepare = async () => {
    holder.replaceChildren();
    status.textContent = 'Подготвям 3D модела…';
    try {
      const thumb = snapshotDataURL();
      const blob = await exportUSDZ({ includeVenue: opts.venue });
      if (lastArUrl) URL.revokeObjectURL(lastArUrl);
      lastArUrl = URL.createObjectURL(blob);
      const href = lastArUrl + (opts.real ? '#allowsContentScaling=0' : '');
      const sizeMb = (blob.size / 1048576).toFixed(1);
      if (arSupported) {
        const a = el('a', { rel: 'ar', href, class: 'arlink' }, el('img', { src: thumb, alt: 'Отвори в AR' }));
        holder.append(a, el('p', { class: 'arcap', text: '👆 Докосни картинката, за да отвориш в AR' }));
        status.textContent = `Готово (${sizeMb} MB).`;
      } else {
        holder.append(el('a', { class: 'btn primary', href: lastArUrl, download: (project.name || 'scena') + '.usdz', text: 'Свали .usdz файла' }));
        status.textContent = 'Този браузър не отваря AR директно. AR работи в Safari на iPhone/iPad. Можеш да свалиш файла и да го пратиш на iPhone.';
      }
    } catch (err) {
      console.error(err);
      status.textContent = 'Грешка при подготовка: ' + err.message;
    }
  };
  openSheet('Покажи в AR (на място)',
    el('p', { class: 'hint' },
      'Отваря сцената в реален размер през камерата на iPhone (Apple AR Quick Look – използва LiDAR сензора). ',
      'Насочи телефона към земята, изчакай да я разпознае, после местиш сцената с пръст и я завърташ с два пръста.'),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: true, onchange: (e) => { opts.real = e.target.checked; prepare(); } }), ' Реален размер 1:1 (без мащабиране)'),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: false, onchange: (e) => { opts.venue = e.target.checked; prepare(); } }), ' Включи и сканираното място (за макет на масата)'),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: project.settings.beams, onchange: (e) => { setBeams(e.target.checked); prepare(); } }), ' Покажи лъчите на осветлението'),
    status, holder,
    el('p', { class: 'hint', text: 'Промени нещо → затвори AR → натисни AR отново. Центърът на сцената е там, където докоснеш земята.' }));
  prepare();
}
function setBeams(on) {
  project.settings.beams = on;
  for (const o of objs.values()) setBeamsVisible(o);
  saveProject();
}

// ---- Още ----
function equipmentList() {
  const counts = new Map();
  for (const i of project.items) counts.set(i.name, (counts.get(i.name) || 0) + 1);
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'bg'));
}
function openMore() {
  const s = project.settings;
  const b = contentBox(), size = b.getSize(new THREE.Vector3());
  const list = equipmentList();
  const listText = list.map(([n, c]) => `${c} × ${n}`).join('\n');
  openSheet('Още',
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '📷 Снимка на изгледа', onclick: screenshot }),
      el('button', { class: 'btn', text: '🗂 Проекти', onclick: openProjects }),
      el('button', { class: 'btn', text: '❓ Помощ', onclick: openHelp })),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.beams, onchange: (e) => setBeams(e.target.checked) }), ' Лъчи на осветлението'),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.snap, onchange: (e) => { s.snap = e.target.checked; tc.setTranslationSnap(s.snap ? 0.05 : null); saveProject(); } }), ' Местене през 5 см (прилепване)'),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.grid, onchange: (e) => { s.grid = e.target.checked; grid.visible = s.grid; saveProject(); } }), ' Мрежа на земята (1 м)'),
    el('h3', { text: 'Обобщение' }),
    project.items.length
      ? el('p', { class: 'hint', text: `Общ размер на всичко: ${fmt(size.x)} × ${fmt(size.z)} м, височина до ${fmt(b.max.y)} м` }) : null,
    el('pre', { class: 'eqlist', text: listText || 'Няма добавена техника.' }),
    list.length ? el('button', { class: 'btn', text: 'Копирай списъка', onclick: async () => {
      try { await navigator.clipboard.writeText(`${project.name}\n${listText}`); toast('Копирано'); } catch { toast('Неуспешно копиране'); }
    } }) : null);
}
function screenshot() {
  renderer.render(scene, camera);
  renderer.domElement.toBlob(async (blob) => {
    const file = new File([blob], (project.name || 'scena') + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: project.name }); } catch {}
    } else {
      const a = el('a', { href: URL.createObjectURL(blob), download: file.name }); a.click();
    }
  }, 'image/png');
}

// ---- Проекти ----
function openProjects() {
  const idx = LS.get('sp.projects', []);
  const nameInp = el('input', { type: 'text', value: project.name });
  nameInp.addEventListener('change', () => { project.name = nameInp.value.trim() || 'Проект'; $('#pname').textContent = project.name; saveProject(); });
  openSheet('Проекти',
    el('label', { class: 'field wide' }, el('span', { text: 'Име на текущия проект' }), nameInp),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '+ Нов проект', onclick: () => { saveNow(); loadProject(newProject('Проект ' + new Date().toLocaleDateString('bg-BG'))); closeSheet(); } }),
      el('button', { class: 'btn', text: 'Изнеси (файл)', onclick: exportProject }),
      el('button', { class: 'btn', text: 'Внеси (файл)', onclick: () => $('#fileProject').click() })),
    el('div', { class: 'list' }, idx.map((p) => el('div', { class: 'row' + (p.id === project.id ? ' current' : '') },
      el('button', { class: 'row-main', onclick: () => { saveNow(); const d = LS.get('sp.project.' + p.id, null); if (d) { loadProject(d); closeSheet(); } } },
        el('b', { text: p.name }), el('small', { text: new Date(p.updated).toLocaleString('bg-BG') })),
      p.id !== project.id ? el('button', { class: 'icon danger', text: '🗑', onclick: async () => {
        if (!confirm('Изтрий проекта „' + p.name + '“?')) return;
        LS.del('sp.project.' + p.id); LS.set('sp.projects', LS.get('sp.projects', []).filter((x) => x.id !== p.id));
        await idb.del(p.id).catch(() => {}); openProjects();
      } }) : null))),
    el('p', { class: 'hint', text: 'Проектите се пазят в този браузър на телефона. „Изнеси“ прави файл, който можеш да пратиш или пазиш (без сканирания модел).' }));
}
function saveNow() { clearTimeout(saveTimer); project.updated = Date.now(); LS.set('sp.project.' + project.id, project); }
function exportProject() {
  const blob = new Blob([JSON.stringify(project, null, 1)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: (project.name || 'proekt') + '.json' });
  a.click();
}
$('#fileProject').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.items)) throw new Error('Невалиден файл');
    data.id = uid();
    saveNow(); loadProject({ ...newProject(), ...data }); closeSheet(); toast('Проектът е внесен');
  } catch (err) { toast('Грешка: ' + err.message); }
});

function openHelp() {
  openSheet('Как се ползва',
    el('ol', { class: 'help' },
      el('li', { text: 'Сканирай мястото с приложение за LiDAR сканиране (Scaniverse, Polycam, 3d Scanner App) и го изнеси като GLB. Зареди го от „Място“. Може и без сканиране – върху мрежата.' }),
      el('li', { text: '„Техника“ → избери какво да добавиш. Появява се в центъра на изгледа.' }),
      el('li', { text: 'Докосни обект, за да го избереш. Дърпай стрелките, за да го местиш (червено = X, зелено = височина, синьо = Z). „Върти“ за завъртане.' }),
      el('li', { text: '„Продължи“ слага още едно парче точно до избраното – така се редят ферми и подиуми. „Изправи“ прави фермата вертикална.' }),
      el('li', { text: '⚙ отваря точните числа: позиция в метри, ъгли и размери (дължина, височина на подиума, ъгъл на лъча…).' }),
      el('li', { text: '„Мярка“ – докосни две точки за разстояние. Докосни етикета, за да го изтриеш.' }),
      el('li', { text: '„AR“ – показва сцената в реален размер през камерата, на самото място. Чудесно за клиента.' }),
      el('li', { text: 'Каталогът е твой: ✎ редактира, „+ Нова техника“ добавя с точните размери.' })),
    el('p', { class: 'hint', text: 'Посоки: +Z (синята стрелка) е към публиката. Мрежата е 1 × 1 м. Всичко се записва автоматично.' }));
}

// ======================= Проект: зареждане =======================
async function loadProject(p) {
  project = p;
  project.settings = { beams: true, snap: true, grid: true, ...(p.settings || {}) };
  project.venue = { ...newProject().venue, ...(p.venue || {}) };
  project.measures = p.measures || [];
  undoStack.length = 0; redoStack.length = 0; updateUndoButtons();
  deselect(); setMode('select');
  $('#pname').textContent = project.name;
  grid.visible = project.settings.grid;
  rebuildAll();
  saveProject();
  await loadVenueForProject();
  setView('3d');
}

// ======================= Бутони =======================
$('#btnAdd').addEventListener('click', openCatalog);
$('#btnMeasure').addEventListener('click', () => setMode(mode === 'measure' ? 'select' : 'measure'));
$('#btnVenue').addEventListener('click', openVenueSheet);
$('#btnAR').addEventListener('click', openARSheet);
$('#btnMore').addEventListener('click', openMore);
$('#btnMenu').addEventListener('click', openProjects);
$('#pname').addEventListener('click', openProjects);
$('#btnUndo').addEventListener('click', undo);
$('#btnRedo').addEventListener('click', redo);
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) removeItem(itemById(selectedId));
  else if (e.key === 'Escape') { deselect(); setMode('select'); closeSheet(); }
});

// ======================= Старт =======================
renderer.setAnimationLoop(() => {
  orbit.update();
  renderer.render(scene, camera);
  updateLabels();
});

{
  const last = LS.get('sp.last', null);
  const data = last && LS.get('sp.project.' + last, null);
  loadProject(data || newProject('Първи проект'));
  if (!data) setTimeout(openHelp, 400);
}

// за тестове
window.__sp = { get project() { return project; }, addFromCatalog, catalog: () => catalog, select, setView, openARSheet, exportUSDZ, objs };
