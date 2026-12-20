import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'three/addons/libs/fflate.module.js';
import {
  KINDS, CATEGORIES, DEFAULT_CATALOG, VENUE_KINDS, LIGHT_KINDS, HANGABLE_KINDS,
  buildObject, extentX, defaultY, cableLength, zonePeople, defaultWatt, POWER_KINDS,
} from './catalog.js';
import { TEMPLATES, trussStructure, fitDims, deckStage, DEFAULT_DECK_PRESETS } from './templates.js';
import { startCameraMeasure, startCameraLive } from './camera.js';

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
{ // нови позиции от каталога по подразбиране се добавят и към вече запазен каталог
  const deleted = new Set(LS.get('sp.catalog.deleted', []));
  const have = new Set(catalog.map((c) => c.id));
  for (const d of DEFAULT_CATALOG) if (!have.has(d.id) && !deleted.has(d.id)) catalog.push(structuredClone(d));
}
const saveCatalog = () => LS.set('sp.catalog', catalog);

function newProject(name = 'Нов проект') {
  return {
    id: uid(), name, items: [], measures: [],
    venue: { name: '', scale: 1, rotX: 0, rotY: 0, x: 0, y: 0, z: 0, opacity: 1, visible: true },
    settings: { ...DEFAULT_SETTINGS },
    variants: null, activeVariant: null,
    updated: Date.now(),
  };
}
const DEFAULT_SETTINGS = { beams: true, snap: true, snapObjects: true, grid: true, night: false, coverage: false, temp: 20 };
let project;
let saveTimer;
function saveProject() {
  clearTimeout(saveTimer);
  rebuildCoverage();
  saveTimer = setTimeout(() => {
    syncActiveVariant();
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
orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
orbit.update();
// Safari на iPhone иначе „краде“ жестовете с два пръста за собственото си увеличаване на страницата
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
renderer.domElement.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
renderer.domElement.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
function zoomBy(f) {
  camera.position.sub(orbit.target).multiplyScalar(f).add(orbit.target);
  orbit.update();
}

const hemi = new THREE.HemisphereLight('#dfe8ff', '#30343a', 0.9);
scene.add(hemi);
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
const coverageGroup = new THREE.Group();
const draftGroup = new THREE.Group();
scene.add(itemsGroup, venueRoot, measuresGroup, coverageGroup, draftGroup);
let venueObj = null;

const selBox = new THREE.Box3Helper(new THREE.Box3(), '#ffb020');
selBox.visible = false;
scene.add(selBox);

const tc = new TransformControls(camera, renderer.domElement);
tc.setSize(window.matchMedia('(pointer: coarse)').matches ? 1.25 : 0.9);
tc.setRotationSnap(15 * DEG);
scene.add(tc.getHelper());
let tcDragged = false;
const pivot = new THREE.Object3D();
scene.add(pivot);
let groupStart = null;
tc.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) {
    tcDragged = true; pushUndo();
    if (groupSel.length) {
      pivot.updateMatrixWorld(true);
      groupStart = { inv: pivot.matrixWorld.clone().invert(), mats: new Map(groupMovable().map((it) => [it.uid, objs.get(it.uid).matrix.clone()])) };
    }
  } else if (groupSel.length) commitGroupTransform();
  else commitSelectedTransform();
});
tc.addEventListener('objectChange', () => {
  if (groupSel.length && groupStart) {
    pivot.updateMatrixWorld(true);
    const M = pivot.matrixWorld.clone().multiply(groupStart.inv);
    for (const [id, m0] of groupStart.mats) {
      const o = objs.get(id);
      if (!o) continue;
      new THREE.Matrix4().multiplyMatrices(M, m0).decompose(o.position, o.quaternion, o.scale);
    }
  }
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
let groupSel = [];      // няколко избрани обекта
let pickMore = false;   // режим „избери още“

function applyTransform(item, obj) {
  obj.position.fromArray(item.p);
  obj.rotation.set(item.r[0] * DEG, item.r[1] * DEG, item.r[2] * DEG);
}
function setBeamsVisible(obj) {
  obj.traverse((o) => { if (o.userData.isBeam) { o.visible = project.settings.beams; o.material.opacity = beamOpacity(); } });
}
function syncItem(item) {
  const old = objs.get(item.uid);
  if (old) { itemsGroup.remove(old); disposeLocal(old); }
  const obj = buildObject(item.kind, item.params);
  obj.userData.uid = item.uid;
  applyTransform(item, obj);
  setBeamsVisible(obj);
  if (project.settings.night) addSpotLights(obj);
  itemsGroup.add(obj);
  objs.set(item.uid, obj);
  applyScreenMedia(item, obj);
  if (selectedId === item.uid && !item.locked) { tc.attach(obj); updateSelBox(); }
  return obj;
}
function disposeLocal(obj) {
  // материалите са споделени (кеш) – освобождаваме само геометриите
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) if (m.userData?.own) { m.map?.dispose(); m.dispose(); }
    if (o.isSpotLight) spotCount--;
  });
}
function rebuildAll() {
  for (const o of objs.values()) { itemsGroup.remove(o); disposeLocal(o); }
  objs.clear();
  spotCount = 0;
  for (const it of project.items) syncItem(it);
  if (groupSel.length) { const ids = groupSel.filter((id) => objs.has(id)); ids.length ? selectMany(ids, true) : deselect(); }
  else if (selectedId && !objs.has(selectedId)) deselect();
  else if (selectedId) select(selectedId, true);
  rebuildMeasures();
  rebuildCoverage();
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
// Добавя група обекти (шаблон, конструкция) около центъра на изгледа – една стъпка за „Назад“
function addItems(list, { center = true, msg } = {}) {
  pushUndo();
  const t = orbit.target;
  const ox = center ? Math.round(t.x * 2) / 2 : 0, oz = center ? Math.round(t.z * 2) / 2 : 0;
  for (const src of list) {
    const it = { uid: uid(), ...structuredClone(src) };
    it.p = [r3(it.p[0] + ox), r3(it.p[1]), r3(it.p[2] + oz)];
    it.r = it.r || [0, 0, 0];
    project.items.push(it);
    syncItem(it);
  }
  deselect();
  saveProject();
  if (msg) toast(msg);
}

// ======================= Избор =======================
function select(id, keepPick = false) {
  groupSel = [];
  if (!keepPick) pickMore = false;
  selectedId = id;
  const obj = objs.get(id);
  if (!obj) return deselect();
  if (itemById(id)?.locked) tc.detach(); else tc.attach(obj);
  tc.setTranslationSnap(project.settings.snap ? 0.05 : null);
  updateSelBox();
  showSelPanel();
}
function selectMany(ids, keepPick = true) {
  ids = [...new Set(ids)].filter((id) => objs.has(id));
  if (!ids.length) return deselect();
  if (ids.length === 1) return select(ids[0], keepPick);
  if (!keepPick) pickMore = false;
  selectedId = null;
  groupSel = ids;
  const b = groupBox();
  pivot.position.set((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
  pivot.rotation.set(0, 0, 0);
  pivot.updateMatrixWorld(true);
  if (groupMovable().length) tc.attach(pivot); else tc.detach();
  tc.setTranslationSnap(project.settings.snap ? 0.05 : null);
  updateSelBox();
  showGroupPanel();
}
function deselect() {
  selectedId = null;
  groupSel = [];
  pickMore = false;
  tc.detach();
  selBox.visible = false;
  $('#selPanel').hidden = true;
  $('#toolbar').hidden = false;
}
const selItems = () => (groupSel.length ? groupSel.map(itemById).filter(Boolean) : selectedId ? [itemById(selectedId)].filter(Boolean) : []);
const groupMovable = () => groupSel.map(itemById).filter((it) => it && !it.locked);
function groupBox(ids = groupSel) {
  const b = new THREE.Box3();
  for (const id of ids) { const o = objs.get(id); if (o) b.union(solidBox(o)); }
  return b;
}
function updateSelBox() {
  if (groupSel.length) { selBox.box.copy(groupBox()); selBox.visible = true; return; }
  const obj = selectedId && objs.get(selectedId);
  if (!obj) { selBox.visible = false; return; }
  selBox.box.copy(solidBox(obj));
  selBox.visible = true;
}
function commitGroupTransform() {
  for (const it of groupMovable()) {
    const o = objs.get(it.uid);
    it.p = o.position.toArray().map(r3);
    const e = new THREE.Euler().setFromQuaternion(o.quaternion, 'XYZ');
    it.r = [e.x, e.y, e.z].map((v) => r3(v / DEG));
    applyTransform(it, o);
  }
  groupStart = null;
  rebuildCoverage();
  saveProject();
  updateSelBox();
  updateSelInfo();
}
function commitSelectedTransform() {
  const item = itemById(selectedId), obj = objs.get(selectedId);
  if (!item || !obj) return;
  item.p = obj.position.toArray().map(r3);
  item.r = [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((v) => r3(v / DEG));
  if (project.settings.snapObjects && tc.mode === 'translate' && trySnap(item, obj)) toast('Прилепено');
  saveProject();
  updateSelBox();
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
    HANGABLE_KINDS.has(item.kind) ? el('button', { class: 'chip', onclick: () => startHang(item), text: '🔗 На ферма' }) : null,
    LIGHT_KINDS.has(item.kind)
      ? el('button', { class: 'chip', onclick: mod((it) => { it.r[0] = it.r[0] === 180 ? 0 : 180; }), text: '⇅ Обърни' }) : null,
    LIGHT_KINDS.has(item.kind) ? el('button', { class: 'chip', onclick: () => startAim([item]), text: '🎯 Насочи' }) : null,
    item.kind === 'screen' ? el('button', { class: 'chip', onclick: () => pickScreenMedia(item), text: item.params.media ? '🖼 Смени картината' : '🖼 Картина / видео' }) : null,
    item.kind === 'screen' && item.params.media ? el('button', { class: 'chip', onclick: () => { pushUndo(); delete item.params.media; delete item.params.mediaName; syncItem(item); saveProject(); showSelPanel(); }, text: '✕ Махни картината' }) : null,
    LIGHT_KINDS.has(item.kind) ? el('button', { class: 'chip', onclick: () => openColors(), text: '🎨 Цвят' }) : null,
    el('button', { class: 'chip' + (pickMore ? ' on' : ''), onclick: togglePickMore, text: '＋ Избери още' }),
    item.group ? el('button', { class: 'chip', onclick: () => selectMany(project.items.filter((i) => i.group === item.group).map((i) => i.uid)), text: '🔗 Цялата група' }) : null,
    el('button', { class: 'chip', onclick: () => toggleLock([item]), text: item.locked ? '🔓 Отключи' : '🔒 Заключи' }),
  ];
  if (item.locked) actions.splice(0, actions.length, el('button', { class: 'chip on', onclick: () => toggleLock([item]), text: '🔓 Отключи' }),
    el('button', { class: 'chip' + (pickMore ? ' on' : ''), onclick: togglePickMore, text: '＋ Избери още' }));
  const head = el('div', { class: 'sel-head' },
    el('div', { class: 'sel-title' }, el('b', { text: (item.locked ? '🔒 ' : '') + item.name }), el('small', { id: 'selInfo' })),
    item.locked ? null : el('button', { class: 'icon', onclick: () => { const d = $('#selDetails'); d.hidden = !d.hidden; }, text: '⚙', title: 'Детайли' }),
    item.locked ? null : el('button', { class: 'icon danger', onclick: () => removeItem(item), text: '🗑', title: 'Изтрий' }),
    el('button', { class: 'icon', onclick: deselect, text: '✕', title: 'Затвори' }),
  );
  const details = el('div', { id: 'selDetails', class: 'details', hidden: true });
  panel.append(head, el('div', { class: 'chips' }, actions), aimHint(), details);
  buildSelDetails(item, details);
  setTcMode(tc.mode || 'translate');
  updateSelInfo();
}
const norm = (a) => { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; };

// Поле за число: приема и запетая (0,25) – клавиатурата на iPhone на български пише запетая.
function numField(label, value, onchange, step = 0.05, neg = false) {
  const inp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step, value });
  inp.addEventListener('change', () => { const v = parseFloat(inp.value.replace(',', '.')); if (!isNaN(v)) onchange(v); });
  if (!neg) return el('label', { class: 'field' }, el('span', { text: label }), inp);
  // клавиатурата за числа на iPhone няма минус – бутон ± обръща знака
  const pm = el('button', { type: 'button', class: 'pm', text: '±', onclick: (e) => {
    e.preventDefault();
    const v = parseFloat(inp.value.replace(',', '.')) || 0;
    if (!v) return;
    inp.value = String(-v);
    onchange(-v);
  } });
  return el('label', { class: 'field' }, el('span', { text: label }), el('div', { class: 'pmrow' }, inp, pm));
}

function buildSelDetails(item, box) {
  box.replaceChildren();
  const tf = (idx, arr, label, step) => numField(label, arr === 'p' ? fmt(item.p[idx]) : Math.round(item.r[idx]), (v) => {
    pushUndo(); item[arr][idx] = v; applyTransform(item, objs.get(item.uid)); commitAfterEdit(item);
  }, step, !(arr === 'p' && idx === 1));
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
  const info = $('#selInfo');
  if (groupSel.length && info) {
    const b = groupBox(), s = b.getSize(new THREE.Vector3());
    info.textContent = `${fmt(s.x)} × ${fmt(s.z)} м, h ${fmt(s.y)} м`;
    return;
  }
  const obj = selectedId && objs.get(selectedId);
  if (!obj || !info) return;
  const item = itemById(selectedId);
  if (item?.kind === 'cable') { info.textContent = `Дължина ${fmt(cableLength(item.params))} м (с резерв ${item.params.extra || 0}%)`; return; }
  if (item?.kind === 'zone') { info.textContent = `${fmt(item.params.w * item.params.d)} м² · ≈ ${zonePeople(item.params)} души`; return; }
  const b = solidBox(obj), s = b.getSize(new THREE.Vector3());
  info.textContent = `${fmt(s.x)} × ${fmt(s.z)} м, h ${fmt(s.y)} м · от ${fmt(b.min.y)} до ${fmt(b.max.y)} м`;
  const dl = item && delayInfo(item);
  if (dl) info.textContent = `⏱ Delay ${dl.ms.toFixed(1)} ms · ${fmt(dl.d)} м до „${dl.ref.name}“`;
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
  if (POWER_KINDS.has(kind)) {
    const inp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: params.watt ?? '', placeholder: `${defaultWatt(kind, params)} (по подразб.)` });
    inp.addEventListener('change', () => {
      const n = parseFloat(String(inp.value).replace(',', '.'));
      if (isNaN(n)) delete params.watt; else params.watt = Math.max(0, n);
      onChange();
    });
    setTimeout(() => wrap.append(el('label', { class: 'field' }, el('span', { text: 'Консумация (W)' }), inp)));
  }
  for (const p of (KINDS[kind]?.params || [])) {
    let input;
    const v = params[p.k];
    if (p.t === 'num') {
      input = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', step: p.step ?? 0.01, value: v ?? 0 });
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
    } else if (p.t === 'text') {
      input = el('textarea', { rows: 2 });
      input.value = v || '';
      input.addEventListener('change', () => { params[p.k] = input.value; onChange(); });
    } else if (p.t === 'sel') {
      input = el('select', {}, p.opts.map(([val, lab]) => el('option', { value: val, text: lab, selected: v === val })));
      input.addEventListener('change', () => { params[p.k] = input.value; onChange(); });
    }
    wrap.append(el('label', { class: 'field' + (p.t === 'bool' ? ' boolf' : '') + (p.t === 'text' ? ' span2' : '') }, el('span', { text: p.l }), input));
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

// Избрани са само светлини → докосване насочва (освен ако докоснеш друга светлина)
const tapAimOn = () => project.settings.tapAim !== false;
function aimHint() {
  if (!selectedLightsOnly()) return null;
  return el('div', { class: 'aimhint' },
    el('span', { text: tapAimOn() ? '🎯 Докосни където да свети – насочва се веднага. ✓ горе за край.' : '🎯 Насочването с докосване е изключено.' }),
    el('button', { class: 'chip', text: tapAimOn() ? 'Изкл.' : 'Вкл.', onclick: () => {
      project.settings.tapAim = !tapAimOn(); saveProject();
      groupSel.length ? showGroupPanel() : showSelPanel();
    } }),
    el('button', { class: 'chip', text: '💡 Всички', title: 'Избери всички светлини', onclick: () => selectMany(project.items.filter((i) => LIGHT_KINDS.has(i.kind)).map((i) => i.uid), false) }));
}
function selectedLightsOnly() {
  const sel = selItems();
  return sel.length && sel.every((i) => LIGHT_KINDS.has(i.kind)) ? sel : null;
}
function tryTapAim(e) {
  const lights = !pickMore && tapAimOn() && selectedLightsOnly();
  if (!lights || lights.some((i) => i.locked)) return false;
  const hits = pick(e, [itemsGroup, venueRoot, ground]);
  if (!hits.length) return false;
  const root = rootOf(hits[0].object);
  const hitItem = root && itemById(root.userData.uid);
  if (hitItem && LIGHT_KINDS.has(hitItem.kind)) return false; // друга светлина → нормален избор
  const ids = lights.map((i) => i.uid);
  aimFixtures(lights, hits[0].point);
  showAimDot(hits[0].point);
  ids.length > 1 ? selectMany(ids, false) : select(ids[0]);
  return true;
}
let aimDotTimer = 0;
const aimDot = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, depthTest: false }));
aimDot.renderOrder = 20; aimDot.visible = false; scene.add(aimDot);
function showAimDot(p) {
  aimDot.position.copy(p).add(new THREE.Vector3(0, 0.03, 0));
  aimDot.visible = true;
  clearTimeout(aimDotTimer);
  aimDotTimer = setTimeout(() => { aimDot.visible = false; }, 1500);
}

