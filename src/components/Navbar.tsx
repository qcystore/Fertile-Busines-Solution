import React, { useState, useRef, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { motion, AnimatePresence } from 'motion/react';
import { ProductImage } from './ProductImage';
import { verifyAdminAccess, searchProductsCached, getProductById, CachedSearchResult } from '../lib/supabase';
import { Product } from '../types';
import { 
  Phone, 
  Search, 
  ChevronDown, 
  User,
  ShoppingCart,
  Camera,
  X,
  Menu,
  LogOut,
  FileText,
  Building2,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  ChevronRight,
  Loader2
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { 
    userMode, 
    setUserMode, 
    totalItemsCount, 
    currentView,
    setCurrentView,
    openProductDetail,
    setIsCartOpen,
    currentUser,
    logout,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories,
    products,
    submittedQuotes,
    showToast
  } = useQuote();

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [isQuickLinksOpen, setIsQuickLinksOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState<number>(0);

  useEffect(() => {
    if (!headerRef.current) return;
    const updateHeaderHeight = () => {
      if (headerRef.current) {
        setHeaderHeight(headerRef.current.offsetHeight);
      }
    };
    updateHeaderHeight();
    const ro = new ResizeObserver(updateHeaderHeight);
    ro.observe(headerRef.current);
    window.addEventListener('resize', updateHeaderHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setIsUserMenuOpen(false);
        setIsSearchFocused(false);
        setIsMobileSearchOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (
        isMobileSearchOpen &&
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node) &&
        searchButtonRef.current &&
        !searchButtonRef.current.contains(e.target as Node)
      ) {
        setIsMobileSearchOpen(false);
        setIsSearchFocused(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isMobileSearchOpen]);

  const [navSearchInput, setNavSearchInput] = useState(searchQuery);
  const [searchResults, setSearchResults] = useState<CachedSearchResult[]>([]);
  const [searchTotalCount, setSearchTotalCount] = useState<number>(0);
  const [isSearchingLive, setIsSearchingLive] = useState(false);

  // Keep navbar input in sync if global searchQuery is cleared or changed elsewhere
  useEffect(() => {
    setNavSearchInput(searchQuery);
  }, [searchQuery]);

  // Cached debounced search via /api/products/search (server in-memory index + Vercel Edge CDN + client cache)
  useEffect(() => {
    const trimmed = navSearchInput.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchTotalCount(0);
      setIsSearchingLive(false);
      return;
    }

    let isCancelled = false;
    setIsSearchingLive(true);

    const timer = setTimeout(async () => {
      try {
        const res = await searchProductsCached(trimmed, 8);
        if (!isCancelled) {
          setSearchResults(res.results);
          setSearchTotalCount(res.total);
        }
      } catch {
        if (!isCancelled) {
          const fallback = products.filter(
            (p) =>
              p.name.toLowerCase().includes(trimmed.toLowerCase()) ||
              p.sku.toLowerCase().includes(trimmed.toLowerCase()) ||
              p.category.toLowerCase().includes(trimmed.toLowerCase()) ||
              p.brand.toLowerCase().includes(trimmed.toLowerCase())
          );
          setSearchResults(fallback.slice(0, 8));
          setSearchTotalCount(fallback.length);
        }
      } finally {
        if (!isCancelled) {
          setIsSearchingLive(false);
        }
      }
    }, 300);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [navSearchInput, products]);

  const handleSubmitSearch = () => {
    const trimmed = navSearchInput.trim();
    if (!trimmed) return;
    setSearchQuery(trimmed);
    setSelectedCategory('All Categories');
    setIsSearchFocused(false);
    setIsMobileSearchOpen(false);
    if (currentView !== 'all-products') {
      setCurrentView('all-products');
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const handleClearSearch = () => {
    setNavSearchInput('');
    setSearchQuery('');
    setSearchResults([]);
    setSearchTotalCount(0);
  };

  const handleSelectSearchResult = async (prod: CachedSearchResult) => {
    setNavSearchInput('');
    setSearchQuery('');
    setIsSearchFocused(false);
    setIsMobileSearchOpen(false);

    const inMemory = products.find((p) => p.id === prod.id);
    if (inMemory) {
      openProductDetail(inMemory);
      return;
    }

    const fullProduct = await getProductById(prod.id);
    if (fullProduct) {
      openProductDetail(fullProduct);
      return;
    }

    // Minimal safe fallback if full fetch fails
    const fallbackProduct: Product = {
      id: prod.id,
      sku: prod.sku,
      name: prod.name,
      brand: prod.brand,
      category: prod.category,
      subcategory: '',
      retailPrice: prod.retailPrice,
      wholesalePrice: prod.wholesalePrice,
      wholesaleTiers: [
        { minQty: prod.wholesaleMoq || 1, pricePerUnit: prod.wholesalePrice, discountPct: 15 },
      ],
      wholesaleMoq: prod.wholesaleMoq || 1,
      inventoryCount: 0,
      stockStatus: (prod.stockStatus as Product['stockStatus']) || 'in-stock',
      depotLocation: 'Central Depot',
      image: prod.image,
      galleryImages: prod.image ? [prod.image] : [],
      shortDescription: '',
      fullDescription: '',
      keyFeatures: [],
      specs: [],
      certifications: ['CE', 'ISO 9001'],
      warranty: '1-Year Commercial Warranty',
      leadTimeDays: 1,
      weightKg: 0,
    };
    openProductDetail(fallbackProduct);
  };

  const handleNavigate = (view: string) => {
    setCurrentView(view);
    setIsMobileMenuOpen(false);
    setIsMobileSearchOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  const handleCategoryClick = (categoryName: string) => {
    setSelectedCategory(categoryName);
    handleNavigate('all-products');
  };

  const handleAdminClick = async () => {
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
    if (!currentUser) {
      showToast('Please sign in with your administrator account.', 'warning');
      handleNavigate('login');
      return;
    }
    const res = await verifyAdminAccess(currentUser.email || currentUser.id);
    if (res.isAdmin) {
      handleNavigate('admin-console');
    } else {
      showToast('Access Denied: Your account does not have administrator privileges in Supabase.', 'warning');
      handleNavigate('admin-console');
    }
  };

  return (
    <>
      <header ref={headerRef} className="fixed top-0 left-0 right-0 z-40 w-full bg-white border-b border-slate-200 shadow-xs">
        
        {/* Top Dark Bar */}
        <div className="bg-[#002D5B] text-white text-[11px] px-3 sm:px-4 py-1">
          <div className="max-w-[1400px] mx-auto flex items-center justify-center sm:justify-between">
            <div className="font-medium truncate text-center sm:text-left">
              Official B2B Heavy Equipment & Trade Procurement Desk
            </div>
          </div>
        </div>

        {/* Main Header Row - Responsive padding & no mobile screen edge bleeding */}
        <div className="max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6 py-2 md:py-2.5">
          <div className="flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
            
            {/* Logo */}
            <div 
              onClick={() => handleNavigate('catalog')}
              className="flex items-center space-x-1 cursor-pointer shrink-0"
            >
              <span className="text-lg sm:text-xl font-light tracking-wide text-slate-900">FERTILE</span>
              <span className="text-lg sm:text-xl font-bold tracking-wide text-slate-900">BUSINESS</span>
            </div>

            {/* Desktop Search Bar (Visible on PC & Web, hidden on mobile) */}
            <div className="hidden md:flex flex-1 max-w-3xl relative">
              <div className="flex w-full bg-[#F0F2F5] rounded-lg overflow-hidden border border-transparent focus-within:border-slate-300 transition-colors">
                
                {/* Input Area */}
                <div className="relative flex-1 flex items-center">
                  <input
                    type="text"
                    placeholder="Search products, SKUs, tools..."
                    value={navSearchInput}
                    onChange={(e) => {
                      setNavSearchInput(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    onFocus={() => setIsSearchFocused(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmitSearch();
                      }
                    }}
                    className="w-full bg-transparent text-xs sm:text-sm text-slate-900 placeholder-slate-500 px-3.5 py-1.5 focus:outline-none"
                  />
                  
                  {/* Right Icons */}
                  <div className="flex items-center space-x-2 pr-3 text-slate-600">
                    {navSearchInput && (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSubmitSearch}
                      className="hover:text-slate-900 transition-colors cursor-pointer"
                      aria-label="Search catalog"
                    >
                      {isSearchingLive ? (
                        <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

              </div>

              {/* Instant Search Dropdown */}
              {isSearchFocused && navSearchInput.trim().length >= 2 && (
                <div className="absolute top-full left-0 w-full bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden z-50 divide-y divide-slate-100 mt-2">
                  <div className="px-4 py-2 bg-slate-50 text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center justify-between">
                    <span>Matching Products</span>
                    {!isSearchingLive && (
                      <span>{searchTotalCount.toLocaleString()} found</span>
                    )}
                  </div>
                  {isSearchingLive && searchResults.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                      <span>Searching full catalog...</span>
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      No products matched &ldquo;{navSearchInput.trim()}&rdquo;
                    </div>
                  ) : (
                    <>
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {searchResults.map((prod) => (
                          <div
                            key={prod.id}
                            onClick={() => handleSelectSearchResult(prod)}
                            className="p-3 hover:bg-slate-50 cursor-pointer flex items-center justify-between transition-colors text-sm"
                          >
                            <div className="flex items-center space-x-3 min-w-0">
                              <div className="w-10 h-10 rounded overflow-hidden shrink-0 border border-slate-200">
                                <ProductImage
                                  src={prod.image}
                                  alt={prod.name}
                                  category={prod.category}
                                  brand={prod.brand}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 line-clamp-1">{prod.name}</div>
                                <div className="text-[11px] font-mono text-slate-500">{prod.sku} · {prod.brand}</div>
                              </div>
                            </div>
                            <div className="text-right shrink-0 font-bold text-slate-900 ml-3">
                              {userMode === 'wholesale' ? `₵${prod.wholesalePrice.toFixed(2)}` : `₵${prod.retailPrice.toFixed(2)}`}
                            </div>
                          </div>
                        ))}
                      </div>
                      {searchTotalCount > searchResults.length && (
                        <button
                          type="button"
                          onClick={handleSubmitSearch}
                          className="w-full py-2.5 px-4 bg-slate-50 hover:bg-amber-50 text-xs font-bold text-amber-800 text-center transition-colors cursor-pointer"
                        >
                          View all {searchTotalCount.toLocaleString()} results for &ldquo;{navSearchInput.trim()}&rdquo;
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Header Right Icons */}
            <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 text-slate-800 shrink-0">
              
              {/* Prominent Admin Portal Button when logged in as admin (Desktop Only; on mobile it lives in the side pane) */}
              {currentUser?.role === 'admin' && (
                <button
                  onClick={handleAdminClick}
                  className={`hidden md:flex px-3 py-1.5 rounded-lg text-xs font-bold transition-all items-center gap-1.5 cursor-pointer shadow-2xs ${
                    currentView === 'admin-console'
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300'
                  }`}
                  title="Open Operations & Catalog Admin Dashboard"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-800" />
                  <span>Admin</span>
                </button>
              )}

              {/* User Account / Sign In Trigger (Desktop Only; on mobile it lives in the side pane) */}
              <div className="relative hidden md:block" ref={userMenuRef}>
                {currentUser ? (
                  <div className="relative">
                    <button 
                      id="navbar-user-avatar-btn"
                      onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                      className="flex items-center gap-1.5 p-1 sm:pl-1 sm:pr-2.5 rounded-full bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-900 transition-all shadow-2xs group focus:outline-hidden focus:ring-2 focus:ring-amber-500 shrink-0 cursor-pointer"
                      aria-label={`User account menu for ${currentUser.fullName}`}
                      aria-expanded={isUserMenuOpen}
                      title={`${currentUser.fullName} (${currentUser.role})`}
                    >
                      {/* Avatar Circle */}
                      <div className="relative shrink-0">
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-400 text-slate-950 font-black flex items-center justify-center text-xs shadow-xs ring-2 ring-white overflow-hidden">
                          {currentUser.avatar ? (
                            <img src={currentUser.avatar} alt={currentUser.fullName} className="w-full h-full object-cover" />
                          ) : (
                            <span>{currentUser.fullName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U'}</span>
                          )}
                        </div>
                        {/* Status Indicator Dot */}
                        <span className="absolute bottom-0 right-0 w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" title="Active Session" />
                      </div>

                      {/* Name & Role on Desktop */}
                      <div className="hidden sm:flex flex-col items-start text-left leading-none">
                        <span className="text-xs font-bold text-slate-900 max-w-[110px] truncate">
                          {currentUser.fullName.split(' ')[0]}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500">
                          {currentUser.role === 'admin' ? 'Admin' : currentUser.role === 'contractor' ? 'Wholesale' : 'Retail'}
                        </span>
                      </div>
                      
                      <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isUserMenuOpen ? 'rotate-180 text-slate-900' : 'group-hover:text-slate-800'}`} />
                    </button>

                    {isUserMenuOpen && (
                      <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-50 animate-fadeIn divide-y divide-slate-100">
                        <div className="px-4 py-3 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-400 text-slate-950 font-black flex items-center justify-center text-sm shadow-xs shrink-0 ring-2 ring-white">
                            {currentUser.fullName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 truncate">{currentUser.fullName}</p>
                            <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                            {currentUser.companyName && (
                              <p className="text-[10px] font-medium text-amber-800 truncate mt-0.5">{currentUser.companyName}</p>
                            )}
                            <span className={`inline-block mt-1 text-[9px] px-2 py-0.5 rounded font-bold uppercase ${currentUser.role === 'admin' ? 'bg-purple-100 text-purple-900 border border-purple-200' : 'bg-amber-100 text-amber-900'}`}>
                              {currentUser.role === 'admin' ? 'Platform Administrator' : currentUser.role === 'contractor' ? 'Wholesale Partner' : 'Retail Trade Buyer'}
                            </span>
                          </div>
                        </div>

                        <div className="py-1">
                          <button
                            onClick={() => { setIsUserMenuOpen(false); handleNavigate('my-quotes'); }}
                            className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-amber-600 flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <FileText className="w-4 h-4 text-slate-400" />
                              <span>My Orders & Quotes</span>
                            </span>
                            {submittedQuotes.length > 0 && (
                              <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                                {submittedQuotes.length}
                              </span>
                            )}
                          </button>
                          <button
                            onClick={() => { setIsUserMenuOpen(false); handleNavigate('wholesale-apply'); }}
                            className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-amber-600 flex items-center gap-2.5 transition-colors"
                          >
                            <Building2 className="w-4 h-4 text-slate-400" />
                            <span>Wholesale Credit Application</span>
                          </button>
                          {currentUser.role === 'contractor' && (
                            <button
                              onClick={() => { setIsUserMenuOpen(false); handleNavigate('bulk-portal'); }}
                              className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-amber-600 flex items-center gap-2.5 transition-colors"
                            >
                              <ShieldCheck className="w-4 h-4 text-slate-400" />
                              <span>Bulk Order Portal</span>
                            </button>
                          )}
                          {currentUser?.role === 'admin' && (
                            <button
                              onClick={handleAdminClick}
                              className="w-full text-left px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-50/70 hover:bg-amber-100/80 flex items-center gap-2.5 transition-colors cursor-pointer"
                            >
                              <ShieldCheck className="w-4 h-4 text-amber-600" />
                              <span>Admin Operations</span>
                            </button>
                          )}
                        </div>

                        <div className="pt-1">
                          <button
                            onClick={() => { setIsUserMenuOpen(false); logout(); }}
                            className="w-full text-left px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                          >
                            <LogOut className="w-4 h-4 text-rose-500" />
                            <span>Sign Out</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="hidden md:flex items-center gap-2">
                    <button 
                      id="navbar-signin-btn"
                      onClick={() => handleNavigate('login')}
                      className="flex items-center gap-1.5 text-slate-800 hover:text-[#002D5B] transition-colors py-1.5 px-3.5 rounded-full border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 shadow-2xs shrink-0"
                      title="Sign In"
                    >
                      <User className="w-4 h-4 stroke-[2] text-slate-600 shrink-0" />
                      <span className="text-xs font-bold whitespace-nowrap">Sign In</span>
                    </button>
                  </div>
                )}
              </div>
              
              {/* Mobile Search Button Beside Cart Icon (Hidden on PC & Web) */}
              <button 
                ref={searchButtonRef}
                onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
                className={`md:hidden p-1.5 rounded-lg transition-colors shrink-0 ${isMobileSearchOpen ? 'bg-slate-100 text-slate-900' : 'text-slate-800 hover:bg-slate-100'}`}
                aria-label="Toggle Search"
                title="Search Products"
              >
                <Search className="w-5 h-5 stroke-[1.75]" />
              </button>

              <button 
                onClick={() => setIsCartOpen(true)}
                className="hover:text-[#002D5B] transition-colors relative p-1.5 rounded-lg hover:bg-slate-100 shrink-0"
                title="View Quote Cart"
              >
                <ShoppingCart className="w-5 h-5 stroke-[1.75]" />
                {totalItemsCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-amber-500 text-slate-950 text-[10px] font-black min-w-[17px] h-[17px] rounded-full flex items-center justify-center px-1 shadow-xs">
                    {totalItemsCount}
                  </span>
                )}
              </button>
              
              {/* Sandwich Menu Button (Hidden on PC & Web) */}
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 shrink-0"
                aria-label="Open Mobile Menu"
              >
                <Menu className="w-6 h-6" />
              </button>
            </div>

          </div>
        </div>

        {/* Mobile Search Animated Collapsible Input Row */}
        <AnimatePresence>
          {isMobileSearchOpen && (
            <motion.div 
              ref={searchContainerRef}
              key="mobile-search-bar"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden border-t border-slate-200 bg-white px-3 sm:px-4 py-2.5 overflow-hidden shadow-md"
            >
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder="Search products, tools, SKUs..."
                  value={navSearchInput}
                  onChange={(e) => setNavSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSubmitSearch();
                    }
                  }}
                  autoFocus
                  className="w-full bg-[#F0F2F5] text-xs sm:text-sm text-slate-900 placeholder-slate-500 rounded-lg pl-8 pr-8 py-2 focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
                {isSearchingLive ? (
                  <Loader2 className="w-4 h-4 text-amber-500 animate-spin absolute left-2.5 top-1/2 -translate-y-1/2" />
                ) : (
                  <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                )}
                {navSearchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Mobile Instant Results Dropdown */}
              {navSearchInput.trim().length >= 2 && (
                <div className="mt-2 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {isSearchingLive && searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                      <span>Searching catalog...</span>
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500 text-center">
                      No products matched &ldquo;{navSearchInput.trim()}&rdquo;
                    </div>
                  ) : (
                    <>
                      {searchResults.map((prod) => (
                        <div
                          key={prod.id}
                          onClick={() => {
                            handleSelectSearchResult(prod);
                            setIsMobileSearchOpen(false);
                          }}
                          className="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between transition-colors text-xs"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <div className="w-8 h-8 rounded overflow-hidden shrink-0 border border-slate-200">
                              <ProductImage
                                src={prod.image}
                                alt={prod.name}
                                category={prod.category}
                                brand={prod.brand}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{prod.name}</div>
                              <div className="text-[10px] font-mono text-slate-500">{prod.sku} · {prod.brand}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 font-bold text-slate-900 ml-2">
                            {userMode === 'wholesale' ? `₵${prod.wholesalePrice.toFixed(2)}` : `₵${prod.retailPrice.toFixed(2)}`}
                          </div>
                        </div>
                      ))}
                      {searchTotalCount > searchResults.length && (
                        <button
                          type="button"
                          onClick={handleSubmitSearch}
                          className="w-full py-2 px-3 bg-slate-50 text-xs font-bold text-amber-800 text-center"
                        >
                          View all {searchTotalCount.toLocaleString()} results
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop Bottom Navigation Links (Two-Tier Menus per Spec) */}
        <div className="hidden md:block border-t border-slate-200 bg-white">
          <div className="max-w-[1400px] mx-auto px-4 flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-800 py-1.5">
            
            {/* Conditional Navigation Links based on Approved Wholesaler vs Public/Retail */}
            {currentUser?.role === 'contractor' && currentUser?.isWholesaleVerified ? (
              /* 2. Wholesale Menu (Visible ONLY to Logged-in, Approved Wholesalers) */
              <div className="flex items-center space-x-7">
                {/* Shop Wholesale Dropdown */}
                <div className="relative group">
                  <button 
                    onClick={() => handleCategoryClick('All Categories')} 
                    className="flex items-center space-x-1.5 text-amber-700 hover:text-amber-800 py-2 font-bold"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Shop Wholesale</span>
                    <span className="text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded uppercase font-semibold">MOQ Active</span>
                    <ChevronDown className="w-3.5 h-3.5 transition-transform group-hover:rotate-180 text-amber-700" />
                  </button>
                  <div className="absolute top-full left-0 hidden group-hover:block w-64 bg-white shadow-xl border border-slate-200 rounded-b-xl py-2 z-50 divide-y divide-slate-100">
                    <div className="px-4 py-1.5 text-[10px] uppercase font-bold text-slate-400">Wholesale Categories</div>
                    <div className="py-1">
                      {categories.map((category) => (
                        <button 
                          key={category}
                          onClick={() => handleCategoryClick(category)} 
                          className={`block w-full text-left px-4 py-2 text-xs transition-colors ${
                            selectedCategory === category 
                              ? 'bg-amber-100/70 text-amber-900 font-bold' 
                              : 'text-slate-700 hover:bg-amber-50 hover:text-amber-800 font-medium'
                          }`}
                        >
                          {category === 'All Categories' ? 'All Wholesale Equipment' : category}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* All Products Page Direct Link */}
                <button 
                  onClick={() => { setSelectedCategory('All Categories'); handleNavigate('all-products'); }} 
                  className={`hover:text-[#002D5B] py-2 flex items-center gap-1.5 ${currentView === 'all-products' ? 'text-[#002D5B] font-bold border-b-2 border-[#002D5B]' : 'text-slate-700'}`}
                >
                  <span>All Products</span>
                </button>

                {/* Bulk Order Portal */}
                <button 
                  onClick={() => handleNavigate('bulk-portal')} 
                  className={`hover:text-[#002D5B] py-2 flex items-center gap-1.5 ${currentView === 'bulk-portal' ? 'text-[#002D5B] font-bold' : 'text-slate-700'}`}
                >
                  <Building2 className="w-4 h-4 text-amber-600" />
                  <span>Bulk Order Portal</span>
                  <span className="text-[10px] bg-blue-100 text-blue-900 px-1.5 py-0.2 rounded font-bold">Fast SKU Matrix</span>
                </button>

                {/* My Orders */}
                <button 
                  onClick={() => handleNavigate('my-quotes')} 
                  className={`hover:text-[#002D5B] py-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 ${currentView === 'my-quotes' ? 'text-[#002D5B] font-bold' : 'text-slate-700'}`}
                >
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>My Orders & Quotes</span>
                </button>
              </div>
            ) : (
              /* 1. Default Menu (Visible to the Public & Retail Buyers) */
              <div className="flex items-center space-x-6">
                {/* Shop Tools Dropdown */}
                <div className="relative group">
                  <button 
                    onClick={() => handleCategoryClick('All Categories')} 
                    className="flex items-center space-x-1 hover:text-[#002D5B] py-2 whitespace-nowrap shrink-0"
                  >
                    <span>Shop Tools</span>
                    <ChevronDown className="w-3.5 h-3.5 transition-transform group-hover:rotate-180" />
                  </button>
                  <div className="absolute top-full left-0 hidden group-hover:block w-64 bg-white shadow-xl border border-slate-200 rounded-b-xl py-2 z-50 divide-y divide-slate-100">
                    <div className="px-4 py-1.5 text-[10px] uppercase font-bold text-slate-400">Retail Tool Categories</div>
                    <div className="py-1">
                      {categories.map((category) => (
                        <button 
                          key={category}
                          onClick={() => handleCategoryClick(category)} 
                          className={`block w-full text-left px-4 py-2 text-xs transition-colors ${
                            selectedCategory === category 
                              ? 'bg-slate-100 text-[#002D5B] font-bold' 
                              : 'text-slate-700 hover:bg-slate-50 hover:text-[#002D5B] font-medium'
                          }`}
                        >
                          {category === 'All Categories' ? 'All Tools & Equipment' : category}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* All Products Page Direct Link */}
                <button 
                  onClick={() => { setSelectedCategory('All Categories'); handleNavigate('all-products'); }} 
                  className={`hover:text-[#002D5B] py-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 ${currentView === 'all-products' ? 'text-[#002D5B] font-bold border-b-2 border-[#002D5B]' : 'text-slate-700'}`}
                >
                  <span>All Products</span>
                </button>

                {/* My Orders (Always accessible for signed-in users or tracked buyers) */}
                {(currentUser || submittedQuotes.length > 0) && (
                  <button 
                    onClick={() => handleNavigate('my-quotes')} 
                    className={`hover:text-[#002D5B] py-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 ${currentView === 'my-quotes' ? 'text-[#002D5B] font-bold border-b-2 border-[#002D5B]' : 'text-slate-700'}`}
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span>My Orders</span>
                  </button>
                )}

                {/* Wholesale Partner Application */}
                <button 
                  onClick={() => handleNavigate('wholesale-apply')} 
                  className={`hover:text-amber-700 py-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 ${currentView === 'wholesale-apply' ? 'text-amber-700 font-bold' : 'text-slate-700'}`}
                >
                  <span>Wholesale Partner Application</span>
                </button>

                {/* Depot Locations */}
                <button 
                  onClick={() => handleNavigate('depot-contact')} 
                  className="hover:text-[#002D5B] py-2 flex items-center gap-1 text-slate-600 text-xs whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>Timber Market & Mamprobi</span>
                </button>
              </div>
            )}

            {/* Right Nav: Contact Us Button */}
            <div className="flex items-center space-x-4 text-slate-500">
              <button 
                id="desktop-contact-us-btn"
                onClick={() => handleNavigate('depot-contact')}
                className="bg-[#002D5B] hover:bg-[#001f3f] text-white px-4 py-1.5 rounded-full flex items-center space-x-2 text-xs font-bold transition-colors shadow-2xs"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Contact Us</span>
              </button>
            </div>

          </div>
        </div>
      </header>

      {/* Dynamic Spacer Div so content under fixed header is never obscured */}
      <div 
        style={{ height: headerHeight > 0 ? `${headerHeight}px` : '104px' }} 
        className="w-full shrink-0 select-none pointer-events-none" 
        aria-hidden="true" 
      />

      {/* MOBILE SLIDE-OVER NAVIGATION DRAWER (ANIMATED & CATEGORIES INCLUDED) */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            key="mobile-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 md:hidden bg-slate-950/60 backdrop-blur-xs flex justify-start"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <motion.div 
              key="mobile-drawer-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280, mass: 0.8 }}
              className="w-[85%] max-w-sm bg-white h-full shadow-2xl flex flex-col p-5 overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              
              {/* Top Drawer Row: Brand & Close */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div 
                  onClick={() => { setIsMobileMenuOpen(false); handleNavigate('catalog'); }}
                  className="flex items-center space-x-1 cursor-pointer"
                >
                  <span className="text-lg font-light tracking-wide text-slate-900">FERTILE</span>
                  <span className="text-lg font-bold tracking-wide text-slate-900">BUSINESS</span>
                </div>
                <button 
                  id="close-mobile-nav-btn"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-slate-500 hover:text-slate-900 p-2 -mr-2 rounded-lg"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Minimal Mobile Account & Dashboard Section */}
              <div className="py-3 border-b border-slate-200/90 space-y-2 text-xs">
                {currentUser ? (
                  <div className="space-y-1.5">
                    {/* Compact User Header Row */}
                    <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center text-[10px] shrink-0">
                          {currentUser.fullName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate leading-none text-xs">{currentUser.fullName}</p>
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">{currentUser.email}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => { logout(); setIsMobileMenuOpen(false); }}
                        className="text-[11px] font-semibold text-rose-600 hover:underline p-1 shrink-0 cursor-pointer"
                      >
                        Sign Out
                      </button>
                    </div>

                    {/* Minimal Admin Dashboard Button */}
                    {currentUser.role === 'admin' && (
                      <button
                        id="mobile-sidepane-admin-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          handleAdminClick();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                          currentView === 'admin-console'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200/80'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-amber-700" />
                          <span>Admin Dashboard</span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-amber-700" />
                      </button>
                    )}

                    {/* Minimal Nav Links */}
                    <button
                      onClick={() => { setIsMobileMenuOpen(false); handleNavigate('my-quotes'); }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        <span>My Orders & Quotes</span>
                      </span>
                      <ChevronRight className="w-3 h-3 text-slate-300" />
                    </button>

                    <button
                      onClick={() => { setIsMobileMenuOpen(false); handleNavigate('wholesale-apply'); }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>Wholesale Application</span>
                      </span>
                      <ChevronRight className="w-3 h-3 text-slate-300" />
                    </button>

                    {currentUser.role === 'contractor' && (
                      <button
                        onClick={() => { setIsMobileMenuOpen(false); handleNavigate('bulk-portal'); }}
                        className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                          <span>Bulk Order Portal</span>
                        </span>
                        <ChevronRight className="w-3 h-3 text-slate-300" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      id="mobile-drawer-signin-btn"
                      onClick={() => { setIsMobileMenuOpen(false); handleNavigate('login'); }}
                      className="w-full py-2 px-3 bg-[#002D5B] hover:bg-[#001f3f] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Sign In / My Account</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        handleAdminClick();
                      }}
                      className="w-full py-1.5 px-3 text-slate-600 hover:text-slate-900 text-[11px] font-semibold flex items-center justify-between rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                        <span>Admin Login</span>
                      </span>
                      <ChevronRight className="w-3 h-3 text-slate-300" />
                    </button>
                  </div>
                )}
              </div>

              {/* ITEM CATEGORIES (Single Accordion matching Quick Links) */}
              <div className="py-3 border-b border-slate-200">
                <button
                  onClick={() => {
                    setIsCategoriesOpen(prev => {
                      const next = !prev;
                      if (next) setIsQuickLinksOpen(false);
                      return next;
                    });
                  }}
                  className="w-full flex items-center justify-between py-2 px-3 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                  aria-expanded={isCategoriesOpen}
                >
                  <span className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Item Categories
                  </span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isCategoriesOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {isCategoriesOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden space-y-1 pt-1.5"
                    >
                      {categories.map((cat) => {
                        const isActive = selectedCategory === cat;
                        const categoryProducts = cat === 'All Categories' 
                          ? products 
                          : products.filter(p => p.category === cat);
                        const productCount = categoryProducts.length;

                        return (
                          <button
                            key={cat}
                            onClick={() => {
                              setSelectedCategory(cat);
                              setCurrentView('all-products');
                              setIsMobileMenuOpen(false);
                              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            }}
                            className={`w-full text-left py-2 px-3 rounded-lg text-xs font-medium transition-colors flex items-center justify-between ${
                              isActive 
                                ? 'bg-amber-50 text-amber-900 font-bold border-l-2 border-amber-500' 
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="truncate">{cat}</span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ml-2 shrink-0 ${
                              isActive ? 'bg-amber-100 text-amber-800' : 'text-slate-400 bg-slate-100'
                            }`}>
                              {productCount}
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Quick Links Collapsible Category */}
              <div className="py-3 border-b border-slate-200">
                <button
                  onClick={() => {
                    setIsQuickLinksOpen(prev => {
                      const next = !prev;
                      if (next) setIsCategoriesOpen(false);
                      return next;
                    });
                  }}
                  className="w-full flex items-center justify-between py-2 px-3 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                  aria-expanded={isQuickLinksOpen}
                >
                  <span className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Quick Links
                  </span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isQuickLinksOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {isQuickLinksOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden space-y-1 pt-1.5 pl-2"
                    >
                      <button 
                        onClick={() => {
                          setSelectedCategory('All Categories');
                          setCurrentView('all-products');
                          setIsMobileMenuOpen(false);
                          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                        }} 
                        className="w-full text-left py-2 px-3 rounded-lg hover:bg-slate-100 text-slate-700 text-xs font-medium"
                      >
                        All Products Catalog
                      </button>

                      <button 
                        onClick={() => handleNavigate('wholesale-apply')} 
                        className={`w-full text-left py-2 px-3 rounded-lg hover:bg-slate-100 text-xs font-medium ${currentView === 'wholesale-apply' ? 'text-amber-700 font-bold bg-amber-50' : 'text-slate-700'}`}
                      >
                        Wholesale Partner Application
                      </button>

                      {currentUser?.role === 'contractor' && (
                        <button 
                          onClick={() => handleNavigate('bulk-portal')} 
                          className={`w-full text-left py-2 px-3 rounded-lg hover:bg-slate-100 text-xs font-medium ${currentView === 'bulk-portal' ? 'text-[#002D5B] font-bold bg-slate-100' : 'text-slate-700'}`}
                        >
                          Bulk Order Portal
                        </button>
                      )}

                      <button 
                        onClick={() => handleNavigate('depot-contact')} 
                        className="w-full text-left py-2 px-3 rounded-lg hover:bg-slate-100 text-slate-700 text-xs font-medium"
                      >
                        Contact Depot Support
                      </button>

                      {currentUser?.role === 'admin' && (
                        <button 
                          onClick={handleAdminClick} 
                          className={`w-full text-left py-2 px-3 rounded-lg hover:bg-amber-50 text-xs font-semibold flex items-center gap-2 cursor-pointer ${currentView === 'admin-console' ? 'text-amber-800 bg-amber-50' : 'text-amber-700'}`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                          <span>Admin Operations</span>
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
