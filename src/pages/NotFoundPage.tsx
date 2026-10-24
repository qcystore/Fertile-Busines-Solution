import React from 'react';
import { useQuote } from '../context/QuoteContext';
import { Wrench, ArrowLeft, Search } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const { setCurrentView } = useQuote();

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mb-4">
        <Wrench className="w-8 h-8" />
      </div>
      <h1 className="text-3xl font-black text-slate-900 tracking-tight mb-2">
        Page Not Found
      </h1>
      <p className="text-slate-600 max-w-md text-sm mb-6">
        The requested screen or equipment catalog path does not exist or may have moved.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={() => setCurrentView('catalog')}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold rounded-xl shadow-xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Catalog</span>
        </button>
        <button
          onClick={() => setCurrentView('all-products')}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 text-xs font-bold rounded-xl shadow-xs transition-colors"
        >
          <Search className="w-4 h-4" />
          <span>Browse All Tools</span>
        </button>
      </div>
    </div>
  );
};

export default NotFoundPage;
