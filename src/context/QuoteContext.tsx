import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Product, QuoteItem, QuoteRequest, UserMode, WholesaleApplication, UserProfile } from '../types';
import { ROUTES, getProductPath, getAllProductsPath } from '../routes';
import { parsePath, getViewPath } from '../router/AppRouter';
import {
  supabase,
  submitQuoteRequestToSupabase,
  submitWholesaleApplicationToSupabase,
  fetchMyOrdersFromApi,
  trackGuestOrdersFromApi,
  getPaginatedProducts,
  getProductById,
  getCatalogCategoryTree,
} from '../lib/supabase';

interface QuoteContextType {
  products: Product[];
  isProductsLoading: boolean;
  refreshProducts: () => Promise<void>;
  userMode: UserMode;
  setUserMode: (mode: UserMode) => void;
  toggleUserMode: () => void;
  wholesaleCompany: {
    name: string;
    accountNo: string;
    tier: string;
    creditLimit: string;
    assignedRep: string;
  };
  currentUser: UserProfile | null;
  login: (user: UserProfile) => void;
  logout: () => void;
  quoteItems: QuoteItem[];
  addToQuote: (product: Product, quantity?: number, note?: string) => void;
  bulkAddToQuote: (items: { product: Product; quantity: number }[]) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  updateTargetNote: (productId: string, note: string) => void;
  removeFromQuote: (productId: string) => void;
  clearQuote: () => void;
  totalItemsCount: number;
  estimatedTotal: number;
  
  // Navigation & views & paths
  currentView: string;
  currentPath: string;
  setCurrentView: (view: string) => void;
  navigateTo: (viewOrPath: string, options?: { replace?: boolean; category?: string; productId?: string }) => void;
  selectedProduct: Product | null;
  openProductDetail: (product: Product) => void;
  closeProductDetail: () => void;
  
  // RFQ / Order Submission & History
  submittedQuotes: QuoteRequest[];
  isOrdersLoading: boolean;
  refreshMyOrders: () => Promise<void>;
  submitQuoteRequest: (quoteData: Omit<QuoteRequest, 'id' | 'referenceNumber' | 'createdAt' | 'status' | 'estimatedTotal'>) => QuoteRequest;
  submitOrder: (quoteData: Omit<QuoteRequest, 'id' | 'referenceNumber' | 'createdAt' | 'status' | 'estimatedTotal'>) => Promise<QuoteRequest>;
  
  // Wholesale Application
  wholesaleApplications: WholesaleApplication[];
  submitWholesaleApp: (appData: Omit<WholesaleApplication, 'id' | 'submittedAt' | 'status'>) => WholesaleApplication;
  
  // Toast notifications
  toast: { message: string; type?: 'success' | 'info' | 'warning' } | null;
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;

  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
  
  isAuthOpen: boolean;
  setIsAuthOpen: (isOpen: boolean) => void;

  // Global search
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Global Category Filter & Live Category List
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  categories: string[];
  subcategoriesByCategory: Record<string, string[]>;
  refreshCategories: (bypassCache?: boolean) => Promise<void>;
}

const QuoteContext = createContext<QuoteContextType | undefined>(undefined);

