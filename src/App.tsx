import React, { useEffect, Suspense, lazy } from 'react';
import { QuoteProvider, useQuote } from './context/QuoteContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SEOHead } from './components/SEOHead';
import { HomePage } from './pages/HomePage';
import {
  AllProductsSkeleton,
  ProductDetailSkeleton,
  BulkPortalSkeleton,
  WholesaleApplySkeleton,
  MyQuotesSkeleton,
  DepotContactSkeleton,
  AuthPageSkeleton,
} from './components/skeletons';
import { 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  Wrench, 
  Building2, 
  ShoppingCart, 
  User, 
  FileText 
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

// Dynamic code splitting for secondary pages to optimize initial bundle size & main-thread execution
const AdminConsole = lazy(() => import('./admin-console/AdminConsole'));
const AllProductsPage = lazy(() => import('./pages/AllProductsPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const BulkPortalPage = lazy(() => import('./pages/BulkPortalPage'));
const WholesaleApplyPage = lazy(() => import('./pages/WholesaleApplyPage'));
const MyQuotesPage = lazy(() => import('./pages/MyQuotesPage'));
const DepotContactPage = lazy(() => import('./pages/DepotContactPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const PageWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -12 }}
    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    className="h-full"
  >
    {children}
  </motion.div>
);

const MainContent: React.FC = () => {
  const { currentView, currentPath, setCurrentView, toast, totalItemsCount, setIsCartOpen, currentUser, selectedProduct, userMode } = useQuote();

  const isWholesaleBuyer = currentUser?.role === 'contractor' || userMode === 'wholesale';

  // Ensure any view or product change automatically scrolls to the top
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [currentView, selectedProduct, currentPath]);

  const renderActivePage = () => {
    switch (currentView) {
      case 'catalog':
        return <HomePage />;
      case 'all-products':
        return (
          <Suspense fallback={<AllProductsSkeleton />}>
            <AllProductsPage />
          </Suspense>
        );
      case 'product':
        return (
          <Suspense fallback={<ProductDetailSkeleton />}>
            <ProductDetailPage productId={selectedProduct?.id} />
          </Suspense>
        );
      case 'bulk-portal':
        return (
          <Suspense fallback={<BulkPortalSkeleton />}>
            <BulkPortalPage />
          </Suspense>
        );
      case 'wholesale-apply':
        return (
          <Suspense fallback={<WholesaleApplySkeleton />}>
            <WholesaleApplyPage />
          </Suspense>
        );
      case 'my-quotes':
        return (
          <Suspense fallback={<MyQuotesSkeleton />}>
            <MyQuotesPage />
          </Suspense>
        );
      case 'depot-contact':
        return (
          <Suspense fallback={<DepotContactSkeleton />}>
            <DepotContactPage />
          </Suspense>
        );
      case 'auth':
      case 'login':
        return (
          <Suspense fallback={<AuthPageSkeleton />}>
            <LoginPage />
          </Suspense>
        );
      case 'admin-console':
        return (
          <Suspense fallback={<AllProductsSkeleton />}>
            <AdminConsole />
          </Suspense>
        );
      case 'admin':
        return (
          <Suspense fallback={<AllProductsSkeleton />}>
            <AdminPage />
          </Suspense>
        );
      default:
        return (
          <Suspense fallback={<AllProductsSkeleton />}>
            <NotFoundPage />
          </Suspense>
        );
    }
  };

  const isAdminConsole = currentView === 'admin-console';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-100 flex flex-col font-sans text-slate-900">
      
      {/* Dynamic Route SEO & Schema.org JSON-LD Structured Data */}
      <SEOHead />

      {/* Dynamic Global Header with Retail / Wholesale States */}
      {!isAdminConsole && <Navbar />}

      {/* Main Content Dynamic Views */}
      <main className="flex-1 relative w-full max-w-full overflow-x-clip">
        <AnimatePresence mode="wait">
          <PageWrapper key={currentView === 'product' && selectedProduct ? `product-${selectedProduct.id}` : currentView}>
            {renderActivePage()}
          </PageWrapper>
        </AnimatePresence>
      </main>

      {!isAdminConsole && <CartDrawer />}

      {/* Dynamic Product Detail Modal (Accommodates Retail vs Wholesale states) */}
      {!isAdminConsole && <ProductDetailModal />}

      {/* Global Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed bottom-6 right-4 sm:right-6 z-50 max-w-sm sm:max-w-md"
          >
            <div className="bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center space-x-3 text-xs font-semibold">
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
              {toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0" />}
              <span className="text-slate-100 leading-snug">{toast.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Industrial Footer */}
      {!isAdminConsole && <Footer />}
    </div>
  );
};

export default function App() {
  return (
    <QuoteProvider>
      <MainContent />
    </QuoteProvider>
  );
}
