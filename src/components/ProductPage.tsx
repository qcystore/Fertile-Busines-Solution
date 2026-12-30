import React, { useState, useEffect, useMemo } from 'react';
import { useQuote } from '../context/QuoteContext';
import { Product } from '../types';
import { ProductImage, getPrimaryCachedImageUrl } from './ProductImage';
import { preloadImageUrl } from '../lib/imageCache';
import { orderOnWhatsAppUrl } from '../lib/orderWhatsApp';
import { 
  ArrowLeft, 
  ShieldCheck, 
  Truck, 
  Building2, 
  Layers, 
  Check, 
  Plus, 
  Minus, 
  Share2, 
  FileText, 
  MapPin, 
  AlertCircle, 
  Clock, 
  BadgePercent,
  CheckCircle2,
  ChevronRight,
  PackageCheck,
  PhoneCall,
  Lock,
  Boxes,
  Package
} from 'lucide-react';

interface ParsedDescription {
  paragraphs: string[];
  specPairs: { label: string; value: string }[];
  bullets: string[];
}

function parseProductDescription(rawText?: string): ParsedDescription {
  if (!rawText || !rawText.trim()) {
    return { paragraphs: [], specPairs: [], bullets: [] };
  }

  // First split by real newlines
  let rawLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[•●▪︎\-–—*]+\s*/, '').trim())
    .filter(Boolean);

  // If everything arrived clumped on a single line, split on explicit delimiters (•, |, ;)
  if (rawLines.length === 1) {
    const single = rawLines[0];
    if (/[•|;]/.test(single)) {
      rawLines = single
        .split(/\s*[•|;]\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const paragraphs: string[] = [];
  const specPairs: { label: string; value: string }[] = [];
  const bullets: string[] = [];

  for (const line of rawLines) {
    // Detect clean "Label: Value" spec lines (ignoring URLs like https://)
    const colonIdx = line.indexOf(':');
    const isUrl = /https?:\/\//i.test(line);
    if (!isUrl && colonIdx > 1 && colonIdx <= 38) {
      const label = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      // Only treat as a spec pair if the label doesn't contain sentence punctuation
      if (label && value && !/[.!?]/.test(label)) {
        specPairs.push({ label, value });
        continue;
      }
    }

    if (rawLines.length > 1 && line.length <= 130) {
      bullets.push(line);
    } else {
      paragraphs.push(line);
    }
  }

  return { paragraphs, specPairs, bullets };
}

export const ProductPage: React.FC = () => {
  const { 
    selectedProduct, 
    setCurrentView, 
    userMode, 
    currentUser, 
    addToQuote, 
    showToast,
    openProductDetail,
    products
  } = useQuote();

  // If no product is selected, fallback to first product in live catalog
  const product: Product | undefined = selectedProduct || products[0];

  const isApprovedWholesaler = userMode === 'wholesale';
  const isPendingWholesaler = currentUser?.role === 'contractor' && !currentUser?.isWholesaleVerified;

  const [quantity, setQuantity] = useState(1);
  const [targetNote, setTargetNote] = useState('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<'specs' | 'logistics' | 'pricing-tiers'>('specs');
  const [justAdded, setJustAdded] = useState(false);

  // Multi-image list for product (e.g. 3 images per product row)
  const allImages = useMemo(() => {
    if (!product) return [];
    const list = [product.image, ...(product.galleryImages || [])];
    return Array.from(new Set(list.filter(Boolean)));
  }, [product?.image, product?.galleryImages]);

  const activeImage = allImages[activeImageIndex] || product?.image || '';

  // Reset image index when product changes & quietly preload gallery angles into cache
  useEffect(() => {
    setActiveImageIndex(0);
    allImages.slice(1, 6).forEach((imgUrl) => {
      const target = getPrimaryCachedImageUrl(imgUrl);
      if (target) preloadImageUrl(target);
    });
  }, [product?.id, allImages]);

  // Initialize quantity based on mode and MOQ
  useEffect(() => {
    if (!product) return;
    if (isApprovedWholesaler) {
      setQuantity(Math.max(product.wholesaleMoq, 1));
    } else {
      setQuantity(1);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [product, isApprovedWholesaler]);

  // Determine current unit price based on user tier & volume tiers
  let currentUnitPrice = product?.retailPrice ?? 0;
  if (product && isApprovedWholesaler) {
    currentUnitPrice = product.wholesalePrice;
    if (product.wholesaleTiers && Array.isArray(product.wholesaleTiers)) {
      for (const tier of product.wholesaleTiers) {
        if (quantity >= tier.minQty) {
          currentUnitPrice = tier.pricePerUnit;
        }
      }
    }
  }

  const isMoqMet = !product || !isApprovedWholesaler || quantity >= product.wholesaleMoq;
  const lineTotal = currentUnitPrice * quantity;

  const handleAdd = () => {
    if (!isMoqMet) {
      showToast(`Wholesale Minimum Order Quantity is ${product.wholesaleMoq} units`, 'warning');
      return;
    }
    addToQuote(product, quantity, targetNote);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);
  };

  const productCategorySet = useMemo(() => {
    if (!product) return new Set<string>();
    const set = new Set<string>([product.category.toLowerCase()]);
    (product.additionalCategories || []).forEach((c) => {
      if (c?.category) set.add(c.category.toLowerCase());
    });
    return set;
  }, [product]);

  const relatedProducts = product
    ? products
        .filter((p) => {
          if (p.id === product.id) return false;
          if (productCategorySet.has(p.category.toLowerCase())) return true;
          return (p.additionalCategories || []).some((c) => c?.category && productCategorySet.has(c.category.toLowerCase()));
        })
        .slice(0, 4)
    : [];

  // Fallback if not enough related in same category
  const displayedRelated = relatedProducts.length > 0 
    ? relatedProducts 
    : (product ? products.filter(p => p.id !== product.id).slice(0, 4) : []);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-slate-600 font-medium">Product details unavailable or product not found.</p>
        <button
          onClick={() => setCurrentView('catalog')}
          className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fadeIn">
      
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <nav className="flex items-center space-x-2 text-slate-500 overflow-x-auto py-0.5">
          <button 
            onClick={() => setCurrentView('catalog')}
            className="hover:text-amber-600 transition-colors font-semibold shrink-0"
          >
            Catalog
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <button 
            onClick={() => setCurrentView('catalog')}
            className="hover:text-amber-600 transition-colors font-medium shrink-0"
          >
            {product.category}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-slate-900 font-bold truncate max-w-[200px] sm:max-w-none">
            {product.name}
          </span>
        </nav>

        <button
          onClick={() => setCurrentView('catalog')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Tools Catalog</span>
        </button>
      </div>

      {/* Main Product Showcase Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        
        {/* Visuals Zone (6 cols) */}
        <div className="lg:col-span-6 space-y-4">
          
          {/* Main Visual Display on Main Body */}
          <div className="relative bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex items-center justify-center aspect-square sm:aspect-[4/3] shadow-2xs group">
            <ProductImage
              src={activeImage}
              alt={`${product.name} - View ${activeImageIndex + 1}`}
              category={product.category}
              brand={product.brand}
              priority={true}
              className="w-full h-full object-contain"
              containerClassName="w-full h-full relative flex items-center justify-center bg-slate-100 overflow-hidden"
            />

            {/* Top Left Chips: SKU & Brand */}
            <div className="absolute top-3 left-3 flex flex-col gap-1 items-start z-10 pointer-events-none">
              <span className="text-[11px] font-bold bg-slate-950 text-white px-2 py-0.5 rounded shadow-xs">
                SKU: {product.sku}
              </span>
              <span className="text-[11px] font-bold bg-amber-500 text-slate-950 px-2 py-0.5 rounded shadow-xs">
                {product.brand}
              </span>
            </div>

            {/* Photo Counter Badge if multiple images */}
            {allImages.length > 1 && (
              <div className="absolute bottom-3 right-3 bg-slate-950/80 backdrop-blur-xs text-white text-[11px] font-bold px-2 py-1 rounded-md z-10 shadow-sm flex items-center gap-1.5">
                <span>{activeImageIndex + 1} / {allImages.length} Photos</span>
              </div>
            )}
          </div>

          {/* Interactive Multi-Image Thumbnail Gallery (e.g. 3 images per product row) */}
          {allImages.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
              {allImages.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all shrink-0 min-w-[56px] min-h-[56px] focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                    activeImageIndex === idx 
                      ? 'border-amber-500 ring-2 ring-amber-500/30 shadow-xs' 
                      : 'border-slate-200 hover:border-slate-400 opacity-75 hover:opacity-100'
                  }`}
                  aria-label={`View photo ${idx + 1} of ${allImages.length}`}
                >
                  {img && img.trim() !== '' ? (
                    <ProductImage
                      src={img}
                      alt={`${product.sku} angle ${idx + 1}`}
                      category={product.category}
                      brand={product.brand}
                      blurBackground={false}
                      className="w-full h-full object-contain"
                      containerClassName="w-full h-full relative flex items-center justify-center bg-slate-100 overflow-hidden"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-100 flex items-center justify-center">
                      <Package className="w-4 h-4 text-slate-400" />
                    </div>
                  )}
                  <span className="absolute bottom-1 right-1 bg-slate-950/75 text-white text-[9px] font-bold px-1 rounded">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          )}

        </div>

        {/* Right Column: Pricing Logic, RFQ Actions & Specifications (6 cols) */}
        <div className="lg:col-span-6 space-y-5">
          
          {/* Header & Product Meta */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                {product.subcategory && product.subcategory.toLowerCase() !== product.category.toLowerCase()
                  ? `${product.category} › ${product.subcategory}`
                  : product.category}
              </span>
              {(product.additionalCategories || []).map((extra, idx) => (
                <span
                  key={`${extra.category}-${extra.subcategory || ''}-${idx}`}
                  className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200/80"
                >
                  {extra.subcategory ? `${extra.category} › ${extra.subcategory}` : extra.category}
                </span>
              ))}
              <span className="text-xs text-slate-400">&bull;</span>
              <span className="text-xs text-slate-500 font-medium">Commercial Duty</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight">
              {product.name}
            </h1>

            {(() => {
              const parsed = parseProductDescription(product.fullDescription || product.shortDescription);
              const hasStructured = parsed.paragraphs.length > 0 || parsed.specPairs.length > 0 || parsed.bullets.length > 0;
              if (!hasStructured) return null;

              return (
                <div className="space-y-3 pt-1 max-w-xl">
                  {parsed.paragraphs.length > 0 && (
                    <div className="space-y-2 text-sm text-slate-600 leading-relaxed">
                      {parsed.paragraphs.map((para, idx) => (
                        <p key={idx} className="whitespace-pre-line">
                          {para}
                        </p>
                      ))}
                    </div>
                  )}

                  {parsed.specPairs.length > 0 && (
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
                      {parsed.specPairs.map((pair, idx) => (
                        <div key={idx} className="flex flex-col border-b border-slate-200/60 pb-1.5 last:border-b-0 sm:last:border-b">
                          <span className="text-[11px] font-medium text-slate-500">{pair.label}</span>
                          <span className="font-bold text-slate-900 mt-0.5">{pair.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {parsed.bullets.length > 0 && (
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                      {parsed.bullets.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-snug">
                          <Check className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5 stroke-[2.5]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}
          </div>

          {/* PRICING & QUOTE MODULE - De-carded into open functional sections */}
          <div className="space-y-6 pt-4 border-t border-slate-200">
            
            {/* 1. Guest / Retail Buyer View */}
            {!isApprovedWholesaler && !isPendingWholesaler && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
                      Price
                    </span>
                    <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
                      ₵{product.retailPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                    Retail Rate
                  </span>
                </div>

                {/* Wholesale Conversion Banner */}
                <div className="border border-amber-300 bg-amber-50/70 rounded-xl p-4 flex items-start gap-3.5">
                  <Building2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1 flex-1">
                    <p className="font-bold text-slate-900 text-sm">
                      Buying for a Commercial Project or Resale?
                    </p>
                    <p className="text-slate-600 leading-relaxed text-xs">
                      Registered trade contractors save up to <strong>{product.wholesaleTiers?.[product.wholesaleTiers.length - 1]?.discountPct || 18}%</strong> with tiered wholesale volume pricing and 30-day trade credit.
                    </p>
                    <button
                      onClick={() => setCurrentView('wholesale-apply')}
                      className="inline-flex items-center gap-1 font-bold text-amber-800 underline hover:text-amber-900 pt-1"
                    >
                      <span>Submit Wholesale Partner Application</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Pending Wholesaler View */}
            {isPendingWholesaler && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
                      Standard Retail Price (Account Pending Review)
                    </span>
                    <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
                      ₵{product.retailPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    Pending Approval
                  </span>
                </div>

                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Your wholesale trade application is currently <strong>under review</strong> by FBS administration. Account is temporarily locked to retail pricing. Wholesale discounts and bulk ordering portals will unlock automatically upon verification.
                  </p>
                </div>
              </div>
            )}

            {/* 3. Approved Wholesaler View */}
            {isApprovedWholesaler && (
              <div className="space-y-5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-amber-700 uppercase tracking-wide">
                        Approved Wholesale Price
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Verified Partner
                      </span>
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">
                      ₵{currentUnitPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      <span className="text-sm text-slate-400 font-normal ml-1.5">/ unit</span>
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <span className="text-xs text-slate-400 line-through block">
                      Retail: ₵{product.retailPrice.toFixed(2)}
                    </span>
                    <span className="text-xs font-black text-emerald-700">
                      MOQ: {product.wholesaleMoq} Units
                    </span>
                  </div>
                </div>

                {/* Tiered Wholesale Matrix */}
                {product.wholesaleTiers && product.wholesaleTiers.length > 0 && (
                  <div className="space-y-2.5">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <BadgePercent className="w-4 h-4 text-amber-600" />
                      <span>Tiered Wholesale Volume Matrix</span>
                    </span>
                    
                    <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                      {product.wholesaleTiers.map((tier, idx) => {
                        const isActive = quantity >= tier.minQty && (idx === product.wholesaleTiers.length - 1 || quantity < product.wholesaleTiers[idx + 1].minQty);
                        return (
                          <div 
                            key={idx}
                            className={`p-3 rounded-xl border transition-all ${
                              isActive 
                                ? 'bg-amber-50 border-amber-500 text-slate-950 font-bold ring-2 ring-amber-500/30 shadow-2xs' 
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <div className="text-[11px] text-slate-500 font-medium">
                              {idx === product.wholesaleTiers.length - 1 ? `${tier.minQty}+ units` : `${tier.minQty} - ${product.wholesaleTiers[idx + 1].minQty - 1} units`}
                            </div>
                            <div className="font-black text-slate-900 mt-0.5 text-sm">
                              ₵{tier.pricePerUnit.toFixed(2)}
                            </div>
                            <div className="text-[11px] text-emerald-700 font-bold mt-0.5">
                              -{tier.discountPct}% off
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quantity Selector & Add to Quote Controls */}
            <div className="space-y-3 pt-1">
              
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-slate-800 shrink-0">Order Quantity:</span>
                
                <div className="flex items-center bg-white rounded-lg border border-slate-300 p-0.5 shadow-2xs">
                  <button
                    onClick={() => setQuantity(prev => Math.max(isApprovedWholesaler ? product.wholesaleMoq : 1, prev - 1))}
                    className="w-7 h-7 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-xs transition-colors"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={isApprovedWholesaler ? product.wholesaleMoq : 1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-12 text-center font-bold text-xs bg-transparent text-slate-900 focus:outline-none"
                  />
                  <button
                    onClick={() => setQuantity(prev => prev + 1)}
                    className="w-7 h-7 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-xs transition-colors"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Quick Increment buttons for wholesale */}
                {isApprovedWholesaler && (
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {[product.wholesaleMoq, product.wholesaleMoq * 2, product.wholesaleMoq * 5].map((val) => (
                      <button
                        key={val}
                        onClick={() => setQuantity(val)}
                        className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                          quantity === val 
                            ? 'bg-slate-900 text-amber-400 border-slate-900' 
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {val} units
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Line Total Calculation */}
              <div className="flex items-center justify-between text-xs py-2 px-3 bg-slate-100/80 rounded-lg">
                <span className="text-slate-600 font-semibold">Line Total:</span>
                <span className="text-base font-black text-slate-900">
                  ₵{lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Optional Project Note / Target Pricing Spec */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Project Note / Target Price Specification (Optional):
                </label>
                <input
                  type="text"
                  value={targetNote}
                  onChange={(e) => setTargetNote(e.target.value)}
                  placeholder="e.g. Include extra drill bits, jobsite delivery deadline 18th Sept..."
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs transition-colors"
                />
              </div>

              {/* Primary Action Button */}
              <button
                id="product-page-add-to-quote-btn"
                onClick={handleAdd}
                disabled={!isMoqMet}
                className={`w-full py-2.5 px-4 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xs ${
                  justAdded
                    ? 'bg-emerald-600 text-white'
                    : isMoqMet
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20 active:scale-[0.99]'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Added to Cart!</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>

              <a
                href={orderOnWhatsAppUrl(product!)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-emerald-600 text-emerald-700 hover:bg-emerald-50 transition-colors"
              >
                Order on WhatsApp
              </a>

              <div className="text-center pt-0.5">
                <span className="text-[11px] text-slate-500 font-medium">
                  Pay by MoMo, bank transfer or cash on delivery &bull; Pick up at Timber Market or Mamprobi
                </span>
              </div>

            </div>

          </div>

          {/* Technical Specs & Logistics Information - Open Section with Tabs */}
          <div className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex border-b border-slate-200 text-xs sm:text-sm font-bold">
              <button
                onClick={() => setActiveTab('specs')}
                className={`py-3 px-4 border-b-2 transition-colors ${
                  activeTab === 'specs' 
                    ? 'border-amber-500 text-slate-900 font-black' 
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                Engineering Specifications
              </button>
              <button
                onClick={() => setActiveTab('logistics')}
                className={`py-3 px-4 border-b-2 transition-colors ${
                  activeTab === 'logistics' 
                    ? 'border-amber-500 text-slate-900 font-black' 
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                Dispatch & Transport
              </button>
            </div>

            <div className="text-xs sm:text-sm py-2">
              {activeTab === 'specs' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-6">
                  <div className="border-b border-slate-100 pb-2">
                    <span className="text-slate-500 block text-xs">Brand / Manufacturer</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">{product.brand}</span>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <span className="text-slate-500 block text-xs">Model Reference SKU</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">{product.sku}</span>
                  </div>
                  {(product.specs || [])
                    .filter((s) => {
                      const lbl = (s.label || '').toLowerCase().trim();
                      return (
                        lbl &&
                        s.value &&
                        lbl !== 'model sku' &&
                        lbl !== 'model' &&
                        lbl !== 'sku' &&
                        lbl !== 'brand' &&
                        lbl !== 'category'
                      );
                    })
                    .map((spec, idx) => (
                      <div key={idx} className="border-b border-slate-100 pb-2">
                        <span className="text-slate-500 block text-xs">{spec.label}</span>
                        <span className="font-bold text-slate-900 mt-0.5 block">{spec.value}</span>
                      </div>
                    ))}
                  <div className="border-b border-slate-100 pb-2">
                    <span className="text-slate-500 block text-xs">Commercial Warranty</span>
                    <span className="font-bold text-emerald-700 mt-0.5 block">{product.warranty || '1-Year Commercial Warranty'}</span>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <span className="text-slate-500 block text-xs">Standard & Compliance</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">
                      {product.certifications?.join(' / ') || 'ISO 9001 / CE Certified'}
                    </span>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <span className="text-slate-500 block text-xs">Fulfillment & Delivery</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">
                      Direct Warehouse Logistics & Courier Dispatch
                    </span>
                  </div>
                </div>
              )}

              {activeTab === 'logistics' && (
                <div className="space-y-4 leading-relaxed text-slate-600">
                  <div className="flex items-start gap-3">
                    <Truck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-slate-900 block text-sm">Local Dispatch & Regional Station Transport</strong>
                      <span className="text-xs sm:text-sm">Same-day deliveries across Greater Accra (Tema, Spintex, Kasoa, Circle, Industrial Area) via verified courier fleet or cross-country parcel drop at regional transport stations (Kumasi, Takoradi, Tamale).</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                    <Building2 className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-slate-900 block text-sm">Commercial Bulk Delivery</strong>
                      <span className="text-xs sm:text-sm">Direct project site drop-offs available for high-volume orders, transport pallets, and container shipments.</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Related Commercial Tools Section */}
      <div className="pt-8 border-t border-slate-200 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Related Equipment in {product.category}
            </h2>
            <p className="text-xs text-slate-500">
              Frequently specified together on commercial tenders and site projects
            </p>
          </div>

          <button
            onClick={() => setCurrentView('catalog')}
            className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1"
          >
            <span>View All</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {displayedRelated.map((relProduct) => (
            <div
              key={relProduct.id}
              onClick={() => openProductDetail(relProduct)}
              className="group bg-white rounded-xl border border-slate-200 hover:border-amber-500/80 p-3 sm:p-4 cursor-pointer transition-all hover:shadow-md flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="aspect-square bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center">
                  <ProductImage 
                    src={relProduct.image} 
                    alt={relProduct.name}
                    category={relProduct.category}
                    brand={relProduct.brand}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="text-[10px] text-slate-500">{relProduct.sku}</div>
                <h3 className="text-xs font-bold text-slate-900 group-hover:text-amber-600 line-clamp-2">
                  {relProduct.name}
                </h3>
              </div>

              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-black text-slate-900">
                  {isApprovedWholesaler 
                    ? `₵${relProduct.wholesalePrice.toFixed(2)}` 
                    : `₵${relProduct.retailPrice.toFixed(2)}`}
                </span>
                <span className="text-[10px] text-amber-700 font-bold group-hover:underline">
                  View Specs &rarr;
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