function onTap(e) {
  if (mode === 'select' && tryTapAim(e)) return;
  if (mode === 'select') {
    const hits = pick(e, [itemsGroup]);
    if (!hits.length) {
      if (project.settings.coverage === 'spl') {
        const g = pick(e, [ground, venueRoot]);
        if (g.length) { const v = splAt(g[0].point.clone().setY(1.6)); toast(v > 0 ? `≈ ${Math.round(v)} dB тук (на 1.6 м височина)` : 'Няма звук тук'); }
      }
      if (!pickMore) deselect();
      return;
    }
    // техниката има предимство пред стените/зоните на мястото
    const roots = hits.map((h) => rootOf(h.object)).filter(Boolean);
    const eq = roots.find((r) => !VENUE_KINDS.has(itemById(r.userData.uid)?.kind));
    const id = (eq || roots[0]).userData.uid;
    const it = itemById(id);
    const ids = it?.group ? project.items.filter((i) => i.group === it.group).map((i) => i.uid) : [id];
    if (pickMore) {
      const cur = selItems().map((i) => i.uid);
      const has = ids.every((x) => cur.includes(x));
      selectMany(has ? cur.filter((x) => !ids.includes(x)) : [...cur, ...ids], true);
    } else if (ids.length > 1) selectMany(ids, false);
    else select(id);
  } else if (mode === 'hang') {
    const hits = pick(e, [itemsGroup]);
    const root = hits.map((h) => rootOf(h.object)).find((r) => r && ['truss', 'cube'].includes(itemById(r.userData.uid)?.kind));
    if (!root) return toast('Докосни ферма');
    hangOn(hangItemId, root, hits.find((h) => rootOf(h.object) === root).point);
    setMode('select');
    select(hangItemId);
  } else if (mode === 'seat') {
    const hits = pick(e, [itemsGroup, venueRoot, ground]).filter((h) => {
      const r = rootOf(h.object); const it = r && itemById(r.userData.uid);
      return !it || ['zone', 'room', 'outline', 'deck', 'stairs'].includes(it.kind) || h.object.userData.isCrowd;
    });
    if (!hits.length) return toast('Докосни земята или зона за публика');
    const pt = hits[0].point.clone();
    if (hits[0].object.userData.isCrowd) pt.y = 0;
    seatView(pt);
  } else if (mode === 'aim') {
    const hits = pick(e, [itemsGroup, venueRoot, ground]);
    if (!hits.length) return;
    aimFixtures(aimIds.map(itemById).filter(Boolean), hits[0].point);
    const back = aimBack;
    setMode('select');
    back.length > 1 ? selectMany(back, false) : back.length && select(back[0]);
  } else if (mode === 'cable') {
    const hits = pick(e, [itemsGroup, venueRoot, ground]);
    if (!hits.length) return;
    cablePts.push(hits[0].point.clone());
    drawCableDraft();
    updateModeBar();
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
// Плаващи бутони над избрания обект: завърти, копие, изтрий, готово
const objBar = $('#objBar');
objBar.addEventListener('pointerdown', (e) => e.stopPropagation());
objBar.addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  const items = selItems();
  if (!act || !items.length) return;
  if (act === 'ok') return deselect();
  if (act === 'lock') return toggleLock(items);
  if (items.some((i) => i.locked)) return toast('Заключено – първо отключи (🔒)');
  if (groupSel.length) {
    if (act === 'rot' || act === 'rotl') rotateGroup(items, act === 'rot' ? 90 : -90);
    else if (act === 'copy') copyGroup(items);
    else if (act === 'del') removeItems(items);
    return;
  }
  const item = items[0];
  if (act === 'rot') { pushUndo(); item.r[1] = norm(item.r[1] + 90); applyTransform(item, objs.get(item.uid)); commitAfterEdit(item); }
  else if (act === 'rotl') { pushUndo(); item.r[1] = norm(item.r[1] - 90); applyTransform(item, objs.get(item.uid)); commitAfterEdit(item); }
  else if (act === 'copy') appendNext(item);
  else if (act === 'del') removeItem(item);
});
const barV = new THREE.Vector3();
function updateObjBar() {
  const has = mode === 'select' && (groupSel.length || (selectedId && objs.get(selectedId)));
  if (!has || !selBox.visible) { objBar.hidden = true; return; }
  const locked = selItems().some((i) => i.locked);
  if (objBar.dataset.locked !== String(locked)) {
    objBar.dataset.locked = String(locked);
    objBar.querySelectorAll('[data-act=rot],[data-act=rotl],[data-act=copy],[data-act=del]').forEach((b) => { b.hidden = locked; });
    objBar.querySelector('[data-act=lock]').textContent = locked ? '🔒' : '🔓';
  }
  const b = selBox.box;
  barV.set((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2).project(camera);
  if (barV.z > 1) { objBar.hidden = true; return; }
  objBar.hidden = false;
  const w = view.clientWidth, h = view.clientHeight;
  const bw = objBar.offsetWidth, bh = objBar.offsetHeight;
  const x = Math.min(w - bw / 2 - 6, Math.max(bw / 2 + 6, (barV.x * 0.5 + 0.5) * w));
  const y = Math.min(h - bh - 6, Math.max(6, (-barV.y * 0.5 + 0.5) * h - bh - 40));
  objBar.style.transform = `translate(${x - bw / 2}px, ${y}px)`;
}
function updateLabels() {
  updateObjBar();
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
  cablePts = [];
  drawCableDraft();
  pendingMarker.visible = false;
  if (m !== 'select') deselect();
  updateModeBar();
}
function updateModeBar() {
  const bar = $('#modeBar');
  if (mode === 'select') { bar.hidden = true; return; }
  bar.hidden = false;
  bar.replaceChildren();
  const txt = {
    measure: measurePts.length ? 'Докосни втората точка' : 'Докосни първата точка (техника, място или под)',
    floorpick: 'Докосни пода на сканираното място',
    hang: 'Докосни фермата, на която да закача',
    aim: `Докосни точката, към която да светят (${aimIds.length} светлини)`,
    seat: '👁 Докосни място в публиката – виждаш сцената оттам',
    cable: cablePts.length < 2 ? `Докосвай точките на трасето (${cablePts.length})` : `Кабел: ${fmt(draftCableLength())} м · ${cablePts.length} точки`,
  }[mode];
  bar.append(el('span', { text: txt }));
  if (mode === 'cable') {
    if (cablePts.length) bar.append(el('button', { class: 'chip', text: '↶ Точка', onclick: () => { cablePts.pop(); drawCableDraft(); updateModeBar(); } }));
    bar.append(el('button', { class: 'chip', text: 'Откажи', onclick: () => setMode('select') }));
    bar.append(el('button', { class: 'chip primary', text: 'Запази кабела', onclick: finishCable }));
    return;
  }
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
  const eqb = equipmentBox();
  const b = !eqb.isEmpty() && kind !== 'top' ? eqb : contentBox();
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
  const tools = el('div', { class: 'btnrow tools' },
    el('button', { class: 'btn primary', text: '📋 Шаблони', onclick: openTemplates }),
    el('button', { class: 'btn primary', text: '🟫 Подиум по размер', onclick: () => openDeckBuilder() }),
    el('button', { class: 'btn', text: '🏗 Ферми', onclick: openTrussBuilder }),
    el('button', { class: 'btn', text: '〰 Кабел', onclick: startCable }));
  openSheet('Добави техника', tools, tabs, list,
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '+ Нова техника', onclick: () => editCatalogEntry(null) }),
      el('button', { class: 'btn', text: 'Върни каталога по подразбиране', onclick: () => {
        if (confirm('Изтриваш всички промени в каталога?')) { catalog = structuredClone(DEFAULT_CATALOG); saveCatalog(); LS.del('sp.catalog.deleted'); openCatalog(); }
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
          if (confirm('Изтрий „' + draft.name + '“ от каталога?')) { catalog = catalog.filter((c) => c.id !== draft.id); saveCatalog();
            LS.set('sp.catalog.deleted', [...LS.get('sp.catalog.deleted', []), draft.id]); openCatalog(); }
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
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '📷 Измери мястото с камерата', onclick: () => { closeSheet(); startCameraMeasure(cameraCtx()); } }),
      el('button', { class: 'btn', text: '📐 Зала / терен по размери', onclick: () => { catTab = 'venue'; openCatalog(); } })),
    el('p', { class: 'hint', text: 'С камерата: заставаш на едно място, насочваш кръстчето към ъглите на мястото и приложението изчислява разстоянията. Или добави зала/терен, колони, врати, дървета и зони за публика с точни размери.' }),
    el('h3', { text: 'Сканиран 3D модел (по желание)' }),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: hasVenue ? 'Смени модела' : 'Зареди модел (GLB/OBJ/PLY)', onclick: () => $('#fileVenue').click() }),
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
    ) : el('p', { class: 'hint', text: 'Ако някога имаш 3D скан на мястото, можеш да го заредиш тук. Не е задължително – мрежата е 1 × 1 м, дебелите линии през 10 м.' }),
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
  for (const it of project.items) {
    const o = objs.get(it.uid);
    if (o && (includeVenue || !VENUE_KINDS.has(it.kind))) content.add(o.clone(true));
  }
  if (includeVenue && venueObj && venueRoot.visible) content.add(venueRoot.clone(true));
  // фигурите на публиката и видеото не се изнасят в AR (тежки / неподдържани)
  const drop = [];
  content.traverse((o) => {
    if (o.userData.isCrowd || o.isSprite) drop.push(o);
    else if (o.material?.map?.isVideoTexture) o.material = new THREE.MeshStandardMaterial({ color: '#2b6cff', emissive: '#2b6cff', emissiveIntensity: 0.8 });
  });
  for (const o of drop) o.parent?.remove(o);
  const b = equipmentBox();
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
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: false, onchange: (e) => { opts.venue = e.target.checked; prepare(); } }), ' Включи и мястото – зала, зони, скан (за макет на масата)'),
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
function openMore() {
  const s = project.settings;
  const eq = equipmentBox(), size = eq.getSize(new THREE.Vector3());
  const g = equipmentGroups();
  const listText = equipmentText();
  const chk = (label, on, fn) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), ' ' + label);
  openSheet('Още',
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '📄 План / PDF', onclick: () => openReport() }),
      el('button', { class: 'btn', text: '📷 Снимка', onclick: screenshot }),
      el('button', { class: 'btn', text: '📹 Камера на живо', onclick: () => { closeSheet(); startCameraLive(cameraCtx()); } })),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '✨ Светлинно шоу', onclick: startShow }),
      el('button', { class: 'btn', text: '🎤 Канали / stage plot', onclick: openChannels }),
      el('button', { class: 'btn', text: '⚡ Ток', onclick: openPower }),
      el('button', { class: 'btn', text: '📦 Товарене', onclick: openLoading }),
      el('button', { class: 'btn', text: '☀ Слънце и сенки', onclick: openSun }),
      el('button', { class: 'btn', text: '⚖ Сравни варианти', onclick: () => openCompare() })),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '🔗 Сподели линк', onclick: shareLink }),
      el('button', { class: 'btn', text: '📤 Сподели файл', onclick: shareFile }),
      el('button', { class: 'btn', text: '🗂 Проекти', onclick: openProjects }),
      el('button', { class: 'btn', text: '🅰 Варианти', onclick: openVariants }),
      el('button', { class: 'btn', text: '❓ Помощ', onclick: openHelp }),
      el('button', { class: 'btn danger', text: '🗑 Изчисти всичко', onclick: () => {
        if (!confirm('Да махна ли всичко от този вариант? (може да се върне с ↶)')) return;
        pushUndo(); project.items = []; deselect(); rebuildAll(); saveProject(); closeSheet(); toast('Изчистено – ↶ връща');
      } })),
    chk('Нощен режим (светлините светят)', s.night, setNight),
    el('label', { class: 'field wide' }, el('span', { text: 'Покритие на звука' }),
      el('select', { onchange: (e) => setCoverage(e.target.value === 'off' ? false : e.target.value) },
        [['off', 'Скрито'], ['fan', 'Посоки и обхват'], ['spl', 'Карта на звука (dB)']].map(([v, l]) => el('option', { value: v, text: l, selected: (s.coverage || 'off') === v })))),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '⏱ Delay настройки', onclick: openDelays }),
      el('button', { class: 'btn', text: '🎨 Цветове на светлините', onclick: () => openColors() })),
    chk('Лъчи на осветлението', s.beams, setBeams),
    chk('Прилепване на ферми и подиуми един към друг', s.snapObjects, (v) => { s.snapObjects = v; saveProject(); }),
    chk('Местене през 5 см', s.snap, (v) => { s.snap = v; tc.setTranslationSnap(v ? 0.05 : null); saveProject(); }),
    chk('Мрежа на земята (1 м)', s.grid, (v) => { s.grid = v; grid.visible = v; saveProject(); }),
    el('h3', { text: 'Обобщение (вариант ' + (activeVariant()?.name || '') + ')' }),
    !eq.isEmpty() ? el('p', { class: 'hint', text: `Общ размер на техниката: ${fmt(size.x)} × ${fmt(size.z)} м, височина до ${fmt(eq.max.y)} м` }) : null,
    g.people ? el('p', { class: 'hint', text: `Публика: ≈ ${g.people} души` }) : null,
    el('pre', { class: 'eqlist', text: listText || 'Няма добавена техника.' }),
    listText ? el('button', { class: 'btn', text: 'Копирай списъка', onclick: async () => {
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
      el('li', { text: '„Място“ → „Измери мястото с камерата“: заставаш на едно място с лице към сцената, насочваш кръстчето към ъглите и натискаш „Ъгъл“. Или добави зала/терен по размери.' }),
      el('li', { text: 'Управление: 1 пръст – въртиш изгледа, 2 пръста – разтваряш/свиваш за зум и местиш изгледа. Бутоните ＋ и − вдясно също приближават.' }),
      el('li', { text: '„Техника“ → „Подиум по размер“: пишеш напр. 8×6 или 6×4 и подиумът се сглобява от плочи 2×1 м. Ако има ферма, застава точно между кулите. „Шаблони“ за готова сцена, „Ферми“ за покрив/врата/кула.' }),
      el('li', { text: 'Докосни обект, за да го избереш. Стрелките местят (червено = X, зелено = височина, синьо = Z). Фермите и подиумите сами се прилепват един към друг.' }),
      el('li', { text: '„Продължи“ слага още едно парче до избраното. „Изправи“ прави фермата вертикална. „На ферма“ закача осветление/звук под ферма – докосни фермата.' }),
      el('li', { text: 'Над избрания обект има бутони: ↺ ↻ въртят на 90°, ⧉ добавя още едно до него, ✕ го маха, ✓ приключва. ↶ горе връща грешка.' }),
      el('li', { text: '⚙ отваря точните числа: позиция, ъгли, размери, ъгъл на лъча, обхват на звука.' }),
      el('li', { text: '„＋ Избери още“ – докосвай още обекти и ги местиш/въртиш заедно. „🔗 Групирай“ ги връзва – после докосване на един избира всички. 🔒 заключва, за да не се местят по грешка.' }),
      el('li', { text: '🎯 Насочване: избери светлина (или „💡 Всички“) и просто докосни мястото – светлините веднага светят натам. Докосване на друга светлина я избира. 🎨 – цветове, редуване на 2 цвята и запазени цветни сцени.' }),
      el('li', { text: '🌙 нощен режим – светлините светят. 🔊 – първо натискане: ветрила на покритието; второ: карта в dB (докосни земята за стойност); трето: изключено.' }),
      el('li', { text: 'LED екран → „🖼 Картина / видео“: слагаш логото или видео на клиента от телефона. „✨ Светлинно шоу“ (в „Още“ и 🎨) движи главите и сменя цветовете.' }),
      el('li', { text: '„Публика“ горе вдясно → докосни място в публиката и виждаш сцената оттам; казва и ако нещо закрива гледката. Зоните за публика могат да се пълнят с хора (⚙ → „Покажи хора“).' }),
      el('li', { text: '„Още“ → „☀ Слънце и сенки“: дата, час и посока на сцената – виждаш сенките и дали слънцето ще грее в очите на публиката или в екрана.' }),
      el('li', { text: '„Още“ → „🎤 Канали / stage plot“: група с номера на канали и монитори, input list и stage plot за печат. „⚡ Ток“ – консумация, фази и агрегат. „📦 Товарене“ – отметки при тръгване и връщане.' }),
      el('li', { text: '„Техника“ → „Открито събитие“: барикади, огради, шатри, агрегати, тоалетни, бар. „Варианти“ → „⚖ Сравни“ показва разликите между A и B.' }),
      el('li', { text: '„Още“ → „Delay настройки“ – закъснение в ms за delay и front fill колоните спрямо главния PA (ролята се задава от ⚙ на колоната).' }),
      el('li', { text: 'Вариантите A/B/C горе вляво – различни версии на сцената за клиента.' }),
      el('li', { text: '„AR“ – сцената в реален размер през камерата (вграденият AR на iPhone, ползва LiDAR). „Още“ → „Камера на живо“ – сцената върху камерата, без да излизаш от сайта.' }),
      el('li', { text: '„Още“ → „План / PDF“ – план отгоре и отпред с размери и списък с техника. „Сподели линк“ – праща проекта на колега.' })),
    el('p', { class: 'hint', text: '+Z (синята стрелка) е към публиката. Всичко се записва автоматично в телефона и работи и без интернет след първото отваряне.' }));
}

