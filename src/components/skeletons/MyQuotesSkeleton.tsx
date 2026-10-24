import React from 'react';

export const MyQuotesSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6" aria-busy="true" aria-label="Loading quotation history">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-pulse">
        <div className="space-y-1.5">
          <div className="h-7 w-64 bg-slate-300 rounded-lg" />
          <div className="h-4 w-80 bg-slate-200 rounded" />
        </div>
        <div className="h-10 w-40 bg-amber-400/80 rounded-xl" />
      </div>

      {/* Tabs Filter Bar */}
      <div className="flex gap-2 overflow-x-hidden border-b border-slate-200 pb-2 animate-pulse">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-9 w-32 bg-slate-200 rounded-lg" />
        ))}
      </div>

      {/* Quotation Cards List Skeleton */}
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4 animate-pulse">
            {/* Top Bar: Quote ID, Date, Status */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-5 w-32 bg-slate-300 rounded" />
                <div className="h-5 w-24 bg-amber-100 rounded-full" />
              </div>
              <div className="h-4 w-40 bg-slate-200 rounded" />
            </div>

            {/* Middle: Items strip & Location */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {[...Array(3)].map((_, j) => (
                  <div key={j} className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 shrink-0" />
                ))}
                <div className="h-3.5 w-24 bg-slate-200 rounded ml-2" />
              </div>

              <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
                <div className="space-y-1 text-right">
                  <div className="h-3 w-16 bg-slate-200 rounded ml-auto" />
                  <div className="h-6 w-28 bg-slate-400 rounded-lg ml-auto" />
                </div>
              </div>
            </div>

            {/* Bottom Actions Row */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="h-4 w-32 bg-slate-200 rounded" />
              <div className="flex gap-2">
                <div className="h-9 w-28 bg-slate-100 rounded-lg" />
                <div className="h-9 w-28 bg-slate-200 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
