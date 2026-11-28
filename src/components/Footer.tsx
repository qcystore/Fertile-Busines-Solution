import React from 'react';
import { useQuote } from '../context/QuoteContext';
import { CATEGORIES } from '../data/products';
import { Layers, Phone, Mail, MapPin, ShieldCheck, MessageCircle } from 'lucide-react';

export const Footer: React.FC = () => {
  const { setCurrentView, userMode, setIsCartOpen, currentUser, setSelectedCategory } = useQuote();

  const isWholesaleBuyer = currentUser?.role === 'contractor' || userMode === 'wholesale';

  const handleCategoryNav = (cat: string) => {
    setSelectedCategory(cat);
    setCurrentView('all-products');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  return (
    <footer className="bg-slate-950 text-slate-300 text-xs border-t border-slate-800 mt-16 print:hidden">
      
      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          
          {/* Brand Info (2 cols) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-bold">
                <Layers className="w-5 h-5" />
              </div>
              <div className="text-base font-extrabold text-white tracking-tight uppercase font-sans">
                Fertile Business Solutions Ltd
              </div>
            </div>

            <p className="text-slate-400 leading-relaxed max-w-sm">
              Premier industrial equipment, power tools, and hardware supplier serving civil construction contractors, heavy industry, mining operators, and commercial distributors.
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="font-bold text-white uppercase tracking-wider text-xs">RFQ Navigation</h4>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button 
                  onClick={() => { setSelectedCategory('All Categories'); setCurrentView('all-products'); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }} 
                  className="hover:text-amber-400 transition-colors"
                >
                  All Products & Machinery Catalog
                </button>
              </li>
              <li>
                <button onClick={() => setIsCartOpen(true)} className="hover:text-amber-400 transition-colors">
                  View Active Quote List
                </button>
              </li>
              <li>
                <button onClick={() => setCurrentView('wholesale-apply')} className="hover:text-amber-400 transition-colors">
                  Wholesale Partner Application
                </button>
              </li>
              {isWholesaleBuyer && (
                <li>
                  <button onClick={() => setCurrentView('bulk-portal')} className="hover:text-amber-400 transition-colors">
                    Rapid Bulk Order Portal
                  </button>
                </li>
              )}
              <li>
                <button onClick={() => setCurrentView('depot-contact')} className="hover:text-amber-400 transition-colors">
                  Depot Pickup & Fleet Info
                </button>
              </li>
              <li>
                <button 
                  onClick={() => { setCurrentView('admin'); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }} 
                  className="hover:text-amber-400 text-amber-500 font-medium transition-colors flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  <span>Admin & Operations Portal</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Tool Categories */}
          <div className="space-y-3">
            <h4 className="font-bold text-white uppercase tracking-wider text-xs">Equipment Categories</h4>
            <ul className="space-y-2 text-slate-400">
              {CATEGORIES.filter(c => c !== 'All Categories').map(cat => (
                <li key={cat}>
                  <button onClick={() => handleCategoryNav(cat)} className="hover:text-amber-400 text-left transition-colors">
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Depot Coordinates */}
          <div className="space-y-3">
            <h4 className="font-bold text-white uppercase tracking-wider text-xs">Central Depot</h4>
            <div className="space-y-2.5 text-slate-400 leading-relaxed">
              <div className="flex items-start space-x-2">
                <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div>1. Yard 4B, Heavy Industrial Area, North Ring Road, Accra</div>
                  <div>2. Timber Market, Accra</div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Phone className="w-4 h-4 text-amber-500 shrink-0" />
                <a href="tel:0591777898" className="hover:text-amber-400 transition-colors">
                  0591777898
                </a>
              </div>
              <div className="flex items-center space-x-2">
                <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                <a
                  href="https://wa.me/233591777898"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors underline underline-offset-2"
                >
                  Chat on WhatsApp
                </a>
              </div>
              <div className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-amber-500 shrink-0" />
                <a href="mailto:info@fertilebusiness.com" className="hover:text-amber-400 transition-colors">
                  info@fertilebusiness.com
                </a>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>
            &copy; {new Date().getFullYear()} Fertile Business Solutions Ltd. All rights reserved. 100% Commercial Request for Quote (RFQ) Catalog.
          </div>
          <div className="flex items-center space-x-4">
            <span>No Direct Card Processing &bull; Commercial Proforma & Net Terms Only</span>
          </div>
        </div>

      </div>

    </footer>
  );
};
