import React, { useState, useMemo } from 'react';
import { useQuote } from '../context/QuoteContext';
import { Product } from '../types';
import { 
  Building2, 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Send, 
  SlidersHorizontal, 
  FileSpreadsheet, 
  ShieldCheck, 
  AlertCircle, 
  ArrowRight,
  ClipboardList,
  CheckCircle2,
  ChevronDown,
  Layers,
  Loader2
} from 'lucide-react';

export const BulkOrderPortal: React.FC = () => {
  const { wholesaleCompany, addToQuote, showToast, setCurrentView, setIsCartOpen, openProductDetail, products, categories } = useQuote();

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('All');
  const [pastedMatrix, setPastedMatrix] = useState('');
  const [showMatrixHelper, setShowMatrixHelper] = useState(false);
  const [activeViewTab, setActiveViewTab] = useState<'catalog' | 'matrix'>('catalog');
  const [isTransferring, setIsTransferring] = useState(false);

  // Handle quantity change
  const handleQuantityChange = (productId: string, value: number) => {
    setQuantities(prev => ({
      ...prev,
      [productId]: Math.max(0, value),
    }));
  };

  // Helper to get tiered wholesale price for given quantity
  const getTierPriceForProduct = (product: Product, qty: number): number => {
    let price = product.wholesalePrice;
    if (product.wholesaleTiers && Array.isArray(product.wholesaleTiers)) {
      for (const tier of product.wholesaleTiers) {
        if (qty >= tier.minQty) {
          price = tier.pricePerUnit;
        }
      }
    }
    return price;
  };

  // Calculate items with qty > 0
  const activeBulkItems = useMemo(() => {
    const items: { product: Product; quantity: number; unitPrice: number; lineTotal: number; isValidMoq: boolean }[] = [];
    
    Object.entries(quantities).forEach(([prodId, rawQty]) => {
      const qty = Number(rawQty) || 0;
      if (qty > 0) {
        const prod = products.find(p => p.id === prodId);
        if (prod) {
          const unitPrice = getTierPriceForProduct(prod, qty);
          items.push({
            product: prod,
            quantity: qty,
            unitPrice,
            lineTotal: unitPrice * qty,
            isValidMoq: qty >= prod.wholesaleMoq,
          });
        }
      }
    });

    return items;
  }, [quantities]);

  const totalUnits = activeBulkItems.reduce((acc, item) => acc + item.quantity, 0);
  const totalEstimatedValue = activeBulkItems.reduce((acc, item) => acc + item.lineTotal, 0);
  const hasInvalidMoq = activeBulkItems.some(i => !i.isValidMoq);

  const handleAddAllToQuote = () => {
    if (activeBulkItems.length === 0) {
      showToast('Please enter quantities for at least one item', 'warning');
      return;
    }

    if (hasInvalidMoq) {
      showToast('Some items are below Wholesale Minimum Order Quantity (MOQ)', 'warning');
      return;
    }

    setIsTransferring(true);
    setTimeout(() => {
      activeBulkItems.forEach(item => {
        addToQuote(item.product, item.quantity);
      });
      setIsTransferring(false);
      showToast(`Added ${activeBulkItems.length} wholesale SKUs to Quote List`, 'success');
      setCurrentView('catalog');
      setIsCartOpen(true);
    }, 450);
  };

  const handleParseMatrix = () => {
    if (!pastedMatrix.trim()) return;

    const lines = pastedMatrix.split('\n');
    const newQtyMap = { ...quantities };
    let matchCount = 0;

    lines.forEach(line => {
      const parts = line.split(/[,\t\s:]+/).filter(Boolean);
      if (parts.length >= 2) {
        const skuInput = parts[0].trim().toUpperCase();
        const qtyInput = parseInt(parts[1].trim(), 10);

        if (!isNaN(qtyInput) && qtyInput > 0) {
          const matchedProd = products.find(p => p.sku.toUpperCase() === skuInput || p.sku.toUpperCase().includes(skuInput));
          if (matchedProd) {
            newQtyMap[matchedProd.id] = (newQtyMap[matchedProd.id] || 0) + qtyInput;
            matchCount++;
          }
        }
      }
    });

    setQuantities(newQtyMap);
    setPastedMatrix('');
    setShowMatrixHelper(false);
    showToast(`Parsed ${matchCount} SKUs successfully into Bulk Order Matrix`, 'success');
  };

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchCat = selectedCategoryTab === 'All' || p.category === selectedCategoryTab;
      const matchSearch = p.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
                          p.sku.toLowerCase().includes(searchFilter.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [searchFilter, selectedCategoryTab]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-4 font-sans pb-20 md:pb-6">
      
      {/* Header - Open Layout with breathing room */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="space-y-1">
          <div className="text-[11px] uppercase tracking-wider font-bold text-amber-600">
            Rapid Procurement &bull; Tier Code: {wholesaleCompany.accountNo}
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
            Rapid Bulk Order & SKU Matrix Portal
          </h1>
          <p className="text-xs text-slate-600">
            Account: <strong className="text-slate-900">{wholesaleCompany.name}</strong> &bull; Verified Tier 1 Partner
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="toggle-sku-matrix-view-btn"
            onClick={() => setActiveViewTab(activeViewTab === 'catalog' ? 'matrix' : 'catalog')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
            <span>{activeViewTab === 'matrix' ? 'Show Catalog Grid' : 'Paste SKU Matrix'}</span>
          </button>
        </div>
      </div>

      {/* CSV / SKU Matrix Quick Importer (Toggled via button / tab) */}
      {activeViewTab === 'matrix' && (
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5 animate-fadeIn">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-500" />
              <span>Paste SKU / Qty Matrix (CSV or TSV)</span>
            </h2>
            <button onClick={() => setActiveViewTab('catalog')} className="text-xs text-slate-400 hover:text-slate-800">
              ✕ Close
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Paste rows directly from Excel or ERP (Format: <code className="bg-slate-100 px-1 py-0.5 rounded">SKU, Quantity</code>)
          </p>
          <textarea
            rows={3}
            value={pastedMatrix}
            onChange={(e) => setPastedMatrix(e.target.value)}
            placeholder="FBS-HD38, 10&#10;FBS-AG230, 20&#10;FBS-IW850, 15"
            className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <div className="flex justify-end">
            <button
              onClick={handleParseMatrix}
              className="px-3 py-1.5 bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold rounded-lg transition-all"
            >
              Import SKUs into Order
            </button>
          </div>
        </div>
      )}

      {/* Category Tabs & Quick Search Bar */}
      <div className="space-y-2">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <button
            onClick={() => setSelectedCategoryTab('All')}
            className={`px-3 py-1 rounded-full font-semibold whitespace-nowrap shrink-0 transition-all border ${
              selectedCategoryTab === 'All'
                ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-2xs'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            All Tools
          </button>
          {categories.filter((c) => c !== 'All Categories').map((cat, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedCategoryTab(cat)}
              className={`px-3 py-1 rounded-full font-semibold whitespace-nowrap shrink-0 transition-all border ${
                selectedCategoryTab === cat
                  ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search within Bulk Order */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search SKU or tool name in bulk table..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full text-xs bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
        </div>
      </div>

      {/* DESKTOP VIEW: High-Speed Alternating Table (Hidden on Mobile) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4 font-bold">SKU Code</th>
                <th className="py-3 px-4 font-bold">Product Description</th>
                <th className="py-3 px-3 text-center font-bold">MOQ</th>
                <th className="py-3 px-4 text-right font-bold">Base Wholesale</th>
                <th className="py-3 px-4 text-center font-bold w-36">Order Qty</th>
                <th className="py-3 px-4 text-right font-bold">Effective Rate</th>
                <th className="py-3 px-4 text-right font-bold">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((prod, index) => {
                const qty = quantities[prod.id] || 0;
                const effectivePrice = getTierPriceForProduct(prod, qty);
                const lineTotal = effectivePrice * qty;
                const isMoqMet = qty === 0 || qty >= prod.wholesaleMoq;

                return (
                  <tr 
                    key={prod.id} 
                    className={`transition-colors ${
                      qty > 0 
                        ? 'bg-amber-50/70 font-semibold' 
                        : index % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                    } hover:bg-slate-100/80`}
                  >
                    <td className="py-3 px-4 font-bold text-slate-900 text-[11px]">
                      <button 
                        onClick={() => openProductDetail(prod)}
                        className="hover:text-amber-600 transition-colors font-bold text-left cursor-pointer"
                        title="View product page"
                      >
                        {prod.sku}
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <button
                        onClick={() => openProductDetail(prod)}
                        className="font-bold text-slate-900 hover:text-amber-600 text-left transition-colors cursor-pointer block"
                        title="View product page"
                      >
                        {prod.name}
                      </button>
                      <div className="text-[10px] text-slate-500">{prod.category} &bull; {prod.brand}</div>
                    </td>

                    <td className="py-3 px-3 text-center">
                      <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded">
                        {prod.wholesaleMoq} min
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right font-semibold text-slate-700">
                      ₵{prod.wholesalePrice.toFixed(2)}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          onClick={() => handleQuantityChange(prod.id, qty - (qty <= prod.wholesaleMoq && qty > 0 ? prod.wholesaleMoq : 5))}
                          className="w-7 h-7 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={qty === 0 ? '' : qty}
                          placeholder="0"
                          onChange={(e) => handleQuantityChange(prod.id, parseInt(e.target.value) || 0)}
                          className={`w-14 text-center text-xs font-bold py-1 border rounded focus:outline-none focus:ring-1 focus:ring-amber-500 ${
                            qty > 0 && !isMoqMet 
                              ? 'border-red-400 bg-red-50 text-red-700' 
                              : qty > 0 
                              ? 'border-amber-500 bg-white text-slate-950' 
                              : 'border-slate-300 bg-slate-50 text-slate-800'
                          }`}
                        />
                        <button
                          onClick={() => handleQuantityChange(prod.id, qty === 0 ? prod.wholesaleMoq : qty + 5)}
                          className="w-7 h-7 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      {qty > 0 && !isMoqMet && (
                        <div className="text-[10px] text-red-600 font-bold text-center mt-1">
                          Min {prod.wholesaleMoq} required
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      ₵{effectivePrice.toFixed(2)}
                    </td>

                    <td className="py-3 px-4 text-right font-bold text-slate-950">
                      {lineTotal > 0 ? `₵${lineTotal.toFixed(2)}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MOBILE VIEW: Clean, Minimalist Cards with Alternating Tones (Block on Mobile, Hidden on Desktop) */}
      <div className="block md:hidden space-y-2.5">
        {filteredProducts.map((prod, index) => {
          const qty = quantities[prod.id] || 0;
          const effectivePrice = getTierPriceForProduct(prod, qty);
          const lineTotal = effectivePrice * qty;
          const isMoqMet = qty === 0 || qty >= prod.wholesaleMoq;

          return (
            <div
              key={prod.id}
              className={`p-3.5 rounded-xl border transition-all ${
                qty > 0
                  ? 'bg-amber-50/80 border-amber-300 shadow-xs'
                  : index % 2 === 0
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50/90 border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => openProductDetail(prod)}
                      className="text-[10px] bg-slate-900 text-amber-400 hover:bg-amber-500 hover:text-slate-950 font-bold px-1.5 py-0.5 rounded transition-colors"
                    >
                      {prod.sku}
                    </button>
                    <span className="text-[10px] text-slate-500 font-medium">{prod.brand}</span>
                  </div>
                  <h3 
                    onClick={() => openProductDetail(prod)}
                    className="font-bold text-xs text-slate-900 mt-1 leading-snug hover:text-amber-600 transition-colors cursor-pointer"
                  >
                    {prod.name}
                  </h3>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-slate-900">
                    ₵{effectivePrice.toFixed(2)}/unit
                  </div>
                  <div className="text-[10px] text-slate-500">
                    MOQ: {prod.wholesaleMoq} pcs
                  </div>
                </div>
              </div>

              {/* Controls & Line Total */}
              <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => handleQuantityChange(prod.id, qty - (qty <= prod.wholesaleMoq && qty > 0 ? prod.wholesaleMoq : 5))}
                    className="w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center justify-center font-bold text-sm"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={qty === 0 ? '' : qty}
                    placeholder="0"
                    onChange={(e) => handleQuantityChange(prod.id, parseInt(e.target.value) || 0)}
                    className={`w-14 text-center text-xs font-bold py-1.5 border rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 ${
                      qty > 0 && !isMoqMet
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : qty > 0
                        ? 'border-amber-500 bg-white text-slate-950 font-black'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  />
                  <button
                    onClick={() => handleQuantityChange(prod.id, qty === 0 ? prod.wholesaleMoq : qty + 5)}
                    className="w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center justify-center font-bold text-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-right">
                  <div className="text-[10px] text-slate-500 uppercase font-bold">Subtotal</div>
                  <div className="text-xs font-black text-slate-950">
                    {lineTotal > 0 ? `₵${lineTotal.toFixed(2)}` : '₵0.00'}
                  </div>
                </div>
              </div>

              {qty > 0 && !isMoqMet && (
                <div className="text-[10px] text-red-600 font-bold mt-1.5">
                  &bull; Quantity below Minimum Order Quantity ({prod.wholesaleMoq} units)
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Fixed/Sticky Bulk Order Footer Summary Bar */}
      <div className="bg-slate-900 text-white p-3 sm:p-4 rounded-xl border border-slate-800 shadow-md flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
            Selected Bulk Order Summary
          </div>
          <div className="flex items-center space-x-2 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-amber-400">
              ₵{totalEstimatedValue.toFixed(2)}
            </span>
            <span className="text-xs text-slate-300">
              ({activeBulkItems.length} SKUs &bull; {totalUnits} Units)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            id="transfer-bulk-to-rfq-btn"
            onClick={handleAddAllToQuote}
            disabled={activeBulkItems.length === 0 || hasInvalidMoq || isTransferring}
            aria-busy={isTransferring}
            className={`w-full sm:w-auto px-4 py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all ${
              activeBulkItems.length > 0 && !hasInvalidMoq && !isTransferring
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700 pointer-events-none'
            }`}
          >
            {isTransferring ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Transferring to RFQ Sheet...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Transfer {activeBulkItems.length} Items to RFQ Sheet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

    </div>
  );
};
