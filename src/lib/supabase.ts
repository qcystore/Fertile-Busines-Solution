import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Product, QuoteRequest, WholesaleApplication } from '../types';
import { parseProductSubcategoryField } from './categoryTags';

// Environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Check if valid credentials are provided
export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('your-project') &&
  !supabaseAnonKey.includes('your-anon-key')
);

// Singleton Supabase Client
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const CLIENT_CATALOG_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const CLIENT_META_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const clientCatalogCache = new Map<string, { timestamp: number; result: PaginatedResult<Product> }>();
const inFlightCatalogRequests = new Map<string, Promise<PaginatedResult<Product> | null>>();
const clientProductByIdCache = new Map<string, { timestamp: number; product: Product }>();
let clientMetaCache: {
  timestamp: number;
  totalCount: number;
  brands: string[];
  categories: string[];
  subcategoriesByCategory: Record<string, string[]>;
} | null = null;
let clientMetaPromise: Promise<{
  totalCount: number;
  brands: string[];
  categories: string[];
  subcategoriesByCategory: Record<string, string[]>;
} | null> | null = null;

function parseClientSubcategories(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.startsWith('subs:')) return [];
  try {
    const parsed = JSON.parse(raw.slice(5));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((s: any) => (s && typeof s.name === 'string' ? s.name.trim() : ''))
      .filter(Boolean)
      .sort((a: string, b: string) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function normalizeCategoryNames(liveNames: string[]): string[] {
  const byLower = new Map<string, string>();
  for (const raw of liveNames) {
    const clean = String(raw || '').trim();
    if (clean && clean.toLowerCase() !== 'all categories') {
      if (!byLower.has(clean.toLowerCase())) {
        byLower.set(clean.toLowerCase(), clean);
      }
    }
  }
  return ['All Categories', ...Array.from(byLower.values()).sort((a, b) => a.localeCompare(b))];
}

async function fetchCatalogMetaCached(): Promise<{
  totalCount: number;
  brands: string[];
  categories: string[];
  subcategoriesByCategory: Record<string, string[]>;
} | null> {
  if (clientMetaCache && Date.now() - clientMetaCache.timestamp < CLIENT_META_CACHE_TTL_MS) {
    return {
      totalCount: clientMetaCache.totalCount,
      brands: clientMetaCache.brands,
      categories: clientMetaCache.categories,
      subcategoriesByCategory: clientMetaCache.subcategoriesByCategory,
    };
  }
  if (clientMetaPromise) return clientMetaPromise;

  clientMetaPromise = (async () => {
    try {
      const res = await fetch('/api/products/meta');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (typeof data.totalCount === 'number' && Array.isArray(data.brands)) {
          const liveCategories = normalizeCategoryNames(Array.isArray(data.categories) ? data.categories : []);
          const subMap: Record<string, string[]> =
            data.subcategoriesByCategory && typeof data.subcategoriesByCategory === 'object'
              ? data.subcategoriesByCategory
              : {};
          clientMetaCache = {
            timestamp: Date.now(),
            totalCount: data.totalCount,
            brands: data.brands.length > 0 ? data.brands : ['All'],
            categories: liveCategories,
            subcategoriesByCategory: subMap,
          };
          return {
            totalCount: clientMetaCache.totalCount,
            brands: clientMetaCache.brands,
            categories: clientMetaCache.categories,
            subcategoriesByCategory: clientMetaCache.subcategoriesByCategory,
          };
        }
      }
    } catch {
      // Fall back to direct Supabase below
    }
    return null;
  })().finally(() => {
    clientMetaPromise = null;
  });

  return clientMetaPromise;
}

/**
 * Server-side paginated product query with exact count, filters, and sorting.
 * Public storefront reads flow through Client Cache -> Vercel Edge CDN (/api/products/catalog) -> Supabase
 * to protect Supabase Free Tier egress limits. Admin queries (includeUnpublished: true) read live.
 */
export async function getPaginatedProducts(options?: {
  category?: string;
  brand?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'power' | 'brand-asc' | 'brand-desc' | 'no-image-first' | 'has-image-first';
  imageFilter?: 'all' | 'no-image' | 'has-image';
  includeUnpublished?: boolean;
}): Promise<PaginatedResult<Product>> {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.max(1, options?.limit ?? 24);
  const offset = (page - 1) * limit;
  const hasImageFilter = Boolean(options?.imageFilter && options.imageFilter !== 'all');

  // Public storefront fast path: client cache + Vercel Edge CDN
  if (!options?.includeUnpublished && !hasImageFilter) {
    const cacheKey = JSON.stringify({
      category: options?.category || 'All Categories',
      brand: options?.brand || 'All',
      search: (options?.search || '').trim().toLowerCase(),
      sortBy: options?.sortBy || 'featured',
      page,
      limit,
    });

    const cached = clientCatalogCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CLIENT_CATALOG_CACHE_TTL_MS) {
      return cached.result;
    }

    const existingInFlight = inFlightCatalogRequests.get(cacheKey);
    if (existingInFlight) {
      const sharedResult = await existingInFlight;
      if (sharedResult) return sharedResult;
    }

    const requestPromise = (async (): Promise<PaginatedResult<Product> | null> => {
      try {
        const params = new URLSearchParams();
        if (options?.category && options.category !== 'All Categories') params.set('category', options.category);
        if (options?.brand && options.brand !== 'All') params.set('brand', options.brand);
        if (options?.search && options.search.trim()) params.set('search', options.search.trim());
        if (options?.sortBy) params.set('sortBy', options.sortBy);
        params.set('page', String(page));
        params.set('limit', String(limit));

        const res = await fetch(`/api/products/catalog?${params.toString()}`);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            const result: PaginatedResult<Product> = {
              data: json.data,
              total: Number(json.total) || json.data.length,
              page: Number(json.page) || page,
              limit: Number(json.limit) || limit,
              totalPages: Math.max(1, Number(json.totalPages) || 1),
            };
            if (clientCatalogCache.size >= 40) {
              const oldestKey = clientCatalogCache.keys().next().value;
              if (oldestKey) clientCatalogCache.delete(oldestKey);
            }
            clientCatalogCache.set(cacheKey, { timestamp: Date.now(), result });
            // Warm single-product cache for instant ProductPage clicks
            for (const p of result.data) {
              if (p?.id) clientProductByIdCache.set(p.id, { timestamp: Date.now(), product: p });
            }
            return result;
          }
        }
      } catch {
        // Seamless fallback to direct Supabase query below
      }
      return null;
    })().finally(() => {
      inFlightCatalogRequests.delete(cacheKey);
    });

    inFlightCatalogRequests.set(cacheKey, requestPromise);
    const apiResult = await requestPromise;
    if (apiResult) return apiResult;
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const hasCategoryFilter = Boolean(options?.category && options.category !== 'All Categories');
      let matchedCategoryId: string | null = null;

      if (hasCategoryFilter && options?.category) {
        const { data: catRows } = await supabase
          .from('categories')
          .select('id')
          .ilike('name', options.category.trim())
          .limit(1);

        const candidateId = typeof catRows?.[0]?.id === 'string' ? catRows[0].id.trim() : '';
        if (!candidateId || !/^[a-zA-Z0-9_-]+$/.test(candidateId)) {
          return { data: [], total: 0, page, limit, totalPages: 1 };
        }
        matchedCategoryId = candidateId;
      }

      let query = supabase
        .from('products')
        .select(`
          id,
          sku,
          name,
          brand,
          category_id,
          subcategory,
          retail_price,
          wholesale_price,
          wholesale_moq,
          inventory_count,
          stock_status,
          depot_location,
          image_url,
          gallery_images,
          short_description,
          full_description,
          key_features,
          specs,
          certifications,
          warranty,
          lead_time_days,
          weight_kg,
          is_popular,
          categories (
            name,
            slug
          )
        `, { count: 'exact' });

      if (!options?.includeUnpublished) {
        query = query.eq('is_published', true);
      }

      if (options?.brand && options.brand !== 'All') {
        query = query.eq('brand', options.brand);
      }

      // Combine all PostgREST OR groups into a single top-level .or() call using and(or(...),or(...))
      const orGroups: string[] = [];

      if (matchedCategoryId) {
        orGroups.push(`category_id.eq.${matchedCategoryId},subcategory.ilike.%~cat~${matchedCategoryId}~%`);
      }

      if (options?.search && options.search.trim()) {
        const s = options.search.trim().replace(/[,()]/g, ' ').trim();
        if (s) {
          // Also match on a shortened stem so small typos still find items (e.g. 'Griner' -> 'Grin' matches 'Grinder').
          const stem = s.length >= 6 ? s.slice(0, s.length - 2) : s;
          orGroups.push(`name.ilike.%${s}%,name.ilike.%${stem}%,sku.ilike.%${s}%,brand.ilike.%${s}%`);
        }
      }

      if (options?.imageFilter === 'no-image') {
        orGroups.push('image_url.is.null,image_url.eq.""');
      } else if (options?.imageFilter === 'has-image') {
        query = query.not('image_url', 'is', null).neq('image_url', '');
      }

      if (orGroups.length === 1) {
        query = query.or(orGroups[0]);
      } else if (orGroups.length > 1) {
        query = query.or(`and(${orGroups.map((g) => `or(${g})`).join(',')})`);
      }

      // Server-side ordering
      if (options?.sortBy === 'price-asc') {
        query = query.order('retail_price', { ascending: true });
      } else if (options?.sortBy === 'price-desc') {
        query = query.order('retail_price', { ascending: false });
      } else if (options?.sortBy === 'power') {
        query = query.order('weight_kg', { ascending: false });
      } else if (options?.sortBy === 'brand-asc') {
        query = query.order('brand', { ascending: true }).order('name', { ascending: true });
      } else if (options?.sortBy === 'brand-desc') {
        query = query.order('brand', { ascending: false }).order('name', { ascending: true });
      } else if (options?.sortBy === 'no-image-first') {
        query = query
          .order('image_url', { ascending: true, nullsFirst: true })
          .order('sl_no', { ascending: true, nullsFirst: false });
      } else if (options?.sortBy === 'has-image-first') {
        query = query
          .order('image_url', { ascending: false, nullsFirst: false })
          .order('sl_no', { ascending: true, nullsFirst: false });
      } else {
        query = query.order('sl_no', { ascending: true, nullsFirst: false });
      }

      // Server-side range pagination
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (!error && data) {
        const mappedProducts: Product[] = data.map((row: any) => {
          const primaryCategory = row.categories?.name || 'Industrial Tools';
          const parsedCats = parseProductSubcategoryField(row.subcategory, primaryCategory);
          return {
            id: row.id,
            sku: row.sku,
            name: row.name,
            brand: row.brand,
            category: primaryCategory,
            subcategory: parsedCats.subcategory,
            additionalCategories: parsedCats.additionalCategories,
            retailPrice: Number(row.retail_price),
            wholesalePrice: Number(row.wholesale_price),
          wholesaleTiers: [
            { minQty: row.wholesale_moq ?? 1, pricePerUnit: Number(row.wholesale_price), discountPct: 15 },
            { minQty: (row.wholesale_moq ?? 1) * 3, pricePerUnit: Number(row.wholesale_price) * 0.9, discountPct: 22 },
          ],
          wholesaleMoq: row.wholesale_moq ?? 1,
          inventoryCount: row.inventory_count ?? 0,
          stockStatus: row.stock_status || 'in-stock',
          depotLocation: row.depot_location || 'Central Depot',
          image: row.image_url || '',
          galleryImages: Array.isArray(row.gallery_images) ? row.gallery_images : (row.image_url ? [row.image_url] : []),
          shortDescription: row.short_description || '',
          fullDescription: row.full_description || '',
          keyFeatures: Array.isArray(row.key_features) ? row.key_features : [],
          specs: Array.isArray(row.specs) ? row.specs : [],
          certifications: Array.isArray(row.certifications) ? row.certifications : ['CE', 'ISO 9001'],
          warranty: row.warranty || '1-Year Commercial Warranty',
          leadTimeDays: row.lead_time_days ?? 1,
          weightKg: row.weight_kg !== null && row.weight_kg !== undefined ? Number(row.weight_kg) : 0,
            isPopular: Boolean(row.is_popular),
          };
        });

        const total = count ?? mappedProducts.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));

        return {
          data: mappedProducts,
          total,
          page,
          limit,
          totalPages
        };
      }
    } catch (err) {
      console.warn('Supabase paginated query error:', err);
    }
  }

  return {
    data: [],
    total: 0,
    page,
    limit,
    totalPages: 1
  };
}

