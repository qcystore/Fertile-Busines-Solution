/**
 * Lightweight Image-Only Cache-First Service Worker for Fertile Business Solutions Ltd.
 *
 * Scope & Safety:
 * - Intercepts ONLY GET image requests (product photos from /api/img, Cloudinary, Unsplash, /assets/).
 * - NEVER intercepts HTML navigation, JS/CSS bundles, /api/products/*, /api/admin/*, or auth requests.
 * - Enforces an LRU cap of 400 cached images so mobile device storage stays lightweight (~15-25 MB max).
 */

const IMAGE_CACHE_NAME = 'fbs-product-images-v1';
const MAX_CACHED_IMAGES = 400;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('fbs-product-images-') && key !== IMAGE_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableImageRequest(request) {
  if (request.method !== 'GET') return false;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  // Always cache our Edge-proxied product images
  if (url.origin === self.location.origin && url.pathname === '/api/img') {
    return true;
  }

  // Never touch any other API route or non-image asset
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return false;
  }

  // Cache product images from Cloudinary, Unsplash, or local static image assets
  const isKnownImageHost =
    url.hostname === 'res.cloudinary.com' ||
    url.hostname === 'images.unsplash.com';

  const isLocalImageAsset =
    url.origin === self.location.origin &&
    /\.(webp|png|jpe?g|avif|gif|svg)$/i.test(url.pathname);

  return request.destination === 'image' && (isKnownImageHost || isLocalImageAsset);
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const excess = keys.length - maxEntries;
      await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
    }
  } catch {
    // Ignore storage quota / cleanup errors
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!isCacheableImageRequest(request)) {
    return;
  }

  event.respondWith(
    caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) {
        return cachedResponse;
      }

      try {
        const networkResponse = await fetch(request);
        // Store valid 200 responses and opaque cross-origin image responses
        if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
          cache.put(request, networkResponse.clone()).then(() => {
            trimCache(IMAGE_CACHE_NAME, MAX_CACHED_IMAGES);
          }).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        if (cachedResponse) return cachedResponse;
        throw err;
      }
    })
  );
});
