import express, { Request, Response, NextFunction } from 'express';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const app = express();

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

function getSupabaseConfig() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  return { supabaseUrl, serviceRoleKey, anonKey };
}

function getAdminSupabase(): SupabaseClient | null {
  const { supabaseUrl, serviceRoleKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return '';
}

async function isUserAdminInSupabase(
  adminClient: SupabaseClient,
  identifier: { id?: string; email?: string }
): Promise<{ isAdmin: boolean; role?: string; is_admin?: boolean }> {
  if (identifier.id) {
    const { data: byId, error: idErr } = await adminClient
      .from('profiles')
      .select('*')
      .eq('id', identifier.id)
      .limit(1);

    if (!idErr && byId && byId.length > 0) {
      const profile: any = byId[0];
      return {
        isAdmin: Boolean(profile.is_admin === true || profile.role === 'admin'),
        role: profile.role,
        is_admin: Boolean(profile.is_admin === true || profile.role === 'admin'),
      };
    }
  }

  if (identifier.email) {
    const { data: byEmail, error: emailErr } = await adminClient
      .from('profiles')
      .select('*')
      .ilike('email', identifier.email.trim())
      .limit(1);

    if (!emailErr && byEmail && byEmail.length > 0) {
      const profile: any = byEmail[0];
      return {
        isAdmin: Boolean(profile.is_admin === true || profile.role === 'admin'),
        role: profile.role,
        is_admin: Boolean(profile.is_admin === true || profile.role === 'admin'),
      };
    }
  }

  return { isAdmin: false };
}

// Verify caller has a valid Supabase session AND administrator privileges
async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured on server' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with an administrator account.' });
  }

  try {
    const { data: userData, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !userData?.user) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }

    const check = await isUserAdminInSupabase(adminClient, {
      id: userData.user.id,
      email: userData.user.email,
    });

    if (!check.isAdmin) {
      return res.status(403).json({ error: 'Access denied: Administrator privileges required.' });
    }

    res.locals.adminEmail = userData.user.email || userData.user.id;
    res.locals.adminUserId = userData.user.id;
    return next();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to verify administrator session' });
  }
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Keep-alive endpoint with DDoS / spam protection and 12-hour cooldown
let lastPingTimestamp = 0;
const COOLDOWN_MS = 12 * 60 * 60 * 1000;