export interface CachedSearchResult {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  retailPrice: number;
  wholesalePrice: number;
  wholesaleMoq: number;
  image: string;
  stockStatus: string;
}

const CLIENT_SEARCH_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const clientSearchCache = new Map<string, { timestamp: number; results: CachedSearchResult[]; total: number }>();

export function clearClientSearchCache() {
  clientSearchCache.clear();
  clientCatalogCache.clear();
  clientProductByIdCache.clear();
  clientMetaCache = null;
}

/**
 * Fast cached search backed by /api/products/search (server-side in-memory index + Vercel Edge CDN)
 * plus a short-lived browser Map cache to avoid repeat requests while typing/backspacing.
 */
export async function searchProductsCached(
  query: string,
  limit = 8
): Promise<{ results: CachedSearchResult[]; total: number }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { results: [], total: 0 };
  }

  const cacheKey = `${trimmed.toLowerCase()}::${limit}`;
  const cached = clientSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CLIENT_SEARCH_CACHE_TTL_MS) {
    return { results: cached.results, total: cached.total };
  }

  try {
    const res = await fetch(`/api/products/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.results)) {
        const entry = {
          timestamp: Date.now(),
          results: data.results as CachedSearchResult[],
          total: Number(data.total) || data.results.length,
        };
        if (clientSearchCache.size >= 100) {
          const oldestKey = clientSearchCache.keys().next().value;
          if (oldestKey) clientSearchCache.delete(oldestKey);
        }
        clientSearchCache.set(cacheKey, entry);
        return { results: entry.results, total: entry.total };
      }
    }
  } catch (err) {
    console.warn('Cached search endpoint fallback:', err);
  }

  // Fallback directly to Supabase if server API is unavailable
  const fallback = await getPaginatedProducts({ search: trimmed, page: 1, limit });
  const mapped: CachedSearchResult[] = fallback.data.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    category: p.category,
    retailPrice: p.retailPrice,
    wholesalePrice: p.wholesalePrice,
    wholesaleMoq: p.wholesaleMoq,
    image: p.image,
    stockStatus: p.stockStatus,
  }));
  return { results: mapped, total: fallback.total };
}

/**
 * Fetch a single full product record by primary key ID or SKU (client cache -> Edge CDN -> Supabase).
 */
export async function getProductById(id: string): Promise<Product | null> {
  if (!id) return null;

  const cached = clientProductByIdCache.get(id);
  if (cached && Date.now() - cached.timestamp < CLIENT_CATALOG_CACHE_TTL_MS) {
    return cached.product;
  }

  try {
    const res = await fetch(`/api/products/item/${encodeURIComponent(id)}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (data.product) {
        clientProductByIdCache.set(id, { timestamp: Date.now(), product: data.product });
        return data.product as Product;
      }
    }
  } catch {
    // Fall back to direct Supabase lookup below
  }

  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data: row, error } = await supabase
      .from('products')
      .select(`
        id,
        sku,
        name,
        brand,
        category_id,
        subcategory,
        retail_price,
        wholesale_price,
        wholesale_moq,
        inventory_count,
        stock_status,
        depot_location,
        image_url,
        gallery_images,
        short_description,
        full_description,
        key_features,
        specs,
        certifications,
        warranty,
        lead_time_days,
        weight_kg,
        is_popular,
        categories (
          name,
          slug
        )
      `)
      .eq('id', id)
      .single();

    if (error || !row) return null;
    const r: any = row;
    const primaryCategory = r.categories?.name || 'Industrial Tools';
    const parsedCats = parseProductSubcategoryField(r.subcategory, primaryCategory);
    return {
      id: r.id,
      sku: r.sku,
      name: r.name,
      brand: r.brand,
      category: primaryCategory,
      subcategory: parsedCats.subcategory,
      additionalCategories: parsedCats.additionalCategories,
      retailPrice: Number(r.retail_price),
      wholesalePrice: Number(r.wholesale_price),
      wholesaleTiers: [
        { minQty: r.wholesale_moq ?? 1, pricePerUnit: Number(r.wholesale_price), discountPct: 15 },
        { minQty: (r.wholesale_moq ?? 1) * 3, pricePerUnit: Number(r.wholesale_price) * 0.9, discountPct: 22 },
      ],
      wholesaleMoq: r.wholesale_moq ?? 1,
      inventoryCount: r.inventory_count ?? 0,
      stockStatus: r.stock_status || 'in-stock',
      depotLocation: r.depot_location || 'Central Depot',
      image: r.image_url || '',
      galleryImages: Array.isArray(r.gallery_images) ? r.gallery_images : (r.image_url ? [r.image_url] : []),
      shortDescription: r.short_description || '',
      fullDescription: r.full_description || '',
      keyFeatures: Array.isArray(r.key_features) ? r.key_features : [],
      specs: Array.isArray(r.specs) ? r.specs : [],
      certifications: Array.isArray(r.certifications) ? r.certifications : ['CE', 'ISO 9001'],
      warranty: r.warranty || '1-Year Commercial Warranty',
      leadTimeDays: r.lead_time_days ?? 1,
      weightKg: r.weight_kg !== null && r.weight_kg !== undefined ? Number(r.weight_kg) : 0,
      isPopular: Boolean(r.is_popular),
    };
  } catch (err) {
    console.warn('Failed to fetch product by id:', err);
    return null;
  }
}

