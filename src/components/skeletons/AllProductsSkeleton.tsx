import React from 'react';
import { ProductCardSkeleton } from './ProductCardSkeleton';

export const AllProductsSkeleton: React.FC = () => {
  return (
    <div className="w-full bg-slate-50 min-h-screen pb-24 pt-4 sm:pt-6" aria-busy="true" aria-label="Loading catalog">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-6">
        
        {/* Simple Page Header Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200/60 animate-pulse">
          <div className="h-8 w-44 bg-slate-300 rounded-lg" />
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-12 bg-slate-200 rounded" />
            <div className="h-3 w-2 bg-slate-300 rounded" />
            <div className="h-3.5 w-16 bg-slate-300 rounded" />
          </div>
        </div>

        {/* Category Filter Pills Skeleton */}
        <div className="flex items-center gap-1.5 flex-wrap animate-pulse pb-1">
          <div className="h-8 w-24 bg-slate-900/80 rounded-lg" />
          <div className="h-8 w-32 bg-slate-200 rounded-lg" />
          <div className="h-8 w-36 bg-slate-200 rounded-lg" />
          <div className="h-8 w-28 bg-slate-200 rounded-lg" />
          <div className="h-8 w-32 bg-slate-200 rounded-lg" />
          <div className="h-8 w-24 bg-slate-200 rounded-lg" />
        </div>

        {/* Categorized Product Sections Skeleton */}
        <div className="space-y-10 pt-2">
          {/* Section 1 */}
          <section className="space-y-4">
            <div className="flex items-center justify-between animate-pulse">
              <div className="h-6 w-48 bg-slate-300 rounded-md" />
              <div className="h-4 w-12 bg-slate-200 rounded" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {[...Array(4)].map((_, i) => (
                <ProductCardSkeleton key={`s1-${i}`} />
              ))}
            </div>
          </section>

          {/* Section 2 */}
          <section className="pt-10 border-t border-slate-200/70 space-y-4">
            <div className="flex items-center justify-between animate-pulse">
              <div className="h-6 w-56 bg-slate-300 rounded-md" />
              <div className="h-4 w-12 bg-slate-200 rounded" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {[...Array(4)].map((_, i) => (
                <ProductCardSkeleton key={`s2-${i}`} />
              ))}
            </div>
          </section>

          {/* Section 3 */}
          <section className="pt-10 border-t border-slate-200/70 space-y-4">
            <div className="flex items-center justify-between animate-pulse">
              <div className="h-6 w-44 bg-slate-300 rounded-md" />
              <div className="h-4 w-12 bg-slate-200 rounded" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {[...Array(4)].map((_, i) => (
                <ProductCardSkeleton key={`s3-${i}`} />
              ))}
            </div>
          </section>
        </div>

      </div>
    </div>
  );
};