app.get('/api/keep-alive', async (_req, res) => {
  try {
    const now = Date.now();
    const elapsed = now - lastPingTimestamp;

    // Set Vercel Edge Cache headers (12 hours = 43200 seconds)
    res.setHeader('Cache-Control', 'public, s-maxage=43200, stale-while-revalidate=60');

    if (elapsed < COOLDOWN_MS && lastPingTimestamp > 0) {
      return res.status(200).json({
        ok: true,
        cached: true,
        timestamp: new Date().toISOString(),
      });
    }

    const { supabaseUrl, anonKey } = getSupabaseConfig();
    if (!supabaseUrl || !anonKey) {
      return res.status(500).json({ ok: false });
    }

    const client = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await client
      .from('products')
      .select('id', { count: 'exact', head: true })
      .limit(1);

    if (error) {
      return res.status(500).json({ ok: false });
    }

    lastPingTimestamp = now;

    return res.status(200).json({
      ok: true,
      cached: false,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(500).json({ ok: false });
  }
});

// ============================================================================
// SERVER-SIDE CACHED PRODUCT SEARCH INDEX (10-min in-memory + Vercel Edge CDN)
// Avoids hitting Supabase on every search keystroke
// ============================================================================
interface SearchIndexEntry {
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
  skuLower: string;
  nameLower: string;
  brandLower: string;
  categoryLower: string;
}

const SEARCH_INDEX_TTL_MS = 30 * 60 * 1000; // 30 minutes (explicitly invalidated on admin edits)
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let searchIndexCache: SearchIndexEntry[] = [];
let searchIndexLoadedAt = 0;
let searchIndexPromise: Promise<SearchIndexEntry[]> | null = null;
const catalogPageCache = new Map<string, { timestamp: number; payload: any }>();
const productByIdCache = new Map<string, { timestamp: number; product: any }>();

function invalidateSearchIndex() {
  searchIndexLoadedAt = 0;
  catalogPageCache.clear();
  productByIdCache.clear();
}

function getPublicSupabase(): SupabaseClient | null {
  const { supabaseUrl, anonKey, serviceRoleKey } = getSupabaseConfig();
  const key = anonKey || serviceRoleKey;
  if (!supabaseUrl || !key) return null;
  return createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const MCAT_DELIMITER = '||~mcat~||';

interface EncodedAdditionalCategory {
  id: string;
  category: string;
  subcategory: string;
}

function slugifySubToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizePrimarySub(primaryCategory: string, rawSub: unknown): string {
  const cleanSub = typeof rawSub === 'string' ? rawSub.trim().slice(0, 80) : '';
  if (!cleanSub) return '';
  if (primaryCategory && cleanSub.toLowerCase() === primaryCategory.trim().toLowerCase()) {
    return '';
  }
  return cleanSub;
}

function parseRawSubcategoryField(
  rawValue: unknown,
  primaryCategory = ''
): { primarySub: string; additional: EncodedAdditionalCategory[] } {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return { primarySub: '', additional: [] };
  }

  const delimIdx = rawValue.indexOf(MCAT_DELIMITER);
  const rawPrimary = delimIdx === -1 ? rawValue : rawValue.slice(0, delimIdx);
  const primarySub = normalizePrimarySub(primaryCategory, rawPrimary);

  if (delimIdx === -1) {
    return { primarySub, additional: [] };
  }

  const tail = rawValue.slice(delimIdx + MCAT_DELIMITER.length);
  const tokens = tail.split(';;').filter(Boolean);
  const additional: EncodedAdditionalCategory[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    const match = token.match(/^~cat~([a-zA-Z0-9_-]+)~([a-zA-Z0-9_-]+)~([^~]*)~([^~]*)$/);
    if (!match) continue;
    try {
      const id = match[1];
      const category = decodeURIComponent(match[3]).trim().slice(0, 80);
      const subcategory = normalizePrimarySub(category, decodeURIComponent(match[4]));
      if (!id || !category) continue;
      const key = `${id.toLowerCase()}::${subcategory.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      additional.push({ id, category, subcategory });
    } catch {
      // Skip malformed entry
    }
  }

  return { primarySub, additional };
}

function encodeSubcategoryField(
  primaryCategoryId: string,
  primaryCategoryName: string,
  primarySub: string,
  additional: EncodedAdditionalCategory[]
): string {
  const cleanPrimarySub = normalizePrimarySub(primaryCategoryName, primarySub);
  const seen = new Set<string>();
  if (primaryCategoryId) {
    seen.add(`${primaryCategoryId.toLowerCase()}::${cleanPrimarySub.toLowerCase()}`);
  }

  const encodedTokens: string[] = [];
  for (const item of additional) {
    const cleanId = String(item.id || '').trim();
    const cleanCat = String(item.category || '').trim().slice(0, 80);
    if (!cleanId || !/^[a-zA-Z0-9_-]+$/.test(cleanId) || !cleanCat) continue;
    const cleanSub = normalizePrimarySub(cleanCat, item.subcategory);
    const key = `${cleanId.toLowerCase()}::${cleanSub.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const subSlug = slugifySubToken(cleanSub);
    const subToken = subSlug ? `sub-${subSlug}` : 'main';
    encodedTokens.push(
      `~cat~${cleanId}~${subToken}~${encodeURIComponent(cleanCat)}~${encodeURIComponent(cleanSub)}`
    );
    if (encodedTokens.length >= 12) break;
  }

  if (encodedTokens.length === 0) {
    return cleanPrimarySub;
  }
  return `${cleanPrimarySub}${MCAT_DELIMITER}${encodedTokens.join(';;')}`;
}

function mapSupabaseProductRow(row: any) {
  const moq = row.wholesale_moq ?? 1;
  const wholesalePrice = Number(row.wholesale_price) || 0;
  const primaryCategory = row.categories?.name || 'Industrial Tools';
  const parsedCats = parseRawSubcategoryField(row.subcategory, primaryCategory);
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    brand: row.brand,
    category: primaryCategory,
    subcategory: parsedCats.primarySub,
    additionalCategories: parsedCats.additional.map((a) =>
      a.subcategory ? { category: a.category, subcategory: a.subcategory } : { category: a.category }
    ),
    retailPrice: Number(row.retail_price) || 0,
    wholesalePrice,
    wholesaleTiers: [
      { minQty: moq, pricePerUnit: wholesalePrice, discountPct: 15 },
      { minQty: moq * 3, pricePerUnit: wholesalePrice * 0.9, discountPct: 22 },
    ],
    wholesaleMoq: moq,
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
}

async function getSearchIndex(): Promise<SearchIndexEntry[]> {
  const now = Date.now();
  if (searchIndexCache.length > 0 && now - searchIndexLoadedAt < SEARCH_INDEX_TTL_MS) {
    return searchIndexCache;
  }

  // Single-flight deduplication so concurrent cold requests never stampede Supabase
  if (searchIndexPromise) {
    return searchIndexPromise;
  }

  searchIndexPromise = (async () => {
    const { supabaseUrl, anonKey, serviceRoleKey } = getSupabaseConfig();
    const key = anonKey || serviceRoleKey;
    if (!supabaseUrl || !key) {
      return searchIndexCache;
    }

    const client = createClient(supabaseUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const loaded: SearchIndexEntry[] = [];
    const pageSize = 1000;
    const maxRows = 15000;

    for (let offset = 0; offset < maxRows; offset += pageSize) {
      const { data, error } = await client
        .from('products')
        .select(`
          id,
          sku,
          name,
          brand,
          subcategory,
          retail_price,
          wholesale_price,
          wholesale_moq,
          image_url,
          stock_status,
          categories ( name )
        `)
        .eq('is_published', true)
        .order('sl_no', { ascending: true, nullsFirst: false })
        .range(offset, offset + pageSize - 1);

      if (error || !data || data.length === 0) {
        break;
      }

      for (const row of data as any[]) {
        const sku = String(row.sku || '').trim();
        const name = String(row.name || '').trim();
        const brand = String(row.brand || '').trim();
        const category = String(row.categories?.name || 'Industrial Tools').trim();
        const parsedCats = parseRawSubcategoryField(row.subcategory, category);
        const allCatSearchTerms = [
          category,
          parsedCats.primarySub,
          ...parsedCats.additional.flatMap((a) => [a.category, a.subcategory]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        loaded.push({
          id: row.id,
          sku,
          name,
          brand,
          category,
          retailPrice: Number(row.retail_price) || 0,
          wholesalePrice: Number(row.wholesale_price) || 0,
          wholesaleMoq: Number(row.wholesale_moq) || 1,
          image: row.image_url || '',
          stockStatus: row.stock_status || 'in-stock',
          skuLower: sku.toLowerCase(),
          nameLower: name.toLowerCase(),
          brandLower: brand.toLowerCase(),
          categoryLower: allCatSearchTerms,
        });
      }

      if (data.length < pageSize) {
        break;
      }
    }

    if (loaded.length > 0) {
      searchIndexCache = loaded;
      searchIndexLoadedAt = Date.now();
    }

    return searchIndexCache;
  })().finally(() => {
    searchIndexPromise = null;
  });

  return searchIndexPromise;
}

app.get('/api/products/search', async (req, res) => {
  try {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const trimmed = rawQuery.trim().slice(0, 80);
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : 8;

    // Edge cache responses on Vercel CDN for 5 minutes (stale-while-revalidate 10 minutes)
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

    if (trimmed.length < 2) {
      return res.json({ results: [], total: 0, cached: true });
    }

    const wasWarm = searchIndexCache.length > 0 && Date.now() - searchIndexLoadedAt < SEARCH_INDEX_TTL_MS;
    const index = await getSearchIndex();

    const qLower = trimmed.toLowerCase();
    const tokens = qLower.split(/\s+/).filter(Boolean);

    const scored: { item: SearchIndexEntry; score: number }[] = [];

    for (const item of index) {
      let score = 0;

      if (item.skuLower === qLower) {
        score = 100;
      } else if (item.skuLower.startsWith(qLower)) {
        score = 85;
      } else if (item.skuLower.includes(qLower)) {
        score = 70;
      } else if (item.nameLower.startsWith(qLower)) {
        score = 55;
      } else if (item.nameLower.includes(qLower)) {
        score = 45;
      } else if (item.brandLower.includes(qLower) || item.categoryLower.includes(qLower)) {
        score = 25;
      } else if (tokens.length > 1) {
        const haystack = `${item.skuLower} ${item.nameLower} ${item.brandLower} ${item.categoryLower}`;
        if (tokens.every((t) => haystack.includes(t))) {
          score = 35;
        }
      }

      if (score > 0) {
        scored.push({ item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    const results = scored.slice(0, limit).map(({ item }) => ({
      id: item.id,
      sku: item.sku,
      name: item.name,
      brand: item.brand,
      category: item.category,
      retailPrice: item.retailPrice,
      wholesalePrice: item.wholesalePrice,
      wholesaleMoq: item.wholesaleMoq,
      image: item.image,
      stockStatus: item.stockStatus,
    }));

    return res.json({
      results,
      total: scored.length,
      cached: wasWarm,
    });
  } catch (err: any) {
    return res.status(500).json({ results: [], total: 0, error: err?.message || 'Search failed' });
  }
});

interface SubcategoryRecord {
  id: string;
  name: string;
  description: string;
}

function parseSubcategoriesFromIconField(raw: unknown): SubcategoryRecord[] {
  if (typeof raw !== 'string' || !raw.startsWith('subs:')) return [];
  try {
    const parsed = JSON.parse(raw.slice(5));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s: any) => s && typeof s.name === 'string' && s.name.trim().length > 0)
      .map((s: any) => ({
        id:
          typeof s.id === 'string' && s.id.trim()
            ? s.id.trim()
            : `sub-${String(s.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`,
        name: String(s.name).trim().slice(0, 80),
        description: typeof s.description === 'string' ? s.description.trim().slice(0, 200) : '',
      }));
  } catch {
    return [];
  }
}

function serializeSubcategoriesToIconField(subs: SubcategoryRecord[]): string {
  return subs.length > 0 ? `subs:${JSON.stringify(subs)}` : '';
}

// Edge-cached catalog metadata (total published count + distinct brands + categories + subcategories)
app.get('/api/products/meta', async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    const [index, dbCatsResult] = await Promise.all([
      getSearchIndex(),
      (async () => {
        const client = getPublicSupabase();
        if (!client) return [];
        const { data } = await client
          .from('categories')
          .select('name, icon_name')
          .order('name', { ascending: true });
        return Array.isArray(data) ? data : [];
      })(),
    ]);

    const brandSet = new Set<string>();
    const categoryMap = new Map<string, string>();
    const subcategoriesByCategory: Record<string, string[]> = {};

    for (const row of dbCatsResult as any[]) {
      const name = String(row?.name || '').trim();
      if (name && name.toLowerCase() !== 'all categories') {
        categoryMap.set(name.toLowerCase(), name);
        const subs = parseSubcategoriesFromIconField(row?.icon_name);
        if (subs.length > 0) {
          subcategoriesByCategory[name] = subs.map((s) => s.name).sort((a, b) => a.localeCompare(b));
        }
      }
    }
    for (const item of index) {
      if (item.brand) brandSet.add(item.brand);
      if (item.category && item.category.toLowerCase() !== 'all categories') {
        if (!categoryMap.has(item.category.toLowerCase())) {
          categoryMap.set(item.category.toLowerCase(), item.category);
        }
      }
    }

    return res.json({
      totalCount: index.length,
      brands: ['All', ...Array.from(brandSet).sort()],
      categories: Array.from(categoryMap.values()).sort((a, b) => a.localeCompare(b)),
      subcategoriesByCategory,
    });
  } catch (err: any) {
    return res.status(500).json({
      totalCount: 0,
      brands: ['All'],
      categories: [],
      subcategoriesByCategory: {},
      error: err?.message,
    });
  }
});

// Edge-cached public paginated catalog (absorbs 95%+ of storefront reads on Vercel Edge CDN
// instead of burning Supabase Free Tier 5GB/month egress)
app.get('/api/products/catalog', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 100) : 'All Categories';
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().slice(0, 80) : 'All';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const allowedSorts = ['featured', 'price-asc', 'price-desc', 'power', 'brand-asc', 'brand-desc'];
    const sortBy = typeof req.query.sortBy === 'string' && allowedSorts.includes(req.query.sortBy) ? req.query.sortBy : 'featured';
    const rawPage = Number(req.query.page);
    const rawLimit = Number(req.query.limit);
    const page = Number.isFinite(rawPage) ? Math.min(500, Math.max(1, Math.floor(rawPage))) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(48, Math.max(1, Math.floor(rawLimit))) : 24;
    const offset = (page - 1) * limit;

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');

    const cacheKey = JSON.stringify({ category, brand, search: search.toLowerCase(), sortBy, page, limit });
    const cached = catalogPageCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CATALOG_CACHE_TTL_MS) {
      return res.json(cached.payload);
    }

    const client = getPublicSupabase();
    if (!client) {
      return res.status(500).json({ data: [], total: 0, page, limit, totalPages: 1, error: 'Supabase not configured' });
    }

    const hasCategoryFilter = Boolean(category && category !== 'All Categories');
    let matchedCategoryId: string | null = null;

    if (hasCategoryFilter) {
      const { data: catRows } = await client
        .from('categories')
        .select('id')
        .ilike('name', category)
        .limit(1);

      const candidateId = typeof catRows?.[0]?.id === 'string' ? catRows[0].id.trim() : '';
      if (!candidateId || !/^[a-zA-Z0-9_-]+$/.test(candidateId)) {
        const emptyPayload = { data: [], total: 0, page, limit, totalPages: 1 };
        catalogPageCache.set(cacheKey, { timestamp: Date.now(), payload: emptyPayload });
        return res.json(emptyPayload);
      }
      matchedCategoryId = candidateId;
    }

    let query = client
      .from('products')
      .select(
        `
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
        `,
        { count: 'exact' }
      )
      .eq('is_published', true);

    if (matchedCategoryId) {
      // Match products where this category is EITHER the primary category OR an additional category
      query = query.or(`category_id.eq.${matchedCategoryId},subcategory.ilike.%~cat~${matchedCategoryId}~%`);
    }

    if (brand && brand !== 'All') {
      query = query.eq('brand', brand);
    }

    if (search) {
      const s = search.replace(/[,()]/g, ' ').trim();
      if (s) {
        query = query.or(`name.ilike.%${s}%,sku.ilike.%${s}%,brand.ilike.%${s}%`);
      }
    }

    if (sortBy === 'price-asc') {
      query = query.order('retail_price', { ascending: true });
    } else if (sortBy === 'price-desc') {
      query = query.order('retail_price', { ascending: false });
    } else if (sortBy === 'power') {
      query = query.order('weight_kg', { ascending: false });
    } else if (sortBy === 'brand-asc') {
      query = query.order('brand', { ascending: true }).order('name', { ascending: true });
    } else if (sortBy === 'brand-desc') {
      query = query.order('brand', { ascending: false }).order('name', { ascending: true });
    } else {
      query = query.order('sl_no', { ascending: true, nullsFirst: false });
    }

    query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;
    if (error) {
      return res.status(500).json({ data: [], total: 0, page, limit, totalPages: 1, error: error.message });
    }

    const mapped = (data || []).map(mapSupabaseProductRow);
    const total = count ?? mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const payload = { data: mapped, total, page, limit, totalPages };

    if (catalogPageCache.size >= 60) {
      const oldestKey = catalogPageCache.keys().next().value;
      if (oldestKey) catalogPageCache.delete(oldestKey);
    }
    catalogPageCache.set(cacheKey, { timestamp: Date.now(), payload });

    return res.json(payload);
  } catch (err: any) {
    return res.status(500).json({ data: [], total: 0, page: 1, limit: 24, totalPages: 1, error: err?.message });
  }
});

// Edge-cached single product lookup by ID or SKU (for direct product links & search clicks)
app.get('/api/products/item/:id', async (req, res) => {
  try {
    const rawId = String(req.params.id || '').trim().slice(0, 100);
    if (!rawId) {
      return res.status(400).json({ product: null, error: 'Product ID is required' });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');

    const cached = productByIdCache.get(rawId);
    if (cached && Date.now() - cached.timestamp < CATALOG_CACHE_TTL_MS) {
      return res.json({ product: cached.product });
    }

    const client = getPublicSupabase();
    if (!client) {
      return res.status(500).json({ product: null, error: 'Supabase not configured' });
    }

    const selectCols = `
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
    `;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const { data, error } = isUuid
      ? await client.from('products').select(selectCols).eq('id', rawId).eq('is_published', true).limit(1)
      : await client.from('products').select(selectCols).ilike('sku', rawId).eq('is_published', true).limit(1);

    if (error || !data || data.length === 0) {
      return res.status(404).json({ product: null });
    }

    const product = mapSupabaseProductRow(data[0]);
    if (productByIdCache.size >= 200) {
      const oldestKey = productByIdCache.keys().next().value;
      if (oldestKey) productByIdCache.delete(oldestKey);
    }
    productByIdCache.set(rawId, { timestamp: Date.now(), product });

    return res.json({ product });
  } catch (err: any) {
    return res.status(500).json({ product: null, error: err?.message });
  }
});

// ============================================================================
// EDGE-CACHED PRODUCT IMAGE PROXY (/api/img)
// Strictly allowlisted to our configured Cloudinary cloud name (zero SSRF risk).
// Caches optimized WebP product images on Vercel Edge CDN (30 days) & browser
// Service Worker (1 year) so 100k views only hit Cloudinary once per image!
// ============================================================================
const edgeImageMemCache = new Map<string, { contentType: string; buffer: Buffer }>();
const MAX_EDGE_IMG_MEM_ITEMS = 40;
const MAX_EDGE_IMG_BYTES = 4 * 1024 * 1024; // 4 MB safety guard

app.get('/api/img', async (req, res) => {
  try {
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
    if (!cloudName || cloudName === 'demo' || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
      return res.status(404).end();
    }

    const rawPath = typeof req.query.p === 'string' ? req.query.p.trim() : '';
    // Strictly validate Cloudinary asset path: no traversal, no query injection, safe chars only
    if (
      !rawPath ||
      rawPath.length > 300 ||
      rawPath.includes('..') ||
      rawPath.startsWith('/') ||
      !/^[a-zA-Z0-9/_\-.+,]+$/.test(rawPath)
    ) {
      return res.status(400).end();
    }

    const firstSegment = rawPath.split('/')[0] || '';
    const hasTransform =
      firstSegment.includes('f_') ||
      firstSegment.includes('q_') ||
      firstSegment.includes('w_') ||
      firstSegment.includes('c_');

    const normalizedPath = hasTransform ? rawPath : `c_limit,w_1000,f_webp,q_auto:good/${rawPath}`;
    const cacheKey = `${cloudName}/${normalizedPath}`;

    const setImageHeaders = (contentType: string) => {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=2592000, stale-while-revalidate=86400, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    };

    const memHit = edgeImageMemCache.get(cacheKey);
    if (memHit) {
      setImageHeaders(memHit.contentType);
      return res.send(memHit.buffer);
    }

    const upstreamUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${normalizedPath}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    let upstreamRes: globalThis.Response;
    try {
      upstreamRes = await fetch(upstreamUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status === 404 ? 404 : 502).end();
    }

    const contentType = upstreamRes.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      return res.status(415).end();
    }

    const arrayBuf = await upstreamRes.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_EDGE_IMG_BYTES) {
      return res.status(413).end();
    }

    const buffer = Buffer.from(arrayBuf);
    if (edgeImageMemCache.size >= MAX_EDGE_IMG_MEM_ITEMS) {
      const oldestKey = edgeImageMemCache.keys().next().value;
      if (oldestKey) edgeImageMemCache.delete(oldestKey);
    }
    edgeImageMemCache.set(cacheKey, { contentType, buffer });

    setImageHeaders(contentType);
    return res.send(buffer);
  } catch {
    return res.status(502).end();
  }
});

// Check Admin Supabase Status
app.get('/api/admin/status', requireAdmin, async (_req, res) => {
  const { supabaseUrl, serviceRoleKey } = getSupabaseConfig();
  const hasServiceKey = Boolean(serviceRoleKey);
  const hasUrl = Boolean(supabaseUrl);
  const adminClient = getAdminSupabase();

  if (!adminClient) {
    return res.json({
      hasServiceKey,
      hasUrl,
      connected: false,
      message: hasServiceKey
        ? 'SUPABASE_URL is missing'
        : 'SUPABASE_SERVICE_ROLE_KEY not yet configured in server environment',
    });
  }

  try {
    const { data, error } = await adminClient
      .from('products')
      .select('id, sku')
      .limit(1);

    if (error) {
      return res.json({
        hasServiceKey: true,
        hasUrl: true,
        connected: false,
        error: error.message,
        message: 'Connected to Supabase, but tables might not be migrated yet. Run supabase/schema.sql in SQL Editor.',
      });
    }

    return res.json({
      hasServiceKey: true,
      hasUrl: true,
      connected: true,
      sampleCount: data?.length ?? 0,
      message: 'Server-side admin client active with service_role privileges',
    });
  } catch (err: any) {
    return res.json({
      hasServiceKey: true,
      hasUrl: true,
      connected: false,
      error: err.message,
    });
  }
});

// Verify Admin Status directly against Supabase using verified Bearer JWT
app.post('/api/admin/verify', async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ isAdmin: false, error: 'Supabase service role client not configured' });
  }

  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ isAdmin: false, error: 'Authentication required. Please sign in.' });
    }

    const { data: userData, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !userData?.user) {
      return res.status(401).json({ isAdmin: false, error: 'Invalid or expired session' });
    }

    const check = await isUserAdminInSupabase(adminClient, {
      id: userData.user.id,
      email: userData.user.email,
    });

    return res.json({
      isAdmin: check.isAdmin,
      role: check.role,
      is_admin: Boolean(check.is_admin),
    });
  } catch (err: any) {
    return res.status(500).json({ isAdmin: false, error: err.message });
  }
});

