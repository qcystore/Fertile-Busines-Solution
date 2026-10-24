import React from 'react';

export const BulkPortalSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6" aria-busy="true" aria-label="Loading volume procurement matrix">
      {/* Header Skeleton */}
      <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-3.5 w-36 bg-amber-400/60 rounded" />
          <div className="h-8 w-72 bg-slate-700 rounded-lg" />
          <div className="h-4 w-96 bg-slate-800 rounded" />
        </div>
        <div className="flex gap-2.5">
          <div className="h-9 w-32 bg-slate-800 rounded-xl" />
          <div className="h-9 w-36 bg-slate-800 rounded-xl" />
        </div>
      </div>

      {/* Quick Search & Filters Bar */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 animate-pulse">
        <div className="h-10 w-full sm:w-80 bg-slate-100 rounded-lg" />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="h-10 w-36 bg-slate-100 rounded-lg" />
          <div className="h-10 w-32 bg-slate-100 rounded-lg" />
        </div>
      </div>

      {/* Multi-Row Requisition Table Skeleton */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-sm animate-pulse">
        <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-12 gap-4 text-xs font-semibold text-slate-400 uppercase">
          <div className="col-span-4 h-4 bg-slate-200 rounded w-28" />
          <div className="col-span-2 h-4 bg-slate-200 rounded w-20" />
          <div className="col-span-2 h-4 bg-slate-200 rounded w-20" />
          <div className="col-span-2 h-4 bg-slate-200 rounded w-20" />
          <div className="col-span-2 h-4 bg-slate-200 rounded w-20 text-right" />
        </div>

        <div className="divide-y divide-slate-100">
          {[...Array(7)].map((_, i) => (
            <div key={i} className="p-4 grid grid-cols-12 gap-4 items-center">
              {/* Product Info with thumbnail */}
              <div className="col-span-4 flex items-center gap-3">
                <div className="w-12 h-12 rounded-lg bg-slate-100 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-3/4 bg-slate-300 rounded" />
                  <div className="h-2.5 w-1/2 bg-slate-200 rounded" />
                </div>
              </div>

              {/* Category & Stock */}
              <div className="col-span-2 space-y-1">
                <div className="h-3.5 w-24 bg-slate-200 rounded" />
                <div className="h-2.5 w-16 bg-emerald-100 rounded" />
              </div>

              {/* Unit Price & Tier Matrix */}
              <div className="col-span-2 space-y-1">
                <div className="h-4 w-20 bg-slate-300 rounded" />
                <div className="h-2.5 w-24 bg-slate-100 rounded" />
              </div>

              {/* Quantity Input Box */}
              <div className="col-span-2">
                <div className="h-9 w-28 bg-slate-100 rounded-lg border border-slate-200" />
              </div>

              {/* Line Total */}
              <div className="col-span-2 flex justify-end">
                <div className="h-5 w-24 bg-slate-300 rounded" />
              </div>
            </div>
          ))}
        </div>

        {/* Footer Summary Bar */}
        <div className="p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div className="space-y-1">
              <div className="h-3 w-16 bg-slate-300 rounded" />
              <div className="h-5 w-20 bg-slate-400 rounded" />
            </div>
            <div className="space-y-1">
              <div className="h-3 w-20 bg-slate-300 rounded" />
              <div className="h-5 w-24 bg-slate-400 rounded" />
            </div>
          </div>
          <div className="h-11 w-full sm:w-56 bg-amber-400/80 rounded-xl" />
        </div>
      </div>
    </div>
  );
};