/**
 * Fetch exact total number of published products (cached via Edge CDN /api/products/meta).
 */
export async function getOverallProductCount(): Promise<number> {
  const meta = await fetchCatalogMetaCached();
  if (meta && meta.totalCount > 0) {
    return meta.totalCount;
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { count, error } = await supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('is_published', true);

      if (!error && count !== null) {
        return count;
      }
    } catch (e) {
      console.warn('Failed to fetch overall product count:', e);
    }
  }
  return 0;
}

/**
 * Fetch distinct brands (served from Edge-cached /api/products/meta so we never scan 1,000+ rows per page load).
 */
export async function getDistinctBrands(): Promise<string[]> {
  const meta = await fetchCatalogMetaCached();
  if (meta && meta.brands.length > 1) {
    return meta.brands;
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('brand')
        .eq('is_published', true)
        .not('brand', 'is', null)
        .limit(500);

      if (!error && data) {
        const unique = Array.from(new Set(data.map((r: any) => r.brand).filter(Boolean)));
        return ['All', ...unique.sort()];
      }
    } catch (e) {
      console.warn('Failed to fetch distinct brands:', e);
    }
  }
  return ['All'];
}

/**
 * Fetch all live catalog categories and their subcategories map strictly from Supabase.
 */
export async function getCatalogCategoryTree(
  bypassCache = false
): Promise<{ categories: string[]; subcategoriesByCategory: Record<string, string[]> }> {
  if (bypassCache) {
    clientMetaCache = null;
  } else {
    const meta = await fetchCatalogMetaCached();
    if (meta) {
      return {
        categories: meta.categories,
        subcategoriesByCategory: meta.subcategoriesByCategory || {},
      };
    }
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('name, icon_name')
        .order('name', { ascending: true });

      if (!error && data) {
        const subMap: Record<string, string[]> = {};
        for (const r of data as any[]) {
          const name = String(r?.name || '').trim();
          const subs = parseClientSubcategories(r?.icon_name);
          if (name && subs.length > 0) {
            subMap[name] = subs;
          }
        }
        return {
          categories: normalizeCategoryNames(data.map((r: any) => String(r.name || ''))),
          subcategoriesByCategory: subMap,
        };
      }
    } catch (e) {
      console.warn('Failed to fetch catalog categories:', e);
    }
  }

  return { categories: ['All Categories'], subcategoriesByCategory: {} };
}

