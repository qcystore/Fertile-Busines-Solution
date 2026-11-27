import React, { useState, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { motion, AnimatePresence } from 'motion/react';
import { X, ClipboardList, Trash2, Send, Building2, User, Phone, Mail, Loader2 } from 'lucide-react';
import { ProductImage } from './ProductImage';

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
    submitQuoteRequest,
    showToast,
    wholesaleCompany,
    openProductDetail,
    currentUser
  } = useQuote();

  // Simple checkout state within drawer
  const [isCheckout, setIsCheckout] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  // Clean Form state from currentUser or empty
  const [companyName, setCompanyName] = useState(currentUser?.companyName || (userMode === 'wholesale' ? wholesaleCompany.name : ''));
  const [contactName, setContactName] = useState(currentUser?.fullName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quoteItems.length === 0) return;
    setIsSubmitting(true);
    setTimeout(() => {
      const newQuote = submitQuoteRequest({
        userMode,
        companyName: companyName.trim() || 'Commercial Buyer',
        contactName: contactName.trim() || 'Procurement Lead',
        email: email.trim(),
        phone: phone.trim(),
        taxId: currentUser?.tinNumber || '',
        projectRef: '',
        jobsiteAddress: '',
        city: 'Accra / Tema',
        targetDeliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        paymentTermsRequested: userMode === 'wholesale' ? 'Net 30 Trade Account' : 'Official Proforma Invoice / Bank Wire',
        items: quoteItems,
        specialInstructions: '',
      });
      setIsSubmitting(false);
      setIsCheckout(false);
      setIsCartOpen(false);
      showToast(`RFQ ${newQuote.referenceNumber} generated and dispatched!`, 'success');
    }, 1200);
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
                <ClipboardList className="w-5 h-5 text-amber-500" />
                {isCheckout ? 'Checkout' : 'Your Quote List'}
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
              {!isCheckout ? (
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
                          onClick={clearQuote}
                          className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear All</span>
                        </button>
                      </div>
                      <div className="space-y-3">
                        {quoteItems.map((item) => (
                          <div key={item.product.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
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
                          </div>
                        ))}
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
                      <label className="block text-xs font-bold text-slate-800 mb-0.5" htmlFor="drawer-email">Email</label>
                      <input
                        id="drawer-email"
                        name="email"
                        type="email"
                        required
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
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="024 123 4567"
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCheckout(false)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 mt-1.5 py-0.5"
                  >
                    &larr; Back to Cart
                  </button>
                </form>
              )}
            </div>

            {/* Footer */}
            {quoteItems.length > 0 && (
              <div className="p-3 bg-white border-t border-slate-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-slate-600">Estimated Total:</span>
                  <span className="text-base font-extrabold text-slate-900">₵{estimatedTotal.toFixed(2)}</span>
                </div>
                
                {!isCheckout ? (
                  <button
                    id="drawer-proceed-to-details-btn"
                    onClick={() => setIsCheckout(true)}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center justify-center transition-colors"
                  >
                    Proceed to Details
                  </button>
                ) : (
                  <button
                    id="drawer-submit-quote-btn"
                    form="drawer-checkout-form"
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className={`w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                      isSubmitting ? 'pointer-events-none opacity-80' : ''
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Submitting Request...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Request</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
