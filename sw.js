const CACHE_NAME = 'squadron-boldface-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/js/storage.js',
  './assets/js/audio.js',
  './assets/js/grading.js',
  './assets/js/question-loader.js',
  './assets/js/exam-engine.js',
  './assets/js/navigation.js',
  './assets/js/anka-renderer.js',
  './assets/js/tactical-modes.js',
  './assets/js/app.js',
  './data/aircraft-index.json',
  './data/ah-64e.json',
  './data/anka-male-uav.json',
  './data/bell-412-ep.json',
  './data/bo-105.json',
  './data/casa-212-200.json',
  './data/fennec-as550.json',
  './data/mi-17v5.json',
  './data/sikorsky-s300c.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
