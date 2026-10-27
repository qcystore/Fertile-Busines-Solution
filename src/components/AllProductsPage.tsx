import React, { useState, useEffect, useRef } from 'react';
import { CATEGORIES } from '../data/products';
import { ProductCard } from './ProductCard';
import { Pagination } from './Pagination';
import { useQuote } from '../context/QuoteContext';
import { getPaginatedProducts, getOverallProductCount } from '../lib/supabase';
import { Product } from '../types';
import { ChevronDown, Search, Loader2, SlidersHorizontal, RefreshCw, Package } from 'lucide-react';

export const AllProductsPage: React.FC = () => {
  const { 
    setCurrentView, 
    searchQuery, 
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
  } = useQuote();

  // Server-Side Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(24);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [overallCount, setOverallCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'power' | 'brand-asc' | 'brand-desc'>('featured');

  const topRef = useRef<HTMLDivElement>(null);

  // Load overall backend product count
  useEffect(() => {
    getOverallProductCount().then(setOverallCount).catch(() => {});
  }, []);

  // Reset to page 1 on category, search, or sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery, sortBy]);

  // Fetch paginated slice directly from Supabase
  useEffect(() => {
    let isCancelled = false;

    const fetchItems = async () => {
      setIsLoading(true);
      try {
        const res = await getPaginatedProducts({
          category: selectedCategory,
          search: searchQuery,
          page: currentPage,
          limit: pageSize,
          sortBy,
        });

        if (!isCancelled) {
          setProducts(res.data);
          setTotalCount(res.total);
          setTotalPages(res.totalPages);
        }
      } catch (err) {
        console.error('Error fetching paginated products:', err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchItems();
    return () => {
      isCancelled = true;
    };
  }, [selectedCategory, searchQuery, currentPage, pageSize, sortBy]);

  const scrollToTop = () => {
    if (topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div ref={topRef} className="w-full bg-slate-50 min-h-screen pb-24 pt-4 sm:pt-6">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-6">
        
        {/* Simple Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-50 text-amber-900 border border-amber-200 flex items-center gap-1 shadow-2xs">
                <Package className="w-3 h-3 text-amber-600" />
                <span>{overallCount > 0 ? `${overallCount.toLocaleString()} Products in Catalog` : 'Equipment Catalog'}</span>
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Server-Paginated High Performance
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              {selectedCategory === 'All Categories' ? 'Full Product Catalog' : selectedCategory}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button 
              onClick={() => setCurrentView('catalog')}
              className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
            >
              Home
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-slate-900 font-semibold">
              {selectedCategory === 'All Categories' ? 'Products' : selectedCategory}
            </span>
          </div>
        </div>

        {/* Category Filter Controls */}
        <div className="space-y-3">
          {/* Mobile Category Dropdown Selector (< md) */}
          <div className="md:hidden">
            <label htmlFor="all-products-mobile-cat-dropdown" className="sr-only">
              Filter by Equipment Category
            </label>
            <div className="relative">
              <select
                id="all-products-mobile-cat-dropdown"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full appearance-none bg-white border border-slate-300 rounded-lg px-3.5 py-2.5 pr-9 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 shadow-2xs"
              >
                {CATEGORIES.map((cat, idx) => (
                  <option key={idx} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Desktop Filter Pills (>= md) */}
          <div className="hidden md:flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat, idx) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={idx}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-slate-200 shadow-2xs'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Controls & Counts Bar */}
        <div className="bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-slate-600 font-medium flex items-center gap-2">
            <span>
              Showing <strong className="text-slate-900 font-bold">{totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}</strong>–
              <strong className="text-slate-900 font-bold">{Math.min(currentPage * pageSize, totalCount)}</strong> of{' '}
              <strong className="text-slate-900 font-bold">{totalCount.toLocaleString()}</strong> equipment items
            </span>
            {isLoading && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500 text-[11px]">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer shadow-2xs"
              >
                <option value="featured">Featured & Popular</option>
                <option value="brand-asc">Brand: A to Z</option>
                <option value="brand-desc">Brand: Z to A</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="power">Heavy Rating</option>
              </select>
            </div>
          </div>
        </div>

        {/* Products Content */}
        {isLoading && products.length === 0 ? (
          <div className="py-20 text-center space-y-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
            <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-600">Retrieving catalog page from server...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <p className="text-sm font-bold text-slate-800">No products found</p>
            {searchQuery && (
              <p className="text-xs text-slate-500">
                No items match your search for "{searchQuery}"
              </p>
            )}
            <button
              onClick={() => {
                setSelectedCategory('All Categories');
                setSearchQuery('');
              }}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer shadow-sm"
            >
              Reset Filters & Show All
            </button>
          </div>
        ) : (
          <div className={`space-y-6 ${isLoading ? 'opacity-60 transition-opacity' : ''}`}>
            {/* Responsive Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-3 sm:gap-4">
              {products.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} />
              ))}
            </div>

            {/* Server-Side Pagination Bar */}
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalCount}
                itemsPerPage={pageSize}
                onPageChange={(p) => {
                  setCurrentPage(p);
                  scrollToTop();
                }}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                  setCurrentPage(1);
                  scrollToTop();
                }}
                pageSizeOptions={[12, 24, 48, 96]}
                isLoading={isLoading}
              />
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default AllProductsPage;