export async function getCatalogCategories(bypassCache = false): Promise<string[]> {
  const tree = await getCatalogCategoryTree(bypassCache);
  return tree.categories;
}

/**
 * Fetch products from Supabase with safe fallback to in-memory Excel seed data.
 * Enforces server-side projection and pagination to respect Supabase free-tier limits.
 */
export async function getProducts(options?: {
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<Product[]> {
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;

  if (isSupabaseConfigured && supabase) {
    try {
      const hasCategoryFilter = Boolean(options?.category && options.category !== 'All Categories');
      let matchedCategoryId: string | null = null;

      if (hasCategoryFilter && options?.category) {
        const { data: catRows } = await supabase
          .from('categories')
          .select('id')
          .ilike('name', options.category.trim())
          .limit(1);

        const candidateId = typeof catRows?.[0]?.id === 'string' ? catRows[0].id.trim() : '';
        if (!candidateId || !/^[a-zA-Z0-9_-]+$/.test(candidateId)) {
          return [];
        }
        matchedCategoryId = candidateId;
      }

      let query = supabase
        .from('products')
        .select(`
          id,
          sku,
          name,
          brand,
          category_id,
          subcategory,
          retail_price,
          wholesale_price,
          wholesale_moq,
          inventory_count,
          stock_status,
          depot_location,
          image_url,
          gallery_images,
          short_description,
          full_description,
          key_features,
          specs,
          certifications,
          warranty,
          lead_time_days,
          weight_kg,
          is_popular,
          categories (
            name,
            slug
          )
        `)
        .eq('is_published', true)
        .order('sl_no', { ascending: true })
        .range(offset, offset + limit - 1);

      if (matchedCategoryId) {
        query = query.or(`category_id.eq.${matchedCategoryId},subcategory.ilike.%~cat~${matchedCategoryId}~%`);
      }

      if (options?.search) {
        const safeSearch = options.search.trim().replace(/[,()]/g, ' ').trim();
        if (safeSearch) {
          query = query.or(`name.ilike.%${safeSearch}%,sku.ilike.%${safeSearch}%,brand.ilike.%${safeSearch}%`);
        }
      }

      const { data, error } = await query;

      if (!error && data && data.length > 0) {
        // Map database columns to Product interface
        return data.map((row: any) => {
          const primaryCategory = row.categories?.name || 'Industrial Tools';
          const parsedCats = parseProductSubcategoryField(row.subcategory, primaryCategory);
          return {
            id: row.id,
            sku: row.sku,
            name: row.name,
            brand: row.brand,
            category: primaryCategory,
            subcategory: parsedCats.subcategory,
            additionalCategories: parsedCats.additionalCategories,
            retailPrice: Number(row.retail_price),
            wholesalePrice: Number(row.wholesale_price),
            wholesaleTiers: [
              { minQty: row.wholesale_moq ?? 1, pricePerUnit: Number(row.wholesale_price), discountPct: 15 },
              { minQty: (row.wholesale_moq ?? 1) * 3, pricePerUnit: Number(row.wholesale_price) * 0.9, discountPct: 22 },
            ],
            wholesaleMoq: row.wholesale_moq ?? 1,
            inventoryCount: row.inventory_count ?? 0,
            stockStatus: row.stock_status || 'in-stock',
            depotLocation: row.depot_location || 'Central Depot',
            image: row.image_url || '',
            galleryImages: Array.isArray(row.gallery_images) ? row.gallery_images : (row.image_url ? [row.image_url] : []),
            shortDescription: row.short_description || '',
            fullDescription: row.full_description || '',
            keyFeatures: Array.isArray(row.key_features) ? row.key_features : [],
            specs: Array.isArray(row.specs) ? row.specs : [],
            certifications: Array.isArray(row.certifications) ? row.certifications : ['CE', 'ISO 9001'],
            warranty: row.warranty || '1-Year Commercial Warranty',
            leadTimeDays: row.lead_time_days ?? 1,
            weightKg: row.weight_kg !== null && row.weight_kg !== undefined ? Number(row.weight_kg) : 0,
            isPopular: Boolean(row.is_popular),
          };
        });
      }
    } catch (err) {
      console.warn('Supabase product query error:', err);
    }
  }

  return [];
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  let { data: { session } } = await supabase.auth.getSession();
  const nowSec = Math.floor(Date.now() / 1000);
  if (session?.expires_at && session.expires_at - nowSec < 60) {
    const refreshed = await supabase.auth.refreshSession().catch(() => null);
    if (refreshed?.data?.session) {
      session = refreshed.data.session;
    }
  }
  return session?.access_token || null;
}

/**
 * Submit Order / RFQ Quote Request via backend /api/orders (binds user_id securely on server)
 */
export async function submitQuoteRequestToSupabase(
  quote: QuoteRequest
): Promise<{ success: boolean; id: string; order?: QuoteRequest; error?: string }> {
  try {
    const token = await getSupabaseAccessToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify(quote),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        return { success: true, id: data.order.id, order: data.order as QuoteRequest };
      }
      if (res.status >= 400 && res.status < 500) {
        return { success: false, id: quote.id, error: data.error || 'Failed to place order' };
      }
    }
  } catch (err: any) {
    console.warn('API order submission fallback:', err?.message);
  }

  // Fallback for offline / local-only preview without backend DB
  return { success: true, id: quote.id, order: quote };
}

