import React, { useState, useMemo, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { Product, ProductCategoryAssignment, QuoteRequest, QuoteStatus, PaymentStatus, WholesaleApplication } from '../types';
import { ORDER_STATUS_LIST, PAYMENT_STATUS_LIST, getOrderStatusMeta, getPaymentStatusMeta } from '../lib/orderStatus';
import { supabase, verifyAdminAccess, getPaginatedProducts, getOverallProductCount, clearClientSearchCache } from '../lib/supabase';
import { dedupeAdditionalCategories, formatCategoryAssignment } from '../lib/categoryTags';
import { processProductCsv } from '../lib/csvParser';
import { Pagination } from '../components/Pagination';
import { uploadToCloudinary } from '../lib/cloudinary';
import { 
  Package, 
  FileText, 
  Users, 
  Search, 
  Plus, 
  CheckCircle2, 
  Edit3, 
  Check, 
  Image as ImageIcon, 
  ImageOff,
  DollarSign, 
  ArrowUpRight, 
  RefreshCw, 
  Building2, 
  FileCheck, 
  XCircle, 
  Upload, 
  FileSpreadsheet, 
  Trash2, 
  ShieldCheck, 
  Shield, 
  Loader2,
  Tags,
  CornerDownRight,
  X,
  Truck,
  CreditCard,
  PackageCheck,
  Clock
} from 'lucide-react';

interface AdminSubcategoryItem {
  id: string;
  name: string;
  description: string;
  productCount: number;
}

interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  productCount: number;
  created_at?: string;
  subcategories: AdminSubcategoryItem[];
}

const getEffectiveSubcategory = (category: string, subcategory?: string): string => {
  const cleanSub = (subcategory || '').trim();
  if (!cleanSub || cleanSub.toLowerCase() === (category || '').trim().toLowerCase()) {
    return '';
  }
  return cleanSub;
};

