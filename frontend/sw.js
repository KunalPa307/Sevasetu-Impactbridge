const CACHE_NAME = 'sevasetu-impactbridge-v27';
const STATIC_ASSETS = [
  '/css/tokens.css',
  '/css/base.css',
  '/css/components.css',
  '/css/dashboards.css',
  '/css/motion.css',
  '/css/globe3d.css',
  '/css/india-map.css',
  '/css/3d-site.css',
  '/js/api.js',
  '/js/auth.js',
  '/js/i18n.js',
  '/js/ui.js',
  '/js/india-states.js',
  '/js/google-auth.js',
  '/js/motion-engine.js',
  '/js/impact-flow-canvas.js',
  '/js/impact-globe-3d.js',
  '/js/3d-experience.js',
  '/js/map.js',
  '/js/voice-assistant.js',
  '/js/pwa.js',
  '/assets/logo.svg',
  '/assets/google-g.svg',
  '/assets/data/india-districts.geojson',
  '/assets/images/hero-impact.jpg',
  '/assets/images/cause-education.jpg',
  '/assets/images/cause-healthcare.jpg',
  '/assets/images/cause-relief.jpg',
  '/assets/images/cause-environment.jpg',
  '/assets/images/cause-women.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache private role/beneficiary/admin/SOS/auth APIs
  const isPrivateApi = url.pathname.startsWith('/api/auth')
    || url.pathname.startsWith('/api/assistance-requests')
    || url.pathname.startsWith('/api/sos/my')
    || url.pathname.startsWith('/api/sos/manage')
    || url.pathname.startsWith('/api/admin')
    || url.pathname.startsWith('/api/donations/my')
    || url.pathname.startsWith('/api/private-uploads');

  if (isPrivateApi) return;

  // Network-first for APIs, HTML pages, CSS and JS so updates always show immediately
  if (
    url.pathname.startsWith('/api/')
    || request.destination === 'document'
    || url.pathname.endsWith('.html')
    || url.pathname.endsWith('.css')
    || url.pathname.endsWith('.js')
    || url.pathname === '/'
  ) {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-store' }))
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Stale-while-revalidate for static SVG/JPG/JSON assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
