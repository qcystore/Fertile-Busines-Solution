import React, { useMemo } from 'react';
import { CATEGORIES } from '../data/products';
import { ProductCard } from './ProductCard';
import { useQuote } from '../context/QuoteContext';
import { ChevronDown, ArrowRight } from 'lucide-react';

export const AllProductsPage: React.FC = () => {
  const { 
    userMode, 
    setCurrentView, 
    searchQuery, 
    selectedCategory,
    setSelectedCategory,
    products
  } = useQuote();

  // Filter products by search query and category
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const matchCategory = selectedCategory === 'All Categories' || product.category === selectedCategory;
      const matchSearch = 
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.brand.toLowerCase().includes(searchQuery.toLowerCase());

      return matchCategory && matchSearch;
    });
  }, [selectedCategory, searchQuery]);

  // Group products into category sections
  const categorizedSections = useMemo(() => {
    const relevantCategories = CATEGORIES.filter(c => c !== 'All Categories');
    
    return relevantCategories.map(cat => {
      const prodsInCat = filteredProducts.filter(p => p.category === cat);
      return {
        categoryName: cat,
        products: prodsInCat,
      };
    }).filter(section => section.products.length > 0);
  }, [filteredProducts]);

  return (
    <div className="w-full bg-slate-50 min-h-screen pb-24 pt-4 sm:pt-6">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-6">
        
        {/* Simple Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200/60">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {selectedCategory === 'All Categories' ? 'All Products' : selectedCategory}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button 
              onClick={() => setCurrentView('catalog')}
              className="text-slate-500 hover:text-slate-900 font-medium"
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
        <div className="space-y-2">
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Products Content */}
        {filteredProducts.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">No products found</p>
            {searchQuery && (
              <p className="text-xs text-slate-500 mt-1">
                No items match your search for "{searchQuery}"
              </p>
            )}
            <button
              onClick={() => setSelectedCategory('All Categories')}
              className="mt-4 px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
            >
              View All Products
            </button>
          </div>
        ) : (
          /* When All Categories is selected: show categories separated by a lightly visible line */
          selectedCategory === 'All Categories' ? (
            <div className="space-y-10 pt-2">
              {categorizedSections.map((section, idx) => (
                <section 
                  key={section.categoryName}
                  className={`${idx !== 0 ? 'pt-10 border-t border-slate-200/70' : ''}`}
                >
                  {/* Category Header */}
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                      {section.categoryName}
                    </h2>
                    <button
                      onClick={() => setSelectedCategory(section.categoryName)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline lowercase group cursor-pointer"
                      title={`View all ${section.categoryName} products`}
                    >
                      <span>all</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 text-slate-500 group-hover:text-slate-900" />
                    </button>
                  </div>

                  {/* Products Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                    {section.products.map((product, pIdx) => (
                      <ProductCard key={product.id} product={product} index={pIdx} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            /* When a specific category is selected */
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-2">
                <span>{filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'} in {selectedCategory}</span>
                <button
                  onClick={() => setSelectedCategory('All Categories')}
                  className="font-semibold text-slate-700 hover:text-slate-900 hover:underline"
                >
                  Show all categories
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                {filteredProducts.map((product, idx) => (
                  <ProductCard key={product.id} product={product} index={idx} />
                ))}
              </div>
            </div>
          )
        )}

      </div>
    </div>
  );
};
