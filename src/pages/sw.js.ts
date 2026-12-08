import type { APIRoute } from 'astro';

/**
 * The service worker, generated at build time so every deploy gets a new
 * version string; the new worker then clears the previous deploy's caches.
 *
 * - Pages, /events.json and feeds: network first, cached copy when offline.
 * - Hashed build assets (/_astro/*) and icons: cache first.
 */
const VERSION = new Date().toISOString();

const script = `/* Get a GREP on WHEATON service worker, build ${VERSION} */
const VERSION = ${JSON.stringify(VERSION)};
const SHELL_CACHE = 'grep-shell-' + VERSION;
const RUNTIME_CACHE = 'grep-runtime-' + VERSION;
const PRECACHE = ['/', '/es/', '/events.json', '/manifest.webmanifest', '/es/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = (await caches.match(request, { ignoreSearch: request.mode === 'navigate' })) ||
      (fallbackUrl && (await caches.match(fallbackUrl)));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(RUNTIME_CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Offline fallback: the home page in the language being browsed.
    event.respondWith(networkFirst(request, url.pathname.startsWith('/es/') || url.pathname === '/es' ? '/es/' : '/'));
  } else if (url.pathname.startsWith('/_astro/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
`;

export const GET: APIRoute = () =>
  new Response(script, { headers: { 'Content-Type': 'application/javascript; charset=utf-8' } });