/**
 * Fetch the currently signed-in customer's orders with live status updates from Supabase
 */
export async function fetchMyOrdersFromApi(): Promise<QuoteRequest[] | null> {
  try {
    const token = await getSupabaseAccessToken();
    if (!token) return null;

    const res = await fetch('/api/orders/my', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        return data.orders as QuoteRequest[];
      }
    }
  } catch (err) {
    console.warn('Failed to fetch customer orders:', err);
  }
  return null;
}

/**
 * Refresh guest orders placed from this browser using server-issued tracking tokens
 */
export async function trackGuestOrdersFromApi(orders: QuoteRequest[]): Promise<QuoteRequest[] | null> {
  const trackable = orders.filter((o) => o.id && o.referenceNumber && o.trackToken);
  if (trackable.length === 0) return null;

  try {
    const res = await fetch('/api/orders/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orders: trackable.map((o) => ({
          id: o.id,
          referenceNumber: o.referenceNumber,
          trackToken: o.trackToken,
        })),
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        return data.orders as QuoteRequest[];
      }
    }
  } catch (err) {
    console.warn('Failed to refresh guest tracked orders:', err);
  }
  return null;
}

/**
 * Submit Wholesale Trade Account Application to Supabase
 */
export async function submitWholesaleApplicationToSupabase(app: WholesaleApplication): Promise<{ success: boolean; id: string; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('wholesale_applications')
        .insert({
          company_legal_name: app.companyLegalName,
          trading_name: app.tradingName,
          rgd_number: app.rgdNumber,
          tin_number: app.tinNumber,
          contact_person: app.contactPerson,
          job_title: app.jobTitle,
          email: app.email,
          phone: app.phone,
          business_address: app.businessAddress,
          business_type: app.businessType,
          estimated_monthly_volume: app.estimatedMonthlyVolume,
          trade_credit_requested: app.tradeCreditRequested,
          rgd_document_url: app.rgdDocumentFile?.url,
          shop_frontage_url: app.shopFrontageFile?.url,
          status: 'submitted',
        })
        .select('id')
        .single();

      if (error) throw error;
      return { success: true, id: data.id };
    } catch (error: any) {
      console.error('Supabase wholesale application error:', error);
      return { success: false, id: app.id, error: error.message };
    }
  }

  return { success: true, id: app.id };
}

