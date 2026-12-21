/* Jedna Rzecz — service worker z automatycznymi aktualizacjami.
 *
 * PUBLIKACJA NOWEJ WERSJI: wgraj razem nowy index.html i ten plik sw.js,
 * zmieniając wersję w nazwie cache poniżej (np. jedna-rzecz-v12.1, potem v12).
 * Przeglądarka wykrywa zmianę sw.js, instaluje nową wersję w tle, a aplikacja
 * pokazuje użytkownikowi baner „Jest nowa wersja aplikacji”.
 * Dane użytkownika (localStorage) nie są tu w żaden sposób czyszczone.
 */
const CACHE = 'jedna-rzecz-v12';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon-180.png',
  './favicon-32.png',
  './favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(ASSETS.map((url) =>
        // cache:'reload' omija cache HTTP, żeby do nowego cache trafiły świeże pliki.
        fetch(new Request(url, { cache: 'reload' }))
          .then((response) => { if (response.ok) return cache.put(url, response); })
          .catch(() => {})
      )))
      // Nowa wersja nie czeka na zamknięcie aplikacji — przejmuje od razu,
      // a o odświeżeniu ekranu decyduje użytkownik (baner w aplikacji).
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isNavigation(request, url) {
  return request.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html');
}

function isIcon(url) {
  return /\.(png|ico|svg|jpg|jpeg|webp)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isNavigation(request, url)) {
    // Strona aplikacji: network-first. Po publikacji nowej wersji użytkownik
    // dostaje świeży index.html przy następnym otwarciu, bez reinstalacji.
    // Offline: ostatnia zapisana kopia z cache.
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true })
          .then((hit) => hit || caches.match('./', { ignoreSearch: true })))
    );
    return;
  }

  if (isIcon(url)) {
    // Ikony: cache-first (zmieniają się rzadko, a nazwa cache jest wersjonowana).
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((hit) =>
        hit || fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
      )
    );
    return;
  }

  // Pozostałe pliki (np. manifest): stale-while-revalidate —
  // od razu z cache, w tle pobranie świeżej kopii na następny raz.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      const network = fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
