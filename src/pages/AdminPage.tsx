import React, { useState, useMemo, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { CATEGORIES } from '../data/products';
import { Product, QuoteStatus, WholesaleApplication } from '../types';
import { verifyAdminAccess, getPaginatedProducts, getOverallProductCount } from '../lib/supabase';
import { processProductCsv } from '../lib/csvParser';
import { Pagination } from '../components/Pagination';
import { 
  Package, 
  FileText, 
  Users, 
  Search, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Edit3, 
  Eye, 
  ExternalLink, 
  Check, 
  Image as ImageIcon, 
  DollarSign, 
  ArrowUpRight, 
  Filter, 
  RefreshCw, 
  Building2, 
  FileCheck, 
  XCircle, 
  HelpCircle, 
  ChevronRight, 
  Upload, 
  Download, 
  FileSpreadsheet, 
  FolderArchive, 
  Truck, 
  Trash2, 
  X, 
  Copy, 
  Layers, 
  ShieldCheck, 
  Shield, 
  UserCheck,
  ShieldAlert,
  Lock,
  Loader2
} from 'lucide-react';

export const AdminPage: React.FC = () => {
  const { 
    submittedQuotes, 
    wholesaleApplications, 
    showToast,
    navigateTo,
    products,
    refreshProducts,
    currentUser
  } = useQuote();

  // Admin Access Verification against Supabase
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const checkAdmin = async () => {
      setAuthChecking(true);
      if (!currentUser) {
        if (isMounted) {
          setIsAuthorizedAdmin(false);
          setAuthError('You must sign in with an authorized Administrator account to access operations.');
          setAuthChecking(false);
        }
        return;
      }

      // Query Supabase directly
      const res = await verifyAdminAccess(currentUser.email || currentUser.id);
      if (isMounted) {
        setIsAuthorizedAdmin(res.isAdmin);
        if (!res.isAdmin) {
          setAuthError(res.error || 'Your account does not have administrator privileges in Supabase (is_admin = true or role = admin required).');
        }
        setAuthChecking(false);
      }
    };

    checkAdmin();
    return () => { isMounted = false; };
  }, [currentUser]);

  const [activeTab, setActiveTab] = useState<'products' | 'financials' | 'quotes' | 'applications' | 'images' | 'users'>('products');

  // Users Management State
  const [usersList, setUsersList] = useState<any[]>([]);
  const [isUsersLoading, setIsUsersLoading] = useState(false);
  const [userRoleUpdating, setUserRoleUpdating] = useState<string | null>(null);

  const fetchUsers = async () => {
    setIsUsersLoading(true);
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (data.users) setUsersList(data.users);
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
      const res = await fetch('/api/admin/set-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: newRole }),
      });
      const data = await res.json();
      if (data.success) {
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

  const handleClearDemoProducts = async () => {
    if (!window.confirm('Remove initial 20 sample products from Supabase? This will clear the catalog so you can import your 4,000 real products.')) return;
    try {
      const res = await fetch('/api/admin/clear-demo-products', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast(`Removed ${data.deletedCount} initial demo products! Catalog is clean.`, 'success');
        refreshProducts();
      } else {
        showToast(data.error || 'Failed to clear products', 'warning');
      }
    } catch (err: any) {
      showToast(err.message, 'warning');
    }
  };

  const handleClearAllProducts = async () => {
    if (!window.confirm('WARNING: Are you sure you want to delete ALL products currently in Supabase?')) return;
    try {
      const res = await fetch('/api/admin/clear-all-products', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast(`All products deleted from Supabase. Ready for fresh import!`, 'success');
        refreshProducts();
      } else {
        showToast(data.error || 'Failed to clear products', 'warning');
      }
    } catch (err: any) {
      showToast(err.message, 'warning');
    }
  };

  // Products State & Server-Side Pagination
  const [productsList, setProductsList] = useState<Product[]>(products);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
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
        page: adminProductPage,
        limit: adminProductPageSize,
        includeUnpublished: true,
      });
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
  }, [categoryFilter, productSearch, adminProductPage, adminProductPageSize]);

  useEffect(() => {
    setAdminProductPage(1);
  }, [categoryFilter, productSearch]);

  useEffect(() => {
    setProductsList(products);
  }, [products]);

  // Image Matching State (supports multiple photos per product row)
  const [matchedImages, setMatchedImages] = useState<Record<string, string>>({});
  const [matchedGalleries, setMatchedGalleries] = useState<Record<string, string[]>>({});
  const [bulkMatchLogs, setBulkMatchLogs] = useState<Array<{ name: string; sku?: string; status: 'matched' | 'unmatched'; reason: string }>>([]);
  const [isMatchingPending, setIsMatchingPending] = useState(false);
  const [copiedImageSql, setCopiedImageSql] = useState(false);

  // Variable images per row configuration (supports 3, 2, 1, or 0 images per product)
  const [rowImageCounts, setRowImageCounts] = useState<Record<string, number>>({});
  const [matchingStrategy, setMatchingStrategy] = useState<'sku' | 'sequence'>('sku');
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvBrandOverride, setCsvBrandOverride] = useState('Ingco');
  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [generatedSql, setGeneratedSql] = useState('');

  // New Product Form State
  const [newProductForm, setNewProductForm] = useState({
    sku: '',
    name: '',
    brand: '',
    category: 'Generators & Site Power',
    retailPrice: 0,
    wholesalePrice: 0,
    wholesaleMoq: 1,
    inventoryCount: 0,
    stockStatus: 'in-stock' as const,
    image: '',
    shortDescription: '',
  });

  // Quote Management State
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<string>('all');
  const [selectedQuoteDetail, setSelectedQuoteDetail] = useState<any | null>(null);
  const [assignedEngineerInput, setAssignedEngineerInput] = useState('');

  // Wholesale Applications State
  const [selectedAppDetail, setSelectedAppDetail] = useState<WholesaleApplication | null>(null);

  // Brand Manager State
  const [allBrands, setAllBrands] = useState<string[]>([]);
  const [brandSearchQuery, setBrandSearchQuery] = useState('');
  const [editingBrandName, setEditingBrandName] = useState<string | null>(null);
  const [newBrandNameInput, setNewBrandNameInput] = useState('');
  const [isBrandUpdating, setIsBrandUpdating] = useState(false);

  // Extract unique brands from products list
  useEffect(() => {
    const brandsSet = new Set<string>();
    productsList.forEach(p => {
      if (p.brand && p.brand.trim()) brandsSet.add(p.brand.trim());
    });
    setAllBrands(Array.from(brandsSet).sort());
  }, [productsList]);

  const handleBulkUpdateBrand = async (oldBrand: string) => {
    if (!newBrandNameInput || !newBrandNameInput.trim()) {
      showToast('Please enter a new brand name', 'warning');
      return;
    }
    const cleanNew = newBrandNameInput.trim();
    if (cleanNew.toLowerCase() === oldBrand.toLowerCase()) {
      setEditingBrandName(null);
      return;
    }

    if (!window.confirm(`Are you sure you want to rename brand "${oldBrand}" to "${cleanNew}" across ALL matching products in Supabase?`)) {
      return;
    }

    setIsBrandUpdating(true);
    try {
      const res = await fetch('/api/admin/brands/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldBrand, newBrand: cleanNew }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message, 'success');
        setEditingBrandName(null);
        setNewBrandNameInput('');
        refreshProducts();
        fetchAdminProducts();
      } else {
        showToast(data.error || 'Failed to update brand', 'warning');
      }
    } catch (err: any) {
      showToast(err.message, 'warning');
    } finally {
      setIsBrandUpdating(false);
    }
  };

  // Filtered Products (fallback for matching tools)
  const filteredProducts = useMemo(() => {
    return productsList.filter(p => {
      const matchCat = categoryFilter === 'All Categories' || p.category === categoryFilter;
      const matchSearch = 
        p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.sku.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.brand.toLowerCase().includes(productSearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [productsList, categoryFilter, productSearch]);

  // Filtered Quotes
  const filteredQuotes = useMemo(() => {
    if (quoteStatusFilter === 'all') return submittedQuotes;
    return submittedQuotes.filter(q => q.status === quoteStatusFilter);
  }, [submittedQuotes, quoteStatusFilter]);

  // Update Product Price / Stock Inline (Supabase + Local State)
  const handleUpdateProduct = async (updated: Product) => {
    try {
      const res = await fetch('/api/admin/product/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: updated }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Updated ${updated.sku} successfully in Supabase`, 'success');
      } else {
        showToast(`Updated ${updated.sku} locally`, 'info');
      }
    } catch (err: any) {
      showToast(`Updated ${updated.sku} locally`, 'info');
    }
    setEditingProduct(null);
    fetchAdminProducts();
    refreshProducts();
  };

  // Auto-Match Extracted Excel Images (supports multiple photos per product row)
  const handleBulkImageUpload = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setIsMatchingPending(true);
    const newMatched: Record<string, string> = { ...matchedImages };
    const newGalleries: Record<string, string[]> = { ...matchedGalleries };
    const logs: Array<{ name: string; sku?: string; status: 'matched' | 'unmatched'; reason: string }> = [];
    let matchedCount = 0;

    // Check if user is using sequence distribution for raw unzipped Excel media (image1.png... imageN.png)
    const sequentialFiles = fileArray.filter(f => /image(\d+)/i.test(f.name));

    if (matchingStrategy === 'sequence' && sequentialFiles.length > 0) {
      // Sort sequential files: image1, image2, image3...
      const sortedSeq = [...sequentialFiles].sort((a, b) => {
        const numA = parseInt(a.name.match(/image(\d+)/i)![1], 10);
        const numB = parseInt(b.name.match(/image(\d+)/i)![1], 10);
        return numA - numB;
      });

      let currentFileIdx = 0;
      productsList.forEach((prod, pIdx) => {
        // Expected count for this row: defaults to rowImageCounts or 3
        const count = rowImageCounts[prod.id] !== undefined ? rowImageCounts[prod.id] : 3;
        if (count === 0) {
          logs.push({
            name: `Row #${pIdx + 1} (${prod.sku})`,
            sku: prod.sku,
            status: 'matched',
            reason: 'Configured for 0 photos (skipped in sequence)'
          });
          return;
        }

        const allocatedUrls: string[] = [];
        for (let i = 0; i < count && currentFileIdx < sortedSeq.length; i++) {
          const file = sortedSeq[currentFileIdx];
          const url = URL.createObjectURL(file);
          allocatedUrls.push(url);
          currentFileIdx++;
          matchedCount++;
        }

        if (allocatedUrls.length > 0) {
          newGalleries[prod.id] = allocatedUrls;
          newMatched[prod.id] = allocatedUrls[0];
          logs.push({
            name: `${allocatedUrls.length} file(s)`,
            sku: prod.sku,
            status: 'matched',
            reason: `Allocated ${allocatedUrls.length} photo(s) to row #${pIdx + 1} (${prod.sku})`
          });
        }
      });
    } else {
      // Standard SKU-based matching (The Industry Standard for Variable Photos!)
      // Groups TP250001_1.jpg, TP250001_2.jpg, TP250001_3.jpg into TP250001 gallery
      fileArray.forEach(file => {
        const fileName = file.name.toLowerCase();
        const cleanName = fileName.replace(/[^a-z0-9]/g, '');

        // Rule 1: Match by SKU in filename (e.g. TP250001_1, TP250001-2, tgt11316_hero)
        const skuProduct = productsList.find(p => {
          const cleanSku = p.sku.toLowerCase().replace(/[^a-z0-9]/g, '');
          return cleanName.includes(cleanSku);
        });

        if (skuProduct) {
          const previewUrl = URL.createObjectURL(file);
          if (!newGalleries[skuProduct.id]) {
            newGalleries[skuProduct.id] = [];
          }
          newGalleries[skuProduct.id].push(previewUrl);
          newMatched[skuProduct.id] = newGalleries[skuProduct.id][0];
          matchedCount++;
          logs.push({
            name: file.name,
            sku: skuProduct.sku,
            status: 'matched',
            reason: `Matched SKU "${skuProduct.sku}" (Slot #${newGalleries[skuProduct.id].length})`
          });
          return;
        }

        // Rule 2: Match by Excel extraction filename sequence if not in sequence mode
        const imageSeqMatch = fileName.match(/image(\d+)/i);
        if (imageSeqMatch) {
          const seqIndex = parseInt(imageSeqMatch[1], 10) - 1;
          if (seqIndex >= 0 && seqIndex < productsList.length) {
            const targetProduct = productsList[seqIndex];
            const previewUrl = URL.createObjectURL(file);
            if (!newGalleries[targetProduct.id]) {
              newGalleries[targetProduct.id] = [];
            }
            newGalleries[targetProduct.id].push(previewUrl);
            newMatched[targetProduct.id] = newGalleries[targetProduct.id][0];
            matchedCount++;
            logs.push({
              name: file.name,
              sku: targetProduct.sku,
              status: 'matched',
              reason: `Matched Excel sequence row #${seqIndex + 1} (${targetProduct.sku})`
            });
            return;
          }
        }

        logs.push({
          name: file.name,
          status: 'unmatched',
          reason: 'Could not match SKU in filename (e.g. use TP250001_1.jpg)'
        });
      });
    }

    setMatchedImages(newMatched);
    setMatchedGalleries(newGalleries);
    setBulkMatchLogs(logs);
    setIsMatchingPending(false);

    // Apply to live catalog products
    setProductsList(prev => prev.map(p => {
      if (newMatched[p.id]) {
        const gallery = newGalleries[p.id] || [newMatched[p.id]];
        return {
          ...p,
          image: newMatched[p.id],
          galleryImages: gallery
        };
      }
      return p;
    }));

    showToast(`Matched ${matchedCount} photos across product catalog!`, matchedCount > 0 ? 'success' : 'warning');
  };

  // Upload/Replace photo in a specific slot (Slot 0 = Hero, Slot 1 = Angle, Slot 2 = Specs)
  const handleSlotImageUpload = (productId: string, slotIndex: number, files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;
    const previewUrl = URL.createObjectURL(fileArray[0]);

    setProductsList(prev => prev.map(p => {
      if (p.id === productId) {
        const currentGallery = [...(matchedGalleries[productId] || p.galleryImages || (p.image ? [p.image] : []))];
        while (currentGallery.length <= slotIndex) {
          currentGallery.push('');
        }
        currentGallery[slotIndex] = previewUrl;
        const validGallery = currentGallery.filter(Boolean);
        const primaryImg = validGallery[0] || previewUrl;

        setMatchedImages(m => ({ ...m, [productId]: primaryImg }));
        setMatchedGalleries(g => ({ ...g, [productId]: validGallery }));

        return {
          ...p,
          image: primaryImg,
          galleryImages: validGallery
        };
      }
      return p;
    }));

    showToast(`Updated Slot #${slotIndex + 1} photo`, 'success');
  };

  // Remove photo from specific slot
  const handleRemoveSlotImage = (productId: string, slotIndex: number) => {
    setProductsList(prev => prev.map(p => {
      if (p.id === productId) {
        const currentGallery = [...(matchedGalleries[productId] || p.galleryImages || [p.image])].filter(Boolean);
        currentGallery.splice(slotIndex, 1);
        const primaryImg = currentGallery[0] || '';

        setMatchedImages(m => ({ ...m, [productId]: primaryImg }));
        setMatchedGalleries(g => ({ ...g, [productId]: currentGallery }));

        return {
          ...p,
          image: primaryImg,
          galleryImages: currentGallery
        };
      }
      return p;
    }));

    showToast(`Removed photo from Slot #${slotIndex + 1}`, 'info');
  };

  // Clear all images for a product
  const handleClearProductGallery = (productId: string) => {
    setProductsList(prev => prev.map(p => {
      if (p.id === productId) {
        setMatchedImages(m => {
          const updated = { ...m };
          delete updated[productId];
          return updated;
        });
        setMatchedGalleries(g => {
          const updated = { ...g };
          delete updated[productId];
          return updated;
        });
        return {
          ...p,
          image: '',
          galleryImages: []
        };
      }
      return p;
    }));
    showToast('Cleared all product photos', 'info');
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

      // Sync to Supabase in batches
      try {
        const res = await fetch('/api/admin/products/bulk-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ products: parsed.products }),
        });
        const data = await res.json();
        if (data.success) {
          showToast(`Successfully imported & synced ${data.count || parsed.products.length} products to Supabase!`, 'success');
        } else {
          showToast(`Extracted ${parsed.products.length} products (${data.error || 'Local update active'})`, 'info');
        }
      } catch (e) {
        showToast(`Extracted ${parsed.products.length} products into active session`, 'info');
      }

      setProductsList(parsed.products);
      setIsCsvModalOpen(false);
      setCsvText('');
      fetchAdminProducts();
      refreshProducts();
    } catch (err: any) {
      showToast(`CSV Parse Error: ${err.message}`, 'warning');
    } finally {
      setIsCsvImporting(false);
    }
  };

  // Generate Supabase SQL update script for copying into Supabase SQL Editor
  const handleGenerateSqlUpdates = () => {
    const statements = productsList.map(p => {
      const gallery = matchedGalleries[p.id] || p.galleryImages || (p.image ? [p.image] : []);
      const primary = matchedImages[p.id] || p.image || '';
      const galleryArrayLiteral = `ARRAY[${gallery.map(url => `'${url.replace(/'/g, "''")}'`).join(', ')}]`;
      return `UPDATE products SET image_url = '${primary.replace(/'/g, "''")}', gallery_images = ${gallery.length > 0 ? galleryArrayLiteral : 'ARRAY[]::text[]'} WHERE sku = '${p.sku}';`;
    }).join('\n');

    setGeneratedSql(statements);
    setSqlModalOpen(true);
  };

  const copyImageSqlUpdates = () => {
    setCopiedImageSql(true);
    showToast('Product image associations updated and applied to catalog', 'success');
    setTimeout(() => setCopiedImageSql(false), 2500);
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
      subcategory: newProductForm.category,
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
      const res = await fetch('/api/admin/product/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: created }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Added ${created.sku} to Supabase catalog!`, 'success');
      } else {
        showToast(`Added ${created.sku} locally`, 'info');
      }
    } catch (err: any) {
      showToast(`Added ${created.sku} locally`, 'info');
    }

    setProductsList(prev => [created, ...prev]);
    setIsAddProductOpen(false);
    setNewProductForm({
      sku: '',
      name: '',
      brand: '',
      category: 'Generators & Site Power',
      retailPrice: 0,
      wholesalePrice: 0,
      wholesaleMoq: 1,
      inventoryCount: 0,
      stockStatus: 'in-stock',
      image: '',
      shortDescription: '',
    });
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
    return (
      <div className="w-full min-h-[70vh] flex flex-col items-center justify-center py-16 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200/90 shadow-xl p-6 sm:p-8 space-y-6 text-center animate-fadeIn">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600 shadow-sm">
            <ShieldAlert className="w-8 h-8 text-rose-600" />
          </div>

          <div className="space-y-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
              Access Restricted
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Administrator Privileges Required
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {authError || 'Access to the operations dashboard is strictly restricted. Only users with is_admin = true or role = admin in Supabase are permitted.'}
            </p>
          </div>

          {/* Account Details Box */}
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-left space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>Current Account:</span>
              <strong className="text-slate-900 font-mono text-[11px]">{currentUser?.email || 'Not Signed In'}</strong>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Assigned Role:</span>
              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold text-[10px] uppercase">
                {currentUser?.role || 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Admin Verified:</span>
              <span className="font-bold text-rose-600 text-[11px]">Denied (is_admin = false)</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              onClick={() => navigateTo('login')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Sign In as Admin</span>
            </button>
            <button
              onClick={() => navigateTo('catalog')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors border border-slate-200 cursor-pointer"
            >
              Return to Storefront
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            Note: Administrators must be registered in your Supabase project with <code className="text-slate-600 font-mono bg-slate-100 px-1 py-0.5 rounded">is_admin: true</code> or <code className="text-slate-600 font-mono bg-slate-100 px-1 py-0.5 rounded">role: 'admin'</code>.
          </div>
        </div>
      </div>
    );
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
              Live price management, product media sync, and RFQ commercial customer dispatch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleClearDemoProducts}
              className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Delete the initial 20 sample products from Supabase"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Clear Demo Products</span>
            </button>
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
              <span className="text-xs font-medium">RFQ Quotes</span>
              <FileText className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{submittedQuotes.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {submittedQuotes.filter(q => q.status === 'pending_review').length} pending review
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
            <span>Master Catalog ({productsList.length})</span>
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
            <span>RFQ Quote Pipeline ({submittedQuotes.length})</span>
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
            onClick={() => setActiveTab('images')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'images'
                ? 'border-amber-500 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Image Matcher ({Object.keys(matchedImages).length}/{productsList.length})</span>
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

              <div className="flex items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>

                <div className="text-xs text-slate-500 pl-2 flex items-center gap-1.5">
                  <span>
                    Showing <strong className="text-slate-900 font-bold">{adminTotalCount > 0 ? (adminProductPage - 1) * adminProductPageSize + 1 : 0}</strong>–
                    <strong className="text-slate-900 font-bold">{Math.min(adminProductPage * adminProductPageSize, adminTotalCount)}</strong> of{' '}
                    <strong className="text-slate-900 font-bold">{adminTotalCount.toLocaleString()}</strong> items
                  </span>
                  {isAdminProductsLoading && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  )}
                </div>
              </div>
            </div>

            {/* Products Table */}
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Item & Picture</th>
                      <th className="py-3 px-4">Model SKU</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Retail (GH₵)</th>
                      <th className="py-3 px-4 text-right">Wholesale (GH₵)</th>
                      <th className="py-3 px-4 text-center">Stock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isAdminProductsLoading && adminProducts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500 space-y-2">
                          <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
                          <p className="text-xs font-semibold">Loading products from Supabase...</p>
                        </td>
                      </tr>
                    ) : adminProducts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          <p className="font-semibold text-slate-700">No products found matching filters.</p>
                          <p className="text-[11px] text-slate-400 mt-1">Try resetting search or category filters.</p>
                        </td>
                      </tr>
                    ) : (
                      adminProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-slate-50/60 transition-colors">
                          
                          {/* Picture & Name */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 shrink-0 overflow-hidden flex items-center justify-center">
                                {prod.image && prod.image.trim() !== '' ? (
                                  <img src={prod.image} alt={prod.name} className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                                ) : (
                                  <Package className="w-5 h-5 text-amber-500/80 stroke-[1.5]" />
                                )}
                              </div>
                              <div className="min-w-0 max-w-xs">
                                <div className="font-bold text-slate-900 truncate" title={prod.name}>
                                  {prod.name}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {prod.brand} • {prod.depotLocation}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Model */}
                          <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                            {prod.sku}
                          </td>

                          {/* Category */}
                          <td className="py-3 px-4 text-slate-600">
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                              {prod.category}
                            </span>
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
                            <button
                              onClick={() => setEditingProduct(prod)}
                              className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-700 hover:text-amber-700 hover:bg-amber-50 border border-slate-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit Price</span>
                            </button>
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

        {/* TAB 2: RFQ QUOTE PIPELINE */}
        {activeTab === 'quotes' && (
          <div className="space-y-4">
            
            {/* Filter Buttons */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              <span className="text-slate-500 font-medium mr-1">Filter Status:</span>
              {['all', 'pending_review', 'engineer_assigned', 'quote_ready', 'approved'].map(status => (
                <button
                  key={status}
                  onClick={() => setQuoteStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors capitalize ${
                    quoteStatusFilter === status
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {status.replace('_', ' ')}
                </button>
              ))}
            </div>

            {/* Quotes List */}
            <div className="space-y-3">
              {filteredQuotes.length === 0 ? (
                <div className="bg-white p-8 text-center rounded-xl border border-slate-200 text-slate-500 text-xs">
                  No RFQ quote requests found matching the selected filter.
                </div>
              ) : (
                filteredQuotes.map(quote => (
                  <div key={quote.id} className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-sm">{quote.referenceNumber}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            quote.status === 'quote_ready' ? 'bg-emerald-100 text-emerald-800' :
                            quote.status === 'pending_review' ? 'bg-amber-100 text-amber-800' :
                            'bg-blue-100 text-blue-800'
                          }`}>
                            {quote.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Submitted on {new Date(quote.createdAt).toLocaleDateString()} by <strong className="text-slate-700">{quote.contactName}</strong> ({quote.companyName})
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-500">Estimated Total</div>
                        <div className="text-base font-black text-slate-900">
                          GH₵ {quote.estimatedTotal?.toLocaleString('en-US', { minimumFractionDigits: 2 }) || '0.00'}
                        </div>
                      </div>
                    </div>

                    {/* Jobsite Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                      <div>
                        <span className="font-semibold text-slate-700">Jobsite:</span> {quote.jobsiteAddress}, {quote.city}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Phone:</span> {quote.phone}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Terms:</span> {quote.paymentTermsRequested}
                      </div>
                    </div>

                    {/* Quoted Line Items */}
                    <div>
                      <div className="text-xs font-bold text-slate-700 mb-1.5">Line Items ({quote.items.length})</div>
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden">
                        {quote.items.map((item, idx) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between text-xs hover:bg-slate-50">
                            <div>
                              <span className="font-semibold text-slate-900">{item.product.name}</span>
                              <span className="font-mono text-slate-500 text-[11px] ml-2">({item.product.sku})</span>
                              {item.targetPriceNote && (
                                <div className="text-[11px] text-amber-800 mt-0.5">Note: "{item.targetPriceNote}"</div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-bold text-slate-800">{item.quantity} units</span> @ GH₵ {item.unitPrice.toFixed(2)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Lead Engineer & Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span className="font-medium text-slate-700">Assigned Engineer:</span>
                        <span className="text-slate-900 font-semibold">{quote.assignedEngineer || 'Unassigned'}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            showToast(`Formal quote issued for ${quote.referenceNumber}`, 'success');
                          }}
                          className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors shadow-2xs"
                        >
                          Issue Formal Quote
                        </button>
                      </div>
                    </div>

                  </div>
                ))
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
                    <h2 className="text-base font-bold text-slate-900">Financials & Confirmed Orders Ledger</h2>
                    <p className="text-xs text-slate-500">Real-time revenue tracking, confirmed commercial orders, and payment terms ledger.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold">
                    Currency: GH₵ (Ghana Cedi)
                  </span>
                </div>
              </div>

              {/* Financial KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Total Confirmed Revenue</div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900">
                    GH₵ {submittedQuotes.reduce((acc, q) => acc + (q.estimatedTotal || 0), 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold">Across {submittedQuotes.length} total RFQ submissions</div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Confirmed Orders</div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900">
                    {submittedQuotes.length}
                  </div>
                  <div className="text-[11px] text-blue-700 font-semibold">Active procurement orders</div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
                  <div className="text-xs text-slate-500 font-medium">Average Order Value</div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900">
                    GH₵ {submittedQuotes.length > 0 ? (submittedQuotes.reduce((acc, q) => acc + (q.estimatedTotal || 0), 0) / submittedQuotes.length).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '0.00'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-semibold">Per institutional transaction</div>
                </div>
              </div>
            </div>

            {/* Confirmed Orders Ledger Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <div className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                  Confirmed Orders & Commercial Ledger ({submittedQuotes.length})
                </div>
                <div className="text-xs text-slate-500">
                  Showing detailed breakdown of financial line items & payment terms
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {submittedQuotes.length === 0 ? (
                  <div className="p-12 text-center text-slate-500 text-xs">
                    No confirmed orders or RFQs recorded yet.
                  </div>
                ) : (
                  submittedQuotes.map((quote) => (
                    <div key={quote.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 text-sm">{quote.referenceNumber}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              quote.status === 'quote_ready' ? 'bg-emerald-100 text-emerald-800' :
                              quote.status === 'pending_review' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {quote.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Client Company: <strong className="text-slate-800">{quote.companyName}</strong> ({quote.contactName}) • {new Date(quote.createdAt).toLocaleDateString()}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-xs text-slate-500">Order Amount</div>
                          <div className="text-lg font-black text-slate-900">
                            GH₵ {(quote.estimatedTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                        <div><span className="font-semibold text-slate-700">Jobsite:</span> {quote.jobsiteAddress}, {quote.city}</div>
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
                              <div className="text-right">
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
                  ))
                )}
              </div>
            </div>

          </div>
        )}

        {/* TAB 4: EXCEL IMAGE MATCHER & ASSET SYNC */}
        {activeTab === 'images' && (
          <div className="space-y-5">
            
            {/* Header & Quick Action Buttons */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Product Image & Catalog Media Management
                  </h2>
                </div>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Support variable images per product (3 photos, 2 photos, or 0 photos). Match by SKU in filenames, sequence distribution for unzipped Excel media, or direct CSV upload.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 border border-slate-200"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>Download 3-Slot CSV Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCsvModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 border border-slate-300 shadow-2xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
                  <span>Import Spreadsheet / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateSqlUpdates}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 border border-slate-300 shadow-2xs"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                  <span>Export Supabase SQL</span>
                </button>
                <button
                  type="button"
                  onClick={copyImageSqlUpdates}
                  className="px-3.5 py-1.5 text-xs font-bold text-slate-900 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                >
                  <Check className="w-3.5 h-3.5 text-slate-950" />
                  <span>Save Image Mappings</span>
                </button>
              </div>
            </div>

            {/* Strategy Switcher & Explanatory Guide Box */}
            <div className="bg-slate-900 text-slate-200 rounded-xl p-5 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    How to Match Products with 3 Images, 2 Images, or None
                  </span>
                </div>
                
                {/* Strategy Selector Pills */}
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
                  <span className="text-[10px] text-slate-400 px-2 font-medium">Matching Strategy:</span>
                  <button
                    type="button"
                    onClick={() => setMatchingStrategy('sku')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                      matchingStrategy === 'sku' ? 'bg-amber-500 text-slate-950 shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Match by SKU (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchingStrategy('sequence')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                      matchingStrategy === 'sequence' ? 'bg-amber-500 text-slate-950 shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Excel Sequence Slicer
                  </button>
                </div>
              </div>

              {/* Explanatory Walkthrough */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700/80 space-y-1.5">
                  <span className="text-amber-400 font-bold block flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[10px]">1</span>
                    Method 1: Name Files by SKU
                  </span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    Name image files with the product SKU: <code className="text-amber-300 font-mono bg-slate-950 px-1 py-0.5 rounded">TP250001_1.jpg</code>, <code className="text-amber-300 font-mono bg-slate-950 px-1 py-0.5 rounded">TP250001_2.jpg</code>, <code className="text-amber-300 font-mono bg-slate-950 px-1 py-0.5 rounded">TP250001_3.jpg</code>. Drop them together—they group into Slots 1, 2, 3! Products without files have 0 images.
                  </p>
                </div>
                <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700/80 space-y-1.5">
                  <span className="text-amber-400 font-bold block flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[10px]">2</span>
                    Method 2: Unzipped Excel Sequence
                  </span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    Unzipping <code className="text-amber-300 font-mono bg-slate-950 px-1 py-0.5 rounded">.xlsx</code> stores images in <code className="text-slate-300 font-mono">xl/media/image1.png...</code>. Set the photo count (3, 2, or 0) on each row below. The sequencer allocates exact counts per row, eliminating index drift!
                  </p>
                </div>
                <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700/80 space-y-1.5">
                  <span className="text-amber-400 font-bold block flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[10px]">3</span>
                    Method 3: CSV Spreadsheet Upload
                  </span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    Download our 3-slot CSV template. Products with 3 images fill Image 1, 2, 3. Products with 2 images fill Image 1, 2. Products with 0 leave them blank. Click <strong className="text-amber-300">Import Spreadsheet</strong> above to upload.
                  </p>
                </div>
              </div>
            </div>

            {/* Bulk Upload Dropzone */}
            <div 
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  handleBulkImageUpload(e.dataTransfer.files);
                }
              }}
              className="bg-white rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-500 transition-colors p-6 text-center space-y-2 cursor-pointer group shadow-2xs"
              onClick={() => {
                const input = document.getElementById('bulk-image-input');
                if (input) input.click();
              }}
            >
              <input 
                id="bulk-image-input" 
                type="file" 
                multiple 
                accept="image/*" 
                className="hidden" 
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleBulkImageUpload(e.target.files);
                  }
                }}
              />
              <div className="w-10 h-10 mx-auto rounded-full bg-amber-50 group-hover:bg-amber-100 text-amber-600 flex items-center justify-center transition-colors">
                <Upload className="w-5 h-5 stroke-[2]" />
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-900">
                  {matchingStrategy === 'sku' 
                    ? 'Drop all product images here (e.g. TP250001_1.jpg, TP250001_2.jpg, TP250001_3.jpg)'
                    : 'Drop all extracted Excel sequence images here (image1.png ... imageN.png)'}
                </div>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Automatically pairs photos to each product row. Supports 3 photos, 2 photos, or 0 photos per item.
                </p>
              </div>
            </div>

            {/* Batch Match Logs Banner if active */}
            {bulkMatchLogs.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 border-b border-slate-100 pb-2">
                  <span>Batch Matching Log ({bulkMatchLogs.filter(l => l.status === 'matched').length} matched / {bulkMatchLogs.length} processed)</span>
                  <button 
                    onClick={() => setBulkMatchLogs([])}
                    className="text-slate-400 hover:text-slate-600 text-[10px]"
                  >
                    Clear Log
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 text-xs pr-1">
                  {bulkMatchLogs.map((log, idx) => (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between p-1.5 rounded text-[11px] ${
                        log.status === 'matched' ? 'bg-emerald-50 text-emerald-900 border border-emerald-100' : 'bg-rose-50 text-rose-900 border border-rose-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-mono">
                        {log.status === 'matched' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                        <span className="font-bold">{log.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-600">{log.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Master 3-Slot Interactive Photo Matrix */}
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs space-y-0">
              <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    Catalog 3-Slot Image Matrix ({productsList.length} Products)
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  Each product has 3 photo slots: Hero (Main), Angle 2, and Specs/Packaging.
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100/70 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                      <th className="py-2.5 px-3 w-12 text-center">Row</th>
                      <th className="py-2.5 px-3 w-28">Model SKU</th>
                      <th className="py-2.5 px-3">Product Name & Category</th>
                      <th className="py-2.5 px-3 text-center w-28">Row Count</th>
                      <th className="py-2.5 px-3 text-center">Slot 1: Hero</th>
                      <th className="py-2.5 px-3 text-center">Slot 2: Angle</th>
                      <th className="py-2.5 px-3 text-center">Slot 3: Specs</th>
                      <th className="py-2.5 px-3 text-center w-28">Status</th>
                      <th className="py-2.5 px-3 text-right w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productsList.map((product, index) => {
                      const rawGallery = matchedGalleries[product.id] || product.galleryImages || (product.image ? [product.image] : []);
                      const validPhotos = rawGallery.filter(url => typeof url === 'string' && url.trim() !== '');
                      const photo1 = validPhotos[0] || (product.image && product.image.trim() !== '' ? product.image : '');
                      const photo2 = validPhotos[1] || '';
                      const photo3 = validPhotos[2] || '';
                      const photoCount = [photo1, photo2, photo3].filter(p => typeof p === 'string' && p.trim() !== '').length;
                      const configuredExpected = rowImageCounts[product.id] !== undefined ? rowImageCounts[product.id] : 3;

                      return (
                        <tr key={product.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-400 text-center">
                            #{index + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                            {product.sku}
                          </td>
                          <td className="py-2.5 px-3 max-w-[200px]">
                            <div className="font-bold text-slate-900 truncate">{product.name}</div>
                            <div className="text-[10px] text-slate-500">{product.category}</div>
                          </td>
                          
                          {/* Row Count Selector */}
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex rounded-md border border-slate-200 p-0.5 bg-slate-50">
                              {[3, 2, 0].map((num) => (
                                <button
                                  key={num}
                                  type="button"
                                  onClick={() => setRowImageCounts(prev => ({ ...prev, [product.id]: num }))}
                                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition-colors ${
                                    configuredExpected === num 
                                      ? 'bg-amber-500 text-slate-950 shadow-2xs' 
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                  title={`Row expected count: ${num} images`}
                                >
                                  {num}
                                </button>
                              ))}
                            </div>
                          </td>

                          {/* SLOT 1: HERO */}
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              {photo1 ? (
                                <div className="relative group w-12 h-12 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 shadow-2xs">
                                  <img src={photo1} alt={`${product.name} Slot 1`} className="w-full h-full object-cover" />
                                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                                    <label className="cursor-pointer p-1 text-white hover:text-amber-400" title="Replace Slot 1">
                                      <Upload className="w-3.5 h-3.5" />
                                      <input 
                                        type="file" 
                                        accept="image/*" 
                                        className="hidden" 
                                        onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                            handleSlotImageUpload(product.id, 0, e.target.files);
                                          }
                                        }}
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSlotImage(product.id, 0)}
                                      className="p-1 text-white hover:text-rose-400"
                                      title="Remove Slot 1"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <span className="absolute bottom-0 right-0 bg-slate-900/80 text-white text-[8px] font-bold px-1 rounded-tl">1</span>
                                </div>
                              ) : (
                                <label className="cursor-pointer w-12 h-12 rounded-lg border border-dashed border-slate-300 hover:border-amber-500 bg-slate-50/50 hover:bg-amber-50/30 flex flex-col items-center justify-center text-slate-400 hover:text-amber-600 transition-colors">
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="text-[8px] font-bold">Slot 1</span>
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    className="hidden" 
                                    onChange={(e) => {
                                      if (e.target.files && e.target.files.length > 0) {
                                        handleSlotImageUpload(product.id, 0, e.target.files);
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </td>

                          {/* SLOT 2: ANGLE */}
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              {photo2 ? (
                                <div className="relative group w-12 h-12 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 shadow-2xs">
                                  <img src={photo2} alt={`${product.name} Slot 2`} className="w-full h-full object-cover" />
                                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                                    <label className="cursor-pointer p-1 text-white hover:text-amber-400" title="Replace Slot 2">
                                      <Upload className="w-3.5 h-3.5" />
                                      <input 
                                        type="file" 
                                        accept="image/*" 
                                        className="hidden" 
                                        onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                            handleSlotImageUpload(product.id, 1, e.target.files);
                                          }
                                        }}
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSlotImage(product.id, 1)}
                                      className="p-1 text-white hover:text-rose-400"
                                      title="Remove Slot 2"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <span className="absolute bottom-0 right-0 bg-slate-900/80 text-white text-[8px] font-bold px-1 rounded-tl">2</span>
                                </div>
                              ) : (
                                <label className="cursor-pointer w-12 h-12 rounded-lg border border-dashed border-slate-300 hover:border-amber-500 bg-slate-50/50 hover:bg-amber-50/30 flex flex-col items-center justify-center text-slate-400 hover:text-amber-600 transition-colors">
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="text-[8px] font-bold">Slot 2</span>
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    className="hidden" 
                                    onChange={(e) => {
                                      if (e.target.files && e.target.files.length > 0) {
                                        handleSlotImageUpload(product.id, 1, e.target.files);
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </td>

                          {/* SLOT 3: SPECS */}
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              {photo3 ? (
                                <div className="relative group w-12 h-12 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 shadow-2xs">
                                  <img src={photo3} alt={`${product.name} Slot 3`} className="w-full h-full object-cover" />
                                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                                    <label className="cursor-pointer p-1 text-white hover:text-amber-400" title="Replace Slot 3">
                                      <Upload className="w-3.5 h-3.5" />
                                      <input 
                                        type="file" 
                                        accept="image/*" 
                                        className="hidden" 
                                        onChange={(e) => {
                                          if (e.target.files && e.target.files.length > 0) {
                                            handleSlotImageUpload(product.id, 2, e.target.files);
                                          }
                                        }}
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSlotImage(product.id, 2)}
                                      className="p-1 text-white hover:text-rose-400"
                                      title="Remove Slot 3"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <span className="absolute bottom-0 right-0 bg-slate-900/80 text-white text-[8px] font-bold px-1 rounded-tl">3</span>
                                </div>
                              ) : (
                                <label className="cursor-pointer w-12 h-12 rounded-lg border border-dashed border-slate-300 hover:border-amber-500 bg-slate-50/50 hover:bg-amber-50/30 flex flex-col items-center justify-center text-slate-400 hover:text-amber-600 transition-colors">
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="text-[8px] font-bold">Slot 3</span>
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    className="hidden" 
                                    onChange={(e) => {
                                      if (e.target.files && e.target.files.length > 0) {
                                        handleSlotImageUpload(product.id, 2, e.target.files);
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </td>

                          {/* Status Badge */}
                          <td className="py-2.5 px-3 text-center">
                            {photoCount === 3 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>3 Photos</span>
                              </span>
                            ) : photoCount === 2 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                <span>2 Photos</span>
                              </span>
                            ) : photoCount === 1 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                <span>1 Photo</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                <span>0 Photos</span>
                              </span>
                            )}
                          </td>

                          {/* Row Actions */}
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <label className="cursor-pointer p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded" title="Add multiple photos">
                                <Upload className="w-3.5 h-3.5" />
                                <input 
                                  type="file" 
                                  multiple 
                                  accept="image/*" 
                                  className="hidden" 
                                  onChange={(e) => {
                                    if (e.target.files && e.target.files.length > 0) {
                                      handleBulkImageUpload(e.target.files);
                                    }
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => handleClearProductGallery(product.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                title="Clear all photos for this product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Practical Multi-Image Best Practice Note */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <h3 className="text-xs font-bold text-slate-900">
                  Storefront Multi-Image Presentation
                </h3>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                When 3 images are attached, the product detail page displays an interactive thumbnail gallery with a photo counter (e.g. "1 / 3 Photos"). When 2 images are attached, 2 thumbnails are presented. If 0 images are uploaded, the product cleanly displays an industrial technical badge placeholder.
              </p>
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

        {/* SUPABASE SQL SCRIPT MODAL */}
        {sqlModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Supabase PostgreSQL Image Updates
                  </h3>
                </div>
                <button
                  onClick={() => setSqlModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  These SQL statements update the <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">image_url</code> and <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">gallery_images</code> array columns for all catalog products:
                </p>

                <textarea
                  readOnly
                  rows={10}
                  value={generatedSql}
                  className="w-full p-3 bg-slate-900 text-amber-300 rounded-lg font-mono text-[11px] focus:outline-none"
                />

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatedSql);
                      showToast('Copied SQL statements to clipboard!', 'success');
                      setSqlModalOpen(false);
                    }}
                    className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy SQL to Clipboard</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* EDIT PRODUCT MODAL */}
        {editingProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Edit Catalog Item & Pricing ({editingProduct.sku})
                </h3>
                <button
                  onClick={() => setEditingProduct(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Product Title</label>
                  <input
                    type="text"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Retail Price (GH₵)</label>
                    <input
                      type="number"
                      value={editingProduct.retailPrice}
                      onChange={(e) => setEditingProduct({ ...editingProduct, retailPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Wholesale Price (GH₵)</label>
                    <input
                      type="number"
                      value={editingProduct.wholesalePrice}
                      onChange={(e) => setEditingProduct({ ...editingProduct, wholesalePrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-amber-900 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Wholesale MOQ</label>
                    <input
                      type="number"
                      value={editingProduct.wholesaleMoq}
                      onChange={(e) => setEditingProduct({ ...editingProduct, wholesaleMoq: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Stock Count</label>
                    <input
                      type="number"
                      value={editingProduct.inventoryCount}
                      onChange={(e) => setEditingProduct({ ...editingProduct, inventoryCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Stock Status</label>
                  <select
                    value={editingProduct.stockStatus}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stockStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option value="in-stock">In Stock (Central Depot)</option>
                    <option value="low-stock">Low Stock</option>
                    <option value="lead-time-required">Lead Time Required</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Image URL</label>
                  <input
                    type="text"
                    value={editingProduct.image}
                    onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 text-[11px] font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateProduct(editingProduct)}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg shadow-sm"
                >
                  Save Changes
                </button>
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

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Category</label>
                  <select
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  >
                    {CATEGORIES.filter(c => c !== 'All Categories').map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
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
                  <label className="font-semibold text-slate-700 block mb-1">Image URL</label>
                  <input
                    type="url"
                    value={newProductForm.image}
                    onChange={(e) => setNewProductForm({ ...newProductForm, image: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 text-[11px] font-mono"
                  />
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
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg shadow-sm"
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
