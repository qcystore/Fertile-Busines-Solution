import React from 'react';

export const ProductDetailSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8" aria-busy="true" aria-label="Loading product specifications">
      {/* Breadcrumbs Skeleton */}
      <div className="flex items-center gap-2 animate-pulse">
        <div className="h-3.5 w-16 bg-slate-200 rounded" />
        <div className="h-3 w-3 bg-slate-300 rounded-full" />
        <div className="h-3.5 w-28 bg-slate-200 rounded" />
        <div className="h-3 w-3 bg-slate-300 rounded-full" />
        <div className="h-3.5 w-40 bg-slate-300 rounded" />
      </div>

      {/* Main 2-Column Product Anatomy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Product Gallery Skeleton */}
        <div className="lg:col-span-6 space-y-4">
          <div className="w-full aspect-square bg-white rounded-2xl border border-slate-200/90 p-4 relative overflow-hidden animate-pulse">
            <div className="w-full h-full bg-slate-100 rounded-xl relative flex items-center justify-center">
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent -translate-x-full animate-[shimmer_1.6s_infinite]" />
              <div className="w-24 h-24 rounded-2xl bg-slate-200/70" />
            </div>
            <div className="absolute top-6 left-6 h-6 w-20 bg-slate-200 rounded-full" />
          </div>

          {/* Gallery Thumbnails Strip */}
          <div className="grid grid-cols-4 gap-3 animate-pulse">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="aspect-square bg-white rounded-xl border border-slate-200/90 p-2">
                <div className="w-full h-full bg-slate-100 rounded-lg" />
              </div>
            ))}
          </div>

          {/* Quick Assurance Badges */}
          <div className="grid grid-cols-3 gap-3 p-4 bg-white rounded-xl border border-slate-200/90 animate-pulse">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex flex-col items-center text-center space-y-1.5">
                <div className="w-8 h-8 rounded-full bg-slate-200" />
                <div className="h-3 w-16 bg-slate-300 rounded" />
                <div className="h-2.5 w-12 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Specifications, Tiered Pricing & CTA Skeleton */}
        <div className="lg:col-span-6 space-y-6">
          {/* Header Info */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-4 animate-pulse">
            <div className="flex items-center justify-between">
              <div className="h-5 w-24 bg-amber-100 rounded-md" />
              <div className="h-4 w-28 bg-slate-200 rounded" />
            </div>

            {/* Title */}
            <div className="space-y-2">
              <div className="h-7 w-11/12 bg-slate-300 rounded-lg" />
              <div className="h-7 w-2/3 bg-slate-300 rounded-lg" />
            </div>

            {/* Stock, Rating & Delivery Badges */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="h-6 w-28 bg-emerald-100 rounded-full" />
              <div className="h-6 w-32 bg-slate-100 rounded-full" />
              <div className="h-6 w-24 bg-slate-100 rounded-full" />
            </div>

            {/* Pricing Box & Wholesale Tier Matrix Skeleton */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="h-3 w-16 bg-slate-300 rounded mb-1" />
                  <div className="h-8 w-36 bg-slate-400 rounded-lg" />
                </div>
                <div className="text-right">
                  <div className="h-3 w-20 bg-slate-300 rounded mb-1" />
                  <div className="h-6 w-28 bg-amber-200 rounded-md" />
                </div>
              </div>

              {/* 3-Tier Matrix */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="p-2.5 bg-white rounded-lg border border-slate-200 text-center space-y-1">
                    <div className="h-2.5 w-12 bg-slate-200 rounded mx-auto" />
                    <div className="h-4 w-16 bg-slate-300 rounded mx-auto" />
                    <div className="h-2 w-10 bg-emerald-100 rounded mx-auto" />
                  </div>
                ))}
              </div>
            </div>

            {/* Key Specs List */}
            <div className="space-y-2 pt-2">
              <div className="h-4 w-36 bg-slate-300 rounded" />
              <div className="grid grid-cols-2 gap-2">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-3.5 w-full bg-slate-100 rounded" />
                ))}
              </div>
            </div>

            {/* Quantity Selector & Action Button Row */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-3">
              <div className="h-11 w-full sm:w-36 bg-slate-200 rounded-xl" />
              <div className="h-11 w-full sm:flex-1 bg-amber-400/80 rounded-xl" />
            </div>
          </div>

          {/* Depot Availability Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-3 animate-pulse">
            <div className="flex items-center justify-between">
              <div className="h-4 w-44 bg-slate-300 rounded" />
              <div className="h-4 w-20 bg-slate-200 rounded" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                  <div className="h-3.5 w-24 bg-slate-300 rounded" />
                  <div className="h-3 w-16 bg-emerald-200 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs & Full Technical Specs Table Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 space-y-6 animate-pulse">
        <div className="flex gap-4 border-b border-slate-200 pb-3">
          <div className="h-7 w-32 bg-slate-300 rounded-lg" />
          <div className="h-7 w-32 bg-slate-200 rounded-lg" />
          <div className="h-7 w-32 bg-slate-200 rounded-lg" />
        </div>

        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex justify-between py-2 border-b border-slate-100">
              <div className="h-4 w-40 bg-slate-200 rounded" />
              <div className="h-4 w-56 bg-slate-300 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