/**
 * Supabase Auth Authentication Helpers
 */
export async function signInUser(
  email: string, 
  password: string
): Promise<{ success: boolean; user?: any; profile?: any; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      
      let profile = null;
      if (data.user) {
        const { data: profData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();
        profile = profData;
      }
      return { success: true, user: data.user, profile };
    } catch (err: any) {
      return { success: false, error: err.message || 'Invalid email or password' };
    }
  }
  // Local fallback when Supabase keys are not set
  return { 
    success: true, 
    user: { 
      email, 
      id: 'usr_' + Date.now(),
      user_metadata: { full_name: email.split('@')[0] } 
    } 
  };
}

export async function signUpUser(
  email: string, 
  password: string, 
  metadata: { fullName: string; phone?: string; companyName?: string; role?: string; tinNumber?: string }
): Promise<{ success: boolean; user?: any; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const redirectUrl = typeof window !== 'undefined' 
        ? `${window.location.origin}/login?confirmed=true` 
        : undefined;

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: metadata.fullName,
            phone: metadata.phone,
            company_name: metadata.companyName,
            role: metadata.role || 'retail',
            tin_number: metadata.tinNumber,
          }
        }
      });
      if (error) throw error;
      return { success: true, user: data.user };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed' };
    }
  }
  // Local fallback
  return { 
    success: true, 
    user: { 
      email, 
      id: 'usr_' + Date.now(),
      user_metadata: { full_name: metadata.fullName } 
    } 
  };
}