// ======================= Нощ / светлини =======================
const MAX_SPOTS = 16;
let spotCount = 0;
function addSpotLights(obj) {
  const beams = [];
  obj.traverse((o) => { if (o.userData.isBeam && o.userData.beam) beams.push(o); });
  for (const bm of beams) {
    if (spotCount >= MAX_SPOTS) return;
    const { angle, length, color } = bm.userData.beam;
    const sl = new THREE.SpotLight(color, 900, length * 2.2, Math.min(1.2, (angle / 2) * DEG * 1.15), 0.4, 1.6);
    sl.position.copy(bm.position);
    const tgt = new THREE.Object3D();
    tgt.position.copy(bm.position).add(new THREE.Vector3(0, length, 0));
    bm.parent.add(sl, tgt);
    sl.target = tgt;
    spotCount++;
  }
}
function applyAtmosphere() {
  const n = project.settings.night;
  const bg = n ? '#06070b' : '#1d2128';
  scene.background.set(bg);
  scene.fog.color.set(bg);
  hemi.intensity = n ? 0.22 : 0.9;
  sun.intensity = n ? 0.05 : 1.6;
  scene.environmentIntensity = n ? 0.15 : 0.55;
  ground.material.color.set(n ? '#202329' : '#3a3f47');
  for (const g of [g1, g10]) { g.material.transparent = true; g.material.opacity = n ? 0.25 : 1; }
  $('#btnNight')?.classList.toggle('on', n);
  $('#btnCoverage')?.classList.toggle('on', !!project.settings.coverage);
  $('#splLegend').hidden = project.settings.coverage !== 'spl';
  $('#btnCoverage').textContent = project.settings.coverage === 'spl' ? '🔊 dB' : '🔊';
  applySun();
}
function beamOpacity() { return project.settings.night ? 0.32 : 0.16; }
function setNight(on) {
  project.settings.night = on;
  applyAtmosphere();
  rebuildAll();
  saveProject();
}

// ======================= Покритие на звука =======================
function rebuildCoverage() {
  for (const c of [...coverageGroup.children]) { c.geometry.dispose(); if (c.material.map) { c.material.map.dispose(); c.material.dispose(); } coverageGroup.remove(c); }
  if (!project?.settings.coverage) return;
  if (project.settings.coverage === 'spl') return buildSplMap();
  const mat = rebuildCoverage.mat || (rebuildCoverage.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
  let k = 0;
  for (const it of project.items) {
    if (!['speaker', 'linearray'].includes(it.kind)) continue;
    const { disp = 0, throw: thr = 0 } = it.params;
    if (!(disp > 0 && thr > 0)) continue;
    const obj = objs.get(it.uid);
    if (!obj) continue;
    const pos = obj.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) continue;
    dir.normalize();
    const th = (Math.min(disp, 359) * DEG);
    const thc = Math.atan2(-dir.z, dir.x);
    const g = new THREE.RingGeometry(0.2, thr, Math.max(8, Math.round(disp / 4)), 10, thc - th / 2, th);
    const pos3 = g.attributes.position, cols = [];
    const c = new THREE.Color();
    for (let i = 0; i < pos3.count; i++) {
      const t = Math.hypot(pos3.getX(i), pos3.getY(i)) / thr;
      c.setHSL(0.33 * (1 - t), 0.9, 0.5);
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(pos.x, 0.03 + (k++ % 10) * 0.002, pos.z);
    m.renderOrder = 3;
    coverageGroup.add(m);
  }
}
function setCoverage(on) {
  project.settings.coverage = on;
  applyAtmosphere();
  saveProject();
  if (on && !coverageGroup.children.length) toast('Няма тонколони за картата. Добави колони от „Техника“ → „Звук“ (субовете не се броят).', 3500);
}

// ======================= Прилепване =======================
const SNAP_KINDS = new Set(['truss', 'cube', 'base', 'deck']);
function snapPoints(item, obj) {
  const p = item.params, pts = [];
  if (item.kind === 'truss') pts.push([-p.length / 2, 0, 0], [p.length / 2, 0, 0]);
  else if (item.kind === 'cube') { const a = p.width / 2; pts.push([a, 0, 0], [-a, 0, 0], [0, a, 0], [0, -a, 0], [0, 0, a], [0, 0, -a]); }
  else if (item.kind === 'base') pts.push([0, 0.012, 0]);
  else if (item.kind === 'deck') for (const x of [-p.w / 2, p.w / 2]) for (const z of [-p.d / 2, p.d / 2]) pts.push([x, p.h, z]);
  obj.updateMatrixWorld(true);
  return pts.map((a) => new THREE.Vector3(...a).applyMatrix4(obj.matrixWorld));
}
function trySnap(item, obj) {
  if (!SNAP_KINDS.has(item.kind)) return false;
  const isDeck = item.kind === 'deck';
  const mine = snapPoints(item, obj);
  let best = null, bestD = 0.3;
  for (const other of project.items) {
    if (other === item || !SNAP_KINDS.has(other.kind) || (other.kind === 'deck') !== isDeck) continue;
    const oo = objs.get(other.uid);
    if (!oo) continue;
    for (const a of mine) for (const b of snapPoints(other, oo)) {
      const d = a.distanceTo(b);
      if (d < bestD && d > 1e-4) { bestD = d; best = b.clone().sub(a); }
    }
  }
  if (!best) return false;
  item.p = item.p.map((v, i) => r3(v + best.getComponent(i)));
  applyTransform(item, obj);
  return true;
}

// ======================= Окачване на ферма =======================
let hangItemId = null;
function startHang(item) {
  hangItemId = item.uid;
  setMode('hang');
}
function hangOn(id, root, hitPoint) {
  const it = itemById(id), obj = objs.get(id);
  const tgt = itemById(root.userData.uid);
  if (!it || !obj || !tgt) return;
  pushUndo();
  let P;
  if (tgt.kind === 'truss') {
    root.updateMatrixWorld(true);
    const A = new THREE.Vector3(-tgt.params.length / 2, 0, 0).applyMatrix4(root.matrixWorld);
    const B = new THREE.Vector3(tgt.params.length / 2, 0, 0).applyMatrix4(root.matrixWorld);
    P = new THREE.Line3(A, B).closestPointToPoint(hitPoint, true, new THREE.Vector3());
  } else P = root.getWorldPosition(new THREE.Vector3());
  const bottom = solidBox(root).min.y;
  it.r = [LIGHT_KINDS.has(it.kind) ? 180 : 0, it.r[1], 0];
  it.p = [r3(P.x), bottom, r3(P.z)];
  applyTransform(it, obj);
  const b = solidBox(obj);
  it.p[1] = r3(it.p[1] + (bottom - b.max.y));
  applyTransform(it, obj);
  saveProject();
  toast('Закачено под фермата');
}

// ======================= Кабели =======================
let cablePts = [];
function draftCableLength() {
  let L = 0;
  for (let i = 1; i < cablePts.length; i++) L += cablePts[i].distanceTo(cablePts[i - 1]);
  return L;
}
function drawCableDraft() {
  for (const c of [...draftGroup.children]) { c.geometry?.dispose(); draftGroup.remove(c); }
  if (!cablePts.length) return;
  const m = drawCableDraft.mat || (drawCableDraft.mat = new THREE.LineBasicMaterial({ color: '#ff3b6b', depthTest: false }));
  const dm = drawCableDraft.dm || (drawCableDraft.dm = new THREE.MeshBasicMaterial({ color: '#ff3b6b', depthTest: false }));
  if (cablePts.length > 1) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cablePts.map((p) => p.clone().setY(p.y + 0.03))), m);
    l.renderOrder = 20; draftGroup.add(l);
  }
  for (const p of cablePts) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), dm); s.position.copy(p); s.renderOrder = 20; draftGroup.add(s); }
}
function finishCable() {
  if (cablePts.length < 2) return toast('Нужни са поне 2 точки');
  const pts = cablePts.map((p) => p.clone());
  setMode('select');
  const o = pts[0];
  pushUndo();
  const n = project.items.filter((i) => i.kind === 'cable').length + 1;
  const it = {
    uid: uid(), name: `Кабел ${n}`, kind: 'cable', cat: 'other',
    params: { pts: pts.map((p) => [r3(p.x - o.x), r3(p.y), r3(p.z - o.z)]), extra: 10, color: '#ff3b6b' },
    p: [r3(o.x), 0, r3(o.z)], r: [0, 0, 0],
  };
  project.items.push(it); syncItem(it); select(it.uid); saveProject();
  toast(`Кабел: ${fmt(cableLength(it.params))} м (с 10% резерв)`);
}
function startCable() { closeSheet(); setMode('cable'); }

// ======================= Варианти =======================
const activeVariant = () => project.variants.find((v) => v.id === project.activeVariant);
function syncActiveVariant() { const v = activeVariant(); if (v) v.items = project.items; }
function renderVariantBar() {
  const bar = $('#variants');
  bar.replaceChildren(
    ...project.variants.map((v) => el('button', {
      class: 'vchip' + (v.id === project.activeVariant ? ' on' : ''), text: v.name,
      onclick: () => (v.id === project.activeVariant ? openVariants() : switchVariant(v.id)),
    })),
    el('button', { class: 'vchip add', text: '＋', title: 'Нов вариант', onclick: openVariants }),
  );
}
function switchVariant(id) {
  syncActiveVariant();
  const v = project.variants.find((x) => x.id === id);
  if (!v) return;
  project.activeVariant = id;
  project.items = v.items;
  undoStack.length = 0; redoStack.length = 0; updateUndoButtons();
  deselect(); rebuildAll(); renderVariantBar(); saveProject();
  toast('Вариант ' + v.name);
}
function nextVariantName() {
  const used = new Set(project.variants.map((v) => v.name));
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(c)) return c;
  return 'V' + (project.variants.length + 1);
}
function openVariants() {
  syncActiveVariant();
  const cur = activeVariant();
  const nameInp = el('input', { type: 'text', value: cur.name });
  nameInp.addEventListener('change', () => { cur.name = nameInp.value.trim() || cur.name; renderVariantBar(); saveProject(); });
  openSheet('Варианти на сцената',
    el('p', { class: 'hint', text: 'Пази няколко версии на сцената и превключвай между тях пред клиента (горе вляво). Мерките и сканираното място са общи.' }),
    el('label', { class: 'field wide' }, el('span', { text: 'Име на текущия вариант' }), nameInp),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '⧉ Копие на текущия', onclick: () => {
        const v = { id: uid(), name: nextVariantName(), items: structuredClone(project.items).map((i) => ({ ...i, uid: uid() })) };
        project.variants.push(v); closeSheet(); switchVariant(v.id);
      } }),
      el('button', { class: 'btn', text: '＋ Празен вариант', onclick: () => {
        const v = { id: uid(), name: nextVariantName(), items: [] };
        project.variants.push(v); closeSheet(); switchVariant(v.id);
      } }),
      project.variants.length > 1 ? el('button', { class: 'btn danger', text: 'Изтрий текущия', onclick: () => {
        if (!confirm(`Изтрий вариант „${cur.name}“?`)) return;
        project.variants = project.variants.filter((v) => v !== cur);
        project.activeVariant = project.variants[0].id;
        project.items = project.variants[0].items;
        closeSheet(); switchVariant(project.activeVariant);
      } }) : null,
      project.variants.length > 1 ? el('button', { class: 'btn', text: '⚖ Сравни', onclick: () => openCompare() }) : null),
    el('div', { class: 'list' }, project.variants.map((v) => el('div', { class: 'row' + (v === cur ? ' current' : '') },
      el('button', { class: 'row-main', onclick: () => { closeSheet(); switchVariant(v.id); } },
        el('b', { text: 'Вариант ' + v.name }), el('small', { text: `${(v === cur ? project.items : v.items).filter((i) => !VENUE_KINDS.has(i.kind)).length} обекта` }))))));
}

// ======================= Шаблони и конструкции =======================
function openTemplates() {
  openSheet('Готови шаблони',
    el('p', { class: 'hint', text: 'Добавя цяла сцена в центъра на изгледа. После я променяш както искаш. „Назад“ (↶) я маха изцяло.' }),
    el('div', { class: 'list' }, TEMPLATES.map((t) => el('div', { class: 'row' },
      el('button', { class: 'row-main', onclick: () => { closeSheet(); addItems(t.build(), { msg: 'Добавено: ' + t.name }); setView('3d'); } },
        el('b', { text: t.name }), el('small', { text: t.desc }))))),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '🟫 Подиум по размер…', onclick: () => openDeckBuilder() }),
      el('button', { class: 'btn', text: '🏗 Фермена конструкция…', onclick: openTrussBuilder })));
}
function openTrussBuilder() {
  const o = openTrussBuilder.last || (openTrussBuilder.last = { type: 'roof', w: 6, d: 4, h: 5, tw: 0.29, profile: 'square', fit: true, measure: 'pieces' });
  o.measure ||= 'pieces';
  // въведеният размер → разстояние между центровете на кулите
  const toCenter = (v) => (o.measure === 'pieces' ? v + o.tw : o.measure === 'outer' ? v - o.tw : v);
  const spec = () => ({ ...o, w: toCenter(o.w), d: toCenter(o.d) });
  const summary = el('pre', { class: 'eqlist' });
  const upd = () => {
    const sp = spec();
    const items = trussStructure(sp);
    const c = new Map();
    for (const i of items) c.set(i.name, (c.get(i.name) || 0) + 1);
    const f = o.fit ? fitDims(sp) : sp;
    const two = ['roof', 'frame'].includes(o.type), tw = o.tw;
    const xy = (a, b) => (two ? `${fmt(a)} × ${fmt(b)} м` : `${fmt(a)} м`);
    const lines = o.type === 'tower' ? [`Височина: ${fmt(f.h)} м`] : [
      `Ферми между кубовете: ${xy(f.w - tw, f.d - tw)}`,
      `Между центровете на кулите: ${xy(f.w, f.d)}`,
      `Отвън (по фермите): ${xy(f.w + tw, f.d + tw)}`,
      o.type !== 'frame' ? `С основите 80×80: ${xy(f.w + 0.8, f.d + 0.8)}` : null,
      o.type !== 'frame' ? `Свободно за подиум между кулите: ${xy(f.w - tw, f.d - tw)}` : null,
      `Височина до горе: ${fmt(f.h)} м`];
    summary.textContent = lines.filter(Boolean).join('\n') + '\n\n' + [...c.entries()].map(([n, k]) => `${k} × ${n}`).join('\n');
  };
  const sel = (label, key, opts, conv = (x) => x) => el('label', { class: 'field' }, el('span', { text: label }),
    el('select', { onchange: (e) => { o[key] = conv(e.target.value); render(); } }, opts.map(([v, l]) => el('option', { value: v, text: l, selected: String(o[key]) === String(v) }))));
  const num = (label, key) => numField(label, o[key], (v) => { o[key] = Math.max(0.5, v); upd(); }, 0.5);
  const render = () => {
    openSheet('Фермена конструкция',
      el('div', { class: 'grid2' },
        sel('Вид', 'type', [['roof', 'Покрив (4 кули + рамка)'], ['goalpost', 'Врата (2 кули + греда)'], ['tower', 'Една кула'], ['frame', 'Рамка (без кули)']]),
        sel('Ферма', 'tw', [[0.29, '29 см'], [0.39, '39 см'], [0.22, '22 см']], parseFloat)),
      o.type !== 'tower' ? sel('Размерите са', 'measure', [['pieces', 'Дължина на фермите между кубовете (напр. 2×3 м = 6 м)'], ['center', 'Между центровете на кулите'], ['outer', 'Отвън до отвън']]) : null,
      el('div', { class: 'grid3' },
        o.type !== 'tower' ? num('Ширина (м)', 'w') : null,
        ['roof', 'frame'].includes(o.type) ? num('Дълбочина (м)', 'd') : null,
        num('Височина до горе (м)', 'h')),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: o.fit, onchange: (e) => { o.fit = e.target.checked; upd(); } }), ' Само стандартни парчета (размерите се нагласят)'),
      el('p', { class: 'hint', text: 'Пример: отгоре 2 ферми по 3 м и отстрани 2 по 2 м → ширина 6, дълбочина 4 („между кубовете“). Парчетата се избират автоматично (3, 2.5, 2, 1.5, 1, 0.5 м).' }),
      summary,
      el('div', { class: 'btnrow' },
        el('button', { class: 'btn primary', text: 'Добави', onclick: () => { closeSheet(); addItems(trussStructure(spec()), { msg: 'Конструкцията е добавена' }); setView('3d'); } }),
        el('button', { class: 'btn', text: 'Назад', onclick: openTemplates })));
    upd();
  };
  render();
}


