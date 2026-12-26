const CACHE = 'teachflow-shell-v10';
const CORE = [
  './', './index.html', './manifest.webmanifest', './icons/icon.svg',
  './fonts/Geist-Variable.woff2',
  './css/icons.css', './css/styles.css', './css/app.css', './css/forms.css',
  './css/workspace.css', './css/dialogs.css', './css/motion.css', './css/selects.css',
  './css/theme.css', './css/login.css', './css/teachflow.css',
  './js/theme.js', './js/selects.js', './js/motion.js', './js/script.js', './js/sessionFx.js',
  './js/app.js', './js/pwa.js', './js/calc.js', './js/config.js',
  './js/forms.js', './js/schedule.js', './js/store.js', './js/ui.js', './js/util.js',
  './js/pages/calendar.js', './js/pages/classes.js', './js/pages/dashboard.js',
  './js/pages/results.js', './js/pages/salary.js', './js/pages/income.js', './js/pages/settings.js',
  './js/adapters/firebase.js', './js/adapters/local.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(new Request(request, { cache: 'no-cache' })).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
      return response;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  // Revalidate against server first so CSS/JS updates apply immediately, falling back to cache offline.
  event.respondWith(fetch(new Request(request, { cache: 'no-cache' })).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request)));
});