/**
 * Verify whether a user is an administrator in Supabase.
 * Checks both is_admin column and role column.
 */
export async function verifyAdminAccess(userEmailOrId?: string): Promise<{ isAdmin: boolean; error?: string }> {
  let accessToken: string | undefined;
  let sessionUserId: string | undefined;
  let sessionUserEmail: string | undefined;

  if (isSupabaseConfigured && supabase) {
    let { data: { session } } = await supabase.auth.getSession();

    // Refresh token proactively if missing or about to expire within 60 seconds
    const nowSec = Math.floor(Date.now() / 1000);
    if (session?.expires_at && session.expires_at - nowSec < 60) {
      const refreshed = await supabase.auth.refreshSession().catch(() => null);
      if (refreshed?.data?.session) {
        session = refreshed.data.session;
      }
    }

    if (session?.access_token) {
      accessToken = session.access_token;
      sessionUserId = session.user?.id;
      sessionUserEmail = session.user?.email;
    }
    if (!userEmailOrId && session?.user) {
      userEmailOrId = session.user.id;
    }
  }

  if (!userEmailOrId && !accessToken) {
    return { isAdmin: false, error: 'You must be signed in with an administrator account.' };
  }

  // 1. Verify via secure server endpoint using verified Supabase session token
  const callServerVerify = async (token: string) => {
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const text = await res.text();
      if (text) {
        return { status: res.status, ok: res.ok, data: JSON.parse(text) };
      }
    }
    return { status: res.status, ok: res.ok, data: null };
  };

  if (accessToken) {
    try {
      let result = await callServerVerify(accessToken);

      // If token expired between checks, refresh once and retry
      if (result.status === 401 && supabase) {
        const refreshed = await supabase.auth.refreshSession().catch(() => null);
        const newToken = refreshed?.data?.session?.access_token;
        if (newToken) {
          accessToken = newToken;
          result = await callServerVerify(newToken);
        }
      }

      if (result.ok && result.data) {
        return { isAdmin: Boolean(result.data.isAdmin), error: result.data.error };
      }
    } catch (err) {
      console.warn('Server verify fallback:', err);
    }
  }

  // 2. Direct client query fallback (uses select('*') so optional is_admin column never causes a SQL column error)
  const lookupId = sessionUserId || (userEmailOrId && !userEmailOrId.includes('@') ? userEmailOrId : undefined);
  const lookupEmail = sessionUserEmail || (userEmailOrId && userEmailOrId.includes('@') ? userEmailOrId : undefined);

  if (isSupabaseConfigured && supabase && (lookupId || lookupEmail)) {
    try {
      if (lookupId) {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', lookupId)
          .limit(1);
        if (!error && data && data.length > 0) {
          const row: any = data[0];
          return { isAdmin: Boolean(row.is_admin === true || row.role === 'admin') };
        }
      }

      if (lookupEmail) {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .ilike('email', lookupEmail.trim())
          .limit(1);
        if (!error && data && data.length > 0) {
          const row: any = data[0];
          return { isAdmin: Boolean(row.is_admin === true || row.role === 'admin') };
        }
      }
    } catch (e) {
      console.warn('Direct Supabase verify fallback:', e);
    }
  }

  return { isAdmin: false, error: 'Verification failed.' };
}