export const QuoteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Auth User State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = localStorage.getItem('fbs_current_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  // User Mode (Retail vs Approved Wholesale Partner)
  const [userMode, setUserModeState] = useState<UserMode>(() => {
    if (typeof window === 'undefined') return 'retail';
    const saved = localStorage.getItem('fbs_user_mode');
    return (saved === 'wholesale' || saved === 'retail') ? saved : 'retail';
  });

  const wholesaleCompany = {
    name: currentUser?.companyName || 'Verified Wholesale Account',
    accountNo: currentUser ? `FBS-WS-${currentUser.id.slice(-5).toUpperCase()}` : 'FBS-WS-TRADE',
    tier: 'Tier 1 Prime Wholesale Partner',
    creditLimit: '₵75,000 (Net 30 Days)',
    assignedRep: 'Commercial Industrial Accounts Desk',
  };

  const setUserMode = (mode: UserMode) => {
    setUserModeState(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('fbs_user_mode', mode);
    }
    showToast(
      mode === 'wholesale' 
        ? 'Switched to Approved Wholesale State: Tiered pricing & bulk tools unlocked' 
        : 'Switched to Standard Retail Buyer State',
      'info'
    );
  };

  const toggleUserMode = () => {
    setUserMode(userMode === 'retail' ? 'wholesale' : 'retail');
  };

  const login = (user: UserProfile) => {
    setCurrentUser(user);
    if (typeof window !== 'undefined') {
      localStorage.setItem('fbs_current_user', JSON.stringify(user));
    }
    if (user.role === 'contractor' || user.isWholesaleVerified) {
      setUserModeState('wholesale');
      if (typeof window !== 'undefined') {
        localStorage.setItem('fbs_user_mode', 'wholesale');
      }
    }
    showToast(`Welcome back, ${user.fullName}!`, 'success');
  };

  const logout = () => {
    setCurrentUser(null);
    setSubmittedQuotes([]);
    if (supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('fbs_current_user');
      localStorage.removeItem('fbs_submitted_quotes');
      localStorage.setItem('fbs_user_mode', 'retail');
    }
    setUserModeState('retail');
    showToast('Signed out successfully', 'info');
  };

  // Catalog Products State
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState(true);

  const refreshProducts = useCallback(async () => {
    setIsProductsLoading(true);
    try {
      // Reuse the exact same page-1 (24-item) Edge-cached catalog slice as ProductCatalog
      // instead of firing a separate uncached 50-row Supabase query on every page load
      const res = await getPaginatedProducts({ page: 1, limit: 24, sortBy: 'featured' });
      setProducts(res.data);
    } catch (e) {
      console.warn('Failed to load products from database:', e);
      setProducts([]);
    } finally {
      setIsProductsLoading(false);
    }
  }, []);

  // Live Catalog Categories & Subcategories State (loaded strictly from Supabase)
  const [categories, setCategories] = useState<string[]>(['All Categories']);
  const [subcategoriesByCategory, setSubcategoriesByCategory] = useState<Record<string, string[]>>({});

  const refreshCategories = useCallback(async (bypassCache = false) => {
    try {
      const tree = await getCatalogCategoryTree(bypassCache);
      setCategories(tree.categories.length > 0 ? tree.categories : ['All Categories']);
      setSubcategoriesByCategory(tree.subcategoriesByCategory || {});
    } catch (e) {
      console.warn('Failed to load categories from database:', e);
    }
  }, []);

  useEffect(() => {
    refreshProducts();
    refreshCategories();
  }, [refreshProducts, refreshCategories]);

  // RFQ Items - Clean state with zero demo items allowed
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>(() => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('fbs_quote_items');
      localStorage.removeItem('fbs_demo_purge_v5');
    }
    return [];
  });

  // Recalculate unit price when userMode changes
  const getProductPriceForMode = (product: Product, quantity: number, mode: UserMode): number => {
    if (mode === 'retail') {
      return product.retailPrice;
    }
    // In wholesale mode, check tiers
    let bestPrice = product.wholesalePrice;
    for (const tier of product.wholesaleTiers) {
      if (quantity >= tier.minQty) {
        bestPrice = tier.pricePerUnit;
      }
    }
    return bestPrice;
  };

  const addToQuote = (product: Product, quantity = 1, note?: string) => {
    const qtyToAdd = userMode === 'wholesale' ? Math.max(quantity, product.wholesaleMoq) : Math.max(quantity, 1);
    
    setQuoteItems(prev => {
      const existingIndex = prev.findIndex(item => item.product.id === product.id);
      if (existingIndex > -1) {
        const updated = [...prev];
        const newQty = updated[existingIndex].quantity + qtyToAdd;
        const newUnitPrice = getProductPriceForMode(product, newQty, userMode);
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: newQty,
          unitPrice: newUnitPrice,
          targetPriceNote: note || updated[existingIndex].targetPriceNote,
        };
        return updated;
      } else {
        const unitPrice = getProductPriceForMode(product, qtyToAdd, userMode);
        return [
          ...prev,
          {
            product,
            quantity: qtyToAdd,
            unitPrice,
            targetPriceNote: note || '',
          }
        ];
      }
    });

    showToast(`Added ${qtyToAdd}x "${product.name}" to Quote List`, 'success');
  };

  const bulkAddToQuote = (items: { product: Product; quantity: number }[]) => {
    setQuoteItems(prev => {
      const updated = [...prev];
      for (const { product, quantity } of items) {
        if (quantity <= 0) continue;
        const existingIndex = updated.findIndex(i => i.product.id === product.id);
        const targetQty = userMode === 'wholesale' ? Math.max(quantity, product.wholesaleMoq) : quantity;
        const unitPrice = getProductPriceForMode(product, targetQty, userMode);

        if (existingIndex > -1) {
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + targetQty,
            unitPrice: getProductPriceForMode(product, updated[existingIndex].quantity + targetQty, userMode),
          };
        } else {
          updated.push({
            product,
            quantity: targetQty,
            unitPrice,
            targetPriceNote: '',
          });
        }
      }
      return updated;
    });

    showToast(`Batch added ${items.length} items to your RFQ List`, 'success');
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromQuote(productId);
      return;
    }

    setQuoteItems(prev =>
      prev.map(item => {
        if (item.product.id === productId) {
          const unitPrice = getProductPriceForMode(item.product, quantity, userMode);
          return {
            ...item,
            quantity,
            unitPrice,
          };
        }
        return item;
      })
    );
  };

  const updateTargetNote = (productId: string, note: string) => {
    setQuoteItems(prev =>
      prev.map(item => (item.product.id === productId ? { ...item, targetPriceNote: note } : item))
    );
  };

  const removeFromQuote = (productId: string) => {
    setQuoteItems(prev => prev.filter(item => item.product.id !== productId));
    showToast('Item removed from Quote List', 'info');
  };

  const clearQuote = () => {
    setQuoteItems([]);
    showToast('Quote list cleared', 'info');
  };

  const totalItemsCount = quoteItems.reduce((acc, item) => acc + item.quantity, 0);
  const estimatedTotal = quoteItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);

  // Views & URL Paths
  const initialRoute = typeof window !== 'undefined' ? parsePath(window.location.pathname, window.location.search) : { view: 'catalog', path: '/', params: {}, searchParams: new URLSearchParams() };
  
  const [currentView, setCurrentViewState] = useState<string>(() => initialRoute.view);
  const [currentPath, setCurrentPath] = useState<string>(() => initialRoute.path);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    const cat = initialRoute.searchParams.get('category');
    return cat ? decodeURIComponent(cat) : 'All Categories';
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Hydrate direct /product/:id deep links (even for products beyond page 1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const matched = parsePath(window.location.pathname, window.location.search);
    if (matched.view === 'product' && matched.params.id && !selectedProduct) {
      const targetId = matched.params.id;
      const localMatch = products.find(
        (p) => p.id === targetId || p.sku.toLowerCase() === targetId.toLowerCase()
      );
      if (localMatch) {
        setSelectedProduct(localMatch);
      } else {
        getProductById(targetId)
          .then((fetched) => {
            if (fetched) setSelectedProduct(fetched);
          })
          .catch(() => {});
      }
    }
  }, [products, selectedProduct]);

  // Sync internal state with browser URL
  const syncRouteState = useCallback((pathname: string, search: string) => {
    const matched = parsePath(pathname, search);
    setCurrentViewState(matched.view);
    setCurrentPath(matched.path);

    if (matched.params.id) {
      const targetId = matched.params.id;
      const found = products.find(p => p.id === targetId || p.sku.toLowerCase() === targetId.toLowerCase());
      if (found) {
        setSelectedProduct(found);
      } else {
        getProductById(targetId)
          .then((fetched) => {
            if (fetched) setSelectedProduct(fetched);
          })
          .catch(() => {});
      }
    } else if (matched.view !== 'product') {
      setSelectedProduct(null);
    }

    const catParam = matched.searchParams.get('category');
    if (catParam) {
      setSelectedCategory(decodeURIComponent(catParam));
    }
  }, [products]);

  // Listen for browser Back / Forward events
  useEffect(() => {
    const handlePopState = () => {
      syncRouteState(window.location.pathname, window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [syncRouteState]);

  // Navigate function supporting both views and direct URL paths
  const navigateTo = useCallback((viewOrPath: string, options?: { replace?: boolean; category?: string; productId?: string }) => {
    let targetPath: string;
    let targetView: string;

    if (viewOrPath.startsWith('/')) {
      targetPath = viewOrPath;
      const parsed = parsePath(viewOrPath, '');
      targetView = parsed.view;
    } else {
      targetView = viewOrPath;
      targetPath = getViewPath(viewOrPath, options?.productId || selectedProduct?.id, options?.category || selectedCategory);
    }

    if (typeof window !== 'undefined') {
      if (options?.replace) {
        window.history.replaceState({ view: targetView, path: targetPath }, '', targetPath);
      } else if (window.location.pathname !== targetPath) {
        window.history.pushState({ view: targetView, path: targetPath }, '', targetPath);
      }
    }

    setCurrentViewState(targetView);
    setCurrentPath(targetPath);

    if (options?.category) {
      setSelectedCategory(options.category);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [selectedProduct, selectedCategory]);

  const setCurrentView = useCallback((view: string) => {
    navigateTo(view);
  }, [navigateTo]);

  const openProductDetail = useCallback((product: Product) => {
    setSelectedProduct(product);
    const path = getProductPath(product.id);
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({ view: 'product', path }, '', path);
    }
    setCurrentViewState('product');
    setCurrentPath(path);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  const closeProductDetail = useCallback(() => {
    setSelectedProduct(null);
    if (currentView === 'product') {
      navigateTo('all-products');
    }
  }, [currentView, navigateTo]);

  // Orders & RFQ Submission History (synced with Supabase for signed-in users & tracked guest orders)
  const [submittedQuotes, setSubmittedQuotes] = useState<QuoteRequest[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('fbs_submitted_quotes');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(q => q && !q.companyName?.includes('Atlas') && !q.referenceNumber?.includes('demo'));
        }
      } catch (e) {
        console.error(e);
      }
    }
    return [];
  });
  const [isOrdersLoading, setIsOrdersLoading] = useState(false);
  const submittedQuotesRef = React.useRef<QuoteRequest[]>(submittedQuotes);

  useEffect(() => {
    submittedQuotesRef.current = submittedQuotes;
    if (typeof window !== 'undefined') {
      localStorage.setItem('fbs_submitted_quotes', JSON.stringify(submittedQuotes));
    }
  }, [submittedQuotes]);

  const refreshMyOrders = useCallback(async () => {
    setIsOrdersLoading(true);
    try {
      if (currentUser) {
        const remoteOrders = await fetchMyOrdersFromApi();
        if (remoteOrders) {
          setSubmittedQuotes(remoteOrders);
          return;
        }
      }
      // For guest sessions on the same browser, refresh tracked orders using server-signed trackTokens
      const tracked = await trackGuestOrdersFromApi(submittedQuotesRef.current);
      if (tracked && tracked.length > 0) {
        const trackedById = new Map(tracked.map((o) => [o.id, o]));
        setSubmittedQuotes((prev) => prev.map((existing) => trackedById.get(existing.id) || existing));
      }
    } catch (err) {
      console.warn('Failed to refresh orders:', err);
    } finally {
      setIsOrdersLoading(false);
    }
  }, [currentUser]);

  // Automatically sync user's orders from Supabase on sign-in or when opening My Orders
  useEffect(() => {
    if (currentUser) {
      refreshMyOrders();
    }
  }, [currentUser?.id, refreshMyOrders]);

  useEffect(() => {
    if (currentView === 'my-quotes') {
      refreshMyOrders();
    }
  }, [currentView, refreshMyOrders]);

  const buildOptimisticOrder = (
    quoteData: Omit<QuoteRequest, 'id' | 'referenceNumber' | 'createdAt' | 'status' | 'estimatedTotal'>
  ): QuoteRequest => {
    const randomSeq = Math.floor(100000 + Math.random() * 900000);
    const referenceNumber = `RFQ-FBS-${new Date().getFullYear()}-${randomSeq}`;

    return {
      ...quoteData,
      userId: currentUser?.id,
      id: 'rfq-' + Date.now(),
      referenceNumber,
      createdAt: new Date().toISOString(),
      status: 'pending_review',
      paymentStatus: 'unpaid',
      assignedEngineer: 'Central Sales & Dispatch Desk',
      estimatedTotal: quoteData.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    };
  };

  const submitQuoteRequest = (
    quoteData: Omit<QuoteRequest, 'id' | 'referenceNumber' | 'createdAt' | 'status' | 'estimatedTotal'>
  ): QuoteRequest => {
    const newQuote = buildOptimisticOrder(quoteData);

    setSubmittedQuotes((prev) => [newQuote, ...prev]);
    setQuoteItems([]);

    submitQuoteRequestToSupabase(newQuote)
      .then((result) => {
        if (result.success && result.order) {
          setSubmittedQuotes((prev) =>
            prev.map((q) => (q.id === newQuote.id ? result.order! : q))
          );
        }
      })
      .catch((err) => {
        console.warn('Background Supabase order submission failed:', err);
      });

    return newQuote;
  };

  const submitOrder = async (
    quoteData: Omit<QuoteRequest, 'id' | 'referenceNumber' | 'createdAt' | 'status' | 'estimatedTotal'>
  ): Promise<QuoteRequest> => {
    const draftOrder = buildOptimisticOrder(quoteData);
    const result = await submitQuoteRequestToSupabase(draftOrder);

    if (!result.success) {
      throw new Error(result.error || 'Could not submit order. Please check your details and try again.');
    }

    const savedOrder = result.order || draftOrder;
    setSubmittedQuotes((prev) => [savedOrder, ...prev.filter((q) => q.id !== savedOrder.id)]);
    setQuoteItems([]);
    return savedOrder;
  };

  // Wholesale Applications
  const [wholesaleApplications, setWholesaleApplications] = useState<WholesaleApplication[]>(() => {
    const saved = localStorage.getItem('fbs_wholesale_apps');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('fbs_wholesale_apps', JSON.stringify(wholesaleApplications));
  }, [wholesaleApplications]);

  const submitWholesaleApp = (appData: Omit<WholesaleApplication, 'id' | 'submittedAt' | 'status'>): WholesaleApplication => {
    const newApp: WholesaleApplication = {
      ...appData,
      id: 'app-' + Date.now(),
      status: 'under_review',
      submittedAt: new Date().toISOString(),
    };

    setWholesaleApplications(prev => [newApp, ...prev]);

    // Persist to Supabase in background
    submitWholesaleApplicationToSupabase(newApp).catch(err => {
      console.warn('Background Supabase wholesale app submission failed:', err);
    });

    return newApp;
  };

  // Toast
  const [toast, setToast] = useState<{ message: string; type?: 'success' | 'info' | 'warning' } | null>(null);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  return (
    <QuoteContext.Provider
      value={{
        userMode,
        setUserMode,
        toggleUserMode,
        wholesaleCompany,
        currentUser,
        login,
        logout,
        quoteItems,
        addToQuote,
        bulkAddToQuote,
        updateQuantity,
        updateTargetNote,
        removeFromQuote,
        clearQuote,
        totalItemsCount,
        estimatedTotal,
        currentView,
        currentPath,
        setCurrentView,
        navigateTo,
        selectedProduct,
        openProductDetail,
        closeProductDetail,
        submittedQuotes,
        isOrdersLoading,
        refreshMyOrders,
        submitQuoteRequest,
        submitOrder,
        wholesaleApplications,
        submitWholesaleApp,
        toast,
        showToast,
        products,
        isProductsLoading,
        refreshProducts,
        isCartOpen,
        setIsCartOpen,
        isAuthOpen,
        setIsAuthOpen,
        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        categories,
        subcategoriesByCategory,
        refreshCategories,
      }}
    >
      {children}
    </QuoteContext.Provider>
  );
};

export const useQuote = () => {
  const context = useContext(QuoteContext);
  if (!context) {
    throw new Error('useQuote must be used within a QuoteProvider');
  }
  return context;
};