// ======================= Групи и заключване =======================
function togglePickMore() {
  pickMore = !pickMore;
  if (pickMore) toast('Докосвай още обекти, за да ги добавиш/махнеш от избора', 2600);
  groupSel.length ? showGroupPanel() : showSelPanel();
}
function showGroupPanel() {
  const items = selItems();
  $('#toolbar').hidden = true;
  const panel = $('#selPanel');
  panel.hidden = false;
  panel.replaceChildren();
  const lights = items.filter((i) => LIGHT_KINDS.has(i.kind));
  const locked = items.filter((i) => i.locked).length;
  const grouped = items.length > 1 && items.every((i) => i.group && i.group === items[0].group);
  const allLocked = locked === items.length;
  const actions = [
    allLocked ? null : el('button', { class: 'chip', 'data-tcmode': 'translate', onclick: () => setTcMode('translate'), text: '✥ Мести' }),
    allLocked ? null : el('button', { class: 'chip', 'data-tcmode': 'rotate', onclick: () => setTcMode('rotate'), text: '⟳ Върти' }),
    el('button', { class: 'chip' + (pickMore ? ' on' : ''), onclick: togglePickMore, text: '＋ Избери още' }),
    el('button', { class: 'chip', onclick: () => selectMany(project.items.filter((i) => !VENUE_KINDS.has(i.kind)).map((i) => i.uid)), text: '▣ Всичко' }),
    grouped ? el('button', { class: 'chip', onclick: () => setGroup(items, null), text: '⛓ Разгрупирай' })
      : el('button', { class: 'chip', onclick: () => setGroup(items, uid()), text: '🔗 Групирай' }),
    lights.length ? el('button', { class: 'chip', onclick: () => startAim(lights), text: `🎯 Насочи (${lights.length})` }) : null,
    lights.length ? el('button', { class: 'chip', onclick: () => openColors(), text: '🎨 Цвят' }) : null,
    el('button', { class: 'chip', onclick: () => copyGroup(items), text: '⧉ Копие' }),
    el('button', { class: 'chip', onclick: () => toggleLock(items), text: locked === items.length ? '🔓 Отключи' : '🔒 Заключи' }),
  ];
  const kinds = new Map();
  for (const i of items) kinds.set(KINDS[i.kind]?.label || i.kind, (kinds.get(KINDS[i.kind]?.label || i.kind) || 0) + 1);
  panel.append(
    el('div', { class: 'sel-head' },
      el('div', { class: 'sel-title' }, el('b', { text: `${grouped ? '🔗 Група · ' : ''}${items.length} обекта${locked ? ` (${locked} 🔒)` : ''}` }), el('small', { id: 'selInfo' })),
      el('button', { class: 'icon danger', onclick: () => (locked ? toast('Има заключени – първо отключи') : removeItems(items)), text: '🗑', title: 'Изтрий избраните' }),
      el('button', { class: 'icon', onclick: deselect, text: '✕', title: 'Затвори' })),
    el('div', { class: 'chips' }, actions), aimHint(),
    el('p', { class: 'hint', text: [...kinds.entries()].map(([k, n]) => `${n} × ${k}`).join(' · ') }));
  setTcMode(tc.mode || 'translate');
  updateSelInfo();
}
function setGroup(items, gid) {
  pushUndo();
  for (const it of items) { if (gid) it.group = gid; else delete it.group; }
  saveProject();
  toast(gid ? 'Групирани – докосване на един избира всички' : 'Разгрупирани');
  showGroupPanel();
}
function toggleLock(items) {
  pushUndo();
  const lock = !items.every((i) => i.locked);
  for (const it of items) { if (lock) it.locked = true; else delete it.locked; }
  saveProject();
  toast(lock ? '🔒 Заключено – не може да се мести и трие' : '🔓 Отключено');
  groupSel.length ? selectMany(groupSel) : select(selectedId);
}
function removeItems(items) {
  pushUndo();
  const ids = new Set(items.map((i) => i.uid));
  project.items = project.items.filter((i) => !ids.has(i.uid));
  for (const id of ids) { const o = objs.get(id); if (o) { itemsGroup.remove(o); disposeLocal(o); objs.delete(id); } }
  deselect(); rebuildCoverage(); saveProject();
  toast(`Изтрити: ${ids.size}`);
}
function rotateGroup(items, deg) {
  pushUndo();
  const b = groupBox(items.map((i) => i.uid));
  const c = b.getCenter(new THREE.Vector3());
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg * DEG);
  for (const it of items) {
    const o = objs.get(it.uid);
    const p = new THREE.Vector3().fromArray(it.p).sub(c).applyQuaternion(q).add(c);
    o.position.copy(p);
    o.quaternion.premultiply(q);
    const e = new THREE.Euler().setFromQuaternion(o.quaternion, 'XYZ');
    it.p = [r3(p.x), r3(it.p[1]), r3(p.z)];
    it.r = [e.x, e.y, e.z].map((v) => r3(v / DEG));
    applyTransform(it, o);
  }
  rebuildCoverage(); saveProject();
  selectMany(items.map((i) => i.uid));
}
function copyGroup(items) {
  pushUndo();
  const b = groupBox(items.map((i) => i.uid));
  const dx = r3(b.max.x - b.min.x);
  const gmap = new Map();
  const ids = [];
  for (const src of items) {
    const c = structuredClone(src);
    c.uid = uid();
    delete c.locked;
    if (c.group) { if (!gmap.has(c.group)) gmap.set(c.group, uid()); c.group = gmap.get(c.group); }
    c.p = [r3(c.p[0] + dx), c.p[1], c.p[2]];
    project.items.push(c); syncItem(c); ids.push(c.uid);
  }
  saveProject();
  selectMany(ids, false);
  toast('Копирано до оригинала');
}

// ======================= Насочване на светлините =======================
let aimIds = [], aimBack = [];
function startAim(lights) {
  aimBack = selItems().map((i) => i.uid);
  aimIds = lights.map((i) => i.uid);
  setMode('aim');
}
function headOrigin(obj) {
  obj.updateMatrixWorld(true);
  let head = null;
  obj.traverse((o) => { if (!head && o.userData.isHead) head = o; });
  return (head || obj).getWorldPosition(new THREE.Vector3());
}
function aimFixtures(items, target) {
  pushUndo();
  for (const it of items) {
    for (let iter = 0; iter < 3; iter++) {
      const obj = objs.get(it.uid);
      if (!obj) break;
      const o = headOrigin(obj);
      const D = target.clone().sub(o);
      if (D.lengthSq() < 1e-4) break;
      D.normalize();
      if (it.kind === 'movinghead') {
        const l = D.clone().applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()).invert());
        const t = Math.acos(Math.max(-1, Math.min(1, l.y)));
        it.params.tilt = Math.round(t / DEG);
        if (t > 0.01) it.params.pan = Math.round(Math.atan2(l.x, l.z) / DEG);
      } else {
        const flipped = Math.abs(Math.abs(it.r[0]) - 180) < 1;
        const hz = Math.hypot(D.x, D.z);
        const yaw = flipped ? Math.atan2(D.x, -D.z) : Math.atan2(D.x, D.z);
        const tilt = flipped ? Math.atan2(-D.y, hz) : Math.atan2(D.y, hz);
        it.r = [flipped ? 180 : 0, r3(yaw / DEG), 0];
        it.params.tilt = Math.round(tilt / DEG);
      }
      syncItem(it);
    }
  }
  saveProject();
  toast(`Насочени: ${items.length}`);
}

// ======================= Цветове на светлините =======================
const COLORS = [
  ['#ffffff', 'Бяло'], ['#ffe2b0', 'Топло бяло'], ['#ff2a2a', 'Червено'], ['#ff8a00', 'Оранжево'], ['#ffd400', 'Жълто'],
  ['#22e05a', 'Зелено'], ['#22d3ee', 'Циан'], ['#2b5cff', 'Синьо'], ['#a855f7', 'Лилаво'], ['#ff4fa3', 'Розово'], ['#6a00ff', 'UV'],
];
const allLights = () => project.items.filter((i) => LIGHT_KINDS.has(i.kind));
function colorTargets() {
  const sel = selItems().filter((i) => LIGHT_KINDS.has(i.kind));
  return sel.length ? sel : allLights();
}
function applyColors(map) {
  pushUndo();
  for (const it of project.items) if (map.has(it.uid)) { it.params.beamColor = map.get(it.uid); syncItem(it); }
  saveProject();
}
function openColors() {
  const targets = colorTargets();
  if (!targets.length) return toast('Няма осветление в проекта');
  const sel = selItems().some((i) => LIGHT_KINDS.has(i.kind));
  let altA = '#ff2a2a', altB = '#2b5cff';
  const swatch = (c, n, fn) => el('button', { class: 'swatch', title: n, style: `background:${c}`, onclick: fn }, el('span', { text: n }));
  const one = (c) => () => { applyColors(new Map(targets.map((t) => [t.uid, c]))); if (!project.settings.night) toast('Съвет: 🌙 нощен режим показва цветовете най-добре'); };
  const alt = () => {
    const sorted = [...targets].sort((a, b) => a.p[0] - b.p[0] || a.p[2] - b.p[2]);
    applyColors(new Map(sorted.map((t, i) => [t.uid, i % 2 ? altB : altA])));
  };
  const scenes = project.colorScenes || (project.colorScenes = []);
  openSheet('Цветове на светлините',
    el('p', { class: 'hint', text: sel ? `Променят се избраните светлини (${targets.length}).` : `Променят се всички светлини (${targets.length}). За част от тях – избери ги първо (＋ Избери още).` }),
    el('div', { class: 'swatches' }, COLORS.map(([c, n]) => swatch(c, n, one(c)))),
    el('h3', { text: 'Редуване на 2 цвята' }),
    el('div', { class: 'btnrow' },
      el('input', { type: 'color', value: altA, oninput: (e) => (altA = e.target.value) }),
      el('input', { type: 'color', value: altB, oninput: (e) => (altB = e.target.value) }),
      el('button', { class: 'btn', text: 'Приложи редуване', onclick: alt })),
    el('h3', { text: 'Запазени сцени' }),
    el('div', { class: 'list' }, scenes.map((sc) => el('div', { class: 'row' },
      el('button', { class: 'row-main', onclick: () => {
        applyColors(new Map(Object.entries(sc.colors).filter(([id]) => itemById(id))));
        toast('Сцена: ' + sc.name);
      } }, el('b', { text: sc.name }), el('span', { class: 'dots' }, [...new Set(Object.values(sc.colors))].slice(0, 8).map((c) => el('i', { style: `background:${c}` })))),
      el('button', { class: 'icon danger', text: '🗑', onclick: () => { project.colorScenes = scenes.filter((x) => x !== sc); saveProject(); openColors(); } })))),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '☆ Запази текущите цветове като сцена', onclick: () => {
        const name = prompt('Име на сцената (напр. „Начало“, „Бавна песен“):', `Сцена ${scenes.length + 1}`);
        if (!name) return;
        scenes.push({ id: uid(), name, colors: Object.fromEntries(allLights().map((i) => [i.uid, i.params.beamColor || '#ffffff'])) });
        saveProject(); openColors();
      } }),
      el('button', { class: 'btn', text: project.settings.night ? '☀ Ден' : '🌙 Нощ', onclick: () => { setNight(!project.settings.night); openColors(); } }),
      el('button', { class: 'btn', text: '✨ Пусни шоу', onclick: startShow })));
}

// ======================= Звук: delay и карта на dB =======================
const soundSpeed = () => 331.3 + 0.606 * (project.settings.temp ?? 20);
const speakerRole = (it) => it.params.role || ((it.params.disp || 0) > 0 ? 'main' : 'other');
function acousticCenter(it) {
  const o = objs.get(it.uid);
  return o ? solidBox(o).getCenter(new THREE.Vector3()) : new THREE.Vector3().fromArray(it.p);
}
function delayInfo(it) {
  if (!['speaker', 'linearray'].includes(it.kind)) return null;
  const role = speakerRole(it);
  if (role !== 'delay' && role !== 'fill') return null;
  const me = acousticCenter(it);
  let best = null;
  for (const m of project.items) {
    if (m === it || !['speaker', 'linearray'].includes(m.kind) || speakerRole(m) !== 'main') continue;
    const c = acousticCenter(m);
    const hd = Math.hypot(c.x - me.x, c.z - me.z);
    if (!best || hd < best.hd) best = { ref: m, hd, d: c.distanceTo(me) };
  }
  if (!best) return null;
  return { ...best, ms: (best.d / soundSpeed()) * 1000 };
}
function delayRows() {
  return project.items.map((it) => ({ it, dl: delayInfo(it) })).filter((x) => x.dl);
}
function openDelays() {
  const rows = delayRows();
  const tInp = numField('Температура на въздуха (°C)', project.settings.temp ?? 20, (v) => { project.settings.temp = v; saveProject(); openDelays(); }, 1);
  openSheet('Delay настройки',
    el('p', { class: 'hint', text: 'За всяка колона с роля „Delay“ или „Front fill“ се смята разстоянието до най-близкия главен PA и закъснението на звука. Ролята се сменя от ⚙ на колоната.' }),
    tInp,
    el('p', { class: 'hint', text: `Скорост на звука: ${soundSpeed().toFixed(1)} м/с` }),
    rows.length ? el('table', { class: 'dtable' },
      el('tr', {}, el('th', { text: 'Колона' }), el('th', { text: 'Спрямо' }), el('th', { text: 'м' }), el('th', { text: 'ms' })),
      rows.map(({ it, dl }) => el('tr', { onclick: () => { closeSheet(); select(it.uid); } },
        el('td', { text: it.name }), el('td', { text: dl.ref.name }), el('td', { text: fmt(dl.d) }), el('td', { class: 'ms', text: dl.ms.toFixed(1) }))))
      : el('p', { text: 'Няма колони с роля Delay или Front fill. Добави „Delay тонколона на стойка“ от каталога (Звук) или смени ролята на колона от ⚙.' }),
    el('p', { class: 'hint', text: 'Съвет: много техници добавят още 5–10 ms, за да се чува звукът като идващ от сцената (ефект на Хаас).' }));
}

