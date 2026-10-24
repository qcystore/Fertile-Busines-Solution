import React from 'react';

export const DepotContactSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6" aria-busy="true" aria-label="Loading depot network">
      {/* Header */}
      <div className="space-y-2 max-w-2xl animate-pulse">
        <div className="h-4 w-36 bg-amber-200 rounded" />
        <div className="h-8 w-80 bg-slate-300 rounded-lg" />
        <div className="h-4 w-full bg-slate-200 rounded" />
      </div>

      {/* 2-Column Layout (Locations List + Direct Message Box) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Depots List */}
        <div className="lg:col-span-7 space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="h-5 w-40 bg-slate-300 rounded" />
                  <div className="h-3.5 w-28 bg-slate-200 rounded" />
                </div>
                <div className="h-6 w-24 bg-emerald-100 rounded-full" />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
                <div className="h-3.5 w-1/2 bg-slate-200 rounded" />
              </div>

              <div className="pt-2 flex items-center justify-between">
                <div className="h-4 w-32 bg-slate-300 rounded" />
                <div className="h-8 w-28 bg-slate-100 rounded-lg" />
              </div>
            </div>
          ))}
        </div>

        {/* Dispatch & Consultation Form Skeleton */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4 animate-pulse">
          <div className="h-5 w-48 bg-slate-300 rounded" />
          <div className="h-3.5 w-full bg-slate-200 rounded" />

          <div className="space-y-3 pt-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3 w-24 bg-slate-200 rounded" />
                <div className="h-9 w-full bg-slate-100 rounded-lg border border-slate-200" />
              </div>
            ))}
            <div className="h-24 w-full bg-slate-100 rounded-lg border border-slate-200" />
          </div>

          <div className="h-11 w-full bg-amber-400/80 rounded-xl" />
        </div>
      </div>
    </div>
  );
};
