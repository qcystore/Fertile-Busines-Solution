import React, { useState, useMemo, useEffect } from 'react';
import { CATEGORIES } from '../data/products';
import { Product } from '../types';
import { ProductCard } from './ProductCard';
import { useQuote } from '../context/QuoteContext';
import { motion } from 'motion/react';
import { 
  Filter, 
  Search, 
  Building2, 
  Layers, 
  SlidersHorizontal, 
  ShieldCheck, 
  Check, 
  Zap,
  ArrowRight,
  Truck,
  ClipboardList,
  X,
  ChevronDown,
  Package,
  Loader2,
  CheckCircle2
} from 'lucide-react';

export const ProductCatalog: React.FC = () => {
  const { 
    userMode, 
    setCurrentView, 
    totalItemsCount, 
    searchQuery, 
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    products,
    isProductsLoading,
    refreshProducts
  } = useQuote();

  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'power'>('featured');

  // Random featured products
  const randomFeatured = useMemo(() => {
    return products.slice(0, 4);
  }, [products]);

  // Extract unique brands
  const brands = useMemo(() => {
    const set = new Set(products.map(p => p.brand).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [products]);

  const activeFiltersCount = (selectedCategory !== 'All Categories' ? 1 : 0) + 
                             (selectedBrand !== 'All' ? 1 : 0) + 
                             (searchQuery ? 1 : 0);

  const resetFilters = () => {
    setSelectedCategory('All Categories');
    setSelectedBrand('All');
    setSearchQuery('');
  };

  const filteredProducts = useMemo(() => {
    let list = products.filter(product => {
      const matchCategory = selectedCategory === 'All Categories' || product.category === selectedCategory;
      const matchBrand = selectedBrand === 'All' || product.brand === selectedBrand;
      const matchSearch = 
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.shortDescription.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.category.toLowerCase().includes(searchQuery.toLowerCase());

      return matchCategory && matchBrand && matchSearch;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => (userMode === 'wholesale' ? a.wholesalePrice - b.wholesalePrice : a.retailPrice - b.retailPrice));
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => (userMode === 'wholesale' ? b.wholesalePrice - a.wholesalePrice : b.retailPrice - a.retailPrice));
    } else if (sortBy === 'power') {
      list = [...list].sort((a, b) => b.weightKg - a.weightKg);
    }

    return list;
  }, [products, selectedCategory, selectedBrand, searchQuery, sortBy, userMode]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <div className="w-full bg-[#f8f9fa] pb-8 pt-4">
        {/* Replace standard wrapper with max-w-[1400px] wrapper for Hero */}
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-8">
          
          {/* Hero Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Main Hero Banner */}
            <div className="lg:col-span-8 relative rounded-2xl overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 border border-slate-800 min-h-[220px] sm:min-h-[260px] lg:min-h-[290px] shadow-sm">
              {/* Subtle architectural grid pattern */}
              <div 
                className="absolute inset-0 opacity-[0.07]" 
                style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '16px 16px' }}
              />
              <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-gradient-to-l from-amber-500/10 to-transparent pointer-events-none" />
              
              <div className="relative z-10 p-6 sm:p-8 md:p-10 h-full flex flex-col justify-center max-w-xl">
                <div className="text-[10px] md:text-xs font-bold tracking-widest text-amber-400 uppercase mb-2 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  FERTILE BUSINESS SOLUTIONS · INDUSTRIAL PROCUREMENT
                </div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-white mb-2 md:mb-3 leading-tight tracking-tight">
                  Essential Equipment. Managed. Delivered.
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed font-medium">
                  Direct commercial supply, proforma RFQ generation, wholesale contractor pricing, and fast depot dispatch across Ghana.
                </p>
                
                <div className="pt-4 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                    Tiered B2B Rates
                  </span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                    Instant Proforma RFQs
                  </span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                    Depot Stock Dispatch
                  </span>
                </div>
              </div>
            </div>

            {/* Side Featured Grid (2x2) */}
            <div className="lg:col-span-4 flex flex-col">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                    FEATURED AT FERTILE BUSINESS
                  </div>
                  <h2 className="text-xl font-bold text-slate-800">What to explore now</h2>
                </div>
                {products.length > 0 && (
                  <button
                    onClick={() => { setSelectedCategory('All Categories'); setCurrentView('all-products'); }}
                    className="text-xs font-bold text-amber-700 hover:text-amber-900 hover:underline flex items-center gap-1 shrink-0"
                  >
                    <span>All Products</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              
              {randomFeatured.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 flex-1">
                  {randomFeatured.map((product, idx) => (
                    <ProductCard key={product.id} product={product} index={idx} />
                  ))}
                </div>
              ) : (
                <div className="flex-1 bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col justify-center space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Building2 className="w-4 h-4 text-amber-600" />
                    <span>Commercial Trade Desk</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Submit bulk material lists for custom pricing or sign in to access your company's negotiated procurement terms.
                  </p>
                  <button
                    onClick={() => setCurrentView('wholesale-apply')}
                    className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
                  >
                    Apply for Wholesale Trade Terms
                  </button>
                </div>
              )}
            </div>

          </div>

        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-3 sm:space-y-5 font-sans pb-16 md:pb-6">
        
        {/* Active search chip on mobile if search is typed */}
        {searchQuery && (
          <div className="lg:hidden flex items-center justify-between bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg text-xs">
            <span className="text-amber-900 font-semibold">
              Search results for: <strong>"{searchQuery}"</strong>
            </span>
            <button 
              onClick={() => setSearchQuery('')}
              className="text-amber-700 hover:text-amber-900 font-bold ml-2 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* DESKTOP-ONLY Category Pills Strip (Hidden on mobile) */}
        <div className="hidden lg:flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          {CATEGORIES.map((cat, idx) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={idx}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full font-semibold whitespace-nowrap shrink-0 transition-all text-xs border ${
                  isSelected
                    ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Main Catalog View: Desktop Sidebar Filters + Products Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        
        {/* Left Desktop Sidebar Filter (3 Cols - Hidden on Mobile to preserve clean layout) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-amber-500" />
              <span>Catalog Filters</span>
            </h3>
            {activeFiltersCount > 0 && (
              <button
                onClick={resetFilters}
                className="text-[11px] text-amber-600 hover:underline font-semibold"
              >
                Reset All
              </button>
            )}
          </div>

          {/* Categories in Sidebar */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Tool Categories</label>
            <div className="space-y-0.5">
              {CATEGORIES.map((cat, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedCategory(cat)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-between ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-amber-400 font-bold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{cat}</span>
                  {selectedCategory === cat && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {/* Brand Filter */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700">Manufacturer / Brand</label>
            <div className="space-y-0.5">
              {brands.map((brand, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedBrand(brand)}
                  className={`w-full text-left px-2.5 py-1 rounded-md text-xs transition-colors flex items-center justify-between ${
                    selectedBrand === brand
                      ? 'bg-amber-50 text-amber-900 font-bold border border-amber-200'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{brand}</span>
                </button>
              ))}
            </div>
          </div>

        </aside>

        {/* Right Main Grid (9 Cols on Desktop, Full Width on Mobile) */}
        <main className="lg:col-span-9 space-y-3">
          
          {/* Controls Bar: Count & Sort */}
          <div className="bg-white p-2 sm:p-2.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2 text-xs">
            <div className="text-slate-600 font-medium">
              Showing <strong className="text-slate-900 font-bold">{filteredProducts.length}</strong> tools
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 hidden sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="featured">Featured & Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="power">Heavy Rating</option>
              </select>
            </div>
          </div>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800">No tools matched your active filters.</p>
              <button
                onClick={resetFilters}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
              {filteredProducts.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} />
              ))}
            </div>
          )}

        </main>

      </div>
    </div>
    </motion.div>
  );
};