// Източници на звук за картата на dB
function soundSources() {
  const out = [];
  for (const it of project.items) {
    if (!['speaker', 'linearray'].includes(it.kind)) continue;
    const spl = (it.params.spl ?? (it.kind === 'linearray' ? 138 : 128)) - 6; // продължително ниво ≈ пик − 6 dB
    const disp = it.params.disp || 0;
    if (!(spl > 0 && disp > 0)) continue;
    const obj = objs.get(it.uid);
    if (!obj) continue;
    const S = acousticCenter(it);
    const F = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
    F.y = 0;
    if (F.lengthSq() < 1e-6) continue;
    F.normalize();
    const len = it.kind === 'linearray' ? Math.max(1, Math.round(it.params.count)) * it.params.h : 0;
    out.push({ S, F, spl, half: disp / 2, line: it.kind === 'linearray', rc: Math.min(30, Math.max(2, len * len * 1.5)) });
  }
  return out;
}
function splAt(P, srcs = soundSources()) {
  let sum = 0;
  for (const s of srcs) {
    const dx = P.x - s.S.x, dz = P.z - s.S.z;
    const r = Math.max(1, Math.hypot(dx, P.y - s.S.y, dz));
    let L = s.line
      ? (r < s.rc ? s.spl - 10 * Math.log10(r) : s.spl - 10 * Math.log10(s.rc) - 20 * Math.log10(r / s.rc))
      : s.spl - 20 * Math.log10(r);
    const hz = Math.hypot(dx, dz);
    const a = hz < 1e-3 ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * s.F.x + dz * s.F.z) / hz))) / DEG;
    L -= a <= s.half ? 6 * (a / s.half) ** 2 : 6 + 14 * Math.min(1, (a - s.half) / 45) + (a > 90 ? 6 : 0);
    sum += 10 ** (L / 10);
  }
  return sum > 0 ? 10 * Math.log10(sum) : 0;
}
const SPL_MIN = 90, SPL_MAX = 125;
function splColor(db) {
  const t = Math.max(0, Math.min(1, (db - SPL_MIN) / (SPL_MAX - SPL_MIN)));
  return new THREE.Color().setHSL(0.66 * (1 - t), 0.95, 0.5);
}
function buildSplMap() {
  const srcs = soundSources();
  if (!srcs.length) return;
  // зона: зоните за публика, иначе пред сцената до обхвата
  const zb = new THREE.Box3();
  for (const it of project.items) if (it.kind === 'zone' && objs.has(it.uid)) zb.union(solidBox(objs.get(it.uid)));
  let x0, x1, z0, z1;
  if (!zb.isEmpty()) { x0 = zb.min.x - 2; x1 = zb.max.x + 2; z0 = zb.min.z - 2; z1 = zb.max.z + 2; }
  else {
    const eb = equipmentBox();
    const reach = Math.min(60, Math.max(15, ...project.items.map((i) => i.params?.throw || 0)));
    x0 = eb.min.x - reach * 0.5; x1 = eb.max.x + reach * 0.5; z0 = eb.min.z - 2; z1 = eb.max.z + reach;
  }
  const step = Math.max(0.5, Math.max(x1 - x0, z1 - z0) / 140);
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const c = document.createElement('canvas'); c.width = nx; c.height = nz;
  const g = c.getContext('2d'), img = g.createImageData(nx, nz);
  const P = new THREE.Vector3();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    P.set(x0 + (i + 0.5) * step, 1.6, z0 + (j + 0.5) * step);
    const db = splAt(P, srcs);
    const k = (j * nx + i) * 4;
    if (db < SPL_MIN - 10) { img.data[k + 3] = 0; continue; }
    const col = splColor(db);
    img.data[k] = col.r * 255; img.data[k + 1] = col.g * 255; img.data[k + 2] = col.b * 255; img.data[k + 3] = 150;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(nx * step, nz * step);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.position.set(x0 + (nx * step) / 2, 0.05, z0 + (nz * step) / 2);
  m.renderOrder = 3;
  coverageGroup.add(m);
}

// ======================= LED екран: картина / видео =======================
const mediaCache = new Map(); // id -> Promise<{ tex, aspect, video }>
function loadMedia(id) {
  if (mediaCache.has(id)) return mediaCache.get(id);
  const pr = (async () => {
    const rec = await idb.get('media:' + id);
    if (!rec) return null;
    const url = URL.createObjectURL(rec.blob);
    if (rec.type.startsWith('video')) {
      const v = document.createElement('video');
      Object.assign(v, { src: url, muted: true, loop: true, playsInline: true, autoplay: true });
      v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      await new Promise((res) => { v.onloadeddata = res; v.onerror = res; });
      v.play().catch(() => {});
      const tex = new THREE.VideoTexture(v);
      tex.colorSpace = THREE.SRGBColorSpace;
      return { tex, aspect: (v.videoWidth || 16) / (v.videoHeight || 9), video: v };
    }
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {});
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return { tex, aspect: (img.naturalWidth || 16) / (img.naturalHeight || 9) };
  })();
  mediaCache.set(id, pr);
  return pr;
}
// iOS пуска видеото чак след докосване
window.addEventListener('pointerdown', () => {
  for (const pr of mediaCache.values()) pr.then((m) => m?.video?.paused && m.video.play().catch(() => {}));
}, { passive: true });
function applyScreenMedia(item, obj) {
  if (item.kind !== 'screen' || !item.params.media) return;
  loadMedia(item.params.media).then((m) => {
    if (!m || objs.get(item.uid) !== obj) return;
    let face = null;
    obj.traverse((o) => { if (o.userData.isScreen) face = o; });
    if (!face) return;
    const t = m.tex.clone();
    t.needsUpdate = true;
    const sa = item.params.w / item.params.h;
    if (m.aspect > sa) { t.repeat.set(sa / m.aspect, 1); t.offset.set((1 - sa / m.aspect) / 2, 0); }
    else { t.repeat.set(1, m.aspect / sa); t.offset.set(0, (1 - m.aspect / sa) / 2); }
    const mt = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    mt.userData.own = true;
    face.material = mt;
  });
}
function pickScreenMedia(item) {
  const inp = el('input', { type: 'file', accept: 'image/*,video/*' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    const id = uid();
    try { await idb.put('media:' + id, { blob: f, type: f.type || 'image/jpeg', name: f.name }); }
    catch (e) { return toast('Не можа да се запише: ' + e.message); }
    pushUndo();
    item.params.media = id; item.params.mediaName = f.name;
    syncItem(item); saveProject(); showSelPanel();
    toast(f.type.startsWith('video') ? '🎬 Видеото е на екрана (без звук)' : '🖼 Картината е на екрана');
  });
  inp.click();
}

// ======================= Светлинно шоу =======================
const SHOW_COLORS = ['#ff2a2a', '#2b5cff', '#ffffff', '#a855f7', '#22d3ee', '#ff8a00', '#22e05a', '#ff4fa3'];
let show = null;
function collectFixture(it, i) {
  const obj = objs.get(it.uid);
  const f = { it, i, obj, yoke: null, head: null, mats: [], spots: [] };
  obj.traverse((o) => {
    if (o.userData.isYoke) f.yoke = o;
    if (o.userData.isHead && !f.head) f.head = o;
    if ((o.userData.isLens || o.userData.isBeam) && o.material) {
      const m = o.material.clone(); m.userData.own = true; o.material = m; f.mats.push({ m, beam: !!o.userData.isBeam });
    }
    if (o.isSpotLight) f.spots.push(o);
  });
  f.base = { yaw: f.yoke?.rotation.y || 0, tilt: f.head?.rotation.x || 0 };
  return f;
}
function startShow() {
  const lights = project.items.filter((i) => LIGHT_KINDS.has(i.kind));
  if (!lights.length) return toast('Няма осветление в проекта');
  closeSheet(); deselect(); setMode('select');
  if (!project.settings.night) setNight(true);
  show = { t0: performance.now(), lastCue: -1, fx: lights.map(collectFixture) };
  let bar = $('#showBar');
  if (!bar) {
    bar = el('div', { id: 'showBar' },
      el('span', { text: '✨ Светлинно шоу' }),
      el('button', { class: 'chip', text: '⏩ Темпо', onclick: () => { show && (show.fast = !show.fast); } }),
      el('button', { class: 'chip primary', text: '■ Спри', onclick: stopShow }));
    $('#view').append(bar);
  }
  bar.hidden = false;
}
function stopShow() {
  if (!show) return;
  show = null;
  $('#showBar') && ($('#showBar').hidden = true);
  rebuildAll();
}
function stepShow(now) {
  if (!show) return;
  const t = (now - show.t0) / 1000 * (show.fast ? 2 : 1);
  const cueLen = 3;
  const cue = Math.floor(t / cueLen), inCue = t - cue * cueLen;
  const scenes = (project.colorScenes || []).filter((s) => Object.keys(s.colors).length);
  const n = show.fx.length;
  for (const f of show.fx) {
    if (objs.get(f.it.uid) !== f.obj) Object.assign(f, collectFixture(f.it, f.i));
    let col;
    if (scenes.length >= 2) col = scenes[cue % scenes.length].colors[f.it.uid] || '#ffffff';
    else col = SHOW_COLORS[(cue + (cue % 2 ? f.i % 2 : 0)) % SHOW_COLORS.length];
    const k = f.it.kind;
    let inten = 1;
    if (k === 'blinder') inten = inCue < 0.18 && cue % 2 === 0 ? 4 : 0.15;
    else if (k === 'par' || k === 'ledbar') inten = 0.55 + 0.45 * Math.sin(t * 3 + f.i * 0.7);
    else if (k === 'movinghead') {
      const ph = (f.i / Math.max(1, n)) * Math.PI * 2;
      const mode = cue % 3;
      const pan = mode === 0 ? Math.sin(t * 0.9 + ph) * 0.7 : mode === 1 ? Math.sin(t * 1.3) * 0.9 : Math.sin(t * 0.6 + ph) * 0.4;
      const tilt = mode === 0 ? Math.sin(t * 1.4 + ph) * 0.35 : mode === 1 ? Math.cos(t * 1.3) * 0.25 : Math.sin(t * 2 + ph) * 0.5;
      if (f.yoke) f.yoke.rotation.y = f.base.yaw + pan;
      if (f.head) f.head.rotation.x = f.base.tilt + tilt;
    }
    for (const { m, beam } of f.mats) {
      m.color.set(col);
      if (m.emissive) { m.emissive.set(col); m.emissiveIntensity = (beam ? 1 : 2) * inten; }
      if (beam) m.opacity = 0.3 * Math.min(1.5, inten);
    }
    for (const sl of f.spots) { sl.color.set(col); sl.intensity = 900 * inten; }
  }
}

// ======================= Изглед от място в публиката =======================
function stageTargets() {
  const out = [];
  for (const it of project.items) {
    if (it.kind === 'screen' && objs.has(it.uid)) out.push({ it, p: solidBox(objs.get(it.uid)).getCenter(new THREE.Vector3()), label: it.name });
  }
  const decks = new THREE.Box3();
  for (const it of project.items) if (it.kind === 'deck' && objs.has(it.uid)) decks.union(solidBox(objs.get(it.uid)));
  if (!decks.isEmpty()) {
    const c = decks.getCenter(new THREE.Vector3());
    out.push({ p: new THREE.Vector3(c.x, decks.max.y + 1.5, c.z), label: 'центъра на сцената (артистите)' });
  }
  return out;
}
function seatView(point) {
  const eye = point.clone(); eye.y += 1.65;
  const eqb = equipmentBox();
  const c = eqb.isEmpty() ? new THREE.Vector3(0, 1.5, 0) : eqb.getCenter(new THREE.Vector3());
  const tgts = stageTargets();
  const look = tgts.length ? tgts[tgts.length - 1].p : new THREE.Vector3(c.x, Math.max(1.5, c.y * 0.6), c.z);
  camera.position.copy(eye);
  orbit.target.copy(look);
  orbit.update();
  // какво закрива гледката
  const ray = new THREE.Raycaster();
  const blocked = [];
  for (const t of tgts) {
    const dir = t.p.clone().sub(eye); const dist = dir.length(); dir.normalize();
    ray.set(eye, dir); ray.far = dist - 0.3;
    const hit = ray.intersectObjects([itemsGroup], true).find((h) => {
      if (h.object.userData.isBeam || h.object.userData.isLabel || h.object.userData.isCrowd || !h.object.visible) return false;
      const r = rootOf(h.object); const it = r && itemById(r.userData.uid);
      return it && it !== t.it && !['zone', 'cable', 'note', 'outline', 'room'].includes(it.kind);
    });
    if (hit) blocked.push(`${t.label} – закрива го: ${itemById(rootOf(hit.object).userData.uid).name}`);
  }
  showAimDot(point);
  toast(blocked.length ? '⚠ Гледката към ' + blocked.join('; ') : `✓ Видимостта е добра · ${fmt(eye.distanceTo(look))} м до сцената`, blocked.length ? 5000 : 2600);
}

