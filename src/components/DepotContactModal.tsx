import React, { useState } from 'react';
import { useQuote } from '../context/QuoteContext';
import { 
  MapPin, 
  Phone, 
  Mail, 
  Clock, 
  ShieldCheck, 
  Truck, 
  Send, 
  CheckCircle2, 
  Building2,
  ArrowRight,
  Loader2,
  MessageCircle
} from 'lucide-react';

export const DepotContactModal: React.FC = () => {
  const { setCurrentView, showToast } = useQuote();
  const [senderName, setSenderName] = useState('');
  const [senderCompany, setSenderCompany] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      showToast('Direct depot inquiry submitted to engineering team', 'success');
    }, 500);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 animate-fadeIn">
      
      {/* Title */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          Depot Location & Commercial Sales Support
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
          Visit our central warehouse facility for direct wholesale inspections, forklift fleet loading, or talk to our technical sales engineering desk.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        
        {/* Left: Depot Contact & Logistics Details (5 cols) */}
        <div className="lg:col-span-5 space-y-8">
          
          <div className="space-y-6">
            <div>
              <div className="text-xs uppercase tracking-wider font-bold text-amber-600 mb-1">
                Central Industrial Yard
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                Accra Main Depot & Dispatch Yard
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Fertile Business Solutions Ltd (Head Office & Heavy Machinery Yard)
              </p>
            </div>

            <div className="space-y-5 text-xs sm:text-sm">
              <div className="flex items-start space-x-3.5 pb-4 border-b border-slate-200">
                <MapPin className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-slate-900 font-bold">Physical Yard Locations:</strong>
                  <div className="text-slate-600 leading-relaxed mt-0.5 space-y-1">
                    <div>1. Yard 4B, Heavy Industrial Area, North Ring Road, Accra</div>
                    <div>2. Timber Market, Accra</div>
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-3.5 pb-4 border-b border-slate-200">
                <Phone className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <strong className="block text-slate-900 font-bold">Telephone / WhatsApp:</strong>
                  <a href="tel:0543396687" className="text-slate-600 hover:text-amber-600 leading-relaxed block transition-colors">
                    0543396687
                  </a>
                  <a
                    href="https://wa.me/233543396687"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-600 font-semibold text-xs underline underline-offset-2 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Chat on WhatsApp</span>
                  </a>
                </div>
              </div>

              <div className="flex items-start space-x-3.5 pb-4 border-b border-slate-200">
                <Mail className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-slate-900 font-bold">Official Email:</strong>
                  <a
                    href="mailto:info@fertilebusiness.com"
                    className="text-slate-600 hover:text-amber-600 leading-relaxed block mt-0.5 text-xs transition-colors"
                  >
                    info@fertilebusiness.com
                  </a>
                </div>
              </div>

              <div className="flex items-start space-x-3.5 pb-4 border-b border-slate-200">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-slate-900 font-bold">Depot Loading & Operating Hours:</strong>
                  <span className="text-slate-600 leading-relaxed block mt-0.5 text-xs">
                    Monday – Friday: 7:30 AM – 6:00 PM<br />
                    Saturday: 8:00 AM – 2:00 PM (Direct Dispatch)<br />
                    Sunday: Emergency Site Power Callouts Only
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-emerald-800 font-bold bg-emerald-50/80 p-3 rounded-xl border border-emerald-200">
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Heavy Offload Forklifts & Loading Bays On-Site</span>
              </span>
            </div>
          </div>

          {/* Quick Wholesale Action Banner */}
          <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/60 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-slate-900">Are you a contractor or reseller?</div>
              <div className="text-xs text-slate-600">Apply for 30-day trade credit accounts</div>
            </div>
            <button
              onClick={() => setCurrentView('wholesale-apply')}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <span>Apply Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

        </div>

        {/* Right: Direct Technical Inquiry / Tender Spec Form (7 cols) */}
        <div className="lg:col-span-7">
          <div className="space-y-6">
            
            {submitted ? (
              <div className="py-16 text-center space-y-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 p-8">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-black text-slate-900">Inquiry Sent to Engineering Desk</h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  Thank you, <strong>{senderName}</strong>. Our commercial sales engineering desk will contact you at <strong>{senderEmail}</strong> shortly.
                </p>
                <button
                  onClick={() => setCurrentView('catalog')}
                  className="mt-4 px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all shadow-sm"
                >
                  Return to Catalog
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="border-b border-slate-200 pb-4">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Direct Commercial Sales & Technical Inquiry
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Have tender drawings, bulk machinery requirements, or custom voltage specs? Fill in the details below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5" htmlFor="depot-sender-name">Your Full Name *</label>
                    <input
                      id="depot-sender-name"
                      name="name"
                      type="text"
                      required
                      autoComplete="name"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g. John Doe"
                      className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5" htmlFor="depot-sender-company">Company Name *</label>
                    <input
                      id="depot-sender-company"
                      name="organization"
                      type="text"
                      required
                      autoComplete="organization"
                      value={senderCompany}
                      onChange={(e) => setSenderCompany(e.target.value)}
                      placeholder="e.g. Acme Construction Ltd"
                      className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5" htmlFor="depot-sender-email">Corporate Email *</label>
                    <input
                      id="depot-sender-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="email@company.com"
                      className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5" htmlFor="depot-sender-phone">Phone / WhatsApp *</label>
                    <input
                      id="depot-sender-phone"
                      name="tel"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      placeholder="+233 24 000 0000"
                      className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Equipment Requirements / Project Scope *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe needed tool models, tender quantities, delivery deadlines, or project site constraints..."
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl p-3.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                  />
                </div>

                <button
                  id="submit-depot-inquiry-btn"
                  type="submit"
                  disabled={isSubmitting}
                  aria-busy={isSubmitting}
                  className={`w-full min-h-[48px] py-3.5 px-6 bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-[0.99] ${
                    isSubmitting ? 'pointer-events-none opacity-80' : ''
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending Inquiry to Sales Desk...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Direct Inquiry to Sales Engineers</span>
                    </>
                  )}
                </button>
              </form>
            )}

          </div>
        </div>

      </div>

    </div>
  );
};
