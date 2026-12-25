const CACHE = 'daftar-v13';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './base.css',
  './layout.css',
  './components.css',
  './report.css',
  './db.js',
  './calc.js',
  './customers.js',
  './invoices.js',
  './payments.js',
  './reports.js',
  './settings.js',
  './app.js',
  './AL-Mohanad-Extra-Bold.ttf',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      Promise.all(
        ASSETS.map(url =>
          fetch(url, { cache: 'reload' })
            .then(res => { if (res && res.ok) return cache.put(url, res); })
            .catch(() => {})
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