// ======================= Слънце и сенки =======================
const SUN_DEF = { on: false, date: new Date().toISOString().slice(0, 10), hour: 18, lat: 42.70, lon: 23.32, face: 180 };
const sunSet = () => (project.settings.sun = { ...SUN_DEF, ...(project.settings.sun || {}) });
function sunPosition(ms, latDeg, lonDeg) {
  const R = DEG, d = ms / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (gmst * 15 + lonDeg) * R - ra, lat = latDeg * R;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
  return { el: el / R, az: ((az / R) % 360 + 360) % 360 };
}
const sunTime = (s, hour = s.hour) => { const [y, m, d] = s.date.split('-').map(Number); return new Date(y, m - 1, d, Math.floor(hour), Math.round((hour % 1) * 60)).getTime(); };
const hourText = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
function headingDir(a, face) { const r = (a - face) * DEG; return new THREE.Vector3(-Math.sin(r), 0, Math.cos(r)); }
const angDiff = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
function sunInfo(s = sunSet()) {
  const p = sunPosition(sunTime(s), s.lat, s.lon);
  const notes = [];
  if (p.el <= 0) notes.push('🌙 Слънцето е под хоризонта.');
  else if (p.el < 40) {
    if (angDiff(p.az, (s.face + 180) % 360) < 55) notes.push('⚠ Слънцето е зад сцената – грее в очите на публиката.');
    if (angDiff(p.az, s.face) < 55) notes.push('⚠ Слънцето грее право в сцената – LED екранът ще се вижда по-слабо, а артистите гледат срещу слънцето.');
  }
  if (!notes.length) notes.push('✓ Слънцето не пречи нито на публиката, нито на сцената.');
  // изгрев / залез
  let rise = null, set = null, prev = sunPosition(sunTime(s, 0), s.lat, s.lon).el;
  for (let h = 0.25; h <= 24; h += 0.25) {
    const e = sunPosition(sunTime(s, h), s.lat, s.lon).el;
    if (prev <= 0 && e > 0 && rise == null) rise = h;
    if (prev > 0 && e <= 0) set = h;
    prev = e;
  }
  return { ...p, notes, rise, set };
}
function applySun() {
  const s = project.settings.sun;
  const c = contentBox();
  const center = c.isEmpty() ? new THREE.Vector3() : c.getCenter(new THREE.Vector3());
  const span = c.isEmpty() ? 30 : Math.min(80, Math.max(20, c.getSize(new THREE.Vector3()).length() * 0.7));
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: span * 4 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.copy(center);
  if (!s?.on || project.settings.night) { sun.position.copy(center).add(new THREE.Vector3(12, 25, 16)); sun.color.set('#ffffff'); return; }
  const p = sunPosition(sunTime(s), s.lat, s.lon);
  const dir = headingDir(p.az, s.face).multiplyScalar(Math.cos(p.el * DEG)).setY(Math.sin(Math.max(p.el, 0.5) * DEG));
  sun.position.copy(center).add(dir.normalize().multiplyScalar(span * 1.8));
  const low = Math.max(0, Math.min(1, p.el / 25));
  sun.color.setRGB(1, 0.62 + 0.38 * low, 0.4 + 0.6 * low);
  sun.intensity = p.el > 0 ? 0.4 + 1.6 * Math.min(1, p.el / 30) : 0;
  hemi.intensity = p.el > 0 ? 0.45 + 0.45 * Math.min(1, p.el / 30) : 0.3;
  if (p.el <= 0) { scene.background.set('#11141b'); scene.fog.color.set('#11141b'); }
}
function openSun() {
  const s = sunSet();
  const info = el('div', {});
  const hourLbl = el('b', {});
  const upd = () => {
    const i = sunInfo(s);
    hourLbl.textContent = hourText(s.hour);
    info.replaceChildren(
      el('p', { class: 'hint', text: `Слънце: височина ${Math.round(i.el)}°, посока ${Math.round(i.az)}° (${compassName(i.az)}) · изгрев ${i.rise != null ? hourText(i.rise) : '–'} · залез ${i.set != null ? hourText(i.set) : '–'}` }),
      ...i.notes.map((n) => el('p', { text: n, style: n.startsWith('⚠') ? 'color:#ffb020' : '' })));
    saveProject(); applyAtmosphere();
  };
  const face = el('select', { onchange: (e) => { s.face = +e.target.value; upd(); } },
    COMPASS.map(([n, a]) => el('option', { value: a, text: `${n} (${a}°)`, selected: Math.round(s.face / 45) * 45 % 360 === a })));
  openSheet('☀ Слънце и сенки',
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.on, onchange: (e) => { s.on = e.target.checked; if (s.on && project.settings.night) setNight(false); upd(); } }), ' Покажи слънцето и сенките за дата и час'),
    el('div', { class: 'grid3' },
      el('label', { class: 'field' }, el('span', { text: 'Дата' }), el('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value || s.date; upd(); } })),
      el('label', { class: 'field wide' }, el('span', {}, 'Час: ', hourLbl),
        el('input', { type: 'range', min: 4, max: 23, step: 0.25, value: s.hour, oninput: (e) => { s.hour = +e.target.value; upd(); } }))),
    el('label', { class: 'field wide' }, el('span', { text: 'Сцената гледа към (посоката от сцената към публиката)' }), face),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '🧭 Измери с компаса', onclick: () => compassFace(s, () => openSun()) }),
      el('button', { class: 'btn', text: '📍 Моето място', onclick: () => {
        if (!navigator.geolocation) return toast('Няма достъп до местоположението');
        navigator.geolocation.getCurrentPosition((pos) => { s.lat = +pos.coords.latitude.toFixed(4); s.lon = +pos.coords.longitude.toFixed(4); toast('Местоположението е взето'); openSun(); },
          () => toast('Разреши достъп до местоположението'), { timeout: 10000 });
      } })),
    el('p', { class: 'hint', text: `Място: ${s.lat}, ${s.lon} (по подразбиране София)` }),
    info);
  upd();
}
const COMPASS = [['Север', 0], ['Североизток', 45], ['Изток', 90], ['Югоизток', 135], ['Юг', 180], ['Югозапад', 225], ['Запад', 270], ['Северозапад', 315]];
const compassName = (a) => COMPASS[Math.round(a / 45) % 8][0];
async function compassFace(s, done) {
  try { if (DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {}
  toast('Застани в публиката, насочи телефона към сцената и задръж…', 4000);
  let got = false;
  const h = (e) => {
    const hd = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null);
    if (hd == null || got) return;
    got = true;
    window.removeEventListener('deviceorientation', h); window.removeEventListener('deviceorientationabsolute', h);
    s.face = Math.round((hd + 180) % 360);
    saveProject(); applyAtmosphere();
    toast(`🧭 Сцената гледа към ${compassName(s.face)} (${s.face}°)`);
    done();
  };
  setTimeout(() => {
    window.addEventListener('deviceorientation', h); window.addEventListener('deviceorientationabsolute', h);
    setTimeout(() => { if (!got) { window.removeEventListener('deviceorientation', h); window.removeEventListener('deviceorientationabsolute', h); toast('Компасът не отговаря – избери посоката от списъка'); } }, 6000);
  }, 2500);
}

// ======================= Ток =======================
const powerOf = (it) => (it.params.watt != null && it.params.watt !== '' ? +it.params.watt : defaultWatt(it.kind, it.params));
const SOUND_KINDS = new Set(['linearray', 'speaker', 'wedge', 'desk', 'backline']);
function powerGroup(it) { return LIGHT_KINDS.has(it.kind) ? 'Осветление' : SOUND_KINDS.has(it.kind) ? 'Звук' : it.kind === 'screen' ? 'Видео' : 'Друго'; }
const GEN_SIZES = [10, 15, 20, 30, 45, 60, 80, 100, 150, 200, 250, 300, 400, 500, 650, 800, 1000];
function powerSummary(items = project.items) {
  const list = items.filter((i) => POWER_KINDS.has(i.kind) && powerOf(i) > 0);
  const total = list.reduce((a, i) => a + powerOf(i), 0);
  const groups = new Map();
  for (const i of list) { const g = powerGroup(i); const x = groups.get(g) || { w: 0, n: 0 }; x.w += powerOf(i); x.n++; groups.set(g, x); }
  // разпределяне по 3 фази: звукът отделно от светлината, ако може
  const phases = [{ w: 0, items: new Map() }, { w: 0, items: new Map() }, { w: 0, items: new Map() }];
  const order = [...list].sort((a, b) => powerOf(b) - powerOf(a));
  const soundW = list.filter((i) => powerGroup(i) === 'Звук').reduce((a, i) => a + powerOf(i), 0);
  const separate = soundW > 0 && soundW <= total / 3 * 1.3;
  for (const i of order) {
    let ph;
    if (separate) ph = powerGroup(i) === 'Звук' ? phases[0] : (phases[1].w <= phases[2].w ? phases[1] : phases[2]);
    else ph = phases.reduce((a, b) => (b.w < a.w ? b : a));
    ph.w += powerOf(i); ph.items.set(i.name, (ph.items.get(i.name) || 0) + 1);
  }
  const kva = total / 1000 / 0.8 * 1.25;
  const gen = GEN_SIZES.find((g) => g >= kva) || Math.ceil(kva / 100) * 100;
  const have = items.filter((i) => i.kind === 'generator').reduce((a, i) => a + (i.params.kva || 0), 0);
  return { total, groups, phases, separate, kva, gen, have, list };
}
const amps = (w, v = 230) => w / v / 0.95;
function openPower() {
  const p = powerSummary();
  if (!p.total) return openSheet('⚡ Ток', el('p', { text: 'Няма техника с консумация. Консумацията се задава от ⚙ на всеки уред (има стойности по подразбиране).' }));
  openSheet('⚡ Ток',
    el('p', {}, el('b', { text: `Общо: ${(p.total / 1000).toFixed(1)} kW` }), ` · ≈ ${Math.ceil(amps(p.total / 3))} A на фаза (3 фази) · ≈ ${Math.ceil(amps(p.total))} A на 1 фаза`),
    el('table', { class: 'dtable' }, el('tr', {}, el('th', { text: 'Група' }), el('th', { text: 'Бр.' }), el('th', { text: 'kW' }), el('th', { text: 'A (1ф)' })),
      [...p.groups.entries()].map(([g, x]) => el('tr', {}, el('td', { text: g }), el('td', { text: String(x.n) }), el('td', { text: (x.w / 1000).toFixed(1) }), el('td', { text: String(Math.ceil(amps(x.w))) })))),
    el('h3', { text: 'Разпределение по фази (400V)' }),
    el('table', { class: 'dtable' }, p.phases.map((ph, k) => el('tr', {},
      el('td', { text: `L${k + 1}` }), el('td', { class: 'ms', text: `${Math.ceil(amps(ph.w))} A` }),
      el('td', { text: [...ph.items.entries()].map(([n, c]) => `${c}× ${n}`).join(', ') || '–' })))),
    el('p', { class: 'hint', text: p.separate ? 'Звукът е на отделна фаза (L1) – по-малко бръмчене и смущения от осветлението.' : 'Звукът е голям товар и е разпределен на няколко фази – използвай отделни разпределители за звук и светлина.' }),
    el('h3', { text: 'Агрегат' }),
    el('p', {}, `Нужен: ≈ ${Math.ceil(p.kva)} kVA (с 25% резерв) → препоръка `, el('b', { text: `${p.gen} kVA` })),
    p.have ? el('p', { text: p.have >= p.kva ? `✓ Агрегатите в проекта (${p.have} kVA) стигат.` : `⚠ Агрегатите в проекта (${p.have} kVA) не стигат!`, style: p.have >= p.kva ? 'color:#7ee29a' : 'color:#ff8a8a' }) : null,
    el('p', { class: 'hint', text: 'Стойностите са приблизителни (максимална консумация). Точната консумация на уред се въвежда от ⚙ → „Консумация (W)“.' }));
}

// ======================= Канали: input list и stage plot =======================
function inputRows(items = project.items) {
  const rows = [];
  for (const it of items) {
    if (it.kind === 'mic') rows.push({ it, ch: it.params.ch || 0, src: it.params.src || '', dev: it.params.mic || '', stand: { tall: 'висока с рамо', short: 'ниска с рамо', straight: 'права', none: 'клипс' }[it.params.stand] || '', p48: it.params.p48, note: it.params.note || '' });
    if (it.kind === 'di') {
      rows.push({ it, ch: it.params.ch || 0, src: (it.params.src || 'DI') + (it.params.stereo ? ' L' : ''), dev: 'DI', stand: '', p48: it.params.p48, note: it.params.note || '' });
      if (it.params.stereo) rows.push({ it, ch: it.params.ch ? it.params.ch + 1 : 0, src: (it.params.src || 'DI') + ' R', dev: 'DI', stand: '', p48: it.params.p48, note: '' });
    }
  }
  return rows.sort((a, b) => (a.ch || 999) - (b.ch || 999));
}
function monitorRows(items = project.items) {
  return items.filter((i) => i.kind === 'wedge').sort((a, b) => (a.params.mix || 99) - (b.params.mix || 99));
}
function renumberInputs() {
  pushUndo();
  const ins = project.items.filter((i) => i.kind === 'mic' || i.kind === 'di')
    .sort((a, b) => (a.params.ch || 999) - (b.params.ch || 999) || a.p[0] - b.p[0]);
  let ch = 1;
  for (const it of ins) { it.params.ch = ch; ch += it.kind === 'di' && it.params.stereo ? 2 : 1; syncItem(it); }
  let mix = 1;
  for (const w of monitorRows()) { w.params.mix = mix++; syncItem(w); }
  saveProject();
}
function openChannels() {
  const rows = inputRows();
  const dup = new Set(), seen = new Set();
  for (const r of rows) if (r.ch) { if (seen.has(r.ch)) dup.add(r.ch); seen.add(r.ch); }
  const mons = monitorRows();
  openSheet('🎤 Канали / stage plot',
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: '🥁 Добави група (шаблон)', onclick: openBandBuilder }),
      el('button', { class: 'btn', text: '📄 Stage plot (PDF)', onclick: () => openReport('plot') }),
      rows.length ? el('button', { class: 'btn', text: '🔢 Номерирай наново', onclick: () => { renumberInputs(); openChannels(); } }) : null),
    el('p', { class: 'hint', text: 'Микрофони, DI и монитори се добавят от „Техника“ → „Група / канали“. Номерът на канала се сменя от ⚙. Докосни ред, за да намериш обекта.' }),
    dup.size ? el('p', { text: `⚠ Повтарящи се канали: ${[...dup].join(', ')}`, style: 'color:#ff8a8a' }) : null,
    el('h3', { text: `Input list (${rows.length})` }),
    rows.length ? el('table', { class: 'dtable' },
      el('tr', {}, el('th', { text: 'Ch' }), el('th', { text: 'Източник' }), el('th', { text: 'Mic/DI' }), el('th', { text: 'Стойка' }), el('th', { text: '48V' })),
      rows.map((r) => el('tr', { onclick: () => { closeSheet(); select(r.it.uid); } },
        el('td', { class: 'ms', text: r.ch ? String(r.ch) : '–' }), el('td', { text: r.src }), el('td', { text: r.dev }), el('td', { text: r.stand }), el('td', { text: r.p48 ? '✓' : '' }))))
      : el('p', { text: 'Още няма канали.' }),
    el('h3', { text: `Монитори (${mons.length})` }),
    mons.length ? el('table', { class: 'dtable' }, mons.map((w) => el('tr', { onclick: () => { closeSheet(); select(w.uid); } },
      el('td', { class: 'ms', text: w.params.mix ? `MIX ${w.params.mix}` : '–' }), el('td', { text: w.params.who || '' }), el('td', { text: w.name })))) : el('p', { class: 'hint', text: 'Няма монитори.' }));
}
// Шаблон за група върху сцената
function stageFrame() {
  const b = new THREE.Box3();
  for (const it of project.items) if (it.kind === 'deck' && objs.has(it.uid)) b.union(solidBox(objs.get(it.uid)));
  if (b.isEmpty()) { const t = orbit.target; return { cx: Math.round(t.x), cz: Math.round(t.z), W: 8, D: 6, y: 0 }; }
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  return { cx: c.x, cz: c.z, W: s.x, D: s.z, y: b.max.y };
}
function openBandBuilder() {
  const o = openBandBuilder.last || (openBandBuilder.last = { drums: true, riser: true, bass: true, gtr: 2, keys: true, vox: 3, wedges: true });
  const chk = (label, key) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: o[key], onchange: (e) => { o[key] = e.target.checked; } }), ' ' + label);
  const num = (label, key, max) => el('label', { class: 'field' }, el('span', { text: label }),
    el('select', { onchange: (e) => { o[key] = +e.target.value; } }, Array.from({ length: max + 1 }, (_, i) => el('option', { value: i, text: String(i), selected: o[key] === i }))));
  const f = stageFrame();
  openSheet('🥁 Група на сцената',
    el('p', { class: 'hint', text: f.y ? `Поставя се върху подиума (${fmt(f.W)} × ${fmt(f.D)} м, h ${fmt(f.y)} м), с номера на каналите и мониторите.` : 'Няма подиум – групата се поставя на земята в центъра на изгледа (8 × 6 м).' }),
    chk('Барабани (8 канала)', 'drums'), chk('Барабанен райзър 2×2 м', 'riser'), chk('Бас (DI + усилвател)', 'bass'), chk('Клавир (стерео DI)', 'keys'),
    el('div', { class: 'grid3' }, num('Китари', 'gtr', 3), num('Вокали', 'vox', 5)),
    chk('Монитори (wedge) за всеки', 'wedges'),
    el('div', { class: 'btnrow' }, el('button', { class: 'btn primary', text: 'Добави групата', onclick: () => {
      const items = bandItems(o, f);
      closeSheet(); addItems(items, { center: false, msg: `Добавена група: ${inputRows(items).length} канала` }); setView('3d');
    } })));
}
function bandItems(o, f) {
  const out = [];
  let ch = 1, mix = 1;
  const W = Math.max(4, f.W), D = Math.max(3, f.D);
  const P = (x, z, y = 0) => [r3(f.cx + x), r3(f.y + y), r3(f.cz + z)];
  const yawTo = (x, z, tx, tz) => Math.round(Math.atan2(tx - x, tz - z) / DEG);
  const add = (kind, name, params, x, z, y = 0, yaw = 0) => { out.push({ kind, name, params, p: P(x, z, y), r: [0, yaw, 0] }); return out.at(-1); };
  const mic = (src, m, stand, x, z, tx, tz, y = 0, p48 = false) => add('mic', `Микрофон ${src}`, { ch: ch++, src, mic: m, stand, p48, note: '' }, x, z, y, tx == null ? 180 : yawTo(x, z, tx, tz));
  const wedge = (who, x, z) => { if (o.wedges) add('wedge', 'Монитор wedge 12"', { w: 0.55, h: 0.35, d: 0.45, mix: mix++, who }, x, z, 0, 0); };
  const back = -D / 2 + 1.3;
  if (o.drums) {
    let dy = 0;
    if (o.riser) { add('deck', 'Барабанен райзър 2×2 м, h=0.4', { w: 2, d: 2, h: 0.4, skirt: true, color: '#2a2a2a' }, 0, back); dy = 0.4; }
    const dz = back + 0.1;
    add('backline', 'Барабани', { type: 'drums', label: '' }, 0, dz, dy);
    mic('Kick', 'Beta 52', 'short', 0, dz + 0.95, 0, dz + 0.35, dy);
    mic('Snare', 'SM57', 'short', -0.75, dz + 0.55, -0.35, dz + 0.15, dy);
    mic('Hi-Hat', 'SM81', 'tall', -1.05, dz - 0.05, -0.55, dz - 0.35, dy, true);
    mic('Tom 1', 'e604', 'none', -0.15, dz + 0.2, null, null, dy + 0.9);
    mic('Tom 2', 'e604', 'none', 0.2, dz + 0.2, null, null, dy + 0.9);
    mic('Floor', 'e604', 'none', 0.62, dz + 0.32, null, null, dy + 0.62);
    mic('OH L', 'C414', 'tall', -0.95, dz - 0.75, -0.3, dz, dy, true);
    mic('OH R', 'C414', 'tall', 0.95, dz - 0.75, 0.3, dz, dy, true);
    wedge('Барабани', 0.9, dz + 0.6);
  }
  if (o.bass) {
    const x = -W * 0.3;
    add('backline', 'Бас усилвател', { type: 'bassamp', label: '' }, x, back);
    add('di', 'DI кутия Бас', { ch: ch++, src: 'Бас', stereo: false, p48: true, note: '' }, x + 0.5, back + 0.4);
    wedge('Бас', x, back + 1.3);
  }
  for (let g = 0; g < (o.gtr || 0); g++) {
    const x = [W * 0.3, W * 0.16, -W * 0.16][g];
    add('backline', 'Китарен усилвател', { type: 'gtramp', label: '' }, x, back);
    mic(`Китара ${g + 1}`, 'SM57', 'short', x, back + 0.6, x, back);
    wedge(`Китара ${g + 1}`, x, back + 1.6);
  }
  if (o.keys) {
    const x = -W * 0.36, z = Math.min(back + 2.2, D / 2 - 2);
    add('backline', 'Клавир на стойка', { type: 'keys', label: '' }, x, z, 0, 30);
    add('di', 'DI стерео Клавир', { ch, src: 'Клавир', stereo: true, p48: true, note: '' }, x - 0.3, z - 0.7); ch += 2;
    wedge('Клавир', x + 0.25, z + 0.9);
  }
  const vx = [0, W * 0.28, -W * 0.28, W * 0.14, -W * 0.14];
  for (let v = 0; v < (o.vox || 0); v++) {
    const x = vx[v], z = D / 2 - 1.1;
    mic(v === 0 ? 'Вокал' : `Беквокал ${v}`, 'SM58', 'straight', x, z, null, null);
    wedge(v === 0 ? 'Вокал' : `Беквокал ${v}`, x, D / 2 - 0.35);
  }
  return out;
}

