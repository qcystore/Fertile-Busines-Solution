import React, { useState, useMemo, useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { CATEGORIES } from '../data/products';
import { Product, QuoteStatus, WholesaleApplication } from '../types';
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
  Layers
} from 'lucide-react';

export const AdminPage: React.FC = () => {
  const { 
    submittedQuotes, 
    wholesaleApplications, 
    showToast,
    navigateTo,
    products
  } = useQuote();

  const [activeTab, setActiveTab] = useState<'products' | 'quotes' | 'applications' | 'images'>('products');

  // Products State
  const [productsList, setProductsList] = useState<Product[]>(products);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);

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

  // Filtered Products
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

  // Update Product Price / Stock Inline
  const handleUpdateProduct = (updated: Product) => {
    setProductsList(prev => prev.map(p => p.id === updated.id ? updated : p));
    setEditingProduct(null);
    showToast(`Updated ${updated.sku} successfully`, 'success');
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

  // Parse CSV or TSV text uploaded or pasted by user
  const handleParseCsv = (rawText: string) => {
    if (!rawText.trim()) return;

    try {
      const lines = rawText.trim().split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length < 2) {
        showToast('CSV must include header row and at least 1 product row', 'warning');
        return;
      }

      // Detect separator: tab or comma
      const separator = lines[0].includes('\t') ? '\t' : ',';
      
      const newProducts: Product[] = [];
      const updatedGalleries: Record<string, string[]> = { ...matchedGalleries };
      const updatedImages: Record<string, string> = { ...matchedImages };

      // Parse data rows
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        // Split with quote support
        const regex = separator === '\t' ? /\t/ : /,(?=(?:(?:[^"]*"){2})*[^"]*$)/;
        const cols = line.split(regex).map(c => c.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));

        const sku = cols[0] || `SKU-${Date.now()}-${i}`;
        const name = cols[1] || `Product ${sku}`;
        const category = cols[2] || 'Generators & Site Power';
        const retailPrice = parseFloat(cols[3]) || 1000;
        const wholesalePrice = parseFloat(cols[4]) || Math.round(retailPrice * 0.85);
        const wholesaleMoq = parseInt(cols[5], 10) || 2;
        const inventoryCount = parseInt(cols[6], 10) || 10;
        
        // 3 image slots: cols[7], cols[8], cols[9]
        const img1 = cols[7] || '';
        const img2 = cols[8] || '';
        const img3 = cols[9] || '';

        const gallery = [img1, img2, img3].filter(Boolean);
        const primaryImage = gallery[0] || '';

        const productId = `prod-csv-${i}-${sku.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

        newProducts.push({
          id: productId,
          sku,
          name,
          brand: 'TOTAL',
          category,
          subcategory: '',
          retailPrice,
          wholesalePrice,
          wholesaleTiers: [
            { minQty: wholesaleMoq, pricePerUnit: wholesalePrice, discountPct: 15 },
            { minQty: wholesaleMoq * 3, pricePerUnit: Math.round(wholesalePrice * 0.9), discountPct: 22 }
          ],
          wholesaleMoq,
          inventoryCount,
          stockStatus: inventoryCount > 0 ? 'in-stock' : 'low-stock',
          depotLocation: 'Central Depot - Spintex',
          image: primaryImage,
          galleryImages: gallery,
          shortDescription: `${name} with commercial warranty and depot dispatch.`,
          fullDescription: `${name} engineered for industrial and site use.`,
          keyFeatures: ['Heavy-Duty Industrial Build', 'Commercial Warranty', 'Ghana Depot Stock'],
          specs: [{ label: 'Brand', value: 'TOTAL' }, { label: 'Model', value: sku }],
          certifications: ['CE', 'ISO 9001'],
          warranty: '1-Year Commercial Warranty',
          leadTimeDays: 1,
          weightKg: 25,
          isPopular: i <= 4
        });

        if (gallery.length > 0) {
          updatedGalleries[productId] = gallery;
          updatedImages[productId] = primaryImage;
        }
      }

      setProductsList(newProducts);
      setMatchedGalleries(updatedGalleries);
      setMatchedImages(updatedImages);
      setIsCsvModalOpen(false);
      setCsvText('');
      showToast(`Successfully imported ${newProducts.length} products with images!`, 'success');
    } catch (err: any) {
      showToast(`CSV Parse Error: ${err.message}`, 'warning');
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

  // Add Product Handler
  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductForm.sku || !newProductForm.name) {
      showToast('Please enter both Model SKU and Item Name', 'warning');
      return;
    }

    const created: Product = {
      id: `prod-user-${Date.now()}`,
      sku: newProductForm.sku.toUpperCase(),
      name: newProductForm.name,
      brand: newProductForm.brand,
      category: newProductForm.category,
      subcategory: newProductForm.category,
      retailPrice: Number(newProductForm.retailPrice),
      wholesalePrice: Number(newProductForm.wholesalePrice),
      wholesaleTiers: [
        { minQty: newProductForm.wholesaleMoq, pricePerUnit: Number(newProductForm.wholesalePrice), discountPct: 15 },
      ],
      wholesaleMoq: Number(newProductForm.wholesaleMoq),
      inventoryCount: Number(newProductForm.inventoryCount),
      stockStatus: newProductForm.stockStatus,
      depotLocation: 'Main Depot',
      image: newProductForm.image,
      galleryImages: [newProductForm.image],
      shortDescription: newProductForm.shortDescription || newProductForm.name,
      fullDescription: newProductForm.shortDescription || newProductForm.name,
      keyFeatures: ['Heavy-Duty Commercial Grade', 'Direct Factory Warranty'],
      specs: [
        { label: 'Model', value: newProductForm.sku },
        { label: 'Brand', value: newProductForm.brand },
      ],
      certifications: ['CE', 'ISO 9001'],
      warranty: '1-Year Commercial Warranty',
      leadTimeDays: 1,
      weightKg: 10,
    };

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
    showToast(`Added ${created.sku} to live catalog`, 'success');
  };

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

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigateTo('catalog')}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <span>Back to Storefront</span>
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
            <div className="text-2xl font-black text-slate-900">{productsList.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">20 spreadsheet items active</div>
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
              <span className="text-xs font-medium">Depot Logistics</span>
              <Truck className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">Active</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Central Bays operational</div>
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
            <span>Master Catalog & Pricing ({productsList.length})</span>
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
            <span>Product Media & Image Matcher ({Object.keys(matchedImages).length}/{productsList.length})</span>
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

                <div className="text-xs text-slate-500 pl-2">
                  Showing <span className="font-bold text-slate-800">{filteredProducts.length}</span> items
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
                    {filteredProducts.map((prod) => (
                      <tr key={prod.id} className="hover:bg-slate-50/60 transition-colors">
                        
                        {/* Picture & Name */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 shrink-0 overflow-hidden">
                              <img src={prod.image} alt={prod.name} className="w-full h-full object-cover" />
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
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-700 hover:text-amber-700 hover:bg-amber-50 border border-slate-200 transition-colors inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Price</span>
                          </button>
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>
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
                      const gallery = matchedGalleries[product.id] || product.galleryImages || (product.image ? [product.image] : []);
                      const photo1 = gallery[0] || (product.image || '');
                      const photo2 = gallery[1] || '';
                      const photo3 = gallery[2] || '';
                      const photoCount = [photo1, photo2, photo3].filter(Boolean).length;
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

        {/* CSV IMPORT MODAL */}
        {isCsvModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-amber-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Import Products & 3-Slot Image Spreadsheet
                  </h3>
                </div>
                <button
                  onClick={() => setIsCsvModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  Paste rows directly from Microsoft Excel or upload a <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">.csv</code> file. Columns supported: <strong className="text-slate-800">SKU, Name, Category, Retail Price, Wholesale Price, MOQ, Stock, Image 1, Image 2, Image 3</strong>.
                </p>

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
                    placeholder="SKU,Product Name,Category,Retail Price,Wholesale Price,MOQ,Stock,Image 1,Image 2,Image 3"
                    className="w-full p-2.5 border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="text-xs font-semibold text-amber-700 hover:text-amber-800"
                  >
                    Download Template Example
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCsvModalOpen(false)}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!csvText.trim()}
                      onClick={() => handleParseCsv(csvText)}
                      className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors shadow-2xs"
                    >
                      Process & Import Products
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
