import React, { useState } from 'react';
import { useQuote } from '../context/QuoteContext';
import { QuoteRequest } from '../types';
import { 
  ClipboardList, 
  Clock, 
  CheckCircle2, 
  FileText, 
  Eye, 
  Download, 
  Building2, 
  RefreshCw, 
  ArrowRight,
  Printer,
  ChevronRight
} from 'lucide-react';

export const MyQuotesDashboard: React.FC = () => {
  const { submittedQuotes, wholesaleCompany, setCurrentView, addToQuote, showToast, setIsCartOpen } = useQuote();
  const [selectedQuote, setSelectedQuote] = useState<QuoteRequest | null>(null);

  const getStatusBadge = (status: QuoteRequest['status']) => {
    switch (status) {
      case 'pending_review':
        return (
          <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 w-fit">
            <Clock className="w-3.5 h-3.5" />
            <span>Under Engineering Review</span>
          </span>
        );
      case 'quote_ready':
        return (
          <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 w-fit">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Formal Quotation Ready</span>
          </span>
        );
      case 'approved':
        return (
          <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 w-fit">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approved & Scheduled</span>
          </span>
        );
      default:
        return (
          <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-1 rounded-full w-fit">
            Processing
          </span>
        );
    }
  };

  const handleReorder = (quote: QuoteRequest) => {
    quote.items.forEach(item => {
      addToQuote(item.product, item.quantity);
    });
    showToast(`Loaded ${quote.items.length} items from ${quote.referenceNumber} into active RFQ List`, 'success');
    setIsCartOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      
      {/* Header - Open Editorial Layout */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="flex items-center space-x-2 text-amber-600 text-xs font-bold uppercase tracking-wider">
            <Building2 className="w-4 h-4" />
            <span>Wholesale Partner Commercial Desk</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
            Commercial RFQs & Quotes
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Account: <strong className="text-slate-900">{wholesaleCompany.name}</strong> ({wholesaleCompany.accountNo}) &bull; Ghana TIN Verified
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentView('bulk-portal')}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-xs flex items-center gap-2 transition-colors min-h-[44px]"
          >
            <span>+ Create New Bulk RFQ</span>
          </button>
        </div>
      </div>

      {/* Quotation List Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-amber-600" />
            <span>Historical RFQ Submissions ({submittedQuotes.length})</span>
          </h2>
        </div>

        {submittedQuotes.length === 0 ? (
          <div className="py-16 px-4 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">No quotation requests submitted yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Select items from the catalog and add them to your RFQ cart to receive formal project pricing and delivery scheduling.
            </p>
            <button
              onClick={() => setCurrentView('catalog')}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors shadow-2xs"
            >
              <span>Explore Equipment Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table View (hidden on mobile to prevent horizontal bleeding) */}
            <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider border-b border-slate-200 font-bold">
                    <th className="py-3.5 px-4">RFQ Ref #</th>
                    <th className="py-3.5 px-4">Date Submitted</th>
                    <th className="py-3.5 px-4">Project / Jobsite</th>
                    <th className="py-3.5 px-3 text-center">Items</th>
                    <th className="py-3.5 px-4 text-right">Est. Total</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submittedQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 px-4 font-bold text-slate-900">
                        {q.referenceNumber}
                      </td>
                      <td className="py-4 px-4 text-slate-600">
                        {new Date(q.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-slate-900">{q.projectRef || 'General Warehouse Stock'}</div>
                        <div className="text-[11px] text-slate-500">{q.jobsiteAddress}</div>
                      </td>
                      <td className="py-4 px-3 text-center font-bold text-slate-700">
                        {q.items.length} SKUs
                      </td>
                      <td className="py-4 px-4 text-right font-black text-slate-900 text-sm">
                        ₵{q.estimatedTotal.toFixed(2)}
                      </td>
                      <td className="py-4 px-4">
                        {getStatusBadge(q.status)}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setSelectedQuote(q)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>

                          <button
                            onClick={() => handleReorder(q)}
                            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                            title="Load items back into RFQ"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Re-Quote</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View (Optimized for small screens, zero horizontal bleed) */}
            <div className="md:hidden space-y-3">
              {submittedQuotes.map((q) => (
                <div key={q.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-black text-slate-900 text-sm">{q.referenceNumber}</span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {new Date(q.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </div>
                    </div>
                    {getStatusBadge(q.status)}
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Project:</span>
                      <span className="font-bold text-slate-900">{q.projectRef || 'Warehouse Stock'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Items:</span>
                      <span className="font-bold text-slate-800">{q.items.length} SKUs</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-500 font-bold">Estimated RFQ Total:</span>
                      <span className="font-black text-base text-slate-900">
                        ₵{q.estimatedTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <button
                      onClick={() => setSelectedQuote(q)}
                      className="flex-1 min-h-[44px] py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Inspect Details</span>
                    </button>
                    <button
                      onClick={() => handleReorder(q)}
                      className="flex-1 min-h-[44px] py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Re-Quote</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Quote Inspection Modal */}
      {selectedQuote && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-xs font-bold text-amber-600 uppercase">
                  RFQ Detail Review
                </span>
                <h3 className="text-xl font-bold text-slate-900">
                  {selectedQuote.referenceNumber}
                </h3>
              </div>
              <button 
                onClick={() => setSelectedQuote(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl">
              <div>
                <span className="text-slate-500 font-semibold block">Company:</span>
                <div className="font-bold text-slate-900">{selectedQuote.companyName}</div>
                <div className="text-slate-600">Attn: {selectedQuote.contactName} ({selectedQuote.phone})</div>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">Assigned Engineer:</span>
                <div className="font-bold text-slate-900">{selectedQuote.assignedEngineer || 'Sales Engineering Desk'}</div>
                <div className="text-emerald-700 font-semibold mt-1">SLA: Verified</div>
              </div>
            </div>

            {/* Itemized Table */}
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-700 mb-2">Itemized Specifications</h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-600 text-[11px] font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">SKU</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-2 text-center">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Rate</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedQuote.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{it.product.sku}</td>
                        <td className="py-2.5 px-3">{it.product.name}</td>
                        <td className="py-2.5 px-2 text-center font-bold">{it.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-800">₵{it.unitPrice.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">₵{(it.unitPrice * it.quantity).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Quotation Copy</span>
              </button>

              <button
                onClick={() => setSelectedQuote(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
