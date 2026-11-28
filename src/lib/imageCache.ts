/**
 * In-memory image load registry & background preloader.
 * Works alongside the Image Service Worker (disk cache) and Vercel Edge CDN (/api/img)
 * so navigating from ProductCard -> ProductPage or switching gallery angles renders in 0ms.
 */

const MAX_MEMORY_ENTRIES = 600;
const loadedImageUrls = new Set<string>();
const preloadingUrls = new Set<string>();

export function markImageLoaded(url: string) {
  if (!url) return;
  if (loadedImageUrls.size >= MAX_MEMORY_ENTRIES) {
    const oldest = loadedImageUrls.values().next().value;
    if (oldest) loadedImageUrls.delete(oldest);
  }
  loadedImageUrls.add(url);
}

export function isImageLoadedInMemory(url: string): boolean {
  return Boolean(url && loadedImageUrls.has(url));
}

/**
 * Quietly preloads an image URL into the browser & Service Worker cache.
 */
export function preloadImageUrl(url: string) {
  if (typeof window === 'undefined' || !url) return;
  if (loadedImageUrls.has(url) || preloadingUrls.has(url)) return;

  preloadingUrls.add(url);
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  img.onload = () => {
    markImageLoaded(url);
    preloadingUrls.delete(url);
  };
  img.onerror = () => {
    preloadingUrls.delete(url);
  };
  img.src = url;
}

/**
 * Registers the lightweight image-only Cache-First Service Worker once in production/browser.
 */
export function registerImageCacheServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/image-cache-sw.js', { scope: '/' })
      .catch(() => {
        // Non-blocking: browsers still fall back to standard HTTP + Vercel Edge CDN cache
      });
  });
}
