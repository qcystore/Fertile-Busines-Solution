import React, { useState } from 'react';
import { 
  Zap, 
  Droplets, 
  Waves, 
  Wind, 
  Gauge, 
  ShieldCheck, 
  Package
} from 'lucide-react';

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
}

const FALLBACK_CATEGORY_ICONS: Record<string, React.ReactNode> = {
  'Generators & Site Power': <Zap className="w-12 h-12 text-amber-500/80 stroke-[1.5]" />,
  'Water Pumps & Irrigation': <Droplets className="w-12 h-12 text-blue-500/80 stroke-[1.5]" />,
  'Drainage & Submersible Pumps': <Waves className="w-12 h-12 text-blue-600/80 stroke-[1.5]" />,
  'Pressure Washers & Cleaning': <Gauge className="w-12 h-12 text-cyan-600/80 stroke-[1.5]" />,
  'Air Compressors & Pneumatics': <Wind className="w-12 h-12 text-amber-600/80 stroke-[1.5]" />,
};

// Generates WebP srcset for Unsplash images
function generateWebpSrcSet(srcUrl: string): { src: string; srcSet?: string } {
  if (!srcUrl || !srcUrl.includes('images.unsplash.com')) {
    return { src: srcUrl };
  }

  const baseUrl = srcUrl.split('?')[0];
  const src = `${baseUrl}?auto=format&fit=crop&w=800&q=80&fm=webp`;
  const srcSet = [
    `${baseUrl}?auto=format&fit=crop&w=400&q=80&fm=webp 400w`,
    `${baseUrl}?auto=format&fit=crop&w=800&q=80&fm=webp 800w`,
    `${baseUrl}?auto=format&fit=crop&w=1200&q=80&fm=webp 1200w`,
  ].join(', ');

  return { src, srcSet };
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  category = '',
  brand = '',
  className = 'w-full h-full object-cover',
  containerClassName = 'w-full h-full relative flex items-center justify-center bg-gradient-to-b from-slate-100 to-slate-200/80 overflow-hidden',
  priority = false,
  width = 600,
  height = 600,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px',
}) => {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const icon = FALLBACK_CATEGORY_ICONS[category] || <Package className="w-12 h-12 text-amber-500/80 stroke-[1.5]" />;

  if (hasError || !src) {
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

  const { src: optimizedSrc, srcSet } = generateWebpSrcSet(src);

  return (
    <div className={containerClassName}>
      {/* Real UI Shimmer Skeleton */}
      {!isLoaded && !priority && (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-200/90 to-slate-100 overflow-hidden flex items-center justify-center">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
          <div className="w-12 h-12 rounded-xl bg-slate-200/80 flex items-center justify-center opacity-40">
            {icon}
          </div>
        </div>
      )}

      <img
        src={optimizedSrc}
        srcSet={srcSet}
        sizes={sizes}
        width={width}
        height={height}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`${className} ${isLoaded || priority ? 'opacity-100' : 'opacity-0'} transition-opacity duration-300`}
      />
    </div>
  );
};
