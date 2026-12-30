import React, { useState, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { QuoteRequest } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { X, ClipboardList, Trash2, Send, Loader2, CheckCircle2, ArrowRight } from 'lucide-react';
import { ProductImage } from './ProductImage';
import { ConfirmDialog } from './ConfirmDialog';

const PICKUP_STATIONS = [
  { name: 'Timber Market Depot', address: 'Timber Market, Accra' },
  { name: 'Yard 4B', address: 'Heavy Industrial Area, North Ring Road, Accra' },
  { name: 'Mamprobi Showroom', address: 'Mamprobi, Accra' },
];

export const CartDrawer: React.FC = () => {
  const {
    isCartOpen,
    setIsCartOpen,
    quoteItems,
    updateQuantity,
    updateTargetNote,
    removeFromQuote,
    clearQuote,
    estimatedTotal,
    userMode,
    submitOrder,
    showToast,
    wholesaleCompany,
    openProductDetail,
    navigateTo,
    currentUser
  } = useQuote();

  // Checkout & confirmation state within drawer
  const [isCheckout, setIsCheckout] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<QuoteRequest | null>(null);

  // Close on Escape key press
  useEffect(() => {
    if (!isCartOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCartOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCartOpen, setIsCartOpen]);

  // Reset confirmation screen cleanly when drawer closes or cart gets new items
  useEffect(() => {
    if (!isCartOpen) {
      setPlacedOrder(null);
      setIsCheckout(false);
    }
  }, [isCartOpen]);

  // Clean Form state synced with currentUser
  const [companyName, setCompanyName] = useState(currentUser?.companyName || (userMode === 'wholesale' ? wholesaleCompany.name : ''));
  const [contactName, setContactName] = useState(currentUser?.fullName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [jobsiteAddress, setJobsiteAddress] = useState('');
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [pickupStation, setPickupStation] = useState(PICKUP_STATIONS[0].name);
  const [specialInstructions, setSpecialInstructions] = useState('');

  useEffect(() => {
    if (currentUser) {
      setContactName((prev) => prev || currentUser.fullName || '');
      setEmail((prev) => prev || currentUser.email || '');
      setPhone((prev) => prev || currentUser.phone || '');
      setCompanyName((prev) => prev || currentUser.companyName || '');
    }
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quoteItems.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const savedOrder = await submitOrder({
        userMode,
        companyName: companyName.trim() || (userMode === 'wholesale' ? wholesaleCompany.name : contactName.trim() || 'Retail Buyer'),
        contactName: contactName.trim() || 'Customer',
        email: email.trim(),
        phone: phone.trim(),
        taxId: currentUser?.tinNumber || '',
        projectRef: '',
        jobsiteAddress:
          fulfillment === 'pickup'
            ? `Pickup at ${pickupStation}`
            : jobsiteAddress.trim(),
        city: 'Accra',
        targetDeliveryDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
        paymentTermsRequested: userMode === 'wholesale' ? 'Net 30 Trade Account / Bank Transfer' : 'Mobile Money / Bank Transfer / Cash on Delivery',
        items: quoteItems,
        specialInstructions: specialInstructions.trim(),
      });
      setPlacedOrder(savedOrder);
      setIsCheckout(false);
      setSpecialInstructions('');
      showToast(`Order ${savedOrder.referenceNumber} placed! Pending admin confirmation.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to place order. Please try again.', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsCartOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                {placedOrder ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Order Placed</span>
                  </>
                ) : (
                  <>
                    <ClipboardList className="w-5 h-5 text-amber-500" />
                    <span>{isCheckout ? 'Order Checkout' : 'Your Order / Quote List'}</span>
                  </>
                )}
              </h2>
              <button
                id="close-quote-drawer-btn"
                aria-label="Close quote drawer"
                onClick={() => setIsCartOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 bg-slate-50">
              {placedOrder ? (
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-700">Pending Confirmation</p>
                      <h3 className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                        {placedOrder.referenceNumber}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Your order has been received. You can track live confirmation, payment, and delivery status updates in your Orders page.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Items</span>
                      <span className="font-semibold text-slate-900 tabular-nums">{placedOrder.items.length}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Delivery / Pickup</span>
                      <span className="font-semibold text-slate-900 truncate max-w-[200px]">{placedOrder.jobsiteAddress}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-900 pt-1.5 border-t border-slate-100">
                      <span className="font-bold">Order Total</span>
                      <span className="font-black text-base tabular-nums">₵{placedOrder.estimatedTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCartOpen(false);
                        navigateTo('my-quotes');
                      }}
                      className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>View My Orders & Track Status</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCartOpen(false)}
                      className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      Continue Shopping
                    </button>
                  </div>
                </div>
              ) : !isCheckout ? (
                <>
                  {quoteItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
                      <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-slate-300 shadow-sm">
                        <ClipboardList className="w-8 h-8" />
                      </div>
                      <p className="text-slate-500 text-sm">Your quote list is empty.</p>
                      <button
                        onClick={() => setIsCartOpen(false)}
                        className="px-6 py-2 bg-slate-900 text-white text-sm font-bold rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        Continue Browsing
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex justify-end">
                        <button
                          onClick={() => setConfirmClear(true)}
                          className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear All</span>
                        </button>
                      </div>
                      <div className="space-y-3">
                        <AnimatePresence initial={false}>
                        {quoteItems.map((item) => (
                          <motion.div
                            key={item.product.id}
                            layout
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: 24, height: 0, marginBottom: 0 }}
                            transition={{ duration: 0.22 }}
                            className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm"
                          >
                            <div className="flex gap-3">
                              <div 
                                onClick={() => {
                                  setIsCartOpen(false);
                                  openProductDetail(item.product);
                                }}
                                className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-slate-200 cursor-pointer hover:opacity-90 transition-opacity"
                              >
                                <ProductImage
                                  src={item.product.image}
                                  alt={item.product.name}
                                  category={item.product.category}
                                  brand={item.product.brand}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 
                                  onClick={() => {
                                    setIsCartOpen(false);
                                    openProductDetail(item.product);
                                  }}
                                  className="text-sm font-bold text-slate-900 truncate hover:text-amber-600 cursor-pointer transition-colors"
                                >
                                  {item.product.name}
                                </h4>
                                <div className="text-xs text-slate-500 mt-1">
                                  ₵{item.unitPrice.toFixed(2)}/ea
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                  <div className="flex items-center border border-slate-300 rounded-md overflow-hidden">
                                    <button
                                      onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                                      className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold"
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.quantity}
                                      onChange={(e) => updateQuantity(item.product.id, parseInt(e.target.value) || 1)}
                                      className="w-10 text-center text-xs font-bold text-slate-900 focus:outline-none"
                                    />
                                    <button
                                      onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                                      className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold"
                                    >
                                      +
                                    </button>
                                  </div>
                                  <div className="text-sm font-extrabold text-slate-900">
                                    ₵{(item.unitPrice * item.quantity).toFixed(2)}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <input
                              type="text"
                              placeholder="Note (Optional)"
                              value={item.targetPriceNote || ''}
                              onChange={(e) => updateTargetNote(item.product.id, e.target.value)}
                              className="w-full mt-3 text-xs bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                            />
                          </motion.div>
                        ))}
                        </AnimatePresence>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <form id="drawer-checkout-form" onSubmit={handleSubmit} className="space-y-3">
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-company">
                        Company Name {userMode === 'wholesale' ? '*' : '(Optional)'}
                      </label>
                      <input
                        id="drawer-company"
                        name="organization"
                        type="text"
                        required={userMode === 'wholesale'}
                        autoComplete="organization"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={userMode === 'wholesale' ? 'Company or business name' : 'Personal / Company name (optional)'}
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-contact">Contact Person</label>
                      <input
                        id="drawer-contact"
                        name="name"
                        type="text"
                        required
                        autoComplete="name"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Representative name"
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-email">Email (optional)</label>
                      <input
                        id="drawer-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@company.com"
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-phone">Phone</label>
                      <input
                        id="drawer-phone"
                        name="tel"
                        type="tel"
                        required
                        autoComplete="tel"
                        minLength={9}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="059 177 7898"
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-bold text-slate-800 mb-1">How will you receive the order?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['delivery', 'pickup'] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setFulfillment(opt)}
                            aria-pressed={fulfillment === opt}
                            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                              fulfillment === opt
                                ? 'bg-[#002D5B] border-[#002D5B] text-white'
                                : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            {opt === 'delivery' ? 'Delivery' : 'Pickup at a station'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {fulfillment === 'delivery' ? (
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-address">Delivery Address</label>
                        <input
                          id="drawer-address"
                          name="street-address"
                          type="text"
                          autoComplete="street-address"
                          required
                          minLength={5}
                          value={jobsiteAddress}
                          onChange={(e) => setJobsiteAddress(e.target.value)}
                          placeholder="e.g. Spintex Rd, Accra"
                          className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-station">Pickup Station</label>
                        <select
                          id="drawer-station"
                          value={pickupStation}
                          onChange={(e) => setPickupStation(e.target.value)}
                          className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                        >
                          {PICKUP_STATIONS.map((st) => (
                            <option key={st.name} value={st.name}>{st.name} - {st.address}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-notes">Order Notes (Optional)</label>
                      <textarea
                        id="drawer-notes"
                        rows={2}
                        value={specialInstructions}
                        onChange={(e) => setSpecialInstructions(e.target.value)}
                        placeholder="Delivery time, payment preference, or extra details..."
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCheckout(false)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 mt-1.5 py-0.5 cursor-pointer"
                  >
                    &larr; Back to Cart
                  </button>
                </form>
              )}
            </div>

            {/* Footer */}
            {!placedOrder && quoteItems.length > 0 && (
              <div className="p-3 bg-white border-t border-slate-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-slate-600">Estimated Total:</span>
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">₵{estimatedTotal.toFixed(2)}</span>
                </div>
                
                {!isCheckout ? (
                  <button
                    id="drawer-proceed-to-details-btn"
                    onClick={() => setIsCheckout(true)}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                  >
                    Proceed to Checkout
                  </button>
                ) : (
                  <div className="space-y-2">
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Payment: MoMo, bank transfer or cash on delivery. Our team confirms the delivery fee before dispatch. Email is optional; phone number is required.
                  </p>
                  <button
                    id="drawer-submit-quote-btn"
                    form="drawer-checkout-form"
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className={`w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isSubmitting ? 'pointer-events-none opacity-80' : ''
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Placing Order...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Place Order</span>
                      </>
                    )}
                  </button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
      <ConfirmDialog
        open={confirmClear}
        title="Clear your quote list?"
        message="All items and notes will be removed from this list."
        confirmLabel="Clear list"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearQuote();
          setConfirmClear(false);
        }}
      />
    </AnimatePresence>
  );
};