// ======================= Сравнение на варианти =======================
function openCompare(aId, bId) {
  syncActiveVariant();
  const vs = project.variants;
  if (vs.length < 2) return openSheet('Сравни варианти', el('p', { text: 'Има само един вариант. Създай втори от „+“ до A горе вляво.' }));
  const A = vs.find((v) => v.id === aId) || vs[0], B = vs.find((v) => v.id === bId) || vs.find((v) => v !== A);
  const cnt = (items) => { const m = new Map(); for (const i of items) if (!VENUE_KINDS.has(i.kind) && !['cable', 'note'].includes(i.kind)) m.set(i.name, (m.get(i.name) || 0) + 1); return m; };
  const ca = cnt(A.items), cb = cnt(B.items);
  const same = (n) => (ca.get(n) || 0) === (cb.get(n) || 0);
  const names = [...new Set([...ca.keys(), ...cb.keys()])].sort((x, y) => same(x) - same(y) || x.localeCompare(y, 'bg'));
  const pa = powerSummary(A.items), pb = powerSummary(B.items);
  const people = (items) => items.filter((i) => i.kind === 'zone').reduce((a, i) => a + zonePeople(i.params), 0);
  const sel = (cur, fn) => el('select', { onchange: (e) => fn(e.target.value) }, vs.map((v) => el('option', { value: v.id, text: v.name, selected: v === cur })));
  const diffCell = (x, y) => { const d = y - x; return el('td', { text: d ? (d > 0 ? '+' + d : String(d)) : '', style: d > 0 ? 'color:#7ee29a' : d < 0 ? 'color:#ff8a8a' : '' }); };
  openSheet('Сравни варианти',
    el('div', { class: 'grid3' }, el('label', { class: 'field' }, el('span', { text: 'Вариант 1' }), sel(A, (id) => openCompare(id, B.id))),
      el('label', { class: 'field' }, el('span', { text: 'Вариант 2' }), sel(B, (id) => openCompare(A.id, id)))),
    el('table', { class: 'dtable' },
      el('tr', {}, el('th', { text: 'Техника' }), el('th', { text: A.name }), el('th', { text: B.name }), el('th', { text: 'Разлика' })),
      names.map((n) => el('tr', { style: (ca.get(n) || 0) !== (cb.get(n) || 0) ? 'background:rgba(255,176,32,0.08)' : '' },
        el('td', { text: n }), el('td', { text: String(ca.get(n) || 0) }), el('td', { text: String(cb.get(n) || 0) }), diffCell(ca.get(n) || 0, cb.get(n) || 0))),
      el('tr', {}, el('td', {}, el('b', { text: 'Ток (kW)' })), el('td', { text: (pa.total / 1000).toFixed(1) }), el('td', { text: (pb.total / 1000).toFixed(1) }), el('td', { text: ((pb.total - pa.total) / 1000).toFixed(1) })),
      el('tr', {}, el('td', {}, el('b', { text: 'Брой обекти' })), el('td', { text: String(A.items.length) }), el('td', { text: String(B.items.length) }), diffCell(A.items.length, B.items.length)),
      people(A.items) || people(B.items) ? el('tr', {}, el('td', {}, el('b', { text: 'Публика' })), el('td', { text: String(people(A.items)) }), el('td', { text: String(people(B.items)) }), diffCell(people(A.items), people(B.items))) : null),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: `Покажи ${A.name}`, onclick: () => { closeSheet(); switchVariant(A.id); } }),
      el('button', { class: 'btn', text: `Покажи ${B.name}`, onclick: () => { closeSheet(); switchVariant(B.id); } })));
}

// ======================= Списък за товарене =======================
function loadingLines() {
  const g = equipmentGroups();
  const lines = g.list.map(([n, c]) => ({ key: n, text: n, c }));
  if (g.cables) lines.push({ key: '__cables', text: `Кабели (трасета, общо ≈ ${fmt(g.cableLen)} м)`, c: g.cables });
  return lines;
}
function openLoading() {
  const lc = project.loadCheck || (project.loadCheck = {});
  const lines = loadingLines();
  const done = (k) => lines.filter((l) => lc[l.key]?.[k]).length;
  const box = (l, k) => el('input', { type: 'checkbox', checked: !!lc[l.key]?.[k], onchange: (e) => { (lc[l.key] ||= {})[k] = e.target.checked; saveProject(); openLoading(); } });
  openSheet('📦 Списък за товарене',
    el('p', { class: 'hint', text: `Натоварено: ${done('out')}/${lines.length} · Върнато: ${done('back')}/${lines.length}` }),
    lines.length ? el('table', { class: 'dtable load' },
      el('tr', {}, el('th', { text: 'Бр.' }), el('th', { text: 'Техника' }), el('th', { text: 'Тръгва' }), el('th', { text: 'Върнато' })),
      lines.map((l) => el('tr', { class: lc[l.key]?.out && lc[l.key]?.back ? 'ok' : '' },
        el('td', { class: 'ms', text: String(l.c) }), el('td', { text: l.text }), el('td', {}, box(l, 'out')), el('td', {}, box(l, 'back')))))
      : el('p', { text: 'Няма техника.' }),
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn', text: '🖨 Печат', onclick: () => openReport('loading') }),
      el('button', { class: 'btn danger', text: 'Изчисти отметките', onclick: () => { project.loadCheck = {}; saveProject(); openLoading(); } })));
}

// ======================= Подиум по размер =======================
// Открива фермена конструкция (кули) и колко място има между тях
function trussFrame() {
  const bases = project.items.filter((i) => i.kind === 'base');
  const cubes = project.items.filter((i) => i.kind === 'cube');
  const pts = bases.length >= 2 ? bases : cubes;
  if (pts.length < 2) return null;
  const xs = pts.map((i) => i.p[0]), zs = pts.map((i) => i.p[2]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const tw = (cubes[0] || bases[0]).params.width || 0.29;
  const half = tw / 2; // до лицето на кулата (основите са плоски и минават под подиума)
  const goalpost = maxZ - minZ < 0.1;
  return {
    cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, goalpost,
    clearX: maxX - minX - 2 * half, clearZ: goalpost ? Infinity : maxZ - minZ - 2 * half,
    frontZ: maxZ, spanX: maxX - minX, spanZ: maxZ - minZ,
  };
}
const deckPresets = () => LS.get('sp.deckPresets', null) || structuredClone(DEFAULT_DECK_PRESETS);
function openDeckBuilder(init) {
  const frame = trussFrame();
  const o = openDeckBuilder.last || (openDeckBuilder.last = { w: 8, d: 6, h: 1, rotated: false, skirt: true, stairs: true, place: 'view' });
  if (init) Object.assign(o, init);
  if (frame && !init && !openDeckBuilder.placeChosen) o.place = 'truss';
  if (!frame && o.place === 'truss') o.place = 'view';
  const info = el('div', { class: 'hint' });
  const summary = el('pre', { class: 'eqlist' });
  const upd = () => {
    const items = deckStage(o);
    const c = new Map();
    for (const i of items) c.set(i.name, (c.get(i.name) || 0) + 1);
    summary.textContent = [...c.entries()].map(([n, k]) => `${k} × ${n}`).join('\n');
    if (o.place === 'truss' && frame) {
      const gap = (c, v) => (c - v > -0.02 ? Math.max(0, c - v) : c - v); // 2 см толеранс
      const fx = gap(frame.clearX, o.w), fz = frame.goalpost ? 1 : gap(frame.clearZ, o.d);
      info.textContent = fx < 0 || fz < 0
        ? `⚠ Не се побира между кулите: свободно е ${fmt(frame.clearX)}${frame.goalpost ? '' : ` × ${fmt(frame.clearZ)}`} м.`
        : `✓ Побира се. Остават по ${fmt(fx / 2)} м отляво и отдясно${frame.goalpost ? '' : `, по ${fmt(fz / 2)} м отпред и отзад`}.`;
      info.style.color = fx < 0 || fz < 0 ? '#ff8a8a' : '#7ee29a';
    } else { info.textContent = ''; }
  };
  const num = (label, key, step) => numField(label, o[key], (v) => { o[key] = Math.max(0.5, Math.round(v * 2) / 2); if (key === 'h') o.h = Math.max(0.1, Math.round(v * 100) / 100); upd(); }, step);
  const chk = (label, key) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: o[key], onchange: (e) => { o[key] = e.target.checked; upd(); } }), ' ' + label);
  const presets = deckPresets();
  openSheet('Подиум по размер',
    el('p', { class: 'hint', text: 'Напиши размера на сцената – подиумът се сглобява от плочи 2×1 м (и 1×1, ако трябва).' }),
    el('div', { class: 'chips wrap' }, presets.map((pr, i) => el('span', { class: 'chip preset' },
      el('button', { text: pr.name || `${pr.w}×${pr.d} м · h ${pr.h}`, onclick: () => openDeckBuilder({ w: pr.w, d: pr.d, h: pr.h }) }),
      el('button', { class: 'x', text: '✕', title: 'Махни', onclick: () => { const l = deckPresets(); l.splice(i, 1); LS.set('sp.deckPresets', l); openDeckBuilder(); } })))),
    el('div', { class: 'grid3' }, num('Ширина (м)', 'w', 1), num('Дълбочина (м)', 'd', 1), num('Височина (м)', 'h', 0.1)),
    el('div', { class: 'chips wrap' }, el('small', { class: 'hint', text: 'Височина:' }), [0.2, 0.25, 0.4, 0.5, 0.6, 0.8, 1, 1.2].map((h) =>
      el('button', { class: 'chip' + (o.h === h ? ' on' : ''), text: String(h).replace('.', ',') + ' м', onclick: () => openDeckBuilder({ h }) }))),
    chk('Плочите по дълбочина (2 м назад)', 'rotated'), chk('Черна пола (завеса) отстрани', 'skirt'), chk('Стълби отдясно', 'stairs'),
    el('h3', { text: 'Къде да се постави' }),
    el('label', { class: 'check' }, el('input', { type: 'radio', name: 'dplace', checked: o.place === 'view', onchange: () => { o.place = 'view'; openDeckBuilder.placeChosen = true; upd(); } }), ' В центъра на изгледа'),
    el('label', { class: 'check' + (frame ? '' : ' disabled') }, el('input', { type: 'radio', name: 'dplace', disabled: !frame, checked: o.place === 'truss', onchange: () => { o.place = 'truss'; openDeckBuilder.placeChosen = true; upd(); } }),
      frame ? ' Вътре във фермата (центрирано между кулите)' : ' Вътре във фермата (първо добави фермена конструкция)'),
    frame ? el('button', { class: 'btn', text: '📐 Нагласи размера по фермата', onclick: () => {
      const w = Math.max(1, Math.floor(frame.clearX + 0.02));
      const d = frame.goalpost ? o.d : Math.max(1, Math.floor(frame.clearZ + 0.02));
      openDeckBuilder({ w, d, place: 'truss' });
    } }) : null,
    info, summary,
    el('div', { class: 'btnrow' },
      el('button', { class: 'btn primary', text: 'Добави подиума', onclick: () => {
        let items = deckStage(o);
        if (o.place === 'truss' && frame) {
          items = items.map((it) => ({ ...it, p: [r3(it.p[0] + frame.cx), it.p[1], r3(it.p[2] + frame.cz)] }));
          closeSheet(); addItems(items, { center: false, msg: `Подиум ${o.w}×${o.d} м е поставен във фермата` });
        } else { closeSheet(); addItems(items, { msg: `Подиум ${o.w}×${o.d} м е добавен` }); }
        setView('3d');
      } }),
      el('button', { class: 'btn', text: '☆ Запази като готов', onclick: () => {
        const l = deckPresets();
        if (!l.some((x) => x.w === o.w && x.d === o.d && x.h === o.h)) { l.push({ w: o.w, d: o.d, h: o.h }); LS.set('sp.deckPresets', l); }
        toast('Запазено в готовите'); openDeckBuilder();
      } })));
  upd();
}

