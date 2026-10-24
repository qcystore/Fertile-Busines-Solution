import React from 'react';

export const WholesaleApplySkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8" aria-busy="true" aria-label="Loading wholesale application">
      {/* Header Skeleton */}
      <div className="text-center space-y-2.5 max-w-2xl mx-auto animate-pulse">
        <div className="h-4 w-36 bg-amber-200 rounded mx-auto" />
        <div className="h-8 w-80 bg-slate-300 rounded-lg mx-auto" />
        <div className="h-4 w-full bg-slate-200 rounded" />
      </div>

      {/* 3-Step Wizard Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm animate-pulse">
        <div className="grid grid-cols-3 gap-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-slate-200 shrink-0" />
              <div className="hidden sm:block space-y-1">
                <div className="h-2.5 w-12 bg-slate-300 rounded" />
                <div className="h-3.5 w-24 bg-slate-200 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Form Fields Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 space-y-6 shadow-sm animate-pulse">
        <div className="h-5 w-44 bg-slate-300 rounded" />

        {/* 2-Column Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3.5 w-28 bg-slate-300 rounded" />
              <div className="h-10 w-full bg-slate-100 rounded-xl border border-slate-200" />
            </div>
          ))}
        </div>

        {/* Document Upload Area Skeleton */}
        <div className="space-y-2 pt-2">
          <div className="h-3.5 w-44 bg-slate-300 rounded" />
          <div className="w-full h-32 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center space-y-2 p-4">
            <div className="w-8 h-8 rounded-full bg-slate-200" />
            <div className="h-3.5 w-48 bg-slate-300 rounded" />
            <div className="h-2.5 w-32 bg-slate-200 rounded" />
          </div>
        </div>

        {/* Submit Button Row */}
        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <div className="h-11 w-44 bg-amber-400/80 rounded-xl" />
        </div>
      </div>
    </div>
  );
};
