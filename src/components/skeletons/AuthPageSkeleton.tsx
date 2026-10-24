import React from 'react';

export const AuthPageSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-md mx-auto px-4 py-12" aria-busy="true" aria-label="Loading authentication">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-sm space-y-6 animate-pulse">
        {/* Logo / Badge Skeleton */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 mx-auto" />
          <div className="h-6 w-48 bg-slate-300 rounded-lg mx-auto" />
          <div className="h-3.5 w-64 bg-slate-200 rounded mx-auto" />
        </div>

        {/* Tab Switcher */}
        <div className="h-10 w-full bg-slate-100 rounded-xl p-1 flex gap-1">
          <div className="h-full flex-1 bg-white rounded-lg shadow-sm" />
          <div className="h-full flex-1 bg-transparent rounded-lg" />
        </div>

        {/* Form Inputs */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="h-3.5 w-24 bg-slate-300 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded-xl border border-slate-200" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3.5 w-24 bg-slate-300 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded-xl border border-slate-200" />
          </div>
        </div>

        {/* Remember / Forgot */}
        <div className="flex items-center justify-between">
          <div className="h-4 w-28 bg-slate-200 rounded" />
          <div className="h-4 w-24 bg-slate-200 rounded" />
        </div>

        {/* Submit button */}
        <div className="h-11 w-full bg-amber-400/80 rounded-xl" />

        {/* Footer note */}
        <div className="pt-4 border-t border-slate-100 text-center">
          <div className="h-3 w-48 bg-slate-200 rounded mx-auto" />
        </div>
      </div>
    </div>
  );
};
