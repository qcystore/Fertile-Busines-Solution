import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Zap,
  Droplets,
  Waves,
  Wind,
  Gauge,
  Package,
} from 'lucide-react';
import { getEdgeCachedImageUrl, getOptimizedCloudinaryUrl } from '../lib/cloudinary';
import { isImageLoadedInMemory, markImageLoaded } from '../lib/imageCache';

interface ProductImageProps {
  src: string;
  alt: string;
  category?: string;
  brand?: string;
  className?: string;
  containerClassName?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  blurBackground?: boolean;
}

const FALLBACK_CATEGORY_ICONS: Record<string, React.ReactNode> = {
  'Generators & Site Power': <Zap className="w-12 h-12 text-amber-500/80 stroke-[1.5]" />,
  'Water Pumps & Irrigation': <Droplets className="w-12 h-12 text-blue-500/80 stroke-[1.5]" />,
  'Drainage & Submersible Pumps': <Waves className="w-12 h-12 text-blue-600/80 stroke-[1.5]" />,
  'Pressure Washers & Cleaning': <Gauge className="w-12 h-12 text-cyan-600/80 stroke-[1.5]" />,
  'Air Compressors & Pneumatics': <Wind className="w-12 h-12 text-amber-600/80 stroke-[1.5]" />,
};

/**
 * Builds an ordered list of candidate URLs for resilient, multi-layer cached delivery:
 * 1. Vercel Edge CDN + Service Worker cached proxy (/api/img) for our Cloudinary cloud
 * 2. Direct canonical optimized Cloudinary / WebP Unsplash URL
 * 3. Original raw src URL (ultimate safety fallback)
 */
export function buildCachedImageCandidates(srcUrl: string): { src: string; srcSet?: string }[] {
  if (!srcUrl || typeof srcUrl !== 'string') return [];
  const trimmed = srcUrl.trim();
  if (!trimmed) return [];

  const candidates: { src: string; srcSet?: string }[] = [];
  const seen = new Set<string>();
  const pushUnique = (entry: { src: string; srcSet?: string }) => {
    if (entry.src && !seen.has(entry.src)) {
      seen.add(entry.src);
      candidates.push(entry);
    }
  };

  if (trimmed.includes('res.cloudinary.com')) {
    const edgeUrl = getEdgeCachedImageUrl(trimmed);
    if (edgeUrl) pushUnique({ src: edgeUrl });

    const optimized = getOptimizedCloudinaryUrl(trimmed);
    pushUnique({ src: optimized });
    pushUnique({ src: trimmed });
    return candidates;
  }

  if (trimmed.includes('images.unsplash.com')) {
    const baseUrl = trimmed.split('?')[0];
    pushUnique({
      src: `${baseUrl}?auto=format&fit=crop&w=800&q=80&fm=webp`,
      srcSet: [
        `${baseUrl}?auto=format&fit=crop&w=400&q=80&fm=webp 400w`,
        `${baseUrl}?auto=format&fit=crop&w=800&q=80&fm=webp 800w`,
        `${baseUrl}?auto=format&fit=crop&w=1200&q=80&fm=webp 1200w`,
      ].join(', '),
    });
    pushUnique({ src: trimmed });
    return candidates;
  }

  pushUnique({ src: trimmed });
  return candidates;
}

export function getPrimaryCachedImageUrl(srcUrl: string): string {
  const candidates = buildCachedImageCandidates(srcUrl);
  return candidates[0]?.src || '';
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  category = '',
  brand = '',
  className = 'w-full h-full object-contain',
  containerClassName = 'w-full h-full relative flex items-center justify-center bg-slate-100 overflow-hidden',
  priority = false,
  width = 600,
  height = 600,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px',
  blurBackground = true,
}) => {
  const candidates = useMemo(() => buildCachedImageCandidates(src), [src]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [loadedUrl, setLoadedUrl] = useState<string>('');
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Reset fallback chain whenever the source prop changes
  useEffect(() => {
    setCandidateIndex(0);
  }, [src]);

  const currentCandidate = candidates[candidateIndex];
  const effectiveSrc = currentCandidate?.src || '';
  const srcSet = currentCandidate?.srcSet;

  // Detect already-cached browser images synchronously after mount/update so onLoad is never missed
  useEffect(() => {
    const imgEl = imgRef.current;
    if (effectiveSrc && imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      markImageLoaded(effectiveSrc);
      setLoadedUrl(effectiveSrc);
    }
  }, [effectiveSrc]);

  const isLoaded = Boolean(
    effectiveSrc && (loadedUrl === effectiveSrc || isImageLoadedInMemory(effectiveSrc))
  );
  const icon = FALLBACK_CATEGORY_ICONS[category] || <Package className="w-12 h-12 text-amber-500/80 stroke-[1.5]" />;

  if (!effectiveSrc) {
    return (
      <div className={containerClassName}>
        {/* Subtle grid pattern background */}
        <div className="absolute inset-0 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:12px_12px] opacity-30" />
        <div className="relative z-10 flex flex-col items-center justify-center p-3 text-center">
          <div className="w-16 h-16 rounded-2xl bg-white/90 shadow-sm border border-slate-200/90 flex items-center justify-center mb-2">
            {icon}
          </div>
          {brand && (
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
              {brand}
            </span>
          )}
          <span className="text-[11px] font-semibold text-slate-800 line-clamp-1 max-w-[140px] mt-0.5">
            {alt}
          </span>
        </div>
      </div>
    );
  }

  const handleImageLoad = () => {
    markImageLoaded(effectiveSrc);
    setLoadedUrl(effectiveSrc);
  };

  const handleImageError = () => {
    // Advance cleanly through fallback chain: Edge Proxy -> Direct Optimized Cloudinary -> Raw URL -> Icon
    setCandidateIndex((prev) => prev + 1);
  };

  return (
    <div className={containerClassName}>
      {/* Shimmer Skeleton while image is actually still downloading */}
      {!isLoaded && !priority && (
        <div className="absolute inset-0 z-[2] bg-gradient-to-br from-slate-100 via-slate-200/90 to-slate-100 overflow-hidden flex items-center justify-center pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
          <div className="w-12 h-12 rounded-xl bg-slate-200/80 flex items-center justify-center opacity-40">
            {icon}
          </div>
        </div>
      )}

      {/* Soft Blurred Image Backdrop: mounts only after foreground is cached so it reads from RAM/disk with zero extra network load */}
      {blurBackground && (isLoaded || priority) && (
        <>
          <img
            src={effectiveSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-xl brightness-95 pointer-events-none select-none opacity-65"
          />
          <div
            className="absolute inset-0 bg-white/25 pointer-events-none"
            aria-hidden="true"
          />
        </>
      )}

      {/* Crisp Unzoomed Foreground Product Image */}
      <img
        ref={imgRef}
        src={effectiveSrc}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        width={width}
        height={height}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onLoad={handleImageLoad}
        onError={handleImageError}
        className={`relative z-[1] ${className} ${isLoaded || priority ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200`}
      />
    </div>
  );
};
