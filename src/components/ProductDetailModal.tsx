import React, { useState, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { orderOnWhatsAppUrl } from '../lib/orderWhatsApp';
import { ProductImage } from './ProductImage';
import { 
  X, 
  ShieldCheck, 
  Truck, 
  Building2, 
  Layers, 
  Check, 
  Plus, 
  Minus, 
  ClipboardList, 
  Info,
  SlidersHorizontal,
  ChevronRight,
  FileSpreadsheet
} from 'lucide-react';

export const ProductDetailModal: React.FC = () => {
  const { selectedProduct, isDetailModalOpen, closeProductDetail, userMode, addToQuote, showToast } = useQuote();
  
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'pricing' | 'specs' | 'logistics'>('pricing');

  useEffect(() => {
    if (selectedProduct) {
      // Set default quantity according to mode and MOQ
      setQuantity(userMode === 'wholesale' ? selectedProduct.wholesaleMoq : 1);
      setActiveTab('pricing');
    }
  }, [selectedProduct, userMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProductDetail();
      }
    };
    if (isDetailModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDetailModalOpen, closeProductDetail]);

  if (!isDetailModalOpen || !selectedProduct) {
    return null;
  }

  // Calculate price based on tiered wholesale matrix or standard retail price
  let currentUnitPrice = selectedProduct.retailPrice;
  if (userMode === 'wholesale') {
    currentUnitPrice = selectedProduct.wholesalePrice;
    if (selectedProduct.wholesaleTiers && Array.isArray(selectedProduct.wholesaleTiers)) {
      for (const tier of selectedProduct.wholesaleTiers) {
        if (quantity >= tier.minQty) {
          currentUnitPrice = tier.pricePerUnit;
        }
      }
    }
  }

  const estimatedLineTotal = currentUnitPrice * quantity;
  const isMoqMet = userMode === 'retail' || quantity >= selectedProduct.wholesaleMoq;

  const handleAdd = () => {
    if (!isMoqMet) {
      showToast(`Wholesale Minimum Order Quantity is ${selectedProduct.wholesaleMoq} units`, 'warning');
      return;
    }
    addToQuote(selectedProduct, quantity);
    closeProductDetail();
  };

  return (
    <div 
      onClick={closeProductDetail}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn font-sans"
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl border border-slate-200 my-4 flex flex-col max-h-[92vh]"
      >
        
        {/* Modal Header Bar */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center space-x-2">
            <span className="text-xs bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded">
              {selectedProduct.sku}
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">&bull;</span>
            <span className="text-xs text-slate-300 font-medium hidden sm:inline">
              {selectedProduct.category}
            </span>
          </div>

          <button
            onClick={closeProductDetail}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close product modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            
            {/* Product Image & Badges (5 cols) */}
            <div className="md:col-span-5 space-y-3">
              <div className="aspect-square bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 relative group">
                <ProductImage
                  src={selectedProduct.image}
                  alt={selectedProduct.name}
                  category={selectedProduct.category}
                  brand={selectedProduct.brand}
                  className="w-full h-full object-contain"
                  containerClassName="w-full h-full relative flex items-center justify-center bg-slate-100 overflow-hidden"
                />

                <div className="absolute bottom-3 right-3 bg-slate-900/90 text-amber-400 text-xs px-2 py-0.5 rounded font-bold pointer-events-none">
                  {selectedProduct.brand}
                </div>
              </div>

              {/* Quick Spec Tags */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-slate-50 border border-slate-200 p-2 rounded-xl">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Net Tool Weight</div>
                  <div className="text-xs font-bold text-slate-800">{selectedProduct.weightKg} kg</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-2 rounded-xl">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Factory Warranty</div>
                  <div className="text-xs font-bold text-slate-800">{selectedProduct.warrantyYears} Years Commercial</div>
                </div>
              </div>
            </div>

            {/* Product Specs & RFQ Configurator (7 cols) */}
            <div className="md:col-span-7 space-y-4">
              
              <div>
                <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                  {selectedProduct.name}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {selectedProduct.shortDescription}
                </p>
              </div>

              {/* MOBILE SEGMENTED TABS (Pricing / Specs / Logistics) */}
              <div className="flex sm:hidden border-b border-slate-200 text-xs">
                <button
                  onClick={() => setActiveTab('pricing')}
                  className={`pb-2 px-3 font-bold border-b-2 transition-all ${
                    activeTab === 'pricing'
                      ? 'border-amber-500 text-amber-600'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  Pricing
                </button>
                <button
                  onClick={() => setActiveTab('specs')}
                  className={`pb-2 px-3 font-bold border-b-2 transition-all ${
                    activeTab === 'specs'
                      ? 'border-amber-500 text-amber-600'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  Technical Specs
                </button>
                <button
                  onClick={() => setActiveTab('logistics')}
                  className={`pb-2 px-3 font-bold border-b-2 transition-all ${
                    activeTab === 'logistics'
                      ? 'border-amber-500 text-amber-600'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  Depot & Warranty
                </button>
              </div>

              {/* PRICING & MOQ SECTION (Shown on desktop OR mobile activeTab === 'pricing') */}
              <div className={`space-y-4 ${activeTab === 'pricing' ? 'block' : 'hidden sm:block'}`}>
                
                {/* State-Adaptive Pricing Banner */}
                {userMode === 'retail' ? (
                  <div className="bg-slate-50 border border-slate-200 p-3.5 sm:p-4 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">Standard Contractor Rate:</span>
                      <div className="text-right">
                        <span className="text-2xl font-black text-slate-900">₵{selectedProduct.retailPrice.toFixed(2)}</span>
                        <span className="text-[11px] text-slate-500 block">/ unit excl. VAT</span>
                      </div>
                    </div>
                    
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl flex items-center justify-between">
                      <span>Purchasing for a commercial project or distributor?</span>
                      <span className="font-bold text-amber-900 underline ml-1 cursor-pointer">
                        Wholesale: ₵{selectedProduct.wholesalePrice.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-900 text-white p-3.5 sm:p-4 rounded-2xl space-y-3 border border-slate-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>Wholesale Partner Rate</span>
                        </span>
                        <div className="text-xs text-slate-300 mt-0.5">
                          MOQ Requirement: <strong className="text-white">{selectedProduct.wholesaleMoq} units</strong>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-2xl font-black text-amber-400">
                          ₵{currentUnitPrice.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          (Saves ₵{(selectedProduct.retailPrice - currentUnitPrice).toFixed(2)} vs Retail)
                        </div>
                      </div>
                    </div>

                    {/* Tiered Price Table */}
                    <div className="border-t border-slate-800 pt-2.5">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                        Volume Tier Breakdown:
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-[11px] text-center">
                        <div className={`p-1.5 rounded-lg border ${quantity < 20 ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold' : 'bg-slate-800/80 border-slate-700 text-slate-400'}`}>
                          <div>MOQ ({selectedProduct.wholesaleMoq}+)</div>
                          <div className="text-white font-bold">₵{selectedProduct.wholesalePrice.toFixed(2)}</div>
                        </div>
                        {selectedProduct.wholesaleTiers && selectedProduct.wholesaleTiers.map((tier, idx) => (
                          <div 
                            key={idx}
                            className={`p-1.5 rounded-lg border ${
                              quantity >= tier.minQty && (idx === selectedProduct.wholesaleTiers.length - 1 || quantity < selectedProduct.wholesaleTiers[idx + 1].minQty)
                                ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold' 
                                : 'bg-slate-800/80 border-slate-700 text-slate-400'
                            }`}
                          >
                            <div>{tier.minQty}+ pcs</div>
                            <div className="text-white font-bold">₵{tier.pricePerUnit.toFixed(2)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Quantity Stepper & RFQ Add Action */}
                <div className="bg-slate-50 border border-slate-200 p-3.5 sm:p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-800 block">
                        Quantity:
                      </label>
                      {userMode === 'wholesale' && (
                        <span className="text-[10px] text-slate-500">
                          Minimum order: {selectedProduct.wholesaleMoq} units
                        </span>
                      )}
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => setQuantity(Math.max(userMode === 'wholesale' ? selectedProduct.wholesaleMoq : 1, quantity - 1))}
                        className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center font-bold"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={userMode === 'wholesale' ? selectedProduct.wholesaleMoq : 1}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-16 text-center text-xs font-bold bg-white border border-slate-300 rounded-lg py-1.5"
                      />
                      <button
                        onClick={() => setQuantity(quantity + 1)}
                        className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center font-bold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Calculated Subtotal */}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Subtotal:</span>
                    <span className="font-black text-slate-900 text-base">
                      ₵{estimatedLineTotal.toFixed(2)}
                    </span>
                  </div>

                  <button
                    onClick={handleAdd}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl flex items-center justify-center space-x-2 shadow-md transition-all cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4 stroke-[2.5]" />
                    <span>Add {quantity} Units to Cart</span>
                  </button>

                  <a
                    href={orderOnWhatsAppUrl(selectedProduct)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center border border-emerald-600 text-emerald-700 hover:bg-emerald-50 transition-colors"
                  >
                    Order on WhatsApp
                  </a>
                </div>

              </div>

              {/* TECHNICAL SPECS TAB / SECTION */}
              <div className={`space-y-3 ${activeTab === 'specs' ? 'block' : 'hidden sm:block'}`}>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
                  <span>Engineering Specifications</span>
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {selectedProduct.specs && selectedProduct.specs.map((spec, idx) => (
                    <div key={idx} className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl">
                      <div className="text-[10px] text-slate-500 font-bold uppercase">{spec.label}</div>
                      <div className="text-xs font-bold text-slate-900">{spec.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* DELIVERY & WARRANTY TAB / SECTION */}
              <div className={`space-y-3 ${activeTab === 'logistics' ? 'block' : 'hidden sm:block'}`}>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Warranty & Logistics Terms</span>
                </h3>
                <div className="space-y-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 p-3 rounded-xl leading-relaxed">
                  <div className="flex items-start gap-2">
                    <Truck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>Courier delivery across Greater Accra and regional station transport nationwide.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{selectedProduct.warranty} backed by local repair workshop and parts inventory.</span>
                  </div>
                </div>
              </div>

            </div>

          </div>

        </div>

      </div>
    </div>
  );
};
