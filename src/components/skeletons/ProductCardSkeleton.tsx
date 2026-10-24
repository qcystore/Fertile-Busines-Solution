import React from 'react';

export const ProductCardSkeleton: React.FC = () => {
  return (
    <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col h-full animate-pulse" aria-hidden="true">
      {/* Image Skeleton with Shimmer */}
      <div className="w-full aspect-[4/3] bg-gradient-to-br from-slate-100 via-slate-200/80 to-slate-100 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.6s_infinite]" />
        {/* SKU Badge Top Left */}
        <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 w-14 h-4 bg-slate-800/80 rounded" />
        {/* Brand Badge Bottom Right */}
        <div className="absolute bottom-1.5 right-1.5 sm:bottom-2.5 sm:right-2.5 w-16 h-4 bg-slate-900/80 rounded sm:rounded-md" />
      </div>

      {/* Content Skeleton */}
      <div className="p-2 sm:p-3 md:p-3.5 flex-1 flex flex-col justify-between space-y-2">
        {/* Title (2 lines) */}
        <div className="space-y-1.5">
          <div className="h-3.5 w-11/12 bg-slate-300 rounded" />
          <div className="h-3.5 w-3/4 bg-slate-300 rounded" />
        </div>

        {/* Pricing & Button area */}
        <div className="mt-1.5 sm:mt-2 pt-1.5 sm:pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-baseline justify-between">
            <div className="h-4 sm:h-5 w-20 bg-slate-300 rounded" />
          </div>

          <div className="h-7 sm:h-8 w-full bg-slate-900/80 rounded-lg" />
        </div>
      </div>
    </div>
  );
};