// Get all users from Supabase using service role
app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { data: profiles, error: pErr } = await adminClient
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (pErr) throw pErr;

    const sanitizedUsers = (profiles || []).map((p: any) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      phone: p.phone,
      company_name: p.company_name,
      role: p.role,
      is_admin: Boolean(p.is_admin === true || p.role === 'admin'),
      is_wholesale_verified: Boolean(p.is_wholesale_verified),
      created_at: p.created_at,
    }));

    return res.json({ users: sanitizedUsers });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Set user role (e.g. promote to admin, contractor, etc.)
app.post('/api/admin/set-role', requireAdmin, async (req, res) => {
  const { email, userId, role } = req.body || {};
  const allowedRoles = new Set(['admin', 'contractor', 'procurement_manager', 'retail']);
  if ((!email && !userId) || !role || !allowedRoles.has(role)) {
    return res.status(400).json({ error: 'Valid userId/email and role are required' });
  }

  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    let targetId = userId;
    if (!targetId && email) {
      const { data: prof } = await adminClient
        .from('profiles')
        .select('id')
        .eq('email', String(email).trim())
        .single();
      if (prof) targetId = prof.id;
    }

    const updatePayload: Record<string, any> = {
      role,
      is_wholesale_verified: role === 'admin' || role === 'contractor',
      updated_at: new Date().toISOString(),
    };

    let updatedProfile = null;
    try {
      const payloadWithIsAdmin = { ...updatePayload, is_admin: role === 'admin' };
      let query = adminClient.from('profiles').update(payloadWithIsAdmin);
      if (targetId) {
        query = query.eq('id', targetId);
      } else if (email) {
        query = query.eq('email', String(email).trim());
      }
      const { data, error } = await query.select('id, email, role, is_admin, is_wholesale_verified');
      if (error) throw error;
      updatedProfile = data?.[0];
    } catch {
      let fallbackQuery = adminClient.from('profiles').update(updatePayload);
      if (targetId) {
        fallbackQuery = fallbackQuery.eq('id', targetId);
      } else if (email) {
        fallbackQuery = fallbackQuery.eq('email', String(email).trim());
      }
      const { data, error: fErr } = await fallbackQuery.select('id, email, role, is_wholesale_verified');
      if (fErr) throw fErr;
      updatedProfile = data?.[0];
    }

    if (targetId) {
      await adminClient.auth.admin
        .updateUserById(targetId, { user_metadata: { role } })
        .catch((err) => console.warn('Auth metadata update non-critical warning:', err.message));
    }

    return res.json({
      success: true,
      profile: updatedProfile,
      message: `Role updated to ${role} successfully`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Bulk import products into Supabase using service role in batches
app.post('/api/admin/products/bulk-import', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { products } = req.body || {};
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ error: 'Array of products required for bulk import' });
    }

    const ensureCategories = async (
      categoryNames: string[]
    ): Promise<{ categoryMap: Map<string, string>; defaultCategoryId: string }> => {
      const { data: existing } = await adminClient.from('categories').select('id, name, slug');
      const categoryMap = new Map<string, string>();

      if (existing) {
        existing.forEach((c: any) => {
          categoryMap.set(c.name.toLowerCase().trim(), c.id);
          if (c.slug) categoryMap.set(c.slug.toLowerCase().trim(), c.id);
        });
      }

      const missingNames = new Set<string>();
      categoryNames.forEach((rawName) => {
        const clean = String(rawName || '').trim();
        if (clean && !categoryMap.has(clean.toLowerCase())) {
          missingNames.add(clean);
        }
      });

      if (categoryMap.size === 0 && missingNames.size === 0) {
        missingNames.add('Uncategorized');
      }

      if (missingNames.size > 0) {
        const newCategoryRows = Array.from(missingNames).map((name) => {
          const slug =
            name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
            `cat-${Math.random().toString(36).substring(2, 7)}`;
          return {
            id: `cat-${slug}`,
            name,
            slug,
            description: `${name} equipment & supplies`,
          };
        });

        const { data: inserted, error: insErr } = await adminClient
          .from('categories')
          .upsert(newCategoryRows, { onConflict: 'slug' })
          .select('id, name, slug');

        if (insErr) {
          console.warn('Category creation warning:', insErr.message);
        }

        if (inserted) {
          inserted.forEach((c: any) => {
            categoryMap.set(c.name.toLowerCase().trim(), c.id);
            if (c.slug) categoryMap.set(c.slug.toLowerCase().trim(), c.id);
          });
        }
      }

      let defaultCategoryId = Array.from(categoryMap.values())[0];
      if (!defaultCategoryId) {
        const { data: fallbackList } = await adminClient.from('categories').select('id').limit(1);
        if (fallbackList && fallbackList.length > 0) {
          defaultCategoryId = fallbackList[0].id;
        } else {
          const { data: emergency } = await adminClient
            .from('categories')
            .insert({
              id: 'cat-uncategorized',
              name: 'Uncategorized',
              slug: 'uncategorized',
              description: 'Uncategorized products',
            })
            .select('id')
            .single();
          if (emergency) {
            defaultCategoryId = emergency.id;
            categoryMap.set('uncategorized', defaultCategoryId);
          }
        }
      }

      return { categoryMap, defaultCategoryId };
    };

    const categoryNames = products.map((p: any) => String(p.category || '').trim()).filter(Boolean);
    const { categoryMap, defaultCategoryId } = await ensureCategories(categoryNames);

    const rowsToUpsert = products.map((product: any) => {
      const catName = String(product.category || '').toLowerCase().trim();
      const categoryId = (catName ? categoryMap.get(catName) : undefined) || defaultCategoryId;
      const safeImage = sanitizeImageUrl(product.image);
      const safeGallery = Array.isArray(product.galleryImages)
        ? product.galleryImages.map(sanitizeImageUrl).filter(Boolean)
        : safeImage
        ? [safeImage]
        : [];

      return {
        sku: String(product.sku || '').trim().toUpperCase(),
        name: String(product.name || '').trim(),
        brand: product.brand || 'INGCO',
        category_id: categoryId,
        subcategory: normalizePrimarySub(String(product.category || ''), product.subcategory),
        retail_price: Number(product.retailPrice) || 0,
        wholesale_price: Number(product.wholesalePrice) || Math.round((Number(product.retailPrice) || 0) * 0.85),
        wholesale_moq: Number(product.wholesaleMoq) || 1,
        inventory_count: Number(product.inventoryCount) || 25,
        stock_status: product.stockStatus || 'in-stock',
        depot_location: 'Central Depot - Spintex',
        image_url: safeImage,
        gallery_images: safeGallery,
        short_description: product.shortDescription || '',
        full_description: product.fullDescription || '',
        key_features: product.keyFeatures || ['Industrial Grade', 'Commercial Warranty'],
        specs: product.specs || [],
        certifications: ['CE', 'ISO 9001'],
        warranty: '1-Year Commercial Warranty',
        is_published: true,
        updated_at: new Date().toISOString(),
      };
    });

    let totalInserted = 0;
    const batchSize = 100;
    for (let i = 0; i < rowsToUpsert.length; i += batchSize) {
      const batch = rowsToUpsert.slice(i, i + batchSize);
      const { data, error } = await adminClient
        .from('products')
        .upsert(batch, { onConflict: 'sku' })
        .select('id');

      if (error) {
        console.warn(`Batch ${i / batchSize + 1} upsert error:`, error.message);
      } else if (data) {
        totalInserted += data.length;
      }
    }

    invalidateSearchIndex();

    return res.json({
      success: true,
      count: totalInserted,
      message: `Successfully imported and synced ${totalInserted} products to Supabase catalog!`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Upsert/Save Product to Supabase using service role
app.post('/api/admin/product/save', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { product } = req.body || {};
    if (!product || !product.sku || !product.name) {
      return res.status(400).json({ error: 'Product SKU and name are required' });
    }

    // Resolve category strictly from submitted category or existing Supabase category (no demo defaults)
    let catName = String(product.category || '').trim().slice(0, 80);
    let categoryId: string | undefined;

    if (catName && catName.toLowerCase() !== 'all categories') {
      const { data: existingCats } = await adminClient.from('categories').select('id, name').ilike('name', catName).limit(1);
      categoryId = existingCats?.[0]?.id;
      if (!categoryId) {
        const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `cat-${Date.now()}`;
        const { data: newCat } = await adminClient
          .from('categories')
          .upsert({ id: `cat-${slug}`, name: catName, slug, description: `${catName} products` }, { onConflict: 'slug' })
          .select('id')
          .single();
        categoryId = newCat?.id;
      }
    }

    if (!categoryId) {
      const { data: fallbackCat } = await adminClient.from('categories').select('id, name').order('name', { ascending: true }).limit(1);
      categoryId = fallbackCat?.[0]?.id;
      if (!catName && fallbackCat?.[0]?.name) {
        catName = fallbackCat[0].name;
      }
    }

    if (!categoryId) {
      return res.status(400).json({ error: 'Please create a category in the Categories tab before adding products.' });
    }

    const safePrimaryInput = sanitizeImageUrl(product.image);
    const galleryImages = Array.isArray(product.galleryImages)
      ? product.galleryImages.map(sanitizeImageUrl).filter(Boolean)
      : safePrimaryInput
      ? [safePrimaryInput]
      : [];

    const primaryImage = safePrimaryInput || galleryImages[0] || '';

    // Resolve optional additional categories/subcategories (max 12 per product)
    const rawAdditional = Array.isArray(product.additionalCategories) ? product.additionalCategories : [];
    const resolvedAdditional: EncodedAdditionalCategory[] = [];
    for (const entry of rawAdditional.slice(0, 12)) {
      const extraCatName = typeof entry?.category === 'string' ? entry.category.trim().slice(0, 80) : '';
      if (!extraCatName || extraCatName.toLowerCase() === 'all categories') continue;
      const extraCatId = await resolveOrCreateCategoryId(adminClient, extraCatName);
      if (!extraCatId) continue;
      const extraSubName = normalizePrimarySub(extraCatName, entry?.subcategory);
      resolvedAdditional.push({
        id: extraCatId,
        category: extraCatName,
        subcategory: extraSubName,
      });
    }

    const encodedSubcategory = encodeSubcategoryField(
      String(categoryId || ''),
      catName,
      normalizePrimarySub(catName, product.subcategory),
      resolvedAdditional
    );

    const rowPayload: Record<string, any> = {
      sku: String(product.sku).trim().toUpperCase(),
      name: String(product.name).trim(),
      brand: String(product.brand || 'TOTAL').trim(),
      category_id: categoryId,
      subcategory: encodedSubcategory,
      retail_price: Number(product.retailPrice) || 0,
      wholesale_price: Number(product.wholesalePrice) || 0,
      wholesale_moq: Math.max(1, Number(product.wholesaleMoq) || 1),
      inventory_count: Math.max(0, Number(product.inventoryCount) || 0),
      stock_status: product.stockStatus || 'in-stock',
      depot_location: product.depotLocation || 'Central Depot - Spintex',
      image_url: primaryImage,
      gallery_images: galleryImages,
      short_description: product.shortDescription || '',
      full_description: product.fullDescription || '',
      key_features: Array.isArray(product.keyFeatures)
        ? product.keyFeatures.filter((f: unknown) => typeof f === 'string' && f.trim() !== '')
        : ['Industrial Grade', 'Commercial Warranty'],
      specs: Array.isArray(product.specs) ? product.specs.filter((s: any) => s && s.label && s.value) : [],
      certifications: Array.isArray(product.certifications) ? product.certifications : ['CE', 'ISO 9001'],
      warranty: product.warranty || '1-Year Commercial Warranty',
      lead_time_days: Math.max(0, Number(product.leadTimeDays) || 1),
      weight_kg: Number(product.weightKg) || 0,
      is_popular: Boolean(product.isPopular),
      is_published: true,
      updated_at: new Date().toISOString(),
    };

    const isExistingDbProduct = Boolean(
      product.id &&
        typeof product.id === 'string' &&
        !product.id.startsWith('prod-user-') &&
        !product.id.startsWith('prod-csv-')
    );

    let savedData;
    if (isExistingDbProduct) {
      const { data, error } = await adminClient
        .from('products')
        .update(rowPayload)
        .eq('id', product.id)
        .select();

      if (error) throw error;
      if (data && data.length > 0) {
        savedData = data[0];
      }
    }

    if (!savedData) {
      const { data, error } = await adminClient
        .from('products')
        .upsert(rowPayload, { onConflict: 'sku' })
        .select();

      if (error) throw error;
      savedData = data?.[0];
    }

    invalidateSearchIndex();

    return res.json({ success: true, product: savedData });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete single product from Supabase products table
app.post('/api/admin/product/delete', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { id, sku } = req.body || {};
    if (!id && !sku) {
      return res.status(400).json({ error: 'Product id or sku is required' });
    }

    let query = adminClient.from('products').delete();
    if (id) {
      query = query.eq('id', id);
    } else {
      query = query.eq('sku', String(sku).trim().toUpperCase());
    }

    const { data, error } = await query.select('id, sku');
    if (error) throw error;

    invalidateSearchIndex();

    return res.json({ success: true, deletedCount: data?.length ?? 0 });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function resolveOrCreateCategoryId(adminClient: SupabaseClient, rawCategoryName: string): Promise<string | null> {
  const catName = rawCategoryName.trim().slice(0, 80);
  if (!catName) return null;

  const { data: existingCats } = await adminClient
    .from('categories')
    .select('id, name')
    .ilike('name', catName)
    .limit(1);

  if (existingCats && existingCats.length > 0) {
    return existingCats[0].id;
  }

  const slug =
    catName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `cat-${Date.now()}`;

  const { data: newCat, error } = await adminClient
    .from('categories')
    .upsert({ id: `cat-${slug}`, name: catName, slug, description: `${catName} products` }, { onConflict: 'slug' })
    .select('id')
    .single();

  if (error) {
    const { data: bySlug } = await adminClient.from('categories').select('id').eq('slug', slug).limit(1);
    return bySlug?.[0]?.id || null;
  }

  return newCat?.id || null;
}

// Classify one or multiple products:
// - mode = 'set-primary' (default): updates primary category & optional subcategory while preserving existing additional categories (unless additionalCategories is explicitly passed)
// - mode = 'add-additional': adds target category (and optional subcategory) as an additional category on each product without removing its primary category
// - mode = 'remove-additional': removes target category/subcategory from each product's additional categories
app.post('/api/admin/products/classify', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { productIds, category, subcategory, mode, additionalCategories } = req.body || {};
    const classifyMode: 'set-primary' | 'add-additional' | 'remove-additional' =
      mode === 'add-additional' || mode === 'remove-additional' ? mode : 'set-primary';

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ error: 'At least one product ID is required' });
    }
    if (productIds.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 products per classify request' });
    }
    const cleanCategory = typeof category === 'string' ? category.trim().slice(0, 80) : '';
    if (!cleanCategory || cleanCategory === 'All Categories') {
      return res.status(400).json({ error: 'A valid target category is required' });
    }

    const cleanSubcategory = normalizePrimarySub(cleanCategory, subcategory);

    const cleanIds = productIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'Valid product IDs are required' });
    }

    const categoryId = await resolveOrCreateCategoryId(adminClient, cleanCategory);
    if (!categoryId) {
      return res.status(500).json({ error: 'Failed to resolve target category in Supabase' });
    }

    // Fetch existing rows so we preserve/update additionalCategories cleanly without data loss
    const { data: existingRows, error: fetchErr } = await adminClient
      .from('products')
      .select('id, category_id, subcategory, categories ( name )')
      .in('id', cleanIds);

    if (fetchErr) throw fetchErr;
    const rows = Array.isArray(existingRows) ? existingRows : [];
    const nowIso = new Date().toISOString();

    // Pre-resolve explicit additionalCategories list if provided
    let explicitAdditional: EncodedAdditionalCategory[] | null = null;
    if (Array.isArray(additionalCategories)) {
      explicitAdditional = [];
      for (const entry of additionalCategories.slice(0, 12)) {
        const extraCatName = typeof entry?.category === 'string' ? entry.category.trim().slice(0, 80) : '';
        if (!extraCatName || extraCatName.toLowerCase() === 'all categories') continue;
        const extraCatId = await resolveOrCreateCategoryId(adminClient, extraCatName);
        if (!extraCatId) continue;
        explicitAdditional.push({
          id: extraCatId,
          category: extraCatName,
          subcategory: normalizePrimarySub(extraCatName, entry?.subcategory),
        });
      }
    }

    let updatedCount = 0;
    const updatedProducts: Record<string, { category: string; subcategory: string; additionalCategories: { category: string; subcategory?: string }[] }> = {};

    for (const row of rows as any[]) {
      const currentPrimaryCatName = String(row.categories?.name || '').trim();
      const currentPrimaryCatId = String(row.category_id || '').trim();
      const parsed = parseRawSubcategoryField(row.subcategory, currentPrimaryCatName);

      let nextPrimaryCatId = currentPrimaryCatId;
      let nextPrimaryCatName = currentPrimaryCatName;
      let nextPrimarySub = parsed.primarySub;
      let nextAdditional = [...parsed.additional];

      if (classifyMode === 'set-primary') {
        nextPrimaryCatId = categoryId;
        nextPrimaryCatName = cleanCategory;
        nextPrimarySub = cleanSubcategory;
        if (explicitAdditional !== null) {
          nextAdditional = explicitAdditional;
        }
      } else if (classifyMode === 'add-additional') {
        const isSameAsPrimary =
          currentPrimaryCatId.toLowerCase() === categoryId.toLowerCase() &&
          parsed.primarySub.toLowerCase() === cleanSubcategory.toLowerCase();
        if (!isSameAsPrimary) {
          nextAdditional.push({
            id: categoryId,
            category: cleanCategory,
            subcategory: cleanSubcategory,
          });
        }
      } else if (classifyMode === 'remove-additional') {
        nextAdditional = nextAdditional.filter(
          (a) =>
            !(
              (a.id.toLowerCase() === categoryId.toLowerCase() || a.category.toLowerCase() === cleanCategory.toLowerCase()) &&
              a.subcategory.toLowerCase() === cleanSubcategory.toLowerCase()
            )
        );
      }

      const encodedSub = encodeSubcategoryField(
        nextPrimaryCatId,
        nextPrimaryCatName,
        nextPrimarySub,
        nextAdditional
      );

      const { error: updErr } = await adminClient
        .from('products')
        .update({
          category_id: nextPrimaryCatId,
          subcategory: encodedSub,
          updated_at: nowIso,
        })
        .eq('id', row.id);

      if (updErr) throw updErr;
      updatedCount += 1;

      const reparsed = parseRawSubcategoryField(encodedSub, nextPrimaryCatName);
      updatedProducts[row.id] = {
        category: nextPrimaryCatName,
        subcategory: reparsed.primarySub,
        additionalCategories: reparsed.additional.map((a) =>
          a.subcategory ? { category: a.category, subcategory: a.subcategory } : { category: a.category }
        ),
      };
    }

    invalidateSearchIndex();

    return res.json({
      success: true,
      mode: classifyMode,
      updatedCount,
      category: cleanCategory,
      subcategory: cleanSubcategory,
      categoryId,
      updatedProducts,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// List all main categories + their subcategories with live product counts (includes primary + additional assignments)
app.get('/api/admin/categories', requireAdmin, async (_req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { data: cats, error: catErr } = await adminClient
      .from('categories')
      .select('id, name, slug, description, icon_name, created_at')
      .order('name', { ascending: true });

    if (catErr) throw catErr;

    const categoryRows = Array.isArray(cats) ? cats : [];
    const enriched = await Promise.all(
      categoryRows.map(async (c: any) => {
        const safeCatId = /^[a-zA-Z0-9_-]+$/.test(String(c.id || '')) ? String(c.id) : '';
        const subs = parseSubcategoriesFromIconField(c.icon_name);

        const { count } = safeCatId
          ? await adminClient
              .from('products')
              .select('id', { count: 'exact', head: true })
              .or(`category_id.eq.${safeCatId},subcategory.ilike.%~cat~${safeCatId}~%`)
          : await adminClient
              .from('products')
              .select('id', { count: 'exact', head: true })
              .eq('category_id', c.id);

        // Count subcategory membership accurately across primary & additional assignments
        let subCountsMap = new Map<string, number>();
        if (subs.length > 0 && safeCatId) {
          const { data: assignedRows } = await adminClient
            .from('products')
            .select('category_id, subcategory')
            .or(`category_id.eq.${safeCatId},subcategory.ilike.%~cat~${safeCatId}~%`);

          for (const row of (assignedRows || []) as any[]) {
            const parsed = parseRawSubcategoryField(row.subcategory, c.name);
            const matchedSubsForRow = new Set<string>();
            if (row.category_id === c.id && parsed.primarySub) {
              matchedSubsForRow.add(parsed.primarySub.toLowerCase());
            }
            for (const extra of parsed.additional) {
              if (extra.id === c.id && extra.subcategory) {
                matchedSubsForRow.add(extra.subcategory.toLowerCase());
              }
            }
            for (const subLower of matchedSubsForRow) {
              subCountsMap.set(subLower, (subCountsMap.get(subLower) || 0) + 1);
            }
          }
        }

        const subWithCounts = subs.map((sub) => ({
          ...sub,
          productCount: subCountsMap.get(sub.name.toLowerCase()) || 0,
        }));

        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description || '',
          created_at: c.created_at,
          productCount: count ?? 0,
          subcategories: subWithCounts.sort((a, b) => a.name.localeCompare(b.name)),
        };
      })
    );

    return res.json({ success: true, categories: enriched });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create a new main product category in Supabase (Admin only)
app.post('/api/admin/categories', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawDescription = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({ error: 'Category name must be between 2 and 80 characters.' });
    }
    if (rawName.toLowerCase() === 'all categories') {
      return res.status(400).json({ error: '"All Categories" is a reserved label.' });
    }

    const slug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!slug) {
      return res.status(400).json({ error: 'Category name must include letters or numbers.' });
    }

    const { data: existingByName } = await adminClient
      .from('categories')
      .select('id, name')
      .ilike('name', rawName)
      .limit(1);

    if (existingByName && existingByName.length > 0) {
      return res.status(409).json({ error: `Category "${existingByName[0].name}" already exists.` });
    }

    const { data: existingBySlug } = await adminClient
      .from('categories')
      .select('id, name')
      .eq('slug', slug)
      .limit(1);

    if (existingBySlug && existingBySlug.length > 0) {
      return res.status(409).json({ error: `A category with a matching slug ("${existingBySlug[0].name}") already exists.` });
    }

    const safeDescription = (rawDescription || `${rawName} products`).slice(0, 300);

    const { data: created, error: insertErr } = await adminClient
      .from('categories')
      .insert({
        id: `cat-${slug}`,
        name: rawName,
        slug,
        description: safeDescription,
      })
      .select('id, name, slug, description, created_at')
      .single();

    if (insertErr) throw insertErr;

    invalidateSearchIndex();

    return res.status(201).json({
      success: true,
      category: {
        ...created,
        productCount: 0,
        subcategories: [],
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Edit an existing main category's name and/or description (Admin only)
app.put('/api/admin/categories/:id', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const categoryId = String(req.params.id || '').trim();
    if (!categoryId || categoryId.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(categoryId)) {
      return res.status(400).json({ error: 'Valid category ID is required.' });
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawDescription = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({ error: 'Category name must be between 2 and 80 characters.' });
    }
    if (rawName.toLowerCase() === 'all categories') {
      return res.status(400).json({ error: '"All Categories" is a reserved label.' });
    }

    const slug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!slug) {
      return res.status(400).json({ error: 'Category name must include letters or numbers.' });
    }

    const { data: currentRow, error: fetchErr } = await adminClient
      .from('categories')
      .select('id, name, slug')
      .eq('id', categoryId)
      .single();

    if (fetchErr || !currentRow) {
      return res.status(404).json({ error: 'Category not found.' });
    }

    const { data: dupByName } = await adminClient
      .from('categories')
      .select('id, name')
      .ilike('name', rawName)
      .neq('id', categoryId)
      .limit(1);

    if (dupByName && dupByName.length > 0) {
      return res.status(409).json({ error: `Another category named "${dupByName[0].name}" already exists.` });
    }

    const { data: dupBySlug } = await adminClient
      .from('categories')
      .select('id, name')
      .eq('slug', slug)
      .neq('id', categoryId)
      .limit(1);

    if (dupBySlug && dupBySlug.length > 0) {
      return res.status(409).json({ error: `Another category with matching slug ("${dupBySlug[0].name}") already exists.` });
    }

    const safeDescription = (rawDescription || `${rawName} products`).slice(0, 300);

    const { data: updated, error: updateErr } = await adminClient
      .from('categories')
      .update({
        name: rawName,
        slug,
        description: safeDescription,
      })
      .eq('id', categoryId)
      .select('id, name, slug, description, icon_name, created_at')
      .single();

    if (updateErr) throw updateErr;

    // Also update display name inside any product that lists this category as an additional category
    if (currentRow.name !== rawName) {
      const { data: extraTaggedRows } = await adminClient
        .from('products')
        .select('id, category_id, subcategory, categories ( name )')
        .ilike('subcategory', `%~cat~${categoryId}~%`);

      const nowIso = new Date().toISOString();
      for (const row of (extraTaggedRows || []) as any[]) {
        const primaryCatName = String(row.categories?.name || '').trim();
        const parsed = parseRawSubcategoryField(row.subcategory, primaryCatName);
        const updatedAdditional = parsed.additional.map((a) =>
          a.id === categoryId ? { ...a, category: rawName } : a
        );
        const nextEncoded = encodeSubcategoryField(
          String(row.category_id || ''),
          primaryCatName,
          parsed.primarySub,
          updatedAdditional
        );
        await adminClient
          .from('products')
          .update({ subcategory: nextEncoded, updated_at: nowIso })
          .eq('id', row.id);
      }
    }

    invalidateSearchIndex();

    return res.json({
      success: true,
      category: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        description: updated.description || '',
        created_at: updated.created_at,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete an empty main category from Supabase (Admin only)
app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const categoryId = String(req.params.id || '').trim();
    if (!categoryId || categoryId.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(categoryId)) {
      return res.status(400).json({ error: 'Valid category ID is required.' });
    }

    const { count, error: countErr } = await adminClient
      .from('products')
      .select('id', { count: 'exact', head: true })
      .or(`category_id.eq.${categoryId},subcategory.ilike.%~cat~${categoryId}~%`);

    if (countErr) throw countErr;

    if ((count ?? 0) > 0) {
      return res.status(400).json({
        error: `Cannot delete this category while ${count} product${count === 1 ? '' : 's'} are still assigned to it. Reclassify those products first.`,
      });
    }

    const { error: delErr } = await adminClient
      .from('categories')
      .delete()
      .eq('id', categoryId);

    if (delErr) throw delErr;

    invalidateSearchIndex();

    return res.json({ success: true, deletedId: categoryId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create a subcategory under a main category (Admin only)
app.post('/api/admin/categories/:id/subcategories', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const parentId = String(req.params.id || '').trim();
    if (!parentId || parentId.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(parentId)) {
      return res.status(400).json({ error: 'Valid main category ID is required.' });
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawDescription = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';

    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({ error: 'Subcategory name must be between 2 and 80 characters.' });
    }

    const subSlug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!subSlug) {
      return res.status(400).json({ error: 'Subcategory name must include letters or numbers.' });
    }

    const { data: parentRow, error: fetchErr } = await adminClient
      .from('categories')
      .select('id, name, icon_name')
      .eq('id', parentId)
      .single();

    if (fetchErr || !parentRow) {
      return res.status(404).json({ error: 'Main category not found.' });
    }

    const currentSubs = parseSubcategoriesFromIconField(parentRow.icon_name);
    if (currentSubs.length >= 50) {
      return res.status(400).json({ error: 'Maximum 50 subcategories per main category.' });
    }

    if (currentSubs.some((s) => s.name.toLowerCase() === rawName.toLowerCase())) {
      return res.status(409).json({ error: `Subcategory "${rawName}" already exists under ${parentRow.name}.` });
    }

    const newSub: SubcategoryRecord = {
      id: `sub-${subSlug}-${Date.now().toString(36).slice(-4)}`,
      name: rawName,
      description: rawDescription,
    };

    const nextSubs = [...currentSubs, newSub];
    const { error: updateErr } = await adminClient
      .from('categories')
      .update({ icon_name: serializeSubcategoriesToIconField(nextSubs) })
      .eq('id', parentId);

    if (updateErr) throw updateErr;

    invalidateSearchIndex();

    return res.status(201).json({
      success: true,
      subcategory: { ...newSub, productCount: 0 },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Edit an existing subcategory under a main category (Admin only)
app.put('/api/admin/categories/:id/subcategories/:subId', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const parentId = String(req.params.id || '').trim();
    const subId = String(req.params.subId || '').trim();
    if (
      !parentId ||
      !subId ||
      parentId.length > 120 ||
      subId.length > 120 ||
      !/^[a-zA-Z0-9_-]+$/.test(parentId) ||
      !/^[a-zA-Z0-9_-]+$/.test(subId)
    ) {
      return res.status(400).json({ error: 'Valid category and subcategory IDs are required.' });
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawDescription = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';

    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({ error: 'Subcategory name must be between 2 and 80 characters.' });
    }

    const { data: parentRow, error: fetchErr } = await adminClient
      .from('categories')
      .select('id, name, icon_name')
      .eq('id', parentId)
      .single();

    if (fetchErr || !parentRow) {
      return res.status(404).json({ error: 'Main category not found.' });
    }

    const currentSubs = parseSubcategoriesFromIconField(parentRow.icon_name);
    const targetIdx = currentSubs.findIndex((s) => s.id === subId);
    if (targetIdx === -1) {
      return res.status(404).json({ error: 'Subcategory not found.' });
    }

    if (currentSubs.some((s, i) => i !== targetIdx && s.name.toLowerCase() === rawName.toLowerCase())) {
      return res.status(409).json({ error: `Subcategory "${rawName}" already exists under ${parentRow.name}.` });
    }

    const oldName = currentSubs[targetIdx].name;
    const updatedSub: SubcategoryRecord = {
      id: subId,
      name: rawName,
      description: rawDescription,
    };
    const nextSubs = currentSubs.map((s, i) => (i === targetIdx ? updatedSub : s));

    const { error: updateErr } = await adminClient
      .from('categories')
      .update({ icon_name: serializeSubcategoriesToIconField(nextSubs) })
      .eq('id', parentId);

    if (updateErr) throw updateErr;

    // Keep all products assigned to the renamed subcategory in sync (preserving any additional categories)
    if (oldName.toLowerCase() !== rawName.toLowerCase()) {
      const { data: affectedRows } = await adminClient
        .from('products')
        .select('id, category_id, subcategory, categories ( name )')
        .or(`category_id.eq.${parentId},subcategory.ilike.%~cat~${parentId}~%`);

      const nowIso = new Date().toISOString();
      for (const row of (affectedRows || []) as any[]) {
        const primaryCatName = String(row.categories?.name || '').trim();
        const parsed = parseRawSubcategoryField(row.subcategory, primaryCatName);
        let changed = false;

        let nextPrimarySub = parsed.primarySub;
        if (row.category_id === parentId && parsed.primarySub.toLowerCase() === oldName.toLowerCase()) {
          nextPrimarySub = rawName;
          changed = true;
        }

        const nextAdditional = parsed.additional.map((a) => {
          if (a.id === parentId && a.subcategory.toLowerCase() === oldName.toLowerCase()) {
            changed = true;
            return { ...a, subcategory: rawName };
          }
          return a;
        });

        if (changed) {
          const nextEncoded = encodeSubcategoryField(
            String(row.category_id || ''),
            primaryCatName,
            nextPrimarySub,
            nextAdditional
          );
          await adminClient
            .from('products')
            .update({ subcategory: nextEncoded, updated_at: nowIso })
            .eq('id', row.id);
        }
      }
    }

    invalidateSearchIndex();

    return res.json({ success: true, subcategory: updatedSub });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete a subcategory under a main category (Admin only; products stay safely in their main category)
app.delete('/api/admin/categories/:id/subcategories/:subId', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const parentId = String(req.params.id || '').trim();
    const subId = String(req.params.subId || '').trim();
    if (
      !parentId ||
      !subId ||
      parentId.length > 120 ||
      subId.length > 120 ||
      !/^[a-zA-Z0-9_-]+$/.test(parentId) ||
      !/^[a-zA-Z0-9_-]+$/.test(subId)
    ) {
      return res.status(400).json({ error: 'Valid category and subcategory IDs are required.' });
    }

    const { data: parentRow, error: fetchErr } = await adminClient
      .from('categories')
      .select('id, name, icon_name')
      .eq('id', parentId)
      .single();

    if (fetchErr || !parentRow) {
      return res.status(404).json({ error: 'Main category not found.' });
    }

    const currentSubs = parseSubcategoriesFromIconField(parentRow.icon_name);
    const targetSub = currentSubs.find((s) => s.id === subId);
    if (!targetSub) {
      return res.status(404).json({ error: 'Subcategory not found.' });
    }

    const nextSubs = currentSubs.filter((s) => s.id !== subId);
    const { error: updateErr } = await adminClient
      .from('categories')
      .update({ icon_name: serializeSubcategoriesToIconField(nextSubs) })
      .eq('id', parentId);

    if (updateErr) throw updateErr;

    // Clear the deleted subcategory label on assigned products (preserving additional categories)
    const { data: affectedRows } = await adminClient
      .from('products')
      .select('id, category_id, subcategory, categories ( name )')
      .or(`category_id.eq.${parentId},subcategory.ilike.%~cat~${parentId}~%`);

    const nowIso = new Date().toISOString();
    for (const row of (affectedRows || []) as any[]) {
      const primaryCatName = String(row.categories?.name || '').trim();
      const parsed = parseRawSubcategoryField(row.subcategory, primaryCatName);
      let changed = false;

      let nextPrimarySub = parsed.primarySub;
      if (row.category_id === parentId && parsed.primarySub.toLowerCase() === targetSub.name.toLowerCase()) {
        nextPrimarySub = '';
        changed = true;
      }

      const nextAdditional = parsed.additional.map((a) => {
        if (a.id === parentId && a.subcategory.toLowerCase() === targetSub.name.toLowerCase()) {
          changed = true;
          return { ...a, subcategory: '' };
        }
        return a;
      });

      if (changed) {
        const nextEncoded = encodeSubcategoryField(
          String(row.category_id || ''),
          primaryCatName,
          nextPrimarySub,
          nextAdditional
        );
        await adminClient
          .from('products')
          .update({ subcategory: nextEncoded, updated_at: nowIso })
          .eq('id', row.id);
      }
    }

    invalidateSearchIndex();

    return res.json({ success: true, deletedSubId: subId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Prune empty/unused categories (0 primary and 0 additional product assignments) while maintaining all actual assignments
app.post('/api/admin/categories/prune-empty', requireAdmin, async (_req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { data: cats, error: catErr } = await adminClient
      .from('categories')
      .select('id, name')
      .order('name', { ascending: true });

    if (catErr) throw catErr;

    const rows = Array.isArray(cats) ? cats : [];
    const emptyIds: string[] = [];
    const deletedNames: string[] = [];

    for (const c of rows as any[]) {
      const safeId = /^[a-zA-Z0-9_-]+$/.test(String(c.id || '')) ? String(c.id) : '';
      if (!safeId) continue;

      const { count, error: countErr } = await adminClient
        .from('products')
        .select('id', { count: 'exact', head: true })
        .or(`category_id.eq.${safeId},subcategory.ilike.%~cat~${safeId}~%`);

      if (countErr) throw countErr;
      if ((count ?? 0) === 0) {
        emptyIds.push(safeId);
        deletedNames.push(String(c.name || safeId));
      }
    }

    if (emptyIds.length > 0) {
      const { error: delErr } = await adminClient.from('categories').delete().in('id', emptyIds);
      if (delErr) throw delErr;
      invalidateSearchIndex();
    }

    return res.json({
      success: true,
      deletedCount: emptyIds.length,
      deletedNames,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// ORDERS & RFQ LIFECYCLE API (Customer Placement, Live Tracking, Admin Confirmation)
// ============================================================================
const ORDMETA_DELIMITER = '||~ordmeta~||';
const EPHEMERAL_ORDER_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

const ALLOWED_ORDER_STATUSES = new Set([
  'pending_review',
  'confirmed',
  'engineer_assigned',
  'quote_ready',
  'paid',
  'processing',
  'approved',
  'dispatched',
  'delivered',
  'cancelled',
]);

const ALLOWED_PAYMENT_STATUSES = new Set(['unpaid', 'partial', 'paid', 'refunded']);

interface OrderStoredMeta {
  orderStatus?: string;
  paymentStatus?: string;
  amountPaid?: string;
  confirmedAt?: string;
  paidAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  adminNote?: string;
  updatedBy?: string;
  updatedAt?: string;
}

// Use a dedicated secret for guest tracking tokens. Never reuse the Supabase service role key.
// Without ORDER_TRACK_SECRET, tokens use a per-process secret and stop working after a restart.
const ORDER_TRACK_SECRET_FROM_ENV = process.env.ORDER_TRACK_SECRET || '';
if (!ORDER_TRACK_SECRET_FROM_ENV) {
  console.warn('ORDER_TRACK_SECRET is not set; guest order tracking tokens will reset on restart.');
}

function getOrderHmacSecret(): string {
  return ORDER_TRACK_SECRET_FROM_ENV || EPHEMERAL_ORDER_HMAC_SECRET;
}

function signOrderTrackToken(orderId: string, referenceNumber: string): string {
  return crypto
    .createHmac('sha256', getOrderHmacSecret())
    .update(`${orderId}:${referenceNumber}`)
    .digest('hex');
}

function verifyOrderTrackToken(orderId: string, referenceNumber: string, token: string): boolean {
  if (!orderId || !referenceNumber || !token || typeof token !== 'string') return false;
  const expected = signOrderTrackToken(orderId, referenceNumber);
  if (token.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(token, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

// Amount paid so far. Older orders without a stored amount count as fully paid or unpaid by status.
function amountPaidFor(meta: OrderStoredMeta, paymentStatus: string, total: number): number {
  if (meta.amountPaid !== undefined && Number.isFinite(Number(meta.amountPaid))) return Number(meta.amountPaid);
  if (paymentStatus === 'paid') return total;
  return 0;
}

function parseOrderInstructionsMeta(raw: unknown): { cleanInstructions: string; meta: OrderStoredMeta } {
  if (typeof raw !== 'string' || !raw) {
    return { cleanInstructions: '', meta: {} };
  }
  const idx = raw.indexOf(ORDMETA_DELIMITER);
  if (idx === -1) {
    return { cleanInstructions: raw.trim(), meta: {} };
  }
  const cleanInstructions = raw.slice(0, idx).trim();
  const rawJson = raw.slice(idx + ORDMETA_DELIMITER.length).trim();
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === 'object') {
      return { cleanInstructions, meta: parsed as OrderStoredMeta };
    }
  } catch {
    // Ignore malformed metadata
  }
  return { cleanInstructions, meta: {} };
}

function encodeOrderInstructionsMeta(cleanInstructions: string, meta: OrderStoredMeta): string {
  const clean = (cleanInstructions || '').trim();
  const compactMeta: Record<string, string> = {};
  if (meta.orderStatus) compactMeta.orderStatus = meta.orderStatus;
  if (meta.paymentStatus) compactMeta.paymentStatus = meta.paymentStatus;
  if (meta.amountPaid !== undefined) compactMeta.amountPaid = meta.amountPaid;
  if (meta.confirmedAt) compactMeta.confirmedAt = meta.confirmedAt;
  if (meta.paidAt) compactMeta.paidAt = meta.paidAt;
  if (meta.dispatchedAt) compactMeta.dispatchedAt = meta.dispatchedAt;
  if (meta.deliveredAt) compactMeta.deliveredAt = meta.deliveredAt;
  if (meta.adminNote) compactMeta.adminNote = meta.adminNote;
  if (meta.updatedBy) compactMeta.updatedBy = meta.updatedBy;
  if (meta.updatedAt) compactMeta.updatedAt = meta.updatedAt;

  if (Object.keys(compactMeta).length === 0) return clean;
  return clean ? `${clean}\n${ORDMETA_DELIMITER}${JSON.stringify(compactMeta)}` : `${ORDMETA_DELIMITER}${JSON.stringify(compactMeta)}`;
}

function mapStatusToLegacyQuoteEnum(status: string): string {
  switch (status) {
    case 'pending_review':
    case 'engineer_assigned':
    case 'quote_ready':
    case 'approved':
    case 'dispatched':
    case 'cancelled':
      return status;
    case 'confirmed':
    case 'paid':
    case 'processing':
      return 'approved';
    case 'delivered':
      return 'dispatched';
    default:
      return 'pending_review';
  }
}

async function hydrateOrdersWithItems(adminClient: SupabaseClient, quoteRows: any[]): Promise<any[]> {
  if (!Array.isArray(quoteRows) || quoteRows.length === 0) return [];

  const quoteIds = quoteRows.map((q) => q.id).filter(Boolean);
  const { data: itemRows } = await adminClient
    .from('quote_items')
    .select('id, quote_id, product_id, product_sku, product_name, quantity, unit_price, target_price_note')
    .in('quote_id', quoteIds);

  const productIds = Array.from(
    new Set((itemRows || []).map((i: any) => i.product_id).filter((id: unknown) => typeof id === 'string' && id.trim() !== ''))
  ) as string[];

  const productLookup = new Map<string, any>();
  if (productIds.length > 0) {
    const { data: prodRows } = await adminClient
      .from('products')
      .select('id, sku, name, brand, image_url, retail_price, wholesale_price, wholesale_moq, depot_location, category_id')
      .in('id', productIds);
    for (const p of prodRows || []) {
      productLookup.set(p.id, p);
    }
  }

  const itemsByQuoteId = new Map<string, any[]>();
  for (const item of (itemRows || []) as any[]) {
    const prod = item.product_id ? productLookup.get(item.product_id) : undefined;
    const mappedItem = {
      product: {
        id: prod?.id || item.product_id || `sku-${item.product_sku}`,
        sku: item.product_sku || prod?.sku || 'SKU',
        name: item.product_name || prod?.name || 'Hardware Item',
        brand: prod?.brand || 'Fertile',
        category: '',
        subcategory: '',
        retailPrice: Number(prod?.retail_price ?? item.unit_price) || 0,
        wholesalePrice: Number(prod?.wholesale_price ?? item.unit_price) || 0,
        wholesaleTiers: [],
        wholesaleMoq: Number(prod?.wholesale_moq ?? 1) || 1,
        inventoryCount: 0,
        stockStatus: 'in-stock' as const,
        depotLocation: prod?.depot_location || 'Central Depot - Accra',
        image: prod?.image_url || '',
        galleryImages: prod?.image_url ? [prod.image_url] : [],
        shortDescription: '',
        fullDescription: '',
        keyFeatures: [],
        specs: [],
        certifications: [],
        warranty: '1-Year Commercial Warranty',
        leadTimeDays: 1,
        weightKg: 0,
      },
      quantity: Math.max(1, Number(item.quantity) || 1),
      unitPrice: Number(item.unit_price) || 0,
      targetPriceNote: item.target_price_note || '',
    };

    const list = itemsByQuoteId.get(item.quote_id) || [];
    list.push(mappedItem);
    itemsByQuoteId.set(item.quote_id, list);
  }

  return quoteRows.map((row: any) => {
    const { cleanInstructions, meta } = parseOrderInstructionsMeta(row.special_instructions);
    const effectiveStatus =
      meta.orderStatus && ALLOWED_ORDER_STATUSES.has(meta.orderStatus)
        ? meta.orderStatus
        : row.status || 'pending_review';
    const effectivePayment =
      meta.paymentStatus && ALLOWED_PAYMENT_STATUSES.has(meta.paymentStatus)
        ? meta.paymentStatus
        : effectiveStatus === 'paid'
        ? 'paid'
        : 'unpaid';

    return {
      id: row.id,
      userId: row.user_id || undefined,
      referenceNumber: row.reference_number,
      createdAt: row.created_at,
      updatedAt: row.updated_at || row.created_at,
      userMode: row.user_mode || 'retail',
      companyName: row.company_name || 'Direct Customer',
      contactName: row.contact_name || '',
      email: row.email || '',
      phone: row.phone || '',
      taxId: row.tax_id || '',
      projectRef: row.project_ref || '',
      jobsiteAddress: row.jobsite_address || '',
      city: row.city || 'Accra',
      targetDeliveryDate: row.target_delivery_date || '',
      paymentTermsRequested: row.payment_terms_requested || 'Pay on Confirmation / Delivery',
      items: itemsByQuoteId.get(row.id) || [],
      specialInstructions: cleanInstructions,
      status: effectiveStatus,
      paymentStatus: effectivePayment,
      amountPaid: amountPaidFor(meta, effectivePayment, Number(row.estimated_total) || 0),
      assignedEngineer: row.assigned_engineer || 'Central Sales & Dispatch Desk',
      estimatedTotal: Number(row.estimated_total) || 0,
      formalQuotationUrl: row.formal_quotation_url || undefined,
      confirmedAt: meta.confirmedAt,
      paidAt: meta.paidAt,
      dispatchedAt: meta.dispatchedAt,
      deliveredAt: meta.deliveredAt,
      adminNote: meta.adminNote || '',
    };
  });
}

// Customer submits an order / RFQ request (authenticated or guest)
// ---------- Email (Resend) ----------
// Set RESEND_API_KEY and EMAIL_FROM (a sender on a domain verified in Resend).
// Optional: ORDER_NOTIFY_EMAIL receives a copy of every new order.
// Email never blocks an order: failures are logged and the request still succeeds.
const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const EMAIL_FROM = (process.env.EMAIL_FROM || 'Fertile Business <orders@fertilebusiness.com>').trim();
const ORDER_NOTIFY_EMAIL = (process.env.ORDER_NOTIFY_EMAIL || '').trim();
if (!RESEND_API_KEY) {
  console.warn('RESEND_API_KEY is not set; order emails will not be sent.');
}

const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!RESEND_API_KEY || !to) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error(`Resend rejected email to ${to}: ${res.status} ${detail.slice(0, 300)}`);
    }
  } catch (err: any) {
    console.error('Resend request failed:', err?.message || err);
  }
}

function emailShell(title: string, body: string): string {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">
<div style="background:#002D5B;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0"><strong>Fertile Business</strong></div>
<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 8px 8px">
<h2 style="margin:0 0 12px;font-size:18px">${escapeHtml(title)}</h2>${body}
<p style="font-size:12px;color:#64748b;margin-top:24px">Questions? Call 0591777898 or reply to this email.</p></div></div>`;
}

function orderSummaryHtml(order: any): string {
  const items = (order.items || [])
    .map((it: any) => `<tr><td style="padding:4px 0">${escapeHtml(it.name || it.sku || 'Item')}</td><td style="text-align:right">${escapeHtml(it.quantity)}</td></tr>`)
    .join('');
  return `<table style="width:100%;font-size:14px;border-collapse:collapse">${items}</table>
<p style="font-size:14px">Estimated total: <strong>GH₵ ${Number(order.estimatedTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></p>
<p style="font-size:14px">Fulfilment: ${escapeHtml(order.jobsiteAddress)}</p>`;
}

function sendOrderReceivedEmails(order: any): void {
  const ref = escapeHtml(order.referenceNumber);
  if (order.email && !String(order.email).endsWith('@fertilebusiness.com')) {
    void sendEmail(
      order.email,
      `We received your order ${order.referenceNumber}`,
      emailShell(
        `Thanks, ${order.contactName || 'there'}. We have your order.`,
        `<p style="font-size:14px">Reference <strong>${ref}</strong>. Our sales desk will confirm it shortly.</p>${orderSummaryHtml(order)}`
      )
    );
  }
  if (ORDER_NOTIFY_EMAIL) {
    void sendEmail(
      ORDER_NOTIFY_EMAIL,
      `New order ${order.referenceNumber}`,
      emailShell(
        `New order ${order.referenceNumber}`,
        `<p style="font-size:14px">${escapeHtml(order.companyName)} · ${escapeHtml(order.contactName)} · ${escapeHtml(order.phone)}</p>${orderSummaryHtml(order)}`
      )
    );
  }
}

const STATUS_EMAIL_LABELS: Record<string, string> = {
  confirmed: 'confirmed',
  approved: 'approved',
  paid: 'marked as paid',
  processing: 'being prepared',
  dispatched: 'dispatched',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

function sendOrderStatusEmail(order: any, status: string): void {
  const label = STATUS_EMAIL_LABELS[status];
  if (!label || !order.email || String(order.email).endsWith('@fertilebusiness.com')) return;
  void sendEmail(
    order.email,
    `Order ${order.referenceNumber} is ${label}`,
    emailShell(
      `Your order is ${label}`,
      `<p style="font-size:14px">Reference <strong>${escapeHtml(order.referenceNumber)}</strong> is now ${escapeHtml(label)}.</p>${orderSummaryHtml(order)}`
    )
  );
}

app.post('/api/orders', async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured on server' });
  }

  try {
    const body = req.body || {};
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 200) {
      return res.status(400).json({ error: 'Order must contain between 1 and 200 items.' });
    }

    // Verify optional Supabase Bearer session so user_id is bound securely on the server
    let verifiedUserId: string | null = null;
    let verifiedUserEmail = '';
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const { data: userData } = await adminClient.auth.getUser(token).catch(() => ({ data: { user: null } }));
      if (userData?.user?.id) {
        verifiedUserId = userData.user.id;
        verifiedUserEmail = userData.user.email || '';
      }
    }

    const contactName = String(body.contactName || '').trim().slice(0, 120);
    const companyName = String(body.companyName || '').trim().slice(0, 140) || contactName || 'Retail Customer';
    const email = String(body.email || verifiedUserEmail || '').trim().slice(0, 160);
    const phone = String(body.phone || '').trim().slice(0, 60);
    const jobsiteAddress = String(body.jobsiteAddress || '').trim().slice(0, 240);
    const city = String(body.city || '').trim().slice(0, 80) || 'Accra';
    const projectRef = String(body.projectRef || '').trim().slice(0, 120);
    const taxId = String(body.taxId || '').trim().slice(0, 60);
    const paymentTermsRequested = String(body.paymentTermsRequested || 'Official Proforma Invoice / Payment on Confirmation').trim().slice(0, 120);
    const userMode = body.userMode === 'wholesale' ? 'wholesale' : 'retail';
    const cleanSpecial = String(body.specialInstructions || '').replace(ORDMETA_DELIMITER, '').trim().slice(0, 1000);
    const targetDeliveryDate =
      typeof body.targetDeliveryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.targetDeliveryDate.trim())
        ? body.targetDeliveryDate.trim()
        : null;

    if (!contactName || (!phone && !email)) {
      return res.status(400).json({ error: 'Contact name and either phone or email are required.' });
    }
    if (!jobsiteAddress || jobsiteAddress.length < 5) {
      return res.status(400).json({ error: 'Please enter a delivery address or choose a pickup depot.' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (phone && phone.replace(/\D/g, '').length < 9) {
      return res.status(400).json({ error: 'Please enter a valid phone number.' });
    }

    // Look up submitted products against Supabase to validate SKUs / IDs cleanly
    const submittedIds = rawItems
      .map((i: any) => String(i?.product?.id || '').trim())
      .filter((id: string) => id && !id.startsWith('prod-imp-') && !id.startsWith('sku-'));
    const submittedSkus = rawItems
      .map((i: any) => String(i?.product?.sku || '').trim().toUpperCase())
      .filter(Boolean);

    const dbProdById = new Map<string, any>();
    const dbProdBySku = new Map<string, any>();
    if (submittedIds.length > 0) {
      const { data: prods } = await adminClient
        .from('products')
        .select('id, sku, name, retail_price, wholesale_price')
        .in('id', submittedIds);
      for (const p of prods || []) {
        dbProdById.set(p.id, p);
        if (p.sku) dbProdBySku.set(String(p.sku).toUpperCase(), p);
      }
    }
    if (submittedSkus.length > 0) {
      const { data: prodsBySku } = await adminClient
        .from('products')
        .select('id, sku, name, retail_price, wholesale_price')
        .in('sku', submittedSkus);
      for (const p of prodsBySku || []) {
        dbProdById.set(p.id, p);
        if (p.sku) dbProdBySku.set(String(p.sku).toUpperCase(), p);
      }
    }

    const unknownProductIds: string[] = [];
    const sanitizedItems = rawItems.map((item: any) => {
      const reqId = String(item?.product?.id || '').trim();
      const reqSku = String(item?.product?.sku || '').trim().toUpperCase();
      const dbProd = dbProdById.get(reqId) || dbProdBySku.get(reqSku);
      const quantity = Math.max(1, Math.min(100000, Math.floor(Number(item?.quantity) || 1)));
      const clientUnitPrice = Number(item?.unitPrice);

      let unitPrice = 0;
      if (dbProd) {
        const retailPrice = Math.max(0, Number(dbProd.retail_price) || 0);
        const wholesalePrice = Math.max(0, Number(dbProd.wholesale_price) || retailPrice);
        if (userMode === 'wholesale') {
          const minTierFloor = Math.round(wholesalePrice * 0.75 * 100) / 100;
          unitPrice =
            Number.isFinite(clientUnitPrice) && clientUnitPrice >= minTierFloor && clientUnitPrice <= retailPrice
              ? clientUnitPrice
              : wholesalePrice;
        } else {
          unitPrice = retailPrice;
        }
      } else {
        // Unknown product: never trust a client-supplied price.
        unknownProductIds.push(reqSku || reqId || 'unknown');
        unitPrice = 0;
      }

      return {
        product_id: dbProd ? dbProd.id : null,
        product_sku: (dbProd?.sku || reqSku || 'ITEM').slice(0, 80),
        product_name: String(dbProd?.name || item?.product?.name || 'Hardware Item').trim().slice(0, 200),
        quantity,
        unit_price: Math.round(unitPrice * 100) / 100,
        target_price_note: String(item?.targetPriceNote || '').trim().slice(0, 300),
      };
    });

    if (unknownProductIds.length > 0) {
      return res.status(400).json({
        error: `These items are not in our catalog: ${unknownProductIds.slice(0, 5).join(', ')}. Please refresh your quote list.`,
      });
    }

    const computedTotal =
      Math.round(sanitizedItems.reduce((sum: number, it: any) => sum + it.quantity * it.unit_price, 0) * 100) / 100;

    const clientRef = typeof body.referenceNumber === 'string' ? body.referenceNumber.trim().slice(0, 50) : '';
    const referenceNumber =
      clientRef && /^RFQ-FBS-\d{4}-[A-Z0-9]{4,10}$/i.test(clientRef)
        ? clientRef.toUpperCase()
        : `RFQ-FBS-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}${crypto.randomInt(10, 99)}`;

    const encodedInstructions = encodeOrderInstructionsMeta(cleanSpecial, {
      orderStatus: 'pending_review',
      paymentStatus: 'unpaid',
    });

    const { data: insertedOrder, error: orderErr } = await adminClient
      .from('quote_requests')
      .insert({
        reference_number: referenceNumber,
        user_id: verifiedUserId,
        user_mode: userMode,
        company_name: companyName,
        contact_name: contactName,
        email: email || 'no-email@fertilebusiness.com',
        phone: phone || 'N/A',
        tax_id: taxId || null,
        project_ref: projectRef || null,
        jobsite_address: jobsiteAddress,
        city,
        target_delivery_date: targetDeliveryDate,
        payment_terms_requested: paymentTermsRequested,
        special_instructions: encodedInstructions,
        status: 'pending_review',
        assigned_engineer: 'Central Sales & Dispatch Desk',
        estimated_total: computedTotal,
      })
      .select('*')
      .single();

    if (orderErr) throw orderErr;

    const itemRowsToInsert = sanitizedItems.map((it: any) => ({
      quote_id: insertedOrder.id,
      ...it,
    }));

    const { error: itemsErr } = await adminClient.from('quote_items').insert(itemRowsToInsert);
    if (itemsErr) {
      // Do not keep an order that has no line items: roll it back and report failure.
      console.error('Order items insert failed:', itemsErr.message);
      await adminClient.from('quote_requests').delete().eq('id', insertedOrder.id);
      return res.status(500).json({ error: 'Could not save order items. Please try again.' });
    }

    const hydrated = await hydrateOrdersWithItems(adminClient, [insertedOrder]);
    const dto = hydrated[0];
    if (!verifiedUserId && dto?.id && dto?.referenceNumber) {
      dto.trackToken = signOrderTrackToken(dto.id, dto.referenceNumber);
    }

    if (dto) sendOrderReceivedEmails(dto);
    return res.status(201).json({ success: true, order: dto });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to place order' });
  }
});

// Customer fetches their own orders/RFQs from Supabase (authenticated)
app.get('/api/orders/my', async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured on server' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Sign in required to load your orders.' });
  }

  try {
    const { data: userData, error: authErr } = await adminClient.auth.getUser(token);
    if (authErr || !userData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }

    const userId = userData.user.id;
    const userEmail = (userData.user.email || '').trim();

    const { data: ownedRows, error: ownedErr } = await adminClient
      .from('quote_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (ownedErr) throw ownedErr;

    let guestMatchedRows: any[] = [];
    if (userEmail) {
      const { data: emailRows } = await adminClient
        .from('quote_requests')
        .select('*')
        .is('user_id', null)
        .ilike('email', userEmail)
        .order('created_at', { ascending: false })
        .limit(50);
      if (Array.isArray(emailRows)) {
        guestMatchedRows = emailRows;
      }
    }

    const combinedMap = new Map<string, any>();
    for (const r of [...(ownedRows || []), ...guestMatchedRows]) {
      if (r?.id && !combinedMap.has(r.id)) {
        combinedMap.set(r.id, r);
      }
    }
    const sortedRows = Array.from(combinedMap.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const orders = await hydrateOrdersWithItems(adminClient, sortedRows);
    return res.json({ success: true, orders });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load orders' });
  }
});

// Guest browser refreshes live order status using server-issued HMAC tracking tokens
app.post('/api/orders/track', async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured on server' });
  }

  try {
    const entries = Array.isArray(req.body?.orders) ? req.body.orders.slice(0, 30) : [];
    const verifiedIds: string[] = [];
    const tokenById = new Map<string, string>();

    for (const entry of entries) {
      const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
      const ref = typeof entry?.referenceNumber === 'string' ? entry.referenceNumber.trim() : '';
      const token = typeof entry?.trackToken === 'string' ? entry.trackToken.trim() : '';
      if (id && ref && token && verifyOrderTrackToken(id, ref, token)) {
        verifiedIds.push(id);
        tokenById.set(id, token);
      }
    }

    if (verifiedIds.length === 0) {
      return res.json({ success: true, orders: [] });
    }

    const { data: rows, error } = await adminClient
      .from('quote_requests')
      .select('*')
      .in('id', verifiedIds)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const orders = await hydrateOrdersWithItems(adminClient, rows || []);
    for (const o of orders) {
      if (o?.id && tokenById.has(o.id)) {
        o.trackToken = tokenById.get(o.id);
      }
    }

    return res.json({ success: true, orders });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to track orders' });
  }
});

// Admin fetches all orders & quotes across all customers
app.get('/api/admin/orders', requireAdmin, async (_req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const { data: rows, error } = await adminClient
      .from('quote_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);

    if (error) throw error;

    const orders = await hydrateOrdersWithItems(adminClient, rows || []);
    return res.json({ success: true, orders });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load orders' });
  }
});

// Admin updates order lifecycle status (Confirm, Paid, Processing, Dispatched, Delivered, Cancelled, etc.)
app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const orderId = String(req.params.id || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      return res.status(400).json({ error: 'Valid order ID is required.' });
    }

    const requestedStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    const requestedPayment = typeof req.body?.paymentStatus === 'string' ? req.body.paymentStatus.trim() : undefined;
    const rawAmountPaid = req.body?.amountPaid;
    const requestedAmountPaid =
      rawAmountPaid === undefined || rawAmountPaid === null || rawAmountPaid === ''
        ? undefined
        : Number(rawAmountPaid);
    if (requestedAmountPaid !== undefined && (!Number.isFinite(requestedAmountPaid) || requestedAmountPaid < 0)) {
      return res.status(400).json({ error: 'Amount paid must be zero or more.' });
    }
    const assignedEngineer =
      typeof req.body?.assignedEngineer === 'string' ? req.body.assignedEngineer.trim().slice(0, 120) : undefined;
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.replace(ORDMETA_DELIMITER, '').trim().slice(0, 500) : undefined;

    if (requestedStatus && !ALLOWED_ORDER_STATUSES.has(requestedStatus)) {
      return res.status(400).json({ error: `Unsupported order status "${requestedStatus}".` });
    }
    if (requestedPayment !== undefined && !ALLOWED_PAYMENT_STATUSES.has(requestedPayment)) {
      return res.status(400).json({ error: `Unsupported payment status "${requestedPayment}".` });
    }

    const { data: existing, error: fetchErr } = await adminClient
      .from('quote_requests')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchErr || !existing) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const { cleanInstructions, meta } = parseOrderInstructionsMeta(existing.special_instructions);
    const nowIso = new Date().toISOString();

    const nextStatus = requestedStatus || meta.orderStatus || existing.status || 'pending_review';

    // Block moving closed orders back into the open pipeline.
    const currentStatus = meta.orderStatus || existing.status || 'pending_review';
    const CLOSED_STATUSES = new Set(['cancelled', 'delivered']);
    const OPEN_STATUSES = new Set(['pending_review', 'engineer_assigned', 'quote_ready']);
    if (CLOSED_STATUSES.has(currentStatus) && OPEN_STATUSES.has(nextStatus)) {
      return res.status(409).json({
        error: `Order is ${currentStatus} and cannot be reopened as ${nextStatus}.`,
      });
    }
    const orderTotal = Number(existing.estimated_total) || 0;
    if (requestedAmountPaid !== undefined && requestedAmountPaid > orderTotal + 0.005) {
      return res.status(400).json({ error: 'Amount paid cannot be more than the order total.' });
    }
    let nextPaymentStatus = requestedPayment ?? meta.paymentStatus ?? (nextStatus === 'paid' ? 'paid' : 'unpaid');
    if (requestedStatus === 'paid' && !requestedPayment) {
      nextPaymentStatus = 'paid';
    }
    // Recording an amount sets the payment state from the balance, unless a status was chosen explicitly.
    if (requestedAmountPaid !== undefined && !requestedPayment && requestedStatus !== 'paid') {
      nextPaymentStatus =
        requestedAmountPaid >= orderTotal - 0.005 && orderTotal > 0
          ? 'paid'
          : requestedAmountPaid > 0
          ? 'partial'
          : 'unpaid';
    }
    const nextAmountPaid =
      requestedAmountPaid !== undefined
        ? requestedAmountPaid
        : nextPaymentStatus === 'paid'
        ? orderTotal
        : nextPaymentStatus === 'unpaid'
        ? 0
        : meta.amountPaid !== undefined
        ? Number(meta.amountPaid)
        : undefined;

    const nextMeta: OrderStoredMeta = {
      ...meta,
      orderStatus: nextStatus,
      paymentStatus: nextPaymentStatus,
      confirmedAt:
        nextStatus === 'confirmed' || nextStatus === 'approved'
          ? meta.confirmedAt || nowIso
          : meta.confirmedAt,
      paidAt:
        nextPaymentStatus === 'paid' || nextStatus === 'paid'
          ? meta.paidAt || nowIso
          : nextPaymentStatus === 'unpaid'
          ? undefined
          : meta.paidAt,
      dispatchedAt: nextStatus === 'dispatched' ? meta.dispatchedAt || nowIso : meta.dispatchedAt,
      deliveredAt: nextStatus === 'delivered' ? meta.deliveredAt || nowIso : meta.deliveredAt,
      amountPaid: nextAmountPaid !== undefined ? String(Math.round(nextAmountPaid * 100) / 100) : undefined,
      adminNote: adminNote !== undefined ? adminNote : meta.adminNote,
      updatedBy: String(res.locals.adminEmail || 'admin').slice(0, 160),
      updatedAt: nowIso,
    };

    const nextEncodedInstructions = encodeOrderInstructionsMeta(cleanInstructions, nextMeta);

    const buildUpdatePayload = (dbStatusValue: string) => {
      const payload: Record<string, any> = {
        status: dbStatusValue,
        special_instructions: nextEncodedInstructions,
        updated_at: nowIso,
      };
      if (assignedEngineer !== undefined) {
        payload.assigned_engineer = assignedEngineer || 'Central Sales & Dispatch Desk';
      }
      return payload;
    };

    let { data: updatedRow, error: updateErr } = await adminClient
      .from('quote_requests')
      .update(buildUpdatePayload(nextStatus))
      .eq('id', orderId)
      .select('*')
      .single();

    // Compatibility fallback if the live PostgreSQL quote_status enum has not yet added newer values
    if (updateErr && (updateErr.code === '22P02' || /invalid input value for enum/i.test(updateErr.message || ''))) {
      const legacyStatus = mapStatusToLegacyQuoteEnum(nextStatus);
      const retryRes = await adminClient
        .from('quote_requests')
        .update(buildUpdatePayload(legacyStatus))
        .eq('id', orderId)
        .select('*')
        .single();
      updatedRow = retryRes.data;
      updateErr = retryRes.error;
    }

    if (updateErr || !updatedRow) {
      throw updateErr || new Error('Failed to update order status');
    }

    const hydrated = await hydrateOrdersWithItems(adminClient, [updatedRow]);
    if (requestedStatus && requestedStatus !== currentStatus && hydrated[0]) {
      sendOrderStatusEmail(hydrated[0], requestedStatus);
    }
    return res.json({ success: true, order: hydrated[0] });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update order status' });
  }
});

// Wholesale credit applications: list for review
app.get('/api/admin/wholesale-applications', requireAdmin, async (_req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }
  try {
    const { data, error } = await adminClient
      .from('wholesale_applications')
      .select('*')
      .order('submitted_at', { ascending: false })
      .limit(250);
    if (error) throw error;
    return res.json({ success: true, applications: data || [] });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load applications' });
  }
});

// Wholesale applications: change review status; approving verifies the linked account
app.patch('/api/admin/wholesale-applications/:id', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }
  const appId = String(req.params.id || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(appId)) {
    return res.status(400).json({ error: 'Valid application ID is required.' });
  }
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!['submitted', 'under_review', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Unsupported application status.' });
  }
  const reviewNotes = typeof req.body?.reviewNotes === 'string' ? req.body.reviewNotes.trim().slice(0, 500) : undefined;

  try {
    const { data: updated, error } = await adminClient
      .from('wholesale_applications')
      .update({
        status,
        ...(reviewNotes !== undefined ? { review_notes: reviewNotes } : {}),
        reviewed_by: res.locals.adminUserId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appId)
      .select('*')
      .single();
    if (error || !updated) throw error || new Error('Application not found');

    if (updated.user_id && (status === 'approved' || status === 'rejected')) {
      await adminClient
        .from('profiles')
        .update({
          is_wholesale_verified: status === 'approved',
          ...(status === 'approved' ? { role: 'contractor' } : {}),
        })
        .eq('id', updated.user_id);
    }
    return res.json({ success: true, application: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update application' });
  }
});

// Users: toggle wholesale verification
app.patch('/api/admin/users/:id/wholesale', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }
  const userId = String(req.params.id || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return res.status(400).json({ error: 'Valid user ID is required.' });
  }
  const verified = req.body?.verified === true;
  try {
    const { error } = await adminClient
      .from('profiles')
      .update({ is_wholesale_verified: verified })
      .eq('id', userId);
    if (error) throw error;
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update user' });
  }
});

// Admin permanently deletes an order and its line items
app.delete('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const adminClient = getAdminSupabase();
  if (!adminClient) {
    return res.status(500).json({ error: 'Supabase service role client not configured' });
  }

  try {
    const orderId = String(req.params.id || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      return res.status(400).json({ error: 'Valid order ID is required.' });
    }

    const { error: itemsErr } = await adminClient.from('quote_items').delete().eq('quote_id', orderId);
    if (itemsErr) throw itemsErr;

    const { data: deleted, error: orderErr } = await adminClient
      .from('quote_requests')
      .delete()
      .eq('id', orderId)
      .select('id');
    if (orderErr) throw orderErr;
    if (!deleted || deleted.length === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    return res.json({ success: true, id: orderId });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete order' });
  }
});

// Return clean JSON 404 for unknown /api/* routes (pass through non-/api routes when mounted in server.ts)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

export default app;
