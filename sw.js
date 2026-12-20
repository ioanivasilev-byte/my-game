// Service worker: кешира приложението, за да работи и без интернет.
// При промяна на файловете смени VERSION, за да се обнови кешът.
const VERSION = 'v5-2';
const CACHE = 'scena3d-' + VERSION;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  "./css/style.css",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/camera.js",
  "./js/catalog.js",
  "./js/main.js",
  "./js/templates.js",
  "./vendor/three/addons/controls/OrbitControls.js",
  "./vendor/three/addons/controls/TransformControls.js",
  "./vendor/three/addons/environments/RoomEnvironment.js",
  "./vendor/three/addons/exporters/USDZExporter.js",
  "./vendor/three/addons/libs/fflate.module.js",
  "./vendor/three/addons/loaders/GLTFLoader.js",
  "./vendor/three/addons/loaders/OBJLoader.js",
  "./vendor/three/addons/loaders/PLYLoader.js",
  "./vendor/three/addons/utils/BufferGeometryUtils.js",
  "./vendor/three/addons/utils/SkeletonUtils.js",
  "./vendor/three/build/three.core.js",
  "./vendor/three/build/three.module.js",
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('scena3d-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Първо мрежата (за да има винаги най-новата версия), при липса на интернет – от кеша.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