// ======================= Отчет / PDF =======================
const SITE_KINDS = new Set(['cable', 'note', 'desk', 'person', 'fence', 'tent', 'generator', 'toilet', 'bar']);
function equipmentGroups() {
  const counts = new Map();
  let cables = 0, cableLen = 0, people = 0;
  const notes = [];
  for (const i of project.items) {
    if (i.kind === 'cable') { cables++; cableLen += cableLength(i.params); continue; }
    if (i.kind === 'zone') { people += zonePeople(i.params); continue; }
    if (i.kind === 'note') { notes.push(i.params.text); continue; }
    if (VENUE_KINDS.has(i.kind)) continue;
    counts.set(i.name, (counts.get(i.name) || 0) + 1);
  }
  const list = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'bg'));
  return { list, cables, cableLen, people, notes };
}
function equipmentText() {
  const g = equipmentGroups();
  const lines = g.list.map(([n, c]) => `${c} × ${n}`);
  if (g.cables) lines.push(`${g.cables} × кабелно трасе, общо ≈ ${fmt(g.cableLen)} м`);
  return lines.join('\n');
}
function equipmentBox() {
  const b = new THREE.Box3();
  // сцената: без мястото, кабели, бележки, FOH/маси и фигури за мащаб
  for (const it of project.items) if (!VENUE_KINDS.has(it.kind) && !SITE_KINDS.has(it.kind) && objs.has(it.uid)) b.union(solidBox(objs.get(it.uid)));
  return b;
}
function withCleanView(fn) {
  const vis = [selBox.visible, tc.getHelper().visible, draftGroup.visible];
  selBox.visible = false; tc.getHelper().visible = false; draftGroup.visible = false;
  try { return fn(); } finally { [selBox.visible, tc.getHelper().visible, draftGroup.visible] = vis; }
}
function renderOrtho(kind, W = 1400, region = null) {
  const all = region || contentBox();
  const eq = region ? new THREE.Box3() : equipmentBox();
  const b = all.clone();
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const m = region ? 0.8 : 2.5;
  let halfW, halfH, cam;
  if (kind === 'top') {
    halfW = s.x / 2 + m; halfH = s.z / 2 + m;
  } else {
    halfW = s.x / 2 + m; halfH = s.y / 2 + m;
  }
  const aspect = halfW / halfH;
  const H = Math.round(Math.min(W / aspect, W * 1.3));
  const Wr = Math.round(H * aspect);
  cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 1000);
  if (kind === 'top') { cam.up.set(0, 0, -1); cam.position.set(c.x, b.max.y + 100, c.z); cam.lookAt(c.x, 0, c.z); }
  else { cam.position.set(c.x, c.y, b.max.z + 100); cam.lookAt(c.x, c.y, c.z); }
  cam.updateProjectionMatrix();
  const size = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio();
  const out = document.createElement('canvas');
  out.width = Wr; out.height = H;
  const ctx = out.getContext('2d');
  withCleanView(() => {
    const fogWas = scene.fog; scene.fog = null;
    const hidden = [];
    if (kind === 'top') itemsGroup.traverse((o) => { if (o.userData.isBeam && o.visible) { o.visible = false; hidden.push(o); } });
    renderer.setPixelRatio(1); renderer.setSize(Wr, H, false);
    renderer.render(scene, cam);
    ctx.drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
    scene.fog = fogWas;
    for (const o of hidden) o.visible = true;
  });
  // мащабиране свят → пиксели
  const toPx = (x, yOrZ) => kind === 'top'
    ? [((x - (c.x - halfW)) / (2 * halfW)) * Wr, ((yOrZ - (c.z - halfH)) / (2 * halfH)) * H]
    : [((x - (c.x - halfW)) / (2 * halfW)) * Wr, (((c.y + halfH) - yOrZ) / (2 * halfH)) * H];
  const ppm = Wr / (2 * halfW);
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffd400'; ctx.fillStyle = '#ffd400';
  const fs = Math.round(Math.max(26, Wr / 34));
  ctx.font = `bold ${fs}px -apple-system, system-ui, sans-serif`;
  ctx.lineWidth = Math.max(3, fs / 9); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const dim = (a, b, text, off) => {
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p[0], p[1], fs / 5, 0, 7); ctx.fill(); }
    const mx = (a[0] + b[0]) / 2 + off[0], my = (a[1] + b[1]) / 2 + off[1];
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.75)';
    const w = ctx.measureText(text).width + fs * 0.6; ctx.fillRect(mx - w / 2, my - fs * 0.75, w, fs * 1.5);
    ctx.restore(); ctx.fillText(text, mx, my);
  };
  if (!eq.isEmpty()) {
    if (kind === 'top') {
      const y = toPx(0, eq.max.z)[1] + fs * 1.3, x = toPx(eq.max.x, 0)[0] + fs * 1.3;
      dim([toPx(eq.min.x, 0)[0], y], [toPx(eq.max.x, 0)[0], y], `${fmt(eq.max.x - eq.min.x)} м`, [0, 0]);
      dim([x, toPx(0, eq.min.z)[1]], [x, toPx(0, eq.max.z)[1]], `${fmt(eq.max.z - eq.min.z)} м`, [0, 0]);
    } else {
      const y = toPx(0, 0)[1] + fs * 1.2, x = toPx(eq.max.x, 0)[0] + fs * 1.6;
      dim([toPx(eq.min.x, 0)[0], y], [toPx(eq.max.x, 0)[0], y], `${fmt(eq.max.x - eq.min.x)} м`, [0, 0]);
      dim([x, toPx(0, 0)[1]], [x, toPx(0, eq.max.y)[1]], `${fmt(eq.max.y)} м`, [0, 0]);
    }
  }
  // мащабна линия 5 м
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
  const sx = 30, sy = region ? 40 : H - 30;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 5 * ppm, sy); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillText('5 м', sx + 5 * ppm + 10, sy);
  if (kind === 'top') { ctx.textAlign = 'center'; ctx.fillText('▼ публика ▼', Wr / 2, H - 24); }
  return out.toDataURL('image/jpeg', 0.9);
}
function reportShell(title, sub, ...body) {
  const rep = $('#report');
  rep.replaceChildren(
    el('div', { class: 'rep-bar noprint' },
      el('button', { class: 'btn primary', text: '🖨 Печат / PDF', onclick: () => window.print() }),
      el('button', { class: 'btn', text: '✕ Затвори', onclick: () => { rep.hidden = true; } })),
    el('div', { class: 'rep-page' }, el('h1', { text: title }), el('p', { class: 'rep-sub', text: sub }), ...body));
  rep.hidden = false;
  rep.scrollTop = 0;
}
function inputTable(rows) {
  return el('table', {}, el('tr', {}, el('th', { text: 'Ch' }), el('th', { text: 'Източник' }), el('th', { text: 'Mic / DI' }), el('th', { text: 'Стойка' }), el('th', { text: '48V' }), el('th', { text: 'Бележка' })),
    rows.map((r) => el('tr', {}, el('td', { class: 'num', text: r.ch ? String(r.ch) : '–' }), el('td', { text: r.src }), el('td', { text: r.dev }), el('td', { text: r.stand }), el('td', { text: r.p48 ? '✓' : '' }), el('td', { text: r.note }))));
}
function monitorTable(mons) {
  return el('table', {}, mons.map((w) => el('tr', {}, el('td', { class: 'num', text: w.params.mix ? `MIX ${w.params.mix}` : '–' }), el('td', { text: w.params.who || '' }), el('td', { text: w.name }))));
}
function powerBlock() {
  const p = powerSummary();
  if (!p.total) return null;
  return el('div', {}, el('h2', { text: 'Ток' }),
    el('p', { text: `Общо ≈ ${(p.total / 1000).toFixed(1)} kW · ≈ ${Math.ceil(amps(p.total / 3))} A на фаза · агрегат ${p.gen} kVA` }),
    el('table', {}, p.phases.map((ph, k) => el('tr', {}, el('td', { class: 'num', text: `L${k + 1}` }), el('td', { text: `${Math.ceil(amps(ph.w))} A` }),
      el('td', { text: [...ph.items.entries()].map(([n, c]) => `${c}× ${n}`).join(', ') })))));
}
function openReport(mode) {
  closeSheet(); deselect();
  const date = new Date().toLocaleDateString('bg-BG');
  if (mode === 'plot') {
    const b = new THREE.Box3();
    for (const it of project.items) if (['deck', 'mic', 'di', 'backline', 'wedge', 'stairs'].includes(it.kind) && objs.has(it.uid)) b.union(solidBox(objs.get(it.uid)));
    if (b.isEmpty()) return toast('Няма сцена и канали за stage plot');
    b.max.y = Math.max(b.max.y, 3);
    const plot = renderOrtho('top', 1400, b);
    return reportShell(`${project.name} – Stage plot`, date,
      el('img', { src: plot }), el('h2', { text: 'Input list' }), inputTable(inputRows()),
      monitorRows().length ? el('div', {}, el('h2', { text: 'Монитори' }), monitorTable(monitorRows())) : null);
  }
  if (mode === 'loading') {
    const lc = project.loadCheck || {};
    return reportShell(`${project.name} – Товарене`, date,
      el('table', {}, el('tr', {}, el('th', { text: 'Бр.' }), el('th', { text: 'Техника' }), el('th', { text: 'Тръгва' }), el('th', { text: 'Върнато' })),
        loadingLines().map((l) => el('tr', {}, el('td', { class: 'num', text: String(l.c) }), el('td', { text: l.text }), el('td', { text: lc[l.key]?.out ? '☑' : '☐' }), el('td', { text: lc[l.key]?.back ? '☑' : '☐' })))));
  }
  const g = equipmentGroups();
  const eq = equipmentBox(), es = eq.getSize(new THREE.Vector3());
  const top = renderOrtho('top'), front = renderOrtho('front');
  const persp = withCleanView(() => snapshotDataURL(1400));
  const v = activeVariant();
  const rep = $('#report');
  rep.replaceChildren(
    el('div', { class: 'rep-bar noprint' },
      el('button', { class: 'btn primary', text: '🖨 Печат / PDF', onclick: () => window.print() }),
      el('button', { class: 'btn', text: '📤 Сподели плана (снимка)', onclick: () => shareDataUrl(top, 'plan-otgore.jpg') }),
      el('button', { class: 'btn', text: '✕ Затвори', onclick: () => { rep.hidden = true; } })),
    el('div', { class: 'rep-page' },
      el('h1', { text: project.name }),
      el('p', { class: 'rep-sub', text: `Вариант ${v?.name || ''} · ${new Date().toLocaleDateString('bg-BG')}` }),
      !eq.isEmpty() ? el('p', { text: `Общ размер на техниката: ${fmt(es.x)} × ${fmt(es.z)} м, височина ${fmt(eq.max.y)} м` }) : null,
      g.people ? el('p', { text: `Капацитет на зоните за публика: ≈ ${g.people} души` }) : null,
      el('h2', { text: 'Изглед отгоре' }), el('img', { src: top }),
      el('h2', { text: 'Изглед отпред' }), el('img', { src: front }),
      el('h2', { text: '3D изглед' }), el('img', { src: persp }),
      el('h2', { text: 'Списък с техника' }),
      el('table', {}, g.list.map(([n, c]) => el('tr', {}, el('td', { class: 'num', text: String(c) }), el('td', { text: n }))),
        g.cables ? el('tr', {}, el('td', { class: 'num', text: String(g.cables) }), el('td', { text: `кабелни трасета, общо ≈ ${fmt(g.cableLen)} м (с резерв)` })) : null),
      delayRows().length ? el('div', {}, el('h2', { text: `Delay настройки (${project.settings.temp ?? 20} °C)` }),
        el('table', {}, delayRows().map(({ it, dl }) => el('tr', {}, el('td', { text: it.name }), el('td', { text: `${dl.ms.toFixed(1)} ms` }), el('td', { text: `${fmt(dl.d)} м до ${dl.ref.name}` }))))) : null,
      inputRows().length ? el('div', {}, el('h2', { text: 'Input list' }), inputTable(inputRows())) : null,
      monitorRows().some((w) => w.params.mix > 0) ? el('div', {}, el('h2', { text: 'Монитори' }), monitorTable(monitorRows())) : null,
      powerBlock(),
      g.notes.length ? el('div', {}, el('h2', { text: 'Бележки' }), el('ul', {}, g.notes.map((n) => el('li', { text: n })))) : null,
      project.measures.length ? el('div', {}, el('h2', { text: 'Мерки' }), el('ul', {}, project.measures.map((m) => el('li', {
        text: `${fmt(new THREE.Vector3().fromArray(m.a).distanceTo(new THREE.Vector3().fromArray(m.b)))} м`,
      })))) : null),
  );
  rep.hidden = false;
  rep.scrollTop = 0;
}
async function shareDataUrl(dataUrl, name) {
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: project.name }); } catch {} }
  else el('a', { href: dataUrl, download: name }).click();
}

// ======================= Споделяне =======================
function b64urlEncode(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}
function shareableData() {
  syncActiveVariant();
  const { name, variants, activeVariant: av, measures, settings } = project;
  return { v: 1, name, variants, activeVariant: av, measures, settings, colorScenes: project.colorScenes, loadCheck: project.loadCheck };
}
async function shareLink() {
  const data = b64urlEncode(deflateSync(strToU8(JSON.stringify(shareableData())), { level: 9 }));
  const url = location.origin + location.pathname + '#p=' + data;
  if (url.length > 60000) toast('Проектът е голям – по-добре прати файл', 4000);
  if (navigator.share) { try { await navigator.share({ title: project.name, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Линкът е копиран'); } catch { prompt('Копирай линка:', url); }
}
async function shareFile() {
  const file = new File([JSON.stringify(shareableData())], (project.name || 'proekt') + '.json', { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: project.name }); return; } catch {} }
  exportProject();
}
function checkHashImport() {
  if (!location.hash.startsWith('#p=')) return false;
  try {
    const data = JSON.parse(strFromU8(inflateSync(b64urlDecode(location.hash.slice(3)))));
    history.replaceState(null, '', location.pathname);
    if (!confirm(`Отвори споделения проект „${data.name}“? (запазва се като нов проект)`)) return false;
    saveNow?.();
    loadProject({ ...newProject(), ...data, id: uid(), items: undefined });
    toast('Споделеният проект е отворен');
    return true;
  } catch (e) {
    console.error(e);
    toast('Линкът не може да се прочете');
    return false;
  }
}

// ======================= Камера =======================
let mainPaused = false;
function cameraCtx() {
  return {
    THREE, scene, renderer, el, toast, fmt,
    get project() { return project; },
    objs, itemsGroup,
    contentBox, equipmentBox,
    pauseMain(on) { mainPaused = on; },
    hideForLive(on) {
      if (on) { this._env = scene.environment; scene.environment = null; } else if (this._env) scene.environment = this._env;
      ground.visible = !on; grid.visible = on ? false : project.settings.grid;
      venueRoot.visible = on ? false : project.venue.visible !== false;
      scene.background = on ? null : new THREE.Color(project.settings.night ? '#06070b' : '#1d2128');
      scene.fog = on ? null : new THREE.Fog(scene.background, 60, 160);
      selBox.visible = false; tc.getHelper().visible = !on && !!tc.object; measuresGroup.visible = !on; coverageGroup.visible = !on;
      for (const it of project.items) { const o = objs.get(it.uid); if (o && VENUE_KINDS.has(it.kind)) o.visible = !on; }
      if (!on) applyAtmosphere();
    },
    addItems(list) { addItems(list, { center: false }); },
    addMeasure(a, b) { project.measures.push({ id: uid(), a, b }); rebuildMeasures(); saveProject(); },
    done() { resize(); setView('3d'); },
  };
}

// ======================= Проект: зареждане =======================
async function loadProject(p) {
  project = p;
  project.settings = { ...DEFAULT_SETTINGS, ...(p.settings || {}) };
  if (project.settings.coverage === true) project.settings.coverage = 'fan';
  project.colorScenes = p.colorScenes || [];
  project.loadCheck = p.loadCheck || {};
  if (show) { show = null; if ($('#showBar')) $('#showBar').hidden = true; }
  if (!Array.isArray(project.variants) || !project.variants.length) {
    project.variants = [{ id: uid(), name: 'A', items: project.items || [] }];
    project.activeVariant = project.variants[0].id;
  }
  const av = project.variants.find((v) => v.id === project.activeVariant) || project.variants[0];
  project.activeVariant = av.id;
  project.items = av.items;
  project.venue = { ...newProject().venue, ...(p.venue || {}) };
  project.measures = p.measures || [];
  undoStack.length = 0; redoStack.length = 0; updateUndoButtons();
  deselect(); setMode('select');
  $('#pname').textContent = project.name;
  grid.visible = project.settings.grid;
  applyAtmosphere();
  renderVariantBar();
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
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  setView(b.dataset.view);
  if (b.dataset.view === 'audience') { setMode('seat'); toast('Докосни място в публиката, за да видиш сцената оттам', 3000); }
  else if (mode === 'seat') setMode('select');
}));
$('#btnNight').addEventListener('click', () => setNight(!project.settings.night));
$('#btnZoomIn').addEventListener('click', () => zoomBy(0.75));
$('#btnZoomOut').addEventListener('click', () => zoomBy(1.33));
$('#btnCoverage').addEventListener('click', () => {
  const c = project.settings.coverage;
  const next = !c ? 'spl' : c === 'spl' ? 'fan' : false;
  setCoverage(next);
  if (next && !coverageGroup.children.length) return;
  toast(next === 'fan' ? '🔊 Посоки на колоните (натисни пак за изключване)' : next === 'spl' ? '🔊 Цветна карта на звука – докосни земята за dB (натисни пак за посоките)' : 'Звукът е скрит', 3200);
});
$('#btnColors').addEventListener('click', () => openColors());
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) removeItem(itemById(selectedId));
  else if (e.key === 'Escape') { deselect(); setMode('select'); closeSheet(); }
});

// ======================= Старт =======================
renderer.setAnimationLoop(() => {
  if (mainPaused) return;
  orbit.update();
  stepShow(performance.now());
  renderer.render(scene, camera);
  updateLabels();
});

{
  const last = LS.get('sp.last', null);
  const data = last && LS.get('sp.project.' + last, null);
  loadProject(data || newProject('Първи проект'));
  if (!checkHashImport() && !data) setTimeout(openHelp, 400);
  window.addEventListener('hashchange', checkHashImport);
}

// за тестове
window.__sp = { get project() { return project; }, cam: camera, orbit, addFromCatalog, addItems, catalog: () => catalog, select, setView, openARSheet, exportUSDZ, objs, setNight, setCoverage, openReport, shareableData, hangOn, startHang, switchVariant, openVariants, TEMPLATES, trussStructure, cameraCtx, trySnap, openDeckBuilder, trussFrame, startShow, stopShow, seatView, openSun, sunInfo, powerSummary, openPower, openChannels, bandItems, stageFrame, inputRows, openCompare, openLoading, pickScreenMedia, applyScreenMedia, idb, get show() { return show; }, selectMany, aimFixtures, splAt, delayRows, toggleLock, rotateGroup, copyGroup, openColors, openDelays, get groupSel() { return groupSel; } };

// офлайн работа
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
}