export const AdminPage: React.FC = () => {
  const { 
    submittedQuotes, 
    refreshMyOrders,
    wholesaleApplications, 
    showToast,
    navigateTo,
    products,
    refreshProducts,
    currentUser,
    categories,
    subcategoriesByCategory,
    refreshCategories
  } = useQuote();

  // Admin Access Verification against Supabase
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const checkAdmin = async () => {
      setAuthChecking(true);
      if (!currentUser) {
        if (isMounted) {
          setIsAuthorizedAdmin(false);
          setAuthChecking(false);
          showToast('Access Restricted: Please sign in with an Administrator account', 'warning');
          navigateTo('catalog');
        }
        return;
      }

      // Query Supabase directly
      const res = await verifyAdminAccess(currentUser.email || currentUser.id);
      if (isMounted) {
        setIsAuthorizedAdmin(res.isAdmin);
        if (!res.isAdmin) {
          showToast('Access Restricted: Administrator privileges required', 'warning');
          navigateTo('catalog');
        }
        setAuthChecking(false);
      }
    };

    checkAdmin();
    return () => { isMounted = false; };
  }, [currentUser]);

  const [activeTab, setActiveTab] = useState<'products' | 'categories' | 'edit-product' | 'financials' | 'quotes' | 'applications' | 'users'>('products');

  // Categories & Subcategories Management State
  const [adminCategories, setAdminCategories] = useState<AdminCategoryItem[]>([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [isPruningCategories, setIsPruningCategories] = useState(false);

  // Edit Main Category State
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryDescription, setEditCategoryDescription] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  // Subcategory Create / Edit / Delete State
  const [addingSubForCategoryId, setAddingSubForCategoryId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [newSubDescription, setNewSubDescription] = useState('');
  const [isCreatingSub, setIsCreatingSub] = useState(false);

  const [editingSub, setEditingSub] = useState<{ parentId: string; id: string } | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editSubDescription, setEditSubDescription] = useState('');
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  // Users Management State
  const [usersList, setUsersList] = useState<any[]>([]);
  const [isUsersLoading, setIsUsersLoading] = useState(false);
  const [userRoleUpdating, setUserRoleUpdating] = useState<string | null>(null);

  const getAdminAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (supabase) {
      let { data: { session } } = await supabase.auth.getSession();
      const nowSec = Math.floor(Date.now() / 1000);
      if (session?.expires_at && session.expires_at - nowSec < 60) {
        const refreshed = await supabase.auth.refreshSession().catch(() => null);
        if (refreshed?.data?.session) {
          session = refreshed.data.session;
        }
      }
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }
    }
    return headers;
  };

  const parseApiResponse = async (res: Response): Promise<any> => {
    const text = await res.text();
    if (!text) {
      return {
        success: false,
        error: `Empty response from server (HTTP ${res.status}). Check that API routes and Supabase server environment variables are configured.`,
      };
    }
    try {
      return JSON.parse(text);
    } catch {
      return {
        success: false,
        error: `Server returned an unexpected response (HTTP ${res.status}). Please ensure the backend API is deployed and reachable.`,
      };
    }
  };

  const fetchUsers = async () => {
    setIsUsersLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/users', { headers });
      const data = await parseApiResponse(res);
      if (res.ok && data.users) {
        setUsersList(data.users);
      } else if (data.error) {
        showToast(data.error, 'warning');
      }
    } catch (e) {
      console.error('Failed to fetch users:', e);
    } finally {
      setIsUsersLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab]);

  const handleSetUserRole = async (userId: string, newRole: string) => {
    setUserRoleUpdating(userId);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/set-role', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId, role: newRole }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        showToast(`User role updated to ${newRole}`, 'success');
        fetchUsers();
      } else {
        showToast(data.error || 'Failed to update role', 'warning');
      }
    } catch (err: any) {
      showToast(err.message, 'warning');
    } finally {
      setUserRoleUpdating(null);
    }
  };

  const fetchAdminCategories = async () => {
    setIsCategoriesLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/categories', { headers });
      const data = await parseApiResponse(res);
      if (res.ok && Array.isArray(data.categories)) {
        setAdminCategories(data.categories);
      } else if (data.error) {
        showToast(data.error, 'warning');
      }
    } catch (err: any) {
      console.error('Failed to fetch admin categories:', err);
    } finally {
      setIsCategoriesLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorizedAdmin && activeTab === 'categories') {
      fetchAdminCategories();
    }
  }, [isAuthorizedAdmin, activeTab]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCategoryName.trim();
    if (cleanName.length < 2) {
      showToast('Please enter a category name (at least 2 characters).', 'warning');
      return;
    }

    setIsCreatingCategory(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: cleanName,
          description: newCategoryDescription.trim(),
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        setNewCategoryName('');
        setNewCategoryDescription('');
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        showToast(`Category "${data.category?.name || cleanName}" created and now available across the catalog!`, 'success');
      } else {
        showToast(data.error || 'Failed to create category', 'warning');
      }
    } catch (err: any) {
      showToast(`Error creating category: ${err.message}`, 'warning');
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const startEditCategory = (cat: AdminCategoryItem) => {
    setEditingCategoryId(cat.id);
    setEditCategoryName(cat.name);
    setEditCategoryDescription(cat.description || '');
    setAddingSubForCategoryId(null);
    setEditingSub(null);
  };

  const handleUpdateCategory = async (e: React.FormEvent, cat: AdminCategoryItem) => {
    e.preventDefault();
    const cleanName = editCategoryName.trim();
    if (cleanName.length < 2) {
      showToast('Category name must be at least 2 characters.', 'warning');
      return;
    }

    setIsSavingCategory(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          name: cleanName,
          description: editCategoryDescription.trim(),
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        const updatedName = data.category?.name || cleanName;
        if (categoryFilter === cat.name) setCategoryFilter(updatedName);
        if (bulkClassifyCategory === cat.name) setBulkClassifyCategory(updatedName);
        setEditingCategoryId(null);
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        fetchAdminProducts();
        refreshProducts();
        showToast(`Updated main category to "${updatedName}"`, 'success');
      } else {
        showToast(data.error || 'Failed to update category', 'warning');
      }
    } catch (err: any) {
      showToast(`Error updating category: ${err.message}`, 'warning');
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleCreateSubcategory = async (e: React.FormEvent, parentCat: AdminCategoryItem) => {
    e.preventDefault();
    const cleanName = newSubName.trim();
    if (cleanName.length < 2) {
      showToast('Please enter a subcategory name (at least 2 characters).', 'warning');
      return;
    }

    setIsCreatingSub(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(parentCat.id)}/subcategories`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: cleanName,
          description: newSubDescription.trim(),
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        setNewSubName('');
        setNewSubDescription('');
        setAddingSubForCategoryId(null);
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        showToast(`Added subcategory "${data.subcategory?.name || cleanName}" under ${parentCat.name}`, 'success');
      } else {
        showToast(data.error || 'Failed to add subcategory', 'warning');
      }
    } catch (err: any) {
      showToast(`Error creating subcategory: ${err.message}`, 'warning');
    } finally {
      setIsCreatingSub(false);
    }
  };

  const startEditSubcategory = (parentId: string, sub: AdminSubcategoryItem) => {
    setEditingSub({ parentId, id: sub.id });
    setEditSubName(sub.name);
    setEditSubDescription(sub.description || '');
    setEditingCategoryId(null);
    setAddingSubForCategoryId(null);
  };

  const handleUpdateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSub) return;
    const cleanName = editSubName.trim();
    if (cleanName.length < 2) {
      showToast('Subcategory name must be at least 2 characters.', 'warning');
      return;
    }

    setIsSavingSub(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(
        `/api/admin/categories/${encodeURIComponent(editingSub.parentId)}/subcategories/${encodeURIComponent(editingSub.id)}`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            name: cleanName,
            description: editSubDescription.trim(),
          }),
        }
      );
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        setEditingSub(null);
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        fetchAdminProducts();
        refreshProducts();
        showToast(`Updated subcategory to "${data.subcategory?.name || cleanName}"`, 'success');
      } else {
        showToast(data.error || 'Failed to update subcategory', 'warning');
      }
    } catch (err: any) {
      showToast(`Error updating subcategory: ${err.message}`, 'warning');
    } finally {
      setIsSavingSub(false);
    }
  };

  const handleDeleteSubcategory = async (parentCat: AdminCategoryItem, sub: AdminSubcategoryItem) => {
    const confirmMsg =
      sub.productCount > 0
        ? `Delete subcategory "${sub.name}"? Its ${sub.productCount} assigned product${sub.productCount === 1 ? '' : 's'} will stay safely inside "${parentCat.name}".`
        : `Delete subcategory "${sub.name}" from "${parentCat.name}"?`;
    if (!window.confirm(confirmMsg)) return;

    setDeletingSubId(sub.id);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(
        `/api/admin/categories/${encodeURIComponent(parentCat.id)}/subcategories/${encodeURIComponent(sub.id)}`,
        {
          method: 'DELETE',
          headers,
        }
      );
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        fetchAdminProducts();
        refreshProducts();
        showToast(`Removed subcategory "${sub.name}"`, 'info');
      } else {
        showToast(data.error || 'Failed to delete subcategory', 'warning');
      }
    } catch (err: any) {
      showToast(`Delete failed: ${err.message}`, 'warning');
    } finally {
      setDeletingSubId(null);
    }
  };

  const handleDeleteCategory = async (cat: { id: string; name: string; productCount: number }) => {
    if (cat.productCount > 0) {
      showToast(
        `Cannot delete "${cat.name}" while ${cat.productCount} product${cat.productCount === 1 ? '' : 's'} are assigned to it. Move them first.`,
        'warning'
      );
      return;
    }
    if (!window.confirm(`Delete empty category "${cat.name}"?`)) return;

    setDeletingCategoryId(cat.id);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
        method: 'DELETE',
        headers,
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        showToast(`Deleted category "${cat.name}"`, 'info');
      } else {
        showToast(data.error || 'Failed to delete category', 'warning');
      }
    } catch (err: any) {
      showToast(`Delete failed: ${err.message}`, 'warning');
    } finally {
      setDeletingCategoryId(null);
    }
  };

  // Products State & Server-Side Pagination
  const [productsList, setProductsList] = useState<Product[]>(products);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [imageFilter, setImageFilter] = useState<'all' | 'no-image' | 'has-image'>('all');
  const [quickUploadingProductId, setQuickUploadingProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);

  // Server-Side Paginated Products State for Admin
  const [adminProductPage, setAdminProductPage] = useState<number>(1);
  const [adminProductPageSize, setAdminProductPageSize] = useState<number>(25);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminTotalCount, setAdminTotalCount] = useState<number>(0);
  const [overallCatalogCount, setOverallCatalogCount] = useState<number>(0);
  const [adminTotalPages, setAdminTotalPages] = useState<number>(1);
  const [isAdminProductsLoading, setIsAdminProductsLoading] = useState<boolean>(false);

  useEffect(() => {
    getOverallProductCount().then(setOverallCatalogCount).catch(() => {});
  }, []);

  const fetchAdminProducts = async () => {
    setIsAdminProductsLoading(true);
    try {
      const res = await getPaginatedProducts({
        category: categoryFilter,
        search: productSearch,
        imageFilter,
        page: adminProductPage,
        limit: adminProductPageSize,
        includeUnpublished: true,
      });
      if (res.data.length === 0 && res.total > 0 && adminProductPage > res.totalPages) {
        setAdminProductPage(res.totalPages);
        return;
      }
      setAdminProducts(res.data);
      setAdminTotalCount(res.total);
      setAdminTotalPages(res.totalPages);
    } catch (err) {
      console.error('Failed to load admin products:', err);
    } finally {
      setIsAdminProductsLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminProducts();
  }, [categoryFilter, productSearch, imageFilter, adminProductPage, adminProductPageSize]);

  useEffect(() => {
    setAdminProductPage(1);
  }, [categoryFilter, productSearch, imageFilter]);

  const handleQuickRowImageUpload = async (prod: Product, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      showToast('Please select a valid image file (PNG, JPG, WebP).', 'warning');
      return;
    }

    setQuickUploadingProductId(prod.id);
    try {
      const uploadedUrls: string[] = [];
      for (const file of imageFiles) {
        const url = await uploadToCloudinary(file);
        uploadedUrls.push(url);
      }

      const [firstUrl, ...extraUrls] = uploadedUrls;
      const existingGallery = (prod.galleryImages || []).filter((u) => u && u.trim() !== '');
      const mergedGallery = Array.from(new Set([firstUrl, ...extraUrls, ...existingGallery]));
      const cleanSub = getEffectiveSubcategory(prod.category, prod.subcategory);
      const updatedProduct: Product = {
        ...prod,
        subcategory: cleanSub,
        additionalCategories: dedupeAdditionalCategories(prod.category, cleanSub, prod.additionalCategories),
        image: firstUrl,
        galleryImages: mergedGallery,
      };

      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/product/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product: updatedProduct }),
      });
      const data = await parseApiResponse(res);

      if (res.ok && data.success) {
        clearClientSearchCache();
        showToast(
          uploadedUrls.length === 1
            ? `Uploaded & saved picture for ${prod.sku}!`
            : `Uploaded & saved ${uploadedUrls.length} pictures for ${prod.sku}!`,
          'success'
        );
        await fetchAdminProducts();
        refreshProducts();
      } else {
        showToast(data.error || `Failed to save picture for ${prod.sku}`, 'warning');
      }
    } catch (err: any) {
      showToast(`Image upload failed: ${err.message}`, 'warning');
    } finally {
      setQuickUploadingProductId(null);
    }
  };

  useEffect(() => {
    setProductsList(products);
  }, [products]);

  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvBrandOverride, setCsvBrandOverride] = useState('Ingco');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [isUploadingEditImage, setIsUploadingEditImage] = useState(false);
  const [isUploadingNewImage, setIsUploadingNewImage] = useState(false);
  const [dragTarget, setDragTarget] = useState<'primary' | 'gallery' | null>(null);

  // Tool Classification State (inline + bulk + multi-category)
  const liveCategories = useMemo(() => categories.filter((c) => c !== 'All Categories'), [categories]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkClassifyMode, setBulkClassifyMode] = useState<'set-primary' | 'add-additional'>('set-primary');
  const [bulkClassifyCategory, setBulkClassifyCategory] = useState<string>('');
  const [bulkClassifySubcategory, setBulkClassifySubcategory] = useState<string>('');
  const [classifyingProductId, setClassifyingProductId] = useState<string | null>(null);
  const [isBulkClassifying, setIsBulkClassifying] = useState(false);

  // Inline "+ Extra Category" popover state in Master Catalog rows
  const [addingExtraForProdId, setAddingExtraForProdId] = useState<string | null>(null);
  const [inlineExtraCategory, setInlineExtraCategory] = useState<string>('');
  const [inlineExtraSubcategory, setInlineExtraSubcategory] = useState<string>('');

  // Picker state for adding additional categories inside Edit Product & Add Product
  const [editExtraCategory, setEditExtraCategory] = useState<string>('');
  const [editExtraSubcategory, setEditExtraSubcategory] = useState<string>('');
  const [newExtraCategory, setNewExtraCategory] = useState<string>('');
  const [newExtraSubcategory, setNewExtraSubcategory] = useState<string>('');

  const handlePruneEmptyCategories = async () => {
    const emptyCats = adminCategories.filter((c) => c.productCount === 0);
    if (emptyCats.length === 0) {
      showToast('All categories currently have products assigned.', 'info');
      return;
    }
    const previewNames = emptyCats.slice(0, 6).map((c) => c.name).join(', ');
    const moreSuffix = emptyCats.length > 6 ? `, +${emptyCats.length - 6} more` : '';
    if (
      !window.confirm(
        `Remove ${emptyCats.length} empty categor${emptyCats.length === 1 ? 'y' : 'ies'} with 0 assigned products (${previewNames}${moreSuffix})?\n\nAll categories with actual product assignments will be kept intact.`
      )
    ) {
      return;
    }

    setIsPruningCategories(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/categories/prune-empty', {
        method: 'POST',
        headers,
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        clearClientSearchCache();
        await Promise.all([fetchAdminCategories(), refreshCategories(true)]);
        showToast(
          `Removed ${data.deletedCount || 0} empty categor${data.deletedCount === 1 ? 'y' : 'ies'}. All assigned categories preserved.`,
          'success'
        );
      } else {
        showToast(data.error || 'Failed to prune empty categories', 'warning');
      }
    } catch (err: any) {
      showToast(`Error removing empty categories: ${err.message}`, 'warning');
    } finally {
      setIsPruningCategories(false);
    }
  };

  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = adminProducts.map((p) => p.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedProductIds.includes(id));
    if (allSelected) {
      setSelectedProductIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleQuickClassify = async (prod: Product, nextCategory: string, nextSubcategory = '') => {
    const currentEffectiveSub = getEffectiveSubcategory(prod.category, prod.subcategory);
    const cleanNextSub = nextSubcategory.trim();
    if (!nextCategory || (nextCategory === prod.category && cleanNextSub === currentEffectiveSub)) return;
    setClassifyingProductId(prod.id);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/products/classify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          productIds: [prod.id],
          category: nextCategory,
          subcategory: cleanNextSub,
          mode: 'set-primary',
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        const serverPatch = data.updatedProducts?.[prod.id];
        const nextAdditional = serverPatch?.additionalCategories ?? prod.additionalCategories ?? [];
        setAdminProducts((prev) =>
          prev.map((p) =>
            p.id === prod.id
              ? { ...p, category: nextCategory, subcategory: cleanNextSub, additionalCategories: nextAdditional }
              : p
          )
        );
        setProductsList((prev) =>
          prev.map((p) =>
            p.id === prod.id
              ? { ...p, category: nextCategory, subcategory: cleanNextSub, additionalCategories: nextAdditional }
              : p
          )
        );
        if (editingProduct?.id === prod.id) {
          setEditingProduct((prev) =>
            prev
              ? { ...prev, category: nextCategory, subcategory: cleanNextSub, additionalCategories: nextAdditional }
              : prev
          );
        }
        clearClientSearchCache();
        const targetLabel = cleanNextSub ? `${nextCategory} › ${cleanNextSub}` : nextCategory;
        showToast(`Updated primary category for ${prod.sku} to ${targetLabel}`, 'success');
        if (categoryFilter !== 'All Categories' && categoryFilter !== nextCategory) {
          fetchAdminProducts();
        }
      } else {
        showToast(data.error || `Failed to classify ${prod.sku}`, 'warning');
      }
    } catch (err: any) {
      showToast(`Classification error: ${err.message}`, 'warning');
    } finally {
      setClassifyingProductId(null);
    }
  };

  const handleAdditionalCategoryMutation = async (
    prod: Product,
    mode: 'add-additional' | 'remove-additional',
    targetCategory: string,
    targetSubcategory = ''
  ) => {
    const cleanCat = targetCategory.trim();
    const cleanSub = targetSubcategory.trim();
    if (!cleanCat) return;
    setClassifyingProductId(prod.id);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/products/classify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          productIds: [prod.id],
          category: cleanCat,
          subcategory: cleanSub,
          mode,
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        const serverPatch = data.updatedProducts?.[prod.id];
        const nextAdditional: ProductCategoryAssignment[] = serverPatch?.additionalCategories ?? [];
        setAdminProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, additionalCategories: nextAdditional } : p))
        );
        setProductsList((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, additionalCategories: nextAdditional } : p))
        );
        if (editingProduct?.id === prod.id) {
          setEditingProduct((prev) => (prev ? { ...prev, additionalCategories: nextAdditional } : prev));
        }
        clearClientSearchCache();
        setAddingExtraForProdId(null);
        const label = formatCategoryAssignment(cleanCat, cleanSub);
        showToast(
          mode === 'add-additional'
            ? `Added "${label}" to ${prod.sku}`
            : `Removed "${label}" from ${prod.sku}`,
          mode === 'add-additional' ? 'success' : 'info'
        );
        if (mode === 'remove-additional' && categoryFilter !== 'All Categories') {
          fetchAdminProducts();
        }
      } else {
        showToast(data.error || `Failed to update categories for ${prod.sku}`, 'warning');
      }
    } catch (err: any) {
      showToast(`Category update error: ${err.message}`, 'warning');
    } finally {
      setClassifyingProductId(null);
    }
  };

  const handleBulkClassify = async () => {
    if (selectedProductIds.length === 0) return;
    setIsBulkClassifying(true);
    try {
      const headers = await getAdminAuthHeaders();
      const cleanSub = bulkClassifySubcategory.trim();
      const res = await fetch('/api/admin/products/classify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          productIds: selectedProductIds,
          category: bulkClassifyCategory,
          subcategory: cleanSub,
          mode: bulkClassifyMode,
        }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        const targetLabel = cleanSub ? `${bulkClassifyCategory} › ${cleanSub}` : bulkClassifyCategory;
        const count = data.updatedCount || selectedProductIds.length;
        showToast(
          bulkClassifyMode === 'add-additional'
            ? `Added ${targetLabel} as an additional category on ${count} products`
            : `Moved ${count} products into ${targetLabel}`,
          'success'
        );
        setSelectedProductIds([]);
        setBulkClassifySubcategory('');
        clearClientSearchCache();
        fetchAdminProducts();
        refreshProducts();
      } else {
        showToast(data.error || 'Bulk classification failed', 'warning');
      }
    } catch (err: any) {
      showToast(`Bulk classification error: ${err.message}`, 'warning');
    } finally {
      setIsBulkClassifying(false);
    }
  };

  const openProductEditor = (prod: Product) => {
    const cleanSub = getEffectiveSubcategory(prod.category, prod.subcategory);
    const fallbackExtraCat =
      liveCategories.find((c) => c !== prod.category) ||
      liveCategories[0] ||
      '';
    setEditExtraCategory(fallbackExtraCat);
    setEditExtraSubcategory('');
    setEditingProduct({
      ...prod,
      subcategory: cleanSub,
      additionalCategories: dedupeAdditionalCategories(prod.category, cleanSub, prod.additionalCategories),
    });
    setActiveTab('edit-product');
  };

  // New Product Form State
  const [newProductForm, setNewProductForm] = useState<{
    sku: string;
    name: string;
    brand: string;
    category: string;
    subcategory: string;
    additionalCategories: ProductCategoryAssignment[];
    retailPrice: number;
    wholesalePrice: number;
    wholesaleMoq: number;
    inventoryCount: number;
    stockStatus: 'in-stock';
    image: string;
    shortDescription: string;
  }>({
    sku: '',
    name: '',
    brand: '',
    category: '',
    subcategory: '',
    additionalCategories: [],
    retailPrice: 0,
    wholesalePrice: 0,
    wholesaleMoq: 1,
    inventoryCount: 0,
    stockStatus: 'in-stock',
    image: '',
    shortDescription: '',
  });

  // Keep all category pickers synced strictly with live Supabase categories (no hardcoded demo defaults)
  useEffect(() => {
    const firstLive = liveCategories[0] || '';
    if (!firstLive) return;
    if (!bulkClassifyCategory || !liveCategories.includes(bulkClassifyCategory)) {
      setBulkClassifyCategory(firstLive);
      setBulkClassifySubcategory('');
    }
    if (!inlineExtraCategory || !liveCategories.includes(inlineExtraCategory)) {
      setInlineExtraCategory(firstLive);
      setInlineExtraSubcategory('');
    }
    if (!editExtraCategory || !liveCategories.includes(editExtraCategory)) {
      setEditExtraCategory(firstLive);
      setEditExtraSubcategory('');
    }
    if (!newExtraCategory || !liveCategories.includes(newExtraCategory)) {
      setNewExtraCategory(firstLive);
      setNewExtraSubcategory('');
    }
    setNewProductForm((prev) =>
      prev.category && liveCategories.includes(prev.category)
        ? prev
        : { ...prev, category: firstLive, subcategory: '' }
    );
  }, [liveCategories]);

  // Live Supabase Orders & Quotes Management State
  const [adminOrders, setAdminOrders] = useState<QuoteRequest[]>([]);
  const [isAdminOrdersLoading, setIsAdminOrdersLoading] = useState(false);
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<string>('all');
  const [adminOrderSearch, setAdminOrderSearch] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [orderNoteDrafts, setOrderNoteDrafts] = useState<Record<string, string>>({});

  const fetchAdminOrders = async () => {
    setIsAdminOrdersLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/orders', { headers });
      const data = await parseApiResponse(res);
      if (res.ok && Array.isArray(data.orders)) {
        setAdminOrders(data.orders);
        setOrderNoteDrafts((prev) => {
          const next = { ...prev };
          for (const ord of data.orders as QuoteRequest[]) {
            if (next[ord.id] === undefined) {
              next[ord.id] = ord.adminNote || '';
            }
          }
          return next;
        });
      } else if (data.error) {
        showToast(data.error, 'warning');
      }
    } catch (err: any) {
      console.error('Failed to fetch admin orders:', err);
    } finally {
      setIsAdminOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorizedAdmin) {
      fetchAdminOrders();
    }
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    if (isAuthorizedAdmin && (activeTab === 'quotes' || activeTab === 'financials')) {
      fetchAdminOrders();
    }
  }, [isAuthorizedAdmin, activeTab]);

  const handleDeleteOrder = async (order: QuoteRequest) => {
    const confirmed = window.confirm(
      `Permanently delete order ${order.referenceNumber}? Its items will be removed too. This cannot be undone.`
    );
    if (!confirmed) return;
    setDeletingOrderId(order.id);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: 'DELETE', headers });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        setAdminOrders((prev) => prev.filter((o) => o.id !== order.id));
        showToast(`Order ${order.referenceNumber} deleted`, 'success');
      } else {
        showToast(data.error || 'Failed to delete order', 'warning');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete order', 'warning');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    updates: { status?: QuoteStatus; paymentStatus?: PaymentStatus; adminNote?: string; assignedEngineer?: string }
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(updates),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success && data.order) {
        const updatedOrder = data.order as QuoteRequest;
        setAdminOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
        setOrderNoteDrafts((prev) => ({ ...prev, [orderId]: updatedOrder.adminNote || '' }));
        if (submittedQuotes.some((q) => q.id === orderId)) {
          refreshMyOrders().catch(() => {});
        }
        const statusLabel = getOrderStatusMeta(updatedOrder.status).label;
        const payLabel = getPaymentStatusMeta(updatedOrder.paymentStatus).label;
        showToast(
          `Order ${updatedOrder.referenceNumber} updated — ${statusLabel} (${payLabel})`,
          'success'
        );
      } else {
        showToast(data.error || 'Failed to update order status', 'warning');
      }
    } catch (err: any) {
      showToast(`Order update failed: ${err?.message || 'Network error'}`, 'warning');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Filtered Orders & Quotes
  const filteredQuotes = useMemo(() => {
    const query = adminOrderSearch.trim().toLowerCase();
    return adminOrders.filter((q) => {
      if (quoteStatusFilter !== 'all' && q.status !== quoteStatusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        q.referenceNumber.toLowerCase().includes(query) ||
        q.contactName.toLowerCase().includes(query) ||
        q.companyName.toLowerCase().includes(query) ||
        q.phone.toLowerCase().includes(query) ||
        q.email.toLowerCase().includes(query)
      );
    });
  }, [adminOrders, quoteStatusFilter, adminOrderSearch]);

  const pendingOrdersCount = useMemo(
    () => adminOrders.filter((o) => o.status === 'pending_review').length,
    [adminOrders]
  );

  const financialSummary = useMemo(() => {
    const activeOrders = adminOrders.filter((o) => o.status !== 'cancelled');
    const totalValue = activeOrders.reduce((acc, q) => acc + (q.estimatedTotal || 0), 0);
    const paidOrders = activeOrders.filter(
      (o) => o.paymentStatus === 'paid' || o.status === 'paid' || o.status === 'delivered'
    );
    const paidValue = paidOrders.reduce((acc, q) => acc + (q.estimatedTotal || 0), 0);
    const confirmedCount = activeOrders.filter((o) =>
      ['confirmed', 'approved', 'paid', 'processing', 'dispatched', 'delivered'].includes(o.status)
    ).length;
    const avgValue = activeOrders.length > 0 ? totalValue / activeOrders.length : 0;
    return {
      activeCount: activeOrders.length,
      confirmedCount,
      paidCount: paidOrders.length,
      totalValue,
      paidValue,
      avgValue,
    };
  }, [adminOrders]);

  // Update Full Product Details (Supabase + Local State)
  const handleUpdateProduct = async (updated: Product) => {
    if (!updated.sku.trim() || !updated.name.trim()) {
      showToast('Model SKU and Product Title are required', 'warning');
      return;
    }

    setIsSavingProduct(true);
    try {
      const cleanSub = getEffectiveSubcategory(updated.category, updated.subcategory);
      const cleanedProduct: Product = {
        ...updated,
        sku: updated.sku.trim().toUpperCase(),
        name: updated.name.trim(),
        brand: updated.brand.trim() || 'TOTAL',
        subcategory: cleanSub,
        additionalCategories: dedupeAdditionalCategories(updated.category, cleanSub, updated.additionalCategories),
        retailPrice: Number(updated.retailPrice) || 0,
        wholesalePrice: Number(updated.wholesalePrice) || 0,
        wholesaleMoq: Math.max(1, Number(updated.wholesaleMoq) || 1),
        inventoryCount: Math.max(0, Number(updated.inventoryCount) || 0),
        leadTimeDays: Math.max(0, Number(updated.leadTimeDays) || 1),
        weightKg: Number(updated.weightKg) || 0,
        galleryImages: (updated.galleryImages || []).filter((url) => url && url.trim() !== ''),
        keyFeatures: (updated.keyFeatures || []).map((f) => f.trim()).filter(Boolean),
        specs: (updated.specs || []).filter((s) => s.label.trim() && s.value.trim()),
        certifications: (updated.certifications || []).map((c) => c.trim()).filter(Boolean),
      };

      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/product/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product: cleanedProduct }),
      });
      const data = await parseApiResponse(res);

      if (res.ok && data.success) {
        const savedProduct: Product = {
          ...cleanedProduct,
          id: data.product?.id || cleanedProduct.id,
        };
        showToast(`Saved changes to ${savedProduct.sku} in Supabase`, 'success');
        setAdminProducts((prev) => prev.map((p) => (p.id === updated.id ? savedProduct : p)));
        setProductsList((prev) => prev.map((p) => (p.id === updated.id ? savedProduct : p)));
        setEditingProduct(savedProduct);
        clearClientSearchCache();
        fetchAdminProducts();
        refreshProducts();
      } else {
        showToast(data.error || `Failed to save ${cleanedProduct.sku} to Supabase`, 'warning');
      }
    } catch (err: any) {
      showToast(`Error saving product: ${err.message}`, 'warning');
    } finally {
      setIsSavingProduct(false);
    }
  };

  // Delete single product from Supabase
  const handleDeleteProduct = async (prod: Product) => {
    if (!window.confirm(`Delete "${prod.name}" (${prod.sku}) permanently from the catalog?`)) {
      return;
    }

    setIsDeletingProduct(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/product/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: prod.id, sku: prod.sku }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        showToast(`Deleted ${prod.sku} from catalog`, 'success');
        setAdminProducts((prev) => prev.filter((p) => p.id !== prod.id));
        setProductsList((prev) => prev.filter((p) => p.id !== prod.id));
        setEditingProduct((curr) => (curr?.id === prod.id ? null : curr));
        clearClientSearchCache();
        getOverallProductCount().then(setOverallCatalogCount).catch(() => {});
        fetchAdminProducts();
        refreshProducts();
      } else {
        showToast(data.error || `Failed to delete ${prod.sku}`, 'warning');
      }
    } catch (err: any) {
      showToast(`Delete failed: ${err.message}`, 'warning');
    } finally {
      setIsDeletingProduct(false);
    }
  };

  // Direct Cloudinary upload for product editing (supports single & multi-file drag-and-drop)
  const handleEditProductImageUpload = async (
    files: FileList | File[] | null,
    target: 'primary' | 'gallery',
    galleryIndex?: number
  ) => {
    if (!files || files.length === 0 || !editingProduct) return;

    const imageFiles = Array.from(files).filter((file) => file.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      showToast('Please select or drop valid image files (JPG, PNG, WEBP)', 'warning');
      return;
    }

    setIsUploadingEditImage(true);
    const countLabel = imageFiles.length === 1 ? 'image' : `${imageFiles.length} images`;
    showToast(`Uploading ${countLabel} to Cloudinary...`, 'info');

    try {
      const uploadedUrls: string[] = [];
      for (const file of imageFiles) {
        const url = await uploadToCloudinary(file);
        uploadedUrls.push(url);
      }

      setEditingProduct((prev) => {
        if (!prev) return prev;
        if (target === 'primary') {
          const [firstUrl, ...extraUrls] = uploadedUrls;
          const existingGallery = (prev.galleryImages || []).filter(Boolean);
          const remainingExisting = existingGallery.length > 0 ? existingGallery.slice(1) : [];
          const mergedGallery = Array.from(
            new Set([firstUrl, ...extraUrls, ...remainingExisting].filter(Boolean))
          );
          return { ...prev, image: firstUrl, galleryImages: mergedGallery };
        }

        const nextGallery = [...(prev.galleryImages || [])];
        if (typeof galleryIndex === 'number' && uploadedUrls.length === 1) {
          nextGallery[galleryIndex] = uploadedUrls[0];
        } else {
          nextGallery.push(...uploadedUrls);
        }

        const cleanedGallery = Array.from(new Set(nextGallery.filter(Boolean)));
        return {
          ...prev,
          image: prev.image || uploadedUrls[0],
          galleryImages: cleanedGallery,
        };
      });

      showToast(
        uploadedUrls.length === 1
          ? 'Image uploaded to Cloudinary!'
          : `Uploaded ${uploadedUrls.length} images to Cloudinary!`,
        'success'
      );
    } catch (err: any) {
      showToast(`Cloudinary upload failed: ${err.message}`, 'warning');
    } finally {
      setIsUploadingEditImage(false);
    }
  };

  const handlePhotoDragOver = (e: React.DragEvent, target: 'primary' | 'gallery') => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (dragTarget !== target) {
      setDragTarget(target);
    }
  };

  const handlePhotoDragLeave = (e: React.DragEvent, target: 'primary' | 'gallery') => {
    e.preventDefault();
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) {
      return;
    }
    if (dragTarget === target) {
      setDragTarget(null);
    }
  };

  const handlePhotoDrop = (e: React.DragEvent, target: 'primary' | 'gallery', galleryIndex?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (isUploadingEditImage) return;
    const droppedFiles = e.dataTransfer?.files;
    if (droppedFiles && droppedFiles.length > 0) {
      handleEditProductImageUpload(droppedFiles, target, galleryIndex);
    }
  };

  // Download official CSV template with 3 image columns
  const handleDownloadCsvTemplate = () => {
    const headers = ['SKU', 'Product Name', 'Category', 'Retail Price', 'Wholesale Price', 'MOQ', 'Stock', 'Image 1 (Hero)', 'Image 2 (Angle)', 'Image 3 (Specs)'];
    const csvContent = headers.join(',') + '\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'catalog_products_template_3_images.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Downloaded CSV Template with 3 Image Columns', 'success');
  };

  const [isCsvImporting, setIsCsvImporting] = useState(false);

  // Parse CSV or TSV text uploaded or pasted by user using RFC 4180 parser
  const handleParseCsv = async (rawText: string) => {
    if (!rawText.trim()) return;

    setIsCsvImporting(true);
    showToast('Parsing CSV with multiline specs & feature extraction...', 'info');

    try {
      const parsed = processProductCsv(rawText);
      if (parsed.products.length === 0) {
        showToast('No valid product rows were found in the uploaded CSV', 'warning');
        setIsCsvImporting(false);
        return;
      }

      if (csvBrandOverride.trim()) {
        parsed.products.forEach(p => {
          p.brand = csvBrandOverride.trim();
        });
      }

      showToast(`Extracted ${parsed.products.length} products! Syncing to Supabase database...`, 'info');

      // Sync to Supabase in batches (sized to stay comfortably within Vercel's serverless payload limit)
      try {
        const headers = await getAdminAuthHeaders();
        const chunkSize = 250;
        let totalSynced = 0;
        let lastError: string | null = null;

        for (let i = 0; i < parsed.products.length; i += chunkSize) {
          const chunk = parsed.products.slice(i, i + chunkSize);
          const res = await fetch('/api/admin/products/bulk-import', {
            method: 'POST',
            headers,
            body: JSON.stringify({ products: chunk }),
          });
          const data = await parseApiResponse(res);
          if (res.ok && data.success) {
            totalSynced += data.count || chunk.length;
          } else {
            lastError = data.error || `Batch import failed (HTTP ${res.status})`;
            break;
          }
        }

        if (!lastError) {
          showToast(`Successfully imported & synced ${totalSynced || parsed.products.length} products to Supabase!`, 'success');
        } else {
          showToast(`Synced ${totalSynced} of ${parsed.products.length} products: ${lastError}`, 'warning');
        }
      } catch (e: any) {
        showToast(`Bulk import failed: ${e?.message || 'Network error'}`, 'warning');
      }

      clearClientSearchCache();
      setProductsList(parsed.products);
      setIsCsvModalOpen(false);
      setCsvText('');
      getOverallProductCount().then(setOverallCatalogCount).catch(() => {});
      fetchAdminProducts();
      refreshProducts();
    } catch (err: any) {
      showToast(`CSV Parse Error: ${err.message}`, 'warning');
    } finally {
      setIsCsvImporting(false);
    }
  };

  // Add Product Handler (Supabase + Local State)
  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductForm.sku || !newProductForm.name) {
      showToast('Please enter both Model SKU and Item Name', 'warning');
      return;
    }

    const created: Product = {
      id: `prod-user-${Date.now()}`,
      sku: newProductForm.sku.toUpperCase(),
      name: newProductForm.name,
      brand: newProductForm.brand || 'TOTAL',
      category: newProductForm.category,
      subcategory: newProductForm.subcategory.trim(),
      additionalCategories: dedupeAdditionalCategories(
        newProductForm.category,
        newProductForm.subcategory.trim(),
        newProductForm.additionalCategories
      ),
      retailPrice: Number(newProductForm.retailPrice),
      wholesalePrice: Number(newProductForm.wholesalePrice || Math.round(newProductForm.retailPrice * 0.85)),
      wholesaleTiers: [
        { minQty: newProductForm.wholesaleMoq, pricePerUnit: Number(newProductForm.wholesalePrice || Math.round(newProductForm.retailPrice * 0.85)), discountPct: 15 },
      ],
      wholesaleMoq: Number(newProductForm.wholesaleMoq),
      inventoryCount: Number(newProductForm.inventoryCount),
      stockStatus: newProductForm.stockStatus,
      depotLocation: 'Main Depot',
      image: newProductForm.image,
      galleryImages: newProductForm.image ? [newProductForm.image] : [],
      shortDescription: newProductForm.shortDescription || newProductForm.name,
      fullDescription: newProductForm.shortDescription || newProductForm.name,
      keyFeatures: ['Heavy-Duty Commercial Grade', 'Direct Factory Warranty'],
      specs: [
        { label: 'Model', value: newProductForm.sku },
        { label: 'Brand', value: newProductForm.brand || 'TOTAL' },
      ],
      certifications: ['CE', 'ISO 9001'],
      warranty: '1-Year Commercial Warranty',
      leadTimeDays: 1,
      weightKg: 10,
    };

    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/product/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product: created }),
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        const savedCreated: Product = {
          ...created,
          id: data.product?.id || created.id,
        };
        setProductsList(prev => [savedCreated, ...prev]);
        showToast(`Added ${savedCreated.sku} to Supabase catalog!`, 'success');
      } else {
        showToast(data.error || `Failed to save ${created.sku} to Supabase`, 'warning');
        return;
      }
    } catch (err: any) {
      showToast(`Failed to add product: ${err.message}`, 'warning');
      return;
    }

    setIsAddProductOpen(false);
    setNewProductForm({
      sku: '',
      name: '',
      brand: '',
      category: liveCategories[0] || '',
      subcategory: '',
      additionalCategories: [],
      retailPrice: 0,
      wholesalePrice: 0,
      wholesaleMoq: 1,
      inventoryCount: 0,
      stockStatus: 'in-stock',
      image: '',
      shortDescription: '',
    });
    clearClientSearchCache();
    getOverallProductCount().then(setOverallCatalogCount).catch(() => {});
    fetchAdminProducts();
    refreshProducts();
  };

  if (authChecking) {
    return (
      <div className="w-full min-h-[60vh] flex flex-col items-center justify-center py-20 px-4 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shadow-sm animate-pulse">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900">Verifying Administrator Privileges</h2>
          <p className="text-xs text-slate-500 max-w-sm">
            Querying Supabase database to verify authorized administrator status...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return null;
  }

  return (
    <div className="w-full bg-slate-50 min-h-screen pb-24 pt-4 sm:pt-6">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-8 space-y-6">
        
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-amber-500/10 text-amber-800 border border-amber-500/20">
                Staff & Operations Portal
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Catalog Operations
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              Operations & Catalog Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Live catalog editing, pricing & stock management, and RFQ commercial customer dispatch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsCsvModalOpen(true)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
              <span>Import 4,000 Items</span>
            </button>
            <button
              onClick={() => navigateTo('catalog')}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <span>Storefront</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <button
              onClick={() => setIsAddProductOpen(true)}
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Catalog Item</span>
            </button>
          </div>
        </div>

        {/* High-Level Overview Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium">Catalog Products</span>
              <Package className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{overallCatalogCount > 0 ? overallCatalogCount.toLocaleString() : productsList.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Live database catalog ({adminTotalCount} matching filter)</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium">Customer Orders & RFQs</span>
              <FileText className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 tabular-nums">{adminOrders.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {pendingOrdersCount} pending confirmation
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium">Wholesale Accounts</span>
              <Building2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{wholesaleApplications.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">B2B credit requests</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-medium">Platform Roles</span>
              <ShieldCheck className="w-4 h-4 text-purple-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{usersList.length || '1'}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Registered accounts</div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
          <button
            onClick={() => setActiveTab('products')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'products'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Master Catalog ({overallCatalogCount > 0 ? overallCatalogCount.toLocaleString() : adminTotalCount.toLocaleString()})</span>
          </button>

          <button
            onClick={() => setActiveTab('categories')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'categories'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <Tags className="w-4 h-4 text-amber-600" />
            <span>Categories ({categories.filter((c) => c !== 'All Categories').length})</span>
          </button>

          <button
            onClick={() => setActiveTab('edit-product')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'edit-product'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <Edit3 className="w-4 h-4 text-amber-600" />
            <span>Edit Product{editingProduct ? ` (${editingProduct.sku})` : ''}</span>
          </button>

          <button
            onClick={() => setActiveTab('financials')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'financials'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Financials & Orders</span>
          </button>

          <button
            onClick={() => setActiveTab('quotes')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'quotes'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Orders & RFQs ({adminOrders.length})</span>
            {pendingOrdersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold tabular-nums">
                {pendingOrdersCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('applications')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'applications'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Wholesale Applications ({wholesaleApplications.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'users'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Users & Admins</span>
          </button>
        </div>

        {/* TAB 1: PRODUCT CATALOG & PRICING */}
        {activeTab === 'products' && (
          <div className="space-y-4">
            
            {/* Filters Row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search model, item description, brand..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs"
                >
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>

                {/* Picture Filter (All / No Picture Only / Has Picture) */}
                <div
                  role="group"
                  aria-label="Filter products by picture status"
                  className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setImageFilter('all')}
                    className={`px-2.5 py-1.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      imageFilter === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageFilter('no-image')}
                    className={`px-2.5 py-1.5 text-[11px] font-bold rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      imageFilter === 'no-image'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-600 hover:text-amber-800 hover:bg-amber-50'
                    }`}
                    title="Show only products missing a picture"
                  >
                    <ImageOff className="w-3.5 h-3.5" />
                    <span>No Picture</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageFilter('has-image')}
                    className={`px-2.5 py-1.5 text-[11px] font-bold rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      imageFilter === 'has-image'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                    }`}
                    title="Show only products that already have a picture"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Has Picture</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className="px-3 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 rounded-lg transition-colors inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-600" />
                  <span>New Category</span>
                </button>

                <div className="text-xs text-slate-500 pl-1 flex items-center gap-1.5">
                  <span>
                    Showing <strong className="text-slate-900 font-bold">{adminTotalCount > 0 ? (adminProductPage - 1) * adminProductPageSize + 1 : 0}</strong>–
                    <strong className="text-slate-900 font-bold">{Math.min(adminProductPage * adminProductPageSize, adminTotalCount)}</strong> of{' '}
                    <strong className="text-slate-900 font-bold">{adminTotalCount.toLocaleString()}</strong>{' '}
                    {imageFilter === 'no-image' ? 'without pictures' : imageFilter === 'has-image' ? 'with pictures' : 'items'}
                  </span>
                  {isAdminProductsLoading && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  )}
                </div>
              </div>
            </div>

            {/* Bulk Classification Bar */}
            {selectedProductIds.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
                <div className="flex items-center gap-2 font-bold text-amber-950">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{selectedProductIds.length} product{selectedProductIds.length === 1 ? '' : 's'} selected</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkClassifyMode}
                    onChange={(e) => setBulkClassifyMode(e.target.value as 'set-primary' | 'add-additional')}
                    aria-label="Bulk classification action"
                    className="px-2.5 py-1.5 text-xs font-bold bg-white border border-amber-300 rounded-lg text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="set-primary">Move Primary To:</option>
                    <option value="add-additional">+ Also Add Category:</option>
                  </select>
                  <select
                    value={bulkClassifyCategory}
                    onChange={(e) => {
                      setBulkClassifyCategory(e.target.value);
                      setBulkClassifySubcategory('');
                    }}
                    aria-label="Target main category for bulk classification"
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {categories.filter((c) => c !== 'All Categories').map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <select
                    value={bulkClassifySubcategory}
                    onChange={(e) => setBulkClassifySubcategory(e.target.value)}
                    aria-label="Target subcategory for bulk classification"
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-amber-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">Main Category Only</option>
                    {(subcategoriesByCategory[bulkClassifyCategory] || []).map((sub) => (
                      <option key={sub} value={sub}>↳ {sub}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleBulkClassify}
                    disabled={isBulkClassifying}
                    className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isBulkClassifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{bulkClassifyMode === 'add-additional' ? 'Add Category' : 'Apply'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Products Table */}
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 pl-4 pr-2 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all products on page"
                          checked={
                            adminProducts.length > 0 &&
                            adminProducts.every((p) => selectedProductIds.includes(p.id))
                          }
                          onChange={toggleSelectAllOnPage}
                          className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-4">Item & Picture</th>
                      <th className="py-3 px-4">Model SKU</th>
                      <th className="py-3 px-4">Category (Quick Classify)</th>
                      <th className="py-3 px-4 text-right">Retail (GH₵)</th>
                      <th className="py-3 px-4 text-right">Wholesale (GH₵)</th>
                      <th className="py-3 px-4 text-center">Stock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isAdminProductsLoading && adminProducts.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500 space-y-2">
                          <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
                          <p className="text-xs font-semibold">Loading products from Supabase...</p>
                        </td>
                      </tr>
                    ) : adminProducts.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          {imageFilter === 'no-image' ? (
                            <div className="space-y-2">
                              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                              <p className="font-semibold text-slate-800">
                                No products missing pictures in this view!
                              </p>
                              <p className="text-[11px] text-slate-400">
                                All matching products already have pictures uploaded.
                              </p>
                              <button
                                type="button"
                                onClick={() => setImageFilter('all')}
                                className="mt-1 px-3 py-1.5 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                              >
                                Show All Products
                              </button>
                            </div>
                          ) : (
                            <>
                              <p className="font-semibold text-slate-700">No products found matching filters.</p>
                              <p className="text-[11px] text-slate-400 mt-1">Try resetting search, category, or picture filters.</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      adminProducts.map((prod) => (
                        <tr
                          key={prod.id}
                          className={`hover:bg-slate-50/60 transition-colors ${
                            selectedProductIds.includes(prod.id) ? 'bg-amber-50/40' : ''
                          }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="py-3 pl-4 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${prod.name}`}
                              checked={selectedProductIds.includes(prod.id)}
                              onChange={() => toggleSelectProduct(prod.id)}
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                          </td>
                          
                          {/* Picture & Name */}
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => openProductEditor(prod)}
                              className="flex items-center gap-3 text-left group cursor-pointer"
                            >
                              <div className={`relative w-10 h-10 rounded-lg border shrink-0 overflow-hidden flex items-center justify-center ${
                                prod.image && prod.image.trim() !== ''
                                  ? 'bg-slate-100 border-slate-200'
                                  : 'bg-amber-50 border-dashed border-amber-300'
                              }`}>
                                {prod.image && prod.image.trim() !== '' ? (
                                  <>
                                    <img src={prod.image} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-125 blur-md opacity-60 pointer-events-none" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                                    <div className="absolute inset-0 bg-white/20 pointer-events-none" aria-hidden="true" />
                                    <img src={prod.image} alt={prod.name} className="relative z-[1] w-full h-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                                  </>
                                ) : (
                                  <ImageOff className="w-4 h-4 text-amber-600/90" />
                                )}
                              </div>
                              <div className="min-w-0 max-w-xs">
                                <div className="font-bold text-slate-900 truncate group-hover:text-amber-700 transition-colors" title={prod.name}>
                                  {prod.name}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                  <span className="truncate">{prod.brand} • {prod.depotLocation}</span>
                                  {(!prod.image || prod.image.trim() === '') && (
                                    <span className="shrink-0 text-[10px] font-bold text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded">
                                      No pic
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          </td>

                          {/* Model */}
                          <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                            {prod.sku}
                          </td>

                          {/* Inline Main Category, Subcategory & Additional Categories */}
                          <td className="py-3 px-4 text-slate-600">
                            {(() => {
                              const availableSubs = subcategoriesByCategory[prod.category] || [];
                              const effectiveSub = getEffectiveSubcategory(prod.category, prod.subcategory);
                              const showSubSelect = availableSubs.length > 0 || Boolean(effectiveSub);
                              const extras = prod.additionalCategories || [];
                              const isAddingHere = addingExtraForProdId === prod.id;
                              return (
                                <div className="flex items-start gap-1.5">
                                  <div className="flex flex-col gap-1 max-w-[230px]">
                                    <select
                                      value={prod.category}
                                      disabled={classifyingProductId === prod.id}
                                      onChange={(e) => handleQuickClassify(prod, e.target.value, '')}
                                      aria-label={`Primary category for ${prod.name}`}
                                      className="max-w-[205px] px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-50 hover:bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer disabled:opacity-50"
                                    >
                                      {!categories.includes(prod.category) && prod.category && (
                                        <option value={prod.category}>{prod.category}</option>
                                      )}
                                      {categories.filter((c) => c !== 'All Categories').map((cat) => (
                                        <option key={cat} value={cat}>{cat}</option>
                                      ))}
                                    </select>
                                    {showSubSelect && (
                                      <select
                                        value={effectiveSub}
                                        disabled={classifyingProductId === prod.id}
                                        onChange={(e) => handleQuickClassify(prod, prod.category, e.target.value)}
                                        aria-label={`Primary subcategory for ${prod.name}`}
                                        className="max-w-[205px] px-2 py-0.5 rounded-md text-[10px] font-medium bg-white border border-slate-200/90 text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer disabled:opacity-50"
                                      >
                                        <option value="">Main Category Only</option>
                                        {effectiveSub && !availableSubs.includes(effectiveSub) && (
                                          <option value={effectiveSub}>↳ {effectiveSub}</option>
                                        )}
                                        {availableSubs.map((sub) => (
                                          <option key={sub} value={sub}>↳ {sub}</option>
                                        ))}
                                      </select>
                                    )}

                                    {/* Additional Categories Chips + Inline "+ Also In" Picker */}
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                      {extras.map((extra, idx) => (
                                        <span
                                          key={`${extra.category}-${extra.subcategory || ''}-${idx}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/90 text-[10px] font-semibold text-amber-900 max-w-[205px]"
                                          title={`Also listed in ${formatCategoryAssignment(extra.category, extra.subcategory)}`}
                                        >
                                          <span className="truncate">
                                            + {formatCategoryAssignment(extra.category, extra.subcategory)}
                                          </span>
                                          <button
                                            type="button"
                                            disabled={classifyingProductId === prod.id}
                                            onClick={() =>
                                              handleAdditionalCategoryMutation(
                                                prod,
                                                'remove-additional',
                                                extra.category,
                                                extra.subcategory || ''
                                              )
                                            }
                                            aria-label={`Remove ${extra.category} from ${prod.name}`}
                                            className="text-amber-700 hover:text-rose-600 cursor-pointer shrink-0 disabled:opacity-40"
                                          >
                                            <X className="w-2.5 h-2.5" />
                                          </button>
                                        </span>
                                      ))}

                                      {!isAddingHere && (
                                        <button
                                          type="button"
                                          disabled={classifyingProductId === prod.id}
                                          onClick={() => {
                                            const defaultCat =
                                              liveCategories.find((c) => c !== prod.category) ||
                                              liveCategories[0] ||
                                              '';
                                            setInlineExtraCategory(defaultCat);
                                            setInlineExtraSubcategory('');
                                            setAddingExtraForProdId(prod.id);
                                          }}
                                          className="text-[10px] font-semibold text-slate-500 hover:text-amber-800 px-1.5 py-0.5 rounded border border-dashed border-slate-300 hover:border-amber-400 hover:bg-amber-50/50 transition-colors cursor-pointer"
                                        >
                                          + Extra Cat
                                        </button>
                                      )}
                                    </div>

                                    {isAddingHere && (
                                      <div className="mt-1 p-2 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1.5">
                                        <select
                                          value={inlineExtraCategory}
                                          onChange={(e) => {
                                            setInlineExtraCategory(e.target.value);
                                            setInlineExtraSubcategory('');
                                          }}
                                          className="w-full px-1.5 py-1 rounded text-[10px] font-semibold bg-white border border-amber-300 text-slate-800"
                                        >
                                          {categories.filter((c) => c !== 'All Categories').map((cat) => (
                                            <option key={cat} value={cat}>{cat}</option>
                                          ))}
                                        </select>
                                        {(subcategoriesByCategory[inlineExtraCategory] || []).length > 0 && (
                                          <select
                                            value={inlineExtraSubcategory}
                                            onChange={(e) => setInlineExtraSubcategory(e.target.value)}
                                            className="w-full px-1.5 py-1 rounded text-[10px] bg-white border border-amber-300 text-slate-700"
                                          >
                                            <option value="">Main Category Only</option>
                                            {(subcategoriesByCategory[inlineExtraCategory] || []).map((sub) => (
                                              <option key={sub} value={sub}>↳ {sub}</option>
                                            ))}
                                          </select>
                                        )}
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={classifyingProductId === prod.id}
                                            onClick={() =>
                                              handleAdditionalCategoryMutation(
                                                prod,
                                                'add-additional',
                                                inlineExtraCategory,
                                                inlineExtraSubcategory
                                              )
                                            }
                                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer disabled:opacity-50"
                                          >
                                            Add
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setAddingExtraForProdId(null)}
                                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-slate-200 text-slate-600 cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  {classifyingProductId === prod.id && (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 shrink-0 mt-1" />
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Retail Price */}
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            GH₵ {prod.retailPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>

                          {/* Wholesale Price */}
                          <td className="py-3 px-4 text-right font-bold text-amber-800">
                            GH₵ {prod.wholesalePrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            <span className="block text-[10px] text-slate-500 font-normal">
                              MOQ: {prod.wholesaleMoq}
                            </span>
                          </td>

                          {/* Stock Status */}
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              prod.stockStatus === 'in-stock'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {prod.stockStatus === 'in-stock' ? 'In Stock' : 'Lead Time'}
                            </span>
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              {prod.inventoryCount} units
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {(!prod.image || prod.image.trim() === '') && (
                                <label
                                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                                    quickUploadingProductId === prod.id
                                      ? 'bg-amber-100 text-amber-900 border-amber-300 opacity-75 pointer-events-none'
                                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-500'
                                  }`}
                                  title="Upload picture directly to Cloudinary & save"
                                >
                                  {quickUploadingProductId === prod.id ? (
                                    <>
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      <span>Uploading...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Upload className="w-3 h-3" />
                                      <span>Upload Pic</span>
                                    </>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    disabled={quickUploadingProductId !== null}
                                    className="hidden"
                                    onChange={(e) => {
                                      handleQuickRowImageUpload(prod, e.target.files);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              )}
                              <button
                                onClick={() => openProductEditor(prod)}
                                className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-700 hover:text-amber-800 hover:bg-amber-50 border border-slate-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(prod)}
                                disabled={isDeletingProduct}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                                title="Delete product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Server-Side Pagination Bar */}
              <div className="bg-slate-50/50">
                <Pagination
                  currentPage={adminProductPage}
                  totalPages={adminTotalPages}
                  totalItems={adminTotalCount}
                  itemsPerPage={adminProductPageSize}
                  onPageChange={(p) => setAdminProductPage(p)}
                  onPageSizeChange={(s) => {
                    setAdminProductPageSize(s);
                    setAdminProductPage(1);
                  }}
                  pageSizeOptions={[25, 50, 100, 200]}
                  isLoading={isAdminProductsLoading}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB: CATEGORIES & SUBCATEGORIES MANAGEMENT */}
        {activeTab === 'categories' && (
          <div className="space-y-6">
            {/* Create New Main Category Card */}
            <form
              onSubmit={handleCreateCategory}
              className="bg-white rounded-xl border border-slate-200/80 shadow-2xs p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Tags className="w-4 h-4 text-amber-600" />
                    <span>Create New Main Category</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create main tool categories and organize subcategories underneath them. Products can be assigned directly to a main category or to any subcategory under it.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="new-category-name">
                    Main Category Name *
                  </label>
                  <input
                    id="new-category-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Plumbing & Pipe Tools"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="md:col-span-6">
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="new-category-desc">
                    Short Description (optional)
                  </label>
                  <input
                    id="new-category-desc"
                    type="text"
                    maxLength={300}
                    value={newCategoryDescription}
                    onChange={(e) => setNewCategoryDescription(e.target.value)}
                    placeholder="e.g. Pipe wrenches, threaders, cutters, and plumbing fittings"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={isCreatingCategory || !newCategoryName.trim()}
                    className="w-full px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingCategory ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{isCreatingCategory ? 'Creating...' : 'Create'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Existing Main Categories & Nested Subcategories */}
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Main Categories &amp; Subcategories ({adminCategories.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Edit any main category or subcategory, add new subcategories underneath a main category, or delete empty categories.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {adminCategories.some((c) => c.productCount === 0) && (
                    <button
                      type="button"
                      onClick={handlePruneEmptyCategories}
                      disabled={isPruningCategories}
                      className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Delete all categories that have 0 assigned products while keeping every assigned category"
                    >
                      {isPruningCategories ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        Remove Empty ({adminCategories.filter((c) => c.productCount === 0).length})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={fetchAdminCategories}
                    disabled={isCategoriesLoading}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCategoriesLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {isCategoriesLoading && adminCategories.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-600 mx-auto mb-2" />
                  Loading categories and subcategories from Supabase...
                </div>
              ) : adminCategories.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No categories found in Supabase yet. Use the form above to create your first main category.
                </div>
              ) : (
                <div className="divide-y divide-slate-200/90">
                  {adminCategories.map((cat) => {
                    const isEditingThisCat = editingCategoryId === cat.id;
                    const isAddingSubHere = addingSubForCategoryId === cat.id;
                    const subs = cat.subcategories || [];

                    return (
                      <div key={cat.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/40 transition-colors">
                        {/* Main Category Row or Inline Edit Form */}
                        {isEditingThisCat ? (
                          <form
                            onSubmit={(e) => handleUpdateCategory(e, cat)}
                            className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 space-y-3"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                              Edit Main Category
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                              <div className="md:col-span-4">
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Category Name *
                                </label>
                                <input
                                  type="text"
                                  required
                                  minLength={2}
                                  maxLength={80}
                                  value={editCategoryName}
                                  onChange={(e) => setEditCategoryName(e.target.value)}
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                              <div className="md:col-span-5">
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Description
                                </label>
                                <input
                                  type="text"
                                  maxLength={300}
                                  value={editCategoryDescription}
                                  onChange={(e) => setEditCategoryDescription(e.target.value)}
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                              <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="submit"
                                  disabled={isSavingCategory || !editCategoryName.trim()}
                                  className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  {isSavingCategory ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCategoryId(null)}
                                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </form>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-black text-slate-900">{cat.name}</span>
                                <span className="font-mono text-[10px] text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                  {cat.slug}
                                </span>
                                <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full">
                                  {cat.productCount.toLocaleString()} tool{cat.productCount === 1 ? '' : 's'}
                                </span>
                                <span className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                  {subs.length} subcategor{subs.length === 1 ? 'y' : 'ies'}
                                </span>
                              </div>
                              {cat.description && (
                                <p className="text-xs text-slate-500 truncate max-w-2xl">{cat.description}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isAddingSubHere) {
                                    setAddingSubForCategoryId(null);
                                  } else {
                                    setAddingSubForCategoryId(cat.id);
                                    setNewSubName('');
                                    setNewSubDescription('');
                                    setEditingCategoryId(null);
                                    setEditingSub(null);
                                  }
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3 text-amber-600" />
                                <span>Add Subcategory</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditCategory(cat)}
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCategoryFilter(cat.name);
                                  setAdminProductPage(1);
                                  setActiveTab('products');
                                }}
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                              >
                                View Tools
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat)}
                                disabled={deletingCategoryId === cat.id || cat.productCount > 0}
                                title={
                                  cat.productCount > 0
                                    ? `Move ${cat.productCount} assigned tool${cat.productCount === 1 ? '' : 's'} out before deleting`
                                    : `Delete "${cat.name}"`
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                {deletingCategoryId === cat.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Inline Add Subcategory Form */}
                        {isAddingSubHere && (
                          <form
                            onSubmit={(e) => handleCreateSubcategory(e, cat)}
                            className="ml-4 sm:ml-7 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5"
                          >
                            <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                              <CornerDownRight className="w-3.5 h-3.5 text-amber-600" />
                              <span>New Subcategory under &ldquo;{cat.name}&rdquo;</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                              <div className="md:col-span-4">
                                <input
                                  type="text"
                                  required
                                  minLength={2}
                                  maxLength={80}
                                  value={newSubName}
                                  onChange={(e) => setNewSubName(e.target.value)}
                                  placeholder="Subcategory name (e.g. Cordless Drills)"
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                              <div className="md:col-span-5">
                                <input
                                  type="text"
                                  maxLength={200}
                                  value={newSubDescription}
                                  onChange={(e) => setNewSubDescription(e.target.value)}
                                  placeholder="Optional description"
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                              <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="submit"
                                  disabled={isCreatingSub || !newSubName.trim()}
                                  className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  {isCreatingSub ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                  <span>Add</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAddingSubForCategoryId(null)}
                                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </form>
                        )}

                        {/* Nested Subcategories List */}
                        {subs.length > 0 && (
                          <div className="ml-4 sm:ml-7 border-l-2 border-amber-200 pl-3 sm:pl-4 space-y-2">
                            {subs.map((sub) => {
                              const isEditingThisSub =
                                editingSub?.parentId === cat.id && editingSub?.id === sub.id;

                              if (isEditingThisSub) {
                                return (
                                  <form
                                    key={sub.id}
                                    onSubmit={handleUpdateSubcategory}
                                    className="bg-amber-50/70 border border-amber-200 rounded-lg p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                                  >
                                    <div className="md:col-span-4">
                                      <input
                                        type="text"
                                        required
                                        minLength={2}
                                        maxLength={80}
                                        value={editSubName}
                                        onChange={(e) => setEditSubName(e.target.value)}
                                        placeholder="Subcategory name"
                                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                      />
                                    </div>
                                    <div className="md:col-span-5">
                                      <input
                                        type="text"
                                        maxLength={200}
                                        value={editSubDescription}
                                        onChange={(e) => setEditSubDescription(e.target.value)}
                                        placeholder="Optional description"
                                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                      />
                                    </div>
                                    <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                                      <button
                                        type="submit"
                                        disabled={isSavingSub || !editSubName.trim()}
                                        className="px-2.5 py-1.5 text-[11px] font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                      >
                                        {isSavingSub ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Check className="w-3 h-3" />
                                        )}
                                        <span>Save</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSub(null)}
                                        className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-md cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </form>
                                );
                              }

                              return (
                                <div
                                  key={sub.id}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2 text-xs"
                                >
                                  <div className="flex items-start gap-2 min-w-0">
                                    <CornerDownRight className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-slate-800">{sub.name}</span>
                                        <span className="text-[10px] font-semibold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded-full">
                                          {sub.productCount.toLocaleString()} tool{sub.productCount === 1 ? '' : 's'}
                                        </span>
                                      </div>
                                      {sub.description && (
                                        <p className="text-[11px] text-slate-500 truncate max-w-xl mt-0.5">
                                          {sub.description}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                                    <button
                                      type="button"
                                      onClick={() => startEditSubcategory(cat.id, sub)}
                                      className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSubcategory(cat, sub)}
                                      disabled={deletingSubId === sub.id}
                                      title={`Delete subcategory "${sub.name}"`}
                                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-40"
                                    >
                                      {deletingSubId === sub.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Trash2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: EDIT PRODUCT WORKSPACE */}
        {activeTab === 'edit-product' && (
          <div className="space-y-6">
            {/* Active Product Editor Form */}
            {!editingProduct ? (
              <div className="bg-white p-10 rounded-xl border border-slate-200 text-center space-y-3 text-xs text-slate-500">
                <Package className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-700">No product selected. Click &ldquo;Edit Product&rdquo; on any item in the Master Catalog.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors cursor-pointer"
                >
                  Go to Master Catalog
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Editing: {editingProduct.name}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono">
                      SKU: {editingProduct.sku}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Back to Master Catalog
                  </button>
                </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleUpdateProduct(editingProduct);
                }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs"
              >
                {/* Main Fields Column */}
                <div className="lg:col-span-8 space-y-5">
                  {/* Identity & Classification */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
                      Identity &amp; Classification
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Product Title / Name *</label>
                      <input
                        type="text"
                        required
                        value={editingProduct.name}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Model SKU *</label>
                        <input
                          type="text"
                          required
                          value={editingProduct.sku}
                          onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value.toUpperCase() })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Brand</label>
                        <input
                          type="text"
                          value={editingProduct.brand}
                          onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Primary Main Category</label>
                        <select
                          value={editingProduct.category}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            const nextSubs = subcategoriesByCategory[nextCat] || [];
                            const currentSub = getEffectiveSubcategory(editingProduct.category, editingProduct.subcategory);
                            const keepSub = nextSubs.includes(currentSub) ? currentSub : '';
                            setEditingProduct({
                              ...editingProduct,
                              category: nextCat,
                              subcategory: keepSub,
                              additionalCategories: dedupeAdditionalCategories(
                                nextCat,
                                keepSub,
                                editingProduct.additionalCategories
                              ),
                            });
                          }}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          {!categories.includes(editingProduct.category) && editingProduct.category && (
                            <option value={editingProduct.category}>{editingProduct.category}</option>
                          )}
                          {categories.filter(c => c !== 'All Categories').map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-slate-700">Primary Subcategory (Optional)</label>
                          <button
                            type="button"
                            onClick={() => setActiveTab('categories')}
                            className="text-[10px] font-semibold text-amber-700 hover:text-amber-900 cursor-pointer"
                          >
                            Manage Subcategories
                          </button>
                        </div>
                        {(() => {
                          const availableSubs = subcategoriesByCategory[editingProduct.category] || [];
                          const currentSub = getEffectiveSubcategory(editingProduct.category, editingProduct.subcategory);
                          return (
                            <select
                              value={currentSub}
                              onChange={(e) =>
                                setEditingProduct({
                                  ...editingProduct,
                                  subcategory: e.target.value,
                                  additionalCategories: dedupeAdditionalCategories(
                                    editingProduct.category,
                                    e.target.value,
                                    editingProduct.additionalCategories
                                  ),
                                })
                              }
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            >
                              <option value="">Main Category Only (No Subcategory)</option>
                              {currentSub && !availableSubs.includes(currentSub) && (
                                <option value={currentSub}>{currentSub}</option>
                              )}
                              {availableSubs.map((sub) => (
                                <option key={sub} value={sub}>{sub}</option>
                              ))}
                            </select>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Depot / Warehouse Location</label>
                        <input
                          type="text"
                          value={editingProduct.depotLocation || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, depotLocation: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>

                    {/* Additional Categories & Subcategories (Multi-Category Support) */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div>
                        <div className="font-semibold text-slate-700">
                          Additional Categories &amp; Subcategories (Optional)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Assign this tool to extra categories so shoppers find it under every relevant section.
                        </p>
                      </div>

                      {(editingProduct.additionalCategories || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {(editingProduct.additionalCategories || []).map((extra, idx) => (
                            <span
                              key={`${extra.category}-${extra.subcategory || ''}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-950"
                            >
                              <span>{formatCategoryAssignment(extra.category, extra.subcategory)}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProduct({
                                    ...editingProduct,
                                    additionalCategories: (editingProduct.additionalCategories || []).filter(
                                      (_, i) => i !== idx
                                    ),
                                  })
                                }
                                aria-label={`Remove ${extra.category}`}
                                className="text-amber-700 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                        <div className="sm:col-span-5">
                          <select
                            value={editExtraCategory}
                            onChange={(e) => {
                              setEditExtraCategory(e.target.value);
                              setEditExtraSubcategory('');
                            }}
                            aria-label="Additional main category"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white text-slate-800"
                          >
                            {categories.filter((c) => c !== 'All Categories').map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-4">
                          <select
                            value={editExtraSubcategory}
                            onChange={(e) => setEditExtraSubcategory(e.target.value)}
                            aria-label="Additional subcategory"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white text-slate-700"
                          >
                            <option value="">Main Category Only</option>
                            {(subcategoriesByCategory[editExtraCategory] || []).map((sub) => (
                              <option key={sub} value={sub}>↳ {sub}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="button"
                            onClick={() => {
                              const currentSub = getEffectiveSubcategory(
                                editingProduct.category,
                                editingProduct.subcategory
                              );
                              const nextList = dedupeAdditionalCategories(editingProduct.category, currentSub, [
                                ...(editingProduct.additionalCategories || []),
                                editExtraSubcategory
                                  ? { category: editExtraCategory, subcategory: editExtraSubcategory }
                                  : { category: editExtraCategory },
                              ]);
                              if (nextList.length === (editingProduct.additionalCategories || []).length) {
                                showToast('This category/subcategory is already assigned to this product.', 'info');
                                return;
                              }
                              setEditingProduct({
                                ...editingProduct,
                                additionalCategories: nextList,
                              });
                              setEditExtraSubcategory('');
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pricing, Wholesale & Inventory */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
                      Pricing, Wholesale Tiers &amp; Inventory
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Retail Price (GH₵)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={editingProduct.retailPrice}
                          onChange={(e) => setEditingProduct({ ...editingProduct, retailPrice: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-bold"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Wholesale Price (GH₵)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={editingProduct.wholesalePrice}
                          onChange={(e) => setEditingProduct({ ...editingProduct, wholesalePrice: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-amber-900 font-bold"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Wholesale MOQ</label>
                        <input
                          type="number"
                          min={1}
                          value={editingProduct.wholesaleMoq}
                          onChange={(e) => setEditingProduct({ ...editingProduct, wholesaleMoq: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Inventory Stock</label>
                        <input
                          type="number"
                          min={0}
                          value={editingProduct.inventoryCount}
                          onChange={(e) => setEditingProduct({ ...editingProduct, inventoryCount: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Stock Status</label>
                        <select
                          value={editingProduct.stockStatus}
                          onChange={(e) => setEditingProduct({ ...editingProduct, stockStatus: e.target.value as any })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        >
                          <option value="in-stock">In Stock</option>
                          <option value="low-stock">Low Stock</option>
                          <option value="lead-time-required">Lead Time Required</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Lead Time (Days)</label>
                        <input
                          type="number"
                          min={0}
                          value={editingProduct.leadTimeDays ?? 1}
                          onChange={(e) => setEditingProduct({ ...editingProduct, leadTimeDays: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Weight (kg)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={editingProduct.weightKg ?? 0}
                          onChange={(e) => setEditingProduct({ ...editingProduct, weightKg: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Warranty</label>
                        <input
                          type="text"
                          value={editingProduct.warranty || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, warranty: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Certifications (comma-separated)</label>
                        <input
                          type="text"
                          value={(editingProduct.certifications || []).join(', ')}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              certifications: e.target.value.split(',').map((s) => s.trim()),
                            })
                          }
                          placeholder="CE, ISO 9001"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 pt-4 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(editingProduct.isPopular)}
                          onChange={(e) => setEditingProduct({ ...editingProduct, isPopular: e.target.checked })}
                          className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                        />
                        <span className="font-semibold text-slate-700">Mark as Popular / Featured Equipment</span>
                      </label>
                    </div>
                  </div>

                  {/* Descriptions */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
                      Descriptions
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Short Description</label>
                      <textarea
                        rows={2}
                        value={editingProduct.shortDescription || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, shortDescription: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Full Description</label>
                      <textarea
                        rows={4}
                        value={editingProduct.fullDescription || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, fullDescription: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Key Features */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Key Features ({(editingProduct.keyFeatures || []).length})
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            keyFeatures: [...(editingProduct.keyFeatures || []), ''],
                          })
                        }
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Feature</span>
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(editingProduct.keyFeatures || []).map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={feat}
                            placeholder="e.g. Brushless heavy-duty motor"
                            onChange={(e) => {
                              const next = [...(editingProduct.keyFeatures || [])];
                              next[idx] = e.target.value;
                              setEditingProduct({ ...editingProduct, keyFeatures: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = (editingProduct.keyFeatures || []).filter((_, i) => i !== idx);
                              setEditingProduct({ ...editingProduct, keyFeatures: next });
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Technical Specifications */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Technical Specifications ({(editingProduct.specs || []).length})
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            specs: [...(editingProduct.specs || []), { label: '', value: '' }],
                          })
                        }
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Spec</span>
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(editingProduct.specs || []).map((spec, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={spec.label}
                            placeholder="Spec name (e.g. Voltage)"
                            onChange={(e) => {
                              const next = [...(editingProduct.specs || [])];
                              next[idx] = { ...next[idx], label: e.target.value };
                              setEditingProduct({ ...editingProduct, specs: next });
                            }}
                            className="col-span-5 px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-900 font-semibold"
                          />
                          <input
                            type="text"
                            value={spec.value}
                            placeholder="Value (e.g. 20V)"
                            onChange={(e) => {
                              const next = [...(editingProduct.specs || [])];
                              next[idx] = { ...next[idx], value: e.target.value };
                              setEditingProduct({ ...editingProduct, specs: next });
                            }}
                            className="col-span-6 px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = (editingProduct.specs || []).filter((_, i) => i !== idx);
                              setEditingProduct({ ...editingProduct, specs: next });
                            }}
                            className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 flex justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: Photos & Save Actions */}
                <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
                  {/* Product Photos */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Product Photos
                      </div>
                      {isUploadingEditImage && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </span>
                      )}
                    </div>

                    <label
                      onDragEnter={(e) => handlePhotoDragOver(e, 'primary')}
                      onDragOver={(e) => handlePhotoDragOver(e, 'primary')}
                      onDragLeave={(e) => handlePhotoDragLeave(e, 'primary')}
                      onDrop={(e) => handlePhotoDrop(e, 'primary')}
                      className={`group relative aspect-square w-full max-w-[240px] mx-auto rounded-xl border-2 border-dashed overflow-hidden flex flex-col items-center justify-center cursor-pointer transition-all ${
                        dragTarget === 'primary'
                          ? 'border-amber-500 bg-amber-50/90 ring-4 ring-amber-400/25 scale-[1.01]'
                          : 'border-slate-300 bg-slate-50 hover:border-amber-400 hover:bg-amber-50/30'
                      }`}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        disabled={isUploadingEditImage}
                        onChange={(e) => {
                          handleEditProductImageUpload(e.target.files, 'primary');
                          e.target.value = '';
                        }}
                      />
                      {editingProduct.image ? (
                        <>
                          <img
                            src={editingProduct.image}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover scale-125 blur-xl brightness-95 opacity-65 pointer-events-none select-none"
                          />
                          <div className="absolute inset-0 bg-white/25 pointer-events-none" aria-hidden="true" />
                          <img
                            src={editingProduct.image}
                            alt={editingProduct.name}
                            className="relative z-[1] w-full h-full object-contain pointer-events-none"
                          />
                          <div
                            className={`absolute inset-0 z-[2] flex flex-col items-center justify-center gap-1.5 bg-slate-900/65 text-white text-center px-4 transition-opacity ${
                              dragTarget === 'primary' ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <Upload className="w-5 h-5 text-amber-400" />
                            <span className="text-xs font-bold">
                              {dragTarget === 'primary' ? 'Drop image to replace' : 'Drop or click to replace'}
                            </span>
                            <span className="text-[10px] text-slate-200">Supports single or multiple images</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center px-4 py-6 gap-2 pointer-events-none">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                            dragTarget === 'primary' ? 'bg-amber-500 text-slate-950' : 'bg-white border border-slate-200 text-slate-400'
                          }`}>
                            <Upload className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-700">
                              {dragTarget === 'primary' ? 'Drop photo here' : 'Drag & drop product photo'}
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              or click to browse (JPG, PNG, WEBP)
                            </p>
                          </div>
                        </div>
                      )}
                    </label>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 block">Primary Image URL</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingProduct.image || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                          placeholder="https://..."
                          className="flex-1 min-w-0 px-3 py-2 border border-slate-200 rounded-lg text-slate-900 text-[11px] font-mono"
                        />
                        <label className="cursor-pointer px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            disabled={isUploadingEditImage}
                            onChange={(e) => {
                              handleEditProductImageUpload(e.target.files, 'primary');
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {/* Gallery Photos */}
                    <div
                      onDragEnter={(e) => handlePhotoDragOver(e, 'gallery')}
                      onDragOver={(e) => handlePhotoDragOver(e, 'gallery')}
                      onDragLeave={(e) => handlePhotoDragLeave(e, 'gallery')}
                      onDrop={(e) => handlePhotoDrop(e, 'gallery')}
                      className={`space-y-2.5 pt-3 border-t border-slate-100 rounded-lg transition-colors ${
                        dragTarget === 'gallery' ? 'bg-amber-50/70 p-2 -mx-2 ring-2 ring-amber-400/50' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-slate-700">Gallery ({(editingProduct.galleryImages || []).length})</label>
                        <div className="flex items-center gap-1.5">
                          <label className="cursor-pointer px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md text-[11px] font-bold inline-flex items-center gap-1">
                            <Upload className="w-3 h-3" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              disabled={isUploadingEditImage}
                              onChange={(e) => {
                                handleEditProductImageUpload(e.target.files, 'gallery');
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                galleryImages: [...(editingProduct.galleryImages || []), ''],
                              })
                            }
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>URL</span>
                          </button>
                        </div>
                      </div>

                      <label
                        className={`flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-lg border border-dashed text-[11px] font-medium cursor-pointer transition-colors ${
                          dragTarget === 'gallery'
                            ? 'border-amber-500 bg-amber-100/80 text-amber-900 font-bold'
                            : 'border-slate-300 bg-slate-50/80 text-slate-500 hover:border-amber-400 hover:text-slate-700'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dragTarget === 'gallery'
                            ? 'Release to add images to gallery'
                            : 'Drop gallery images here or click to add multiple'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          disabled={isUploadingEditImage}
                          onChange={(e) => {
                            handleEditProductImageUpload(e.target.files, 'gallery');
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {(editingProduct.galleryImages || []).length > 0 && (
                        <div className="space-y-1.5">
                          {(editingProduct.galleryImages || []).map((imgUrl, idx) => (
                            <div
                              key={idx}
                              onDragOver={(e) => handlePhotoDragOver(e, 'gallery')}
                              onDrop={(e) => handlePhotoDrop(e, 'gallery', idx)}
                              className="flex items-center gap-1.5"
                            >
                              <div className="relative w-8 h-8 rounded border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                                {imgUrl ? (
                                  <>
                                    <img src={imgUrl} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-125 blur-sm opacity-60 pointer-events-none" />
                                    <img src={imgUrl} alt="" className="relative z-[1] w-full h-full object-contain" />
                                  </>
                                ) : (
                                  <ImageIcon className="w-3.5 h-3.5 text-slate-300" />
                                )}
                              </div>
                              <input
                                type="text"
                                value={imgUrl}
                                placeholder="https://..."
                                onChange={(e) => {
                                  const next = [...(editingProduct.galleryImages || [])];
                                  next[idx] = e.target.value;
                                  setEditingProduct({ ...editingProduct, galleryImages: next });
                                }}
                                className="flex-1 min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-800"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = (editingProduct.galleryImages || []).filter((_, i) => i !== idx);
                                  setEditingProduct({ ...editingProduct, galleryImages: next });
                                }}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer"
                                title="Remove image"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Save & Delete Actions */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-2.5">
                    <button
                      type="submit"
                      disabled={isSavingProduct || isUploadingEditImage}
                      className="w-full py-2.5 px-4 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isSavingProduct ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Saving to Supabase...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Save Product Changes</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isDeletingProduct || isSavingProduct}
                      onClick={() => handleDeleteProduct(editingProduct)}
                      className="w-full py-2 px-4 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Product</span>
                    </button>
                  </div>
                </div>
              </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ORDERS & RFQ PIPELINE */}
        {activeTab === 'quotes' && (
          <div className="space-y-4">
            {/* Search & Sync Bar */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={adminOrderSearch}
                  onChange={(e) => setAdminOrderSearch(e.target.value)}
                  placeholder="Search by order ref, customer name, company, phone, or email..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 tabular-nums">
                  Showing <strong className="text-slate-900">{filteredQuotes.length}</strong> of {adminOrders.length} orders
                </span>
                <button
                  onClick={fetchAdminOrders}
                  disabled={isAdminOrdersLoading}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAdminOrdersLoading ? 'animate-spin' : ''}`} />
                  <span>Sync Orders</span>
                </button>
              </div>
            </div>

            {/* Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-slate-500 font-medium mr-1 shrink-0">Status:</span>
              <button
                onClick={() => setQuoteStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  quoteStatusFilter === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                All ({adminOrders.length})
              </button>
              {ORDER_STATUS_LIST.map((st) => {
                const count = adminOrders.filter((o) => o.status === st.value).length;
                return (
                  <button
                    key={st.value}
                    onClick={() => setQuoteStatusFilter(st.value)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      quoteStatusFilter === st.value
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st.shortLabel} ({count})
                  </button>
                );
              })}
            </div>

            {/* Orders List */}
            <div className="space-y-3">
              {isAdminOrdersLoading && adminOrders.length === 0 ? (
                <div className="bg-white p-10 text-center rounded-xl border border-slate-200 text-slate-500 text-xs flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Loading customer orders from Supabase...</span>
                </div>
              ) : filteredQuotes.length === 0 ? (
                <div className="bg-white p-8 text-center rounded-xl border border-slate-200 text-slate-500 text-xs">
                  No customer orders or RFQ requests found matching the selected filter.
                </div>
              ) : (
                filteredQuotes.map((quote) => {
                  const statusMeta = getOrderStatusMeta(quote.status);
                  const paymentMeta = getPaymentStatusMeta(quote.paymentStatus);
                  const isBusy = updatingOrderId === quote.id || deletingOrderId === quote.id;
                  const noteDraft = orderNoteDrafts[quote.id] ?? quote.adminNote ?? '';
                  const noteChanged = noteDraft !== (quote.adminNote || '');
                  const showEmail = quote.email && !quote.email.endsWith('no-email@fertilebusiness.com');

                  return (
                    <article key={quote.id} className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                      {/* Header: reference, status, total */}
                      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 text-sm">{quote.referenceNumber}</span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${statusMeta.badgeClass}`}>
                              {statusMeta.label}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${paymentMeta.className}`}>
                              Payment: {paymentMeta.label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {new Date(quote.createdAt).toLocaleString()} · {quote.contactName}
                            {quote.companyName && quote.companyName !== quote.contactName ? ` · ${quote.companyName}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                          <div className="text-right">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Order total</div>
                            <div className="text-lg font-black text-slate-900 tabular-nums">
                              GH₵ {(quote.estimatedTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </div>
                          </div>
                        </div>
                      </header>

                      <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {/* Customer & delivery */}
                        <section className="space-y-2.5">
                          <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Customer &amp; delivery</h4>
                          <dl className="space-y-1.5 text-xs">
                            <div>
                              <dt className="text-slate-500">Contact</dt>
                              <dd className="font-semibold text-slate-900">{quote.contactName}</dd>
                            </div>
                            {showEmail && (
                              <div>
                                <dt className="text-slate-500">Email</dt>
                                <dd className="text-slate-900 break-all">{quote.email}</dd>
                              </div>
                            )}
                            <div>
                              <dt className="text-slate-500">Phone</dt>
                              <dd className="text-slate-900">{quote.phone}</dd>
                            </div>
                            <div>
                              <dt className="text-slate-500">Deliver to</dt>
                              <dd className="text-slate-900">
                                {quote.jobsiteAddress}
                                {quote.city ? `, ${quote.city}` : ''}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-slate-500">Payment terms</dt>
                              <dd className="text-slate-900">{quote.paymentTermsRequested}</dd>
                            </div>
                          </dl>
                          {quote.specialInstructions && (
                            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                              <span className="font-bold">Customer note:</span> {quote.specialInstructions}
                            </p>
                          )}
                        </section>

                        {/* Items */}
                        <section className="lg:col-span-2 space-y-2.5">
                          <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            Items ({quote.items.length})
                          </h4>
                          <div className="border border-slate-200 rounded-lg overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead className="bg-slate-50 text-slate-500">
                                <tr>
                                  <th className="text-left font-semibold px-3 py-2">Product</th>
                                  <th className="text-right font-semibold px-3 py-2">Qty</th>
                                  <th className="text-right font-semibold px-3 py-2">Unit</th>
                                  <th className="text-right font-semibold px-3 py-2">Line total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {quote.items.map((item, idx) => (
                                  <tr key={idx}>
                                    <td className="px-3 py-2">
                                      <div className="font-semibold text-slate-900">{item.product.name}</div>
                                      <div className="font-mono text-[11px] text-slate-500">{item.product.sku}</div>
                                      {item.targetPriceNote && (
                                        <div className="text-[11px] text-amber-800 mt-0.5">Target price: "{item.targetPriceNote}"</div>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">GH₵ {item.unitPrice.toFixed(2)}</td>
                                    <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums">
                                      GH₵ {(item.quantity * item.unitPrice).toFixed(2)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      </div>

                      {/* Actions */}
                      <footer className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-3">
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {(quote.status === 'pending_review' || quote.status === 'engineer_assigned' || quote.status === 'quote_ready') && (
                              <button
                                disabled={isBusy}
                                onClick={() => handleUpdateOrderStatus(quote.id, { status: 'confirmed' })}
                                className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                              >
                                Confirm order
                              </button>
                            )}
                            {quote.paymentStatus !== 'paid' && quote.status !== 'cancelled' && (
                              <button
                                disabled={isBusy}
                                onClick={() =>
                                  handleUpdateOrderStatus(quote.id, {
                                    status: quote.status === 'delivered' || quote.status === 'dispatched' ? quote.status : 'paid',
                                    paymentStatus: 'paid',
                                  })
                                }
                                className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
                              >
                                Mark paid
                              </button>
                            )}
                            {quote.status !== 'dispatched' && quote.status !== 'delivered' && quote.status !== 'cancelled' && (
                              <button
                                disabled={isBusy}
                                onClick={() => handleUpdateOrderStatus(quote.id, { status: 'dispatched' })}
                                className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg disabled:opacity-50"
                              >
                                Mark dispatched
                              </button>
                            )}
                            {quote.status !== 'delivered' && quote.status !== 'cancelled' && (
                              <button
                                disabled={isBusy}
                                onClick={() => handleUpdateOrderStatus(quote.id, { status: 'delivered' })}
                                className="px-3 py-1.5 text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg disabled:opacity-50"
                              >
                                Mark delivered
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 text-xs text-slate-600">
                              <span className="font-semibold">Status</span>
                              <select
                                disabled={isBusy}
                                value={quote.status}
                                onChange={(e) => handleUpdateOrderStatus(quote.id, { status: e.target.value as QuoteStatus })}
                                className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                              >
                                {ORDER_STATUS_LIST.map((st) => (
                                  <option key={st.value} value={st.value}>{st.label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="flex items-center gap-1.5 text-xs text-slate-600">
                              <span className="font-semibold">Payment</span>
                              <select
                                disabled={isBusy}
                                value={quote.paymentStatus || 'unpaid'}
                                onChange={(e) => handleUpdateOrderStatus(quote.id, { paymentStatus: e.target.value as PaymentStatus })}
                                className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                              >
                                {PAYMENT_STATUS_LIST.map((pm) => (
                                  <option key={pm.value} value={pm.value}>{pm.label}</option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteOrder(quote)}
                              className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                            >
                              {deletingOrderId === quote.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setOrderNoteDrafts((prev) => ({ ...prev, [quote.id]: e.target.value }))}
                            placeholder="Update visible to the customer (dispatch, payment, or delivery)..."
                            className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !noteChanged}
                            onClick={() => handleUpdateOrderStatus(quote.id, { adminNote: noteDraft })}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg disabled:opacity-40 whitespace-nowrap"
                          >
                            Save note
                          </button>
                        </div>
                      </footer>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: WHOLESALE TRADE APPLICATIONS */}
        {activeTab === 'applications' && (
          <div className="space-y-4">
            {wholesaleApplications.length === 0 ? (
              <div className="bg-white p-8 text-center rounded-xl border border-slate-200 text-slate-500 text-xs">
                No wholesale credit applications submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {wholesaleApplications.map((app) => (
                  <div key={app.id} className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-900 text-sm">{app.companyLegalName}</h3>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            app.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {app.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Trading as: <strong className="text-slate-700">{app.tradingName || app.companyLegalName}</strong> • Type: {app.businessType}
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        <div className="text-slate-500">Credit Requested</div>
                        <div className="font-bold text-slate-900">{app.tradeCreditRequested || 'Net 30'}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-3 rounded-lg text-slate-700">
                      <div><span className="font-semibold text-slate-500 block">RGD Number:</span> {app.rgdNumber}</div>
                      <div><span className="font-semibold text-slate-500 block">TIN / Tax ID:</span> {app.tinNumber}</div>
                      <div><span className="font-semibold text-slate-500 block">Contact:</span> {app.contactPerson} ({app.phone})</div>
                      <div><span className="font-semibold text-slate-500 block">Est. Volume:</span> {app.estimatedMonthlyVolume}</div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        onClick={() => {
                          showToast(`Trade account for ${app.companyLegalName} approved!`, 'success');
                        }}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5"
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>Approve Contractor Tier</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: FINANCIALS & CONFIRMED ORDERS */}
        {activeTab === 'financials' && (
          <div className="space-y-6">
            
            {/* Financial Overview Banner */}
            <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Financials & Orders Ledger</h2>
                    <p className="text-xs text-slate-500">Live Supabase revenue tracking, paid orders, confirmed procurement, and payment status ledger.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={fetchAdminOrders}
                    disabled={isAdminOrdersLoading}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isAdminOrdersLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <span className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold">
                    Currency: GH₵
                  </span>
                </div>
              </div>

              {/* Financial KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Total Active Order Volume</div>
                  <div className="text-xl font-black text-slate-900 tabular-nums">
                    GH₵ {financialSummary.totalValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold tabular-nums">
                    Across {financialSummary.activeCount} non-cancelled orders
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Collected / Paid Revenue</div>
                  <div className="text-xl font-black text-emerald-700 tabular-nums">
                    GH₵ {financialSummary.paidValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                    {financialSummary.paidCount} paid orders
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Confirmed & Fulfilling</div>
                  <div className="text-xl font-black text-slate-900 tabular-nums">
                    {financialSummary.confirmedCount}
                  </div>
                  <div className="text-[11px] text-blue-700 font-semibold tabular-nums">
                    {pendingOrdersCount} awaiting confirmation
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Average Order Value</div>
                  <div className="text-xl font-black text-slate-900 tabular-nums">
                    GH₵ {financialSummary.avgValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-slate-500 font-semibold">Per active order</div>
                </div>
              </div>
            </div>

            {/* Confirmed Orders Ledger Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <div className="font-bold text-xs text-slate-900 uppercase tracking-wider tabular-nums">
                  Orders & Commercial Ledger ({adminOrders.length})
                </div>
                <div className="text-xs text-slate-500">
                  Manage statuses in the Orders & RFQs tab or inline below
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {adminOrders.length === 0 ? (
                  <div className="p-12 text-center text-slate-500 text-xs">
                    No customer orders or RFQs recorded in Supabase yet.
                  </div>
                ) : (
                  adminOrders.map((quote) => {
                    const statusMeta = getOrderStatusMeta(quote.status);
                    const paymentMeta = getPaymentStatusMeta(quote.paymentStatus);
                    return (
                      <div key={quote.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 text-sm">{quote.referenceNumber}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${statusMeta.badgeClass}`}>
                                {statusMeta.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${paymentMeta.className}`}>
                                {paymentMeta.label}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Customer: <strong className="text-slate-800">{quote.contactName}</strong>
                              {quote.companyName ? ` (${quote.companyName})` : ''} • {new Date(quote.createdAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div className="text-left sm:text-right">
                            <div className="text-xs text-slate-500">Order Amount</div>
                            <div className="text-lg font-black text-slate-900 tabular-nums">
                              GH₵ {(quote.estimatedTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                          <div><span className="font-semibold text-slate-700">Address / Depot:</span> {quote.jobsiteAddress}, {quote.city}</div>
                          <div><span className="font-semibold text-slate-700">Payment Terms:</span> {quote.paymentTermsRequested}</div>
                          <div><span className="font-semibold text-slate-700">Contact Phone:</span> {quote.phone}</div>
                        </div>

                        {/* Items */}
                        <div>
                          <div className="text-xs font-bold text-slate-700 mb-1">Line Items ({quote.items.length})</div>
                          <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden bg-white text-xs">
                            {quote.items.map((item, idx) => (
                              <div key={idx} className="p-2.5 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-slate-400">#{idx + 1}</span>
                                  <div>
                                    <div className="font-bold text-slate-900">{item.product.name}</div>
                                    <div className="font-mono text-[10px] text-slate-500">{item.product.sku} • Brand: {item.product.brand || 'N/A'}</div>
                                  </div>
                                </div>
                                <div className="text-right tabular-nums">
                                  <span className="font-bold text-slate-800">{item.quantity} units</span> @ GH₵ {(item.unitPrice || item.product.retailPrice || 0).toFixed(2)}
                                  <div className="text-[11px] font-black text-slate-900">
                                    Total: GH₵ {(item.quantity * (item.unitPrice || item.product.retailPrice || 0)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}



        {/* TAB 5: PLATFORM USERS & ADMIN PERMISSIONS */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">User Role & Administrator Management</h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Manage registered platform users and assign Administrator or Wholesale Contractor roles directly through Supabase service role privileges.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={fetchUsers}
                  disabled={isUsersLoading}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isUsersLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Users</span>
                </button>
              </div>
            </div>

            {/* Users Table */}
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">User Details</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Current Role</th>
                      <th className="py-3 px-4">Wholesale Verified</th>
                      <th className="py-3 px-4 text-right">Assign Role (Supabase Service Role)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                          {isUsersLoading ? 'Loading users from Supabase...' : 'No users found.'}
                        </td>
                      </tr>
                    ) : (
                      usersList.map((u) => {
                        const isUpdating = userRoleUpdating === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{u.full_name || 'No Name Set'}</div>
                              <div className="text-[11px] text-slate-500">
                                {u.company_name ? `${u.company_name} · ` : ''}ID: {u.id.slice(0, 8)}...
                              </div>
                            </td>

                            <td className="py-3 px-4 font-mono text-slate-700">
                              {u.email}
                            </td>

                            <td className="py-3 px-4">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                u.role === 'admin' 
                                  ? 'bg-purple-100 text-purple-800 border border-purple-200' 
                                  : u.role === 'contractor'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : u.role === 'procurement_manager'
                                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}>
                                {u.role === 'admin' && <Shield className="w-3 h-3 text-purple-600" />}
                                {u.role || 'retail'}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              {u.is_wholesale_verified || u.role === 'admin' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Verified</span>
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">Standard</span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {u.role !== 'admin' && (
                                  <button
                                    onClick={() => handleSetUserRole(u.id, 'admin')}
                                    disabled={isUpdating}
                                    className="px-2.5 py-1 text-[11px] font-bold text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Promote this user to Platform Administrator"
                                  >
                                    <Shield className="w-3 h-3 text-purple-700" />
                                    <span>Make Admin</span>
                                  </button>
                                )}

                                {u.role !== 'contractor' && (
                                  <button
                                    onClick={() => handleSetUserRole(u.id, 'contractor')}
                                    disabled={isUpdating}
                                    className="px-2.5 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Assign B2B Wholesale Contractor permissions"
                                  >
                                    <Building2 className="w-3 h-3 text-emerald-700" />
                                    <span>Make Contractor</span>
                                  </button>
                                )}

                                {u.role === 'admin' && (
                                  <button
                                    onClick={() => handleSetUserRole(u.id, 'retail')}
                                    disabled={isUpdating}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer"
                                    title="Demote to retail customer"
                                  >
                                    Demote to Retail
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* CSV IMPORT MODAL */}
        {isCsvModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-amber-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Bulk Catalog Import & Extraction
                  </h3>
                </div>
                <button
                  onClick={() => setIsCsvModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  Upload or paste your product catalog CSV. The system automatically recognizes multiline product specifications, auto-classifies equipment categories, calculates B2B wholesale tiers, and syncs all items directly into Supabase.
                </p>

                {/* Brand Name Override Input */}
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Brand Name for Uploaded Products:
                  </label>
                  <input
                    type="text"
                    value={csvBrandOverride}
                    onChange={(e) => setCsvBrandOverride(e.target.value)}
                    placeholder="e.g. Ingco, Bosch, DeWalt, Makita"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    This brand name will be assigned to all products imported from this CSV file.
                  </p>
                </div>

                {/* Upload File Button */}
                <div className="flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <span className="font-semibold text-slate-700">Choose CSV File from Computer:</span>
                  <label className="cursor-pointer px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-bold text-slate-900 transition-colors shadow-2xs inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-slate-700" />
                    <span>Select .CSV File</span>
                    <input 
                      type="file" 
                      accept=".csv,text/csv,text/plain" 
                      className="hidden" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (evt) => {
                            const content = evt.target?.result as string;
                            if (content) setCsvText(content);
                          };
                          reader.readAsText(file);
                        }
                      }}
                    />
                  </label>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Or Paste Spreadsheet Data (CSV / Tab Delimited):
                  </label>
                  <textarea
                    rows={8}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="SKU,Product name,Description & Features,Price&#10;ERCVC2121,Carbon steel welding electrode,&quot;Size: 2.5x350mm&#10;5kg/color box&quot;,175.0"
                    className="w-full p-2.5 border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    Download Template Example
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCsvModalOpen(false)}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!csvText.trim() || isCsvImporting}
                      onClick={() => handleParseCsv(csvText)}
                      className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {isCsvImporting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Extracting & Syncing...</span>
                        </>
                      ) : (
                        <span>Process & Import Products</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ADD PRODUCT MODAL */}
        {isAddProductOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <form onSubmit={handleAddProduct} className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Add New Product to Catalog
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Model SKU *</label>
                    <input
                      type="text"
                      placeholder="e.g. TP18001"
                      required
                      value={newProductForm.sku}
                      onChange={(e) => setNewProductForm({ ...newProductForm, sku: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Brand</label>
                    <input
                      type="text"
                      value={newProductForm.brand}
                      onChange={(e) => setNewProductForm({ ...newProductForm, brand: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Product Description / Name *</label>
                  <input
                    type="text"
                    placeholder="Enter product description or model name"
                    required
                    value={newProductForm.name}
                    onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Primary Main Category</label>
                    <select
                      value={newProductForm.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setNewProductForm({
                          ...newProductForm,
                          category: nextCat,
                          subcategory: '',
                          additionalCategories: dedupeAdditionalCategories(
                            nextCat,
                            '',
                            newProductForm.additionalCategories
                          ),
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    >
                      {categories.filter(c => c !== 'All Categories').map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Primary Subcategory (Optional)</label>
                    <select
                      value={newProductForm.subcategory}
                      onChange={(e) =>
                        setNewProductForm({
                          ...newProductForm,
                          subcategory: e.target.value,
                          additionalCategories: dedupeAdditionalCategories(
                            newProductForm.category,
                            e.target.value,
                            newProductForm.additionalCategories
                          ),
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 bg-white"
                    >
                      <option value="">Main Category Only</option>
                      {(subcategoriesByCategory[newProductForm.category] || []).map((sub) => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Additional Categories (Optional) */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-700">
                    Also Add to Additional Categories (Optional)
                  </div>
                  {newProductForm.additionalCategories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {newProductForm.additionalCategories.map((extra, idx) => (
                        <span
                          key={`${extra.category}-${extra.subcategory || ''}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-950"
                        >
                          <span>{formatCategoryAssignment(extra.category, extra.subcategory)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setNewProductForm({
                                ...newProductForm,
                                additionalCategories: newProductForm.additionalCategories.filter((_, i) => i !== idx),
                              })
                            }
                            aria-label={`Remove ${extra.category}`}
                            className="text-amber-700 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                    <div className="sm:col-span-5">
                      <select
                        value={newExtraCategory}
                        onChange={(e) => {
                          setNewExtraCategory(e.target.value);
                          setNewExtraSubcategory('');
                        }}
                        aria-label="Additional category for new product"
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-md text-[11px] bg-white text-slate-800"
                      >
                        {categories.filter((c) => c !== 'All Categories').map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        value={newExtraSubcategory}
                        onChange={(e) => setNewExtraSubcategory(e.target.value)}
                        aria-label="Additional subcategory for new product"
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-md text-[11px] bg-white text-slate-700"
                      >
                        <option value="">Main Only</option>
                        {(subcategoriesByCategory[newExtraCategory] || []).map((sub) => (
                          <option key={sub} value={sub}>↳ {sub}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={() => {
                          const nextList = dedupeAdditionalCategories(
                            newProductForm.category,
                            newProductForm.subcategory,
                            [
                              ...newProductForm.additionalCategories,
                              newExtraSubcategory
                                ? { category: newExtraCategory, subcategory: newExtraSubcategory }
                                : { category: newExtraCategory },
                            ]
                          );
                          if (nextList.length === newProductForm.additionalCategories.length) {
                            showToast('Already assigned to this category.', 'info');
                            return;
                          }
                          setNewProductForm({ ...newProductForm, additionalCategories: nextList });
                          setNewExtraSubcategory('');
                        }}
                        className="w-full px-2 py-1.5 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Retail Price (GH₵) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newProductForm.retailPrice || ''}
                      onChange={(e) => setNewProductForm({ ...newProductForm, retailPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Wholesale Price (GH₵)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newProductForm.wholesalePrice || ''}
                      onChange={(e) => setNewProductForm({ ...newProductForm, wholesalePrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-amber-900 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Wholesale MOQ</label>
                    <input
                      type="number"
                      value={newProductForm.wholesaleMoq}
                      onChange={(e) => setNewProductForm({ ...newProductForm, wholesaleMoq: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Inventory Qty</label>
                    <input
                      type="number"
                      value={newProductForm.inventoryCount}
                      onChange={(e) => setNewProductForm({ ...newProductForm, inventoryCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Product Image URL or Upload</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newProductForm.image}
                      onChange={(e) => setNewProductForm({ ...newProductForm, image: e.target.value })}
                      placeholder="https://..."
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-slate-900 text-[11px] font-mono"
                    />
                    <label className="cursor-pointer px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0">
                      {isUploadingNewImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>{isUploadingNewImage ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={isUploadingNewImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setIsUploadingNewImage(true);
                          showToast('Uploading image to Cloudinary...', 'info');
                          try {
                            const url = await uploadToCloudinary(file);
                            setNewProductForm((prev) => ({ ...prev, image: url }));
                            showToast('Image uploaded to Cloudinary!', 'success');
                          } catch (err: any) {
                            showToast(`Cloudinary upload failed: ${err.message}`, 'warning');
                          } finally {
                            setIsUploadingNewImage(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingNewImage}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg shadow-sm"
                >
                  Add Item
                </button>
              </div>
            </form>
          </div>
        )}



      </div>
    </div>
  );
};

export default AdminPage;
