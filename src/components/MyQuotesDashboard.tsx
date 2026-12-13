import React, { useMemo, useState } from 'react';
import { useQuote } from '../context/QuoteContext';
import { QuoteRequest } from '../types';
import { getOrderStatusMeta, getPaymentStatusMeta } from '../lib/orderStatus';
import { ProductImage } from './ProductImage';
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  Eye,
  RefreshCw,
  ArrowRight,
  Printer,
  Truck,
  CreditCard,
  PackageCheck,
  XCircle,
  X,
} from 'lucide-react';

const ORDER_STEPS = [
  { key: 'pending', label: 'Placed' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'paid', label: 'Paid' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'delivered', label: 'Delivered' },
];

export const MyQuotesDashboard: React.FC = () => {
  const {
    submittedQuotes,
    isOrdersLoading,
    refreshMyOrders,
    currentUser,
    userMode,
    wholesaleCompany,
    setCurrentView,
    addToQuote,
    showToast,
    setIsCartOpen,
  } = useQuote();

  const [selectedOrder, setSelectedOrder] = useState<QuoteRequest | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return submittedQuotes;
    return submittedQuotes.filter((o) => o.status === statusFilter);
  }, [submittedQuotes, statusFilter]);

  const activeOrder = useMemo(() => {
    if (!selectedOrder) return null;
    return submittedQuotes.find((o) => o.id === selectedOrder.id) || selectedOrder;
  }, [selectedOrder, submittedQuotes]);

  const renderStatusIcon = (status: QuoteRequest['status']) => {
    switch (status) {
      case 'confirmed':
      case 'approved':
        return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
      case 'paid':
        return <CreditCard className="w-3.5 h-3.5 shrink-0" />;
      case 'dispatched':
        return <Truck className="w-3.5 h-3.5 shrink-0" />;
      case 'delivered':
        return <PackageCheck className="w-3.5 h-3.5 shrink-0" />;
      case 'cancelled':
        return <XCircle className="w-3.5 h-3.5 shrink-0" />;
      default:
        return <Clock className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const handleReorder = (order: QuoteRequest) => {
    order.items.forEach((item) => {
      addToQuote(item.product, item.quantity);
    });
    showToast(`Loaded ${order.items.length} items from ${order.referenceNumber} into your cart`, 'success');
    setIsCartOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="text-amber-700 text-xs font-bold uppercase tracking-wider">
            {userMode === 'wholesale' ? 'Wholesale Partner Orders & RFQs' : 'Customer Order Tracking'}
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
            My Orders & Quotes
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {currentUser ? (
              <>
                Account: <strong className="text-slate-900">{currentUser.fullName}</strong> ({currentUser.email})
                {userMode === 'wholesale' && wholesaleCompany?.accountNo ? ` · ${wholesaleCompany.accountNo}` : ''}
              </>
            ) : (
              'Sign in to view orders across all devices, or track orders placed from this browser.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => refreshMyOrders()}
            disabled={isOrdersLoading}
            className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-2 transition-colors min-h-[42px] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isOrdersLoading ? 'animate-spin text-amber-600' : 'text-slate-600'}`} />
            <span>{isOrdersLoading ? 'Syncing...' : 'Refresh Status'}</span>
          </button>

          {!currentUser && (
            <button
              type="button"
              onClick={() => setCurrentView('login')}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-2 transition-colors min-h-[42px] cursor-pointer"
            >
              <span>Sign In to Account</span>
            </button>
          )}

          {userMode === 'wholesale' ? (
            <button
              type="button"
              onClick={() => setCurrentView('bulk-portal')}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center gap-2 transition-colors min-h-[42px] cursor-pointer"
            >
              <span>+ New Bulk Order</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentView('all-products')}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center gap-2 transition-colors min-h-[42px] cursor-pointer"
            >
              <span>Browse Catalog</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Filter Controls & Section Title */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-amber-600" />
            <span>Order History ({filteredOrders.length})</span>
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending_review', label: 'Pending' },
              { id: 'confirmed', label: 'Confirmed' },
              { id: 'paid', label: 'Paid' },
              { id: 'dispatched', label: 'Dispatched' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'cancelled', label: 'Cancelled' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-16 px-4 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {submittedQuotes.length === 0
                ? 'No orders placed yet'
                : 'No orders match this status filter'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {submittedQuotes.length === 0
                ? 'Add equipment to your cart and place an order to see live admin confirmations, payment status, and delivery updates here.'
                : 'Try selecting All to view all of your orders and quote requests.'}
            </p>
            <button
              type="button"
              onClick={() =>
                submittedQuotes.length === 0 ? setCurrentView('all-products') : setStatusFilter('all')
              }
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors shadow-2xs cursor-pointer"
            >
              <span>{submittedQuotes.length === 0 ? 'Explore Equipment Catalog' : 'Show All Orders'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider border-b border-slate-200 font-bold">
                    <th className="py-3.5 px-4">Order Ref #</th>
                    <th className="py-3.5 px-4">Date Placed</th>
                    <th className="py-3.5 px-4">Delivery / Contact</th>
                    <th className="py-3.5 px-3 text-center">Items</th>
                    <th className="py-3.5 px-4 text-right">Order Total</th>
                    <th className="py-3.5 px-4">Order Status</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((q) => {
                    const statusMeta = getOrderStatusMeta(q.status);
                    const payMeta = getPaymentStatusMeta(q.paymentStatus);
                    return (
                      <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-4 font-bold font-mono tabular-nums text-slate-900">
                          {q.referenceNumber}
                        </td>
                        <td className="py-4 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                          {new Date(q.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-bold text-slate-900 truncate max-w-[220px]">
                            {q.jobsiteAddress || q.projectRef || 'Pickup / Accra Delivery'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {q.contactName} {q.companyName && q.companyName !== q.contactName ? `· ${q.companyName}` : ''}
                          </div>
                        </td>
                        <td className="py-4 px-3 text-center font-bold text-slate-700 tabular-nums">
                          {q.items.length}
                        </td>
                        <td className="py-4 px-4 text-right font-black text-slate-900 text-sm tabular-nums whitespace-nowrap">
                          ₵{Number(q.estimatedTotal || 0).toFixed(2)}
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                          >
                            {renderStatusIcon(q.status)}
                            <span>{statusMeta.label}</span>
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${payMeta.className}`}
                          >
                            {payMeta.label}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(q)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Track / View</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleReorder(q)}
                              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                              title="Load items back into cart"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Re-Order</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden space-y-3">
              {filteredOrders.map((q) => {
                const statusMeta = getOrderStatusMeta(q.status);
                const payMeta = getPaymentStatusMeta(q.paymentStatus);
                return (
                  <div key={q.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-black font-mono tabular-nums text-slate-900 text-sm">
                          {q.referenceNumber}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {new Date(q.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${statusMeta.badgeClass}`}
                        >
                          {renderStatusIcon(q.status)}
                          <span>{statusMeta.label}</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${payMeta.className}`}>
                          {payMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Delivery:</span>
                        <span className="font-semibold text-slate-900 truncate">
                          {q.jobsiteAddress || 'Pickup / Accra'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Items:</span>
                        <span className="font-bold text-slate-800 tabular-nums">{q.items.length} SKUs</span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-500 font-bold">Order Total:</span>
                        <span className="font-black text-base text-slate-900 tabular-nums">
                          ₵{Number(q.estimatedTotal || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(q)}
                        className="flex-1 min-h-[44px] py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Track Order</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReorder(q)}
                        className="flex-1 min-h-[44px] py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Re-Order</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Order Detail & Live Tracking Modal */}
      {activeOrder && (
        <div
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between pb-3 border-b border-slate-200 gap-4">
              <div>
                <div className="text-xs font-bold text-amber-700 uppercase tracking-wider">
                  Order Details & Status
                </div>
                <h3 className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {activeOrder.referenceNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Placed {new Date(activeOrder.createdAt).toLocaleString('en-GB')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Order Status Banner + Stepper */}
            {(() => {
              const statusMeta = getOrderStatusMeta(activeOrder.status);
              const payMeta = getPaymentStatusMeta(activeOrder.paymentStatus);
              const effectiveStep =
                statusMeta.stepIndex >= 0
                  ? Math.max(
                      statusMeta.stepIndex,
                      activeOrder.paymentStatus === 'paid' && statusMeta.stepIndex < 2 ? 2 : 0
                    )
                  : -1;
              return (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${statusMeta.badgeClass}`}>
                      {renderStatusIcon(activeOrder.status)}
                      <span>{statusMeta.label}</span>
                    </span>
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold ${payMeta.className}`}>
                      Payment: {payMeta.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{statusMeta.customerDescription}</p>

                  {effectiveStep >= 0 && (
                    <div className="grid grid-cols-5 gap-1.5 pt-2">
                      {ORDER_STEPS.map((step, idx) => {
                        const completed = idx <= effectiveStep;
                        return (
                          <div key={step.key} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed ? 'bg-emerald-600' : 'bg-slate-200'
                              }`}
                            />
                            <div
                              className={`text-[10px] font-bold text-center truncate ${
                                completed ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {step.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeOrder.adminNote && (
                    <div className="pt-2 border-t border-slate-200 text-xs text-slate-700">
                      <span className="font-bold text-slate-900">Desk Note: </span>
                      {activeOrder.adminNote}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200/70">
              <div>
                <span className="text-slate-500 font-semibold block">Customer / Delivery</span>
                <div className="font-bold text-slate-900 mt-0.5">{activeOrder.companyName}</div>
                <div className="text-slate-600">
                  Attn: {activeOrder.contactName} ({activeOrder.phone})
                </div>
                <div className="text-slate-600 mt-0.5">{activeOrder.jobsiteAddress}</div>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">Dispatch & Milestones</span>
                <div className="font-bold text-slate-900 mt-0.5">
                  {activeOrder.assignedEngineer || 'Central Sales & Dispatch Desk'}
                </div>
                {activeOrder.confirmedAt && (
                  <div className="text-slate-600 mt-0.5 tabular-nums">
                    Confirmed: {new Date(activeOrder.confirmedAt).toLocaleDateString('en-GB')}
                  </div>
                )}
                {activeOrder.paidAt && (
                  <div className="text-emerald-700 font-semibold tabular-nums">
                    Paid: {new Date(activeOrder.paidAt).toLocaleDateString('en-GB')}
                  </div>
                )}
                {activeOrder.deliveredAt && (
                  <div className="text-emerald-800 font-semibold tabular-nums">
                    Delivered: {new Date(activeOrder.deliveredAt).toLocaleDateString('en-GB')}
                  </div>
                )}
              </div>
            </div>

            {/* Itemized Table */}
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-700 mb-2">
                Order Items ({activeOrder.items.length})
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-600 text-[11px] font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-2 text-center">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeOrder.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-md border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                              <ProductImage
                                src={it.product.image}
                                alt={it.product.name}
                                category={it.product.category}
                                brand={it.product.brand}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate max-w-[220px]">
                                {it.product.name}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500">{it.product.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold tabular-nums">{it.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-800 tabular-nums">
                          ₵{it.unitPrice.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          ₵{(it.unitPrice * it.quantity).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200">
                      <td colSpan={3} className="py-2.5 px-3 text-right font-bold text-slate-700">
                        Order Total
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-slate-900 text-sm tabular-nums">
                        ₵{Number(activeOrder.estimatedTotal || 0).toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Order Copy</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer"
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
