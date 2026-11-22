import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Server-side Supabase Service Role Client (Never exposed to frontend bundle)
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  const getAdminSupabase = () => {
    if (!supabaseUrl || !serviceRoleKey) return null;
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  };

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Keep-alive endpoint with DDoS / spam protection and 12-hour cooldown
  let lastPingTimestamp = 0;
  const COOLDOWN_MS = 12 * 60 * 60 * 1000;

  app.get('/api/keep-alive', async (req, res) => {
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

      const client = getAdminSupabase() || createClient(supabaseUrl, process.env.VITE_SUPABASE_ANON_KEY || '');
      if (!supabaseUrl) {
        return res.status(500).json({ ok: false });
      }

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
    } catch (err) {
      return res.status(500).json({ ok: false });
    }
  });

  // Check Admin Supabase Status
  app.get('/api/admin/status', async (req, res) => {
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
          : 'SUPABASE_SERVICE_ROLE_KEY not yet configured in server environment'
      });
    }

    try {
      // Test query to verified table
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
          message: 'Connected to Supabase, but tables might not be migrated yet. Run supabase/schema.sql in SQL Editor.'
        });
      }

      res.json({
        hasServiceKey: true,
        hasUrl: true,
        connected: true,
        sampleCount: data?.length ?? 0,
        message: 'Server-side admin client active with service_role privileges'
      });
    } catch (err: any) {
      res.json({
        hasServiceKey: true,
        hasUrl: true,
        connected: false,
        error: err.message
      });
    }
  });

  // Verify Admin Status directly against Supabase using service role
  app.post('/api/admin/verify', async (req, res) => {
    const { email, userId } = req.body;
    if (!email && !userId) {
      return res.status(400).json({ isAdmin: false, error: 'Email or userId is required' });
    }

    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ isAdmin: false, error: 'Supabase service role client not configured' });
    }

    try {
      let query = adminClient.from('profiles').select('*');
      if (userId) {
        query = query.eq('id', userId);
      } else if (email) {
        query = query.eq('email', email.trim());
      }

      const { data: profiles, error } = await query;
      if (error || !profiles || profiles.length === 0) {
        return res.json({ isAdmin: false, error: 'User profile not found in Supabase' });
      }

      const profile = profiles[0];
      const isAdmin = Boolean(
        profile.is_admin === true || 
        profile.role === 'admin'
      );

      res.json({
        isAdmin,
        role: profile.role,
        is_admin: Boolean(profile.is_admin),
        profile
      });
    } catch (err: any) {
      res.status(500).json({ isAdmin: false, error: err.message });
    }
  });

  // Get all users from Supabase using service role
  app.get('/api/admin/users', async (req, res) => {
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
      res.json({ users: profiles || [] });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Set user role (e.g. promote to admin, contractor, etc.)
  app.post('/api/admin/set-role', async (req, res) => {
    const { email, userId, role } = req.body;
    if ((!email && !userId) || !role) {
      return res.status(400).json({ error: 'Email or userId and role are required' });
    }

    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      let targetId = userId;
      // If email provided, find profile
      if (!targetId && email) {
        const { data: prof } = await adminClient
          .from('profiles')
          .select('id')
          .eq('email', email.trim())
          .single();
        if (prof) targetId = prof.id;
      }

      const updatePayload: Record<string, any> = {
        role,
        is_wholesale_verified: role === 'admin' || role === 'contractor',
        updated_at: new Date().toISOString()
      };

      // Try updating with is_admin first
      let updatedProfile = null;
      try {
        const payloadWithIsAdmin = { ...updatePayload, is_admin: role === 'admin' };
        let query = adminClient.from('profiles').update(payloadWithIsAdmin);
        if (targetId) {
          query = query.eq('id', targetId);
        } else if (email) {
          query = query.eq('email', email.trim());
        }
        const { data, error } = await query.select();
        if (error) throw error;
        updatedProfile = data?.[0];
      } catch (colErr: any) {
        // Fallback if is_admin column has not been added to profiles table yet
        let fallbackQuery = adminClient.from('profiles').update(updatePayload);
        if (targetId) {
          fallbackQuery = fallbackQuery.eq('id', targetId);
        } else if (email) {
          fallbackQuery = fallbackQuery.eq('email', email.trim());
        }
        const { data, error: fErr } = await fallbackQuery.select();
        if (fErr) throw fErr;
        updatedProfile = data?.[0];
      }

      // Also update auth.users metadata if targetId is available
      if (targetId) {
        await adminClient.auth.admin.updateUserById(targetId, {
          user_metadata: { role }
        }).catch(err => console.warn('Auth metadata update non-critical warning:', err.message));
      }

      res.json({ success: true, profile: updatedProfile?.[0], message: `Role updated to ${role} successfully` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Bulk update brand name across all products in Supabase
  app.post('/api/admin/brands/update', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { oldBrand, newBrand } = req.body;
      if (!oldBrand || !newBrand || !newBrand.trim()) {
        return res.status(400).json({ error: 'Old brand and new brand name are required' });
      }

      const cleanNewBrand = newBrand.trim();
      const { data, error } = await adminClient
        .from('products')
        .update({ brand: cleanNewBrand, updated_at: new Date().toISOString() })
        .ilike('brand', oldBrand.trim())
        .select('id, sku, brand');

      if (error) throw error;

      res.json({
        success: true,
        count: data?.length ?? 0,
        message: `Successfully updated brand from "${oldBrand}" to "${cleanNewBrand}" for ${data?.length ?? 0} products!`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Clear demo products from Supabase products table
  app.post('/api/admin/clear-demo-products', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      // Demo products all have id starting with 'prod-total-'
      const { data, error } = await adminClient
        .from('products')
        .delete()
        .ilike('id', 'prod-total-%')
        .select('id');

      if (error) throw error;
      res.json({ success: true, deletedCount: data?.length ?? 0, message: `Removed ${data?.length ?? 0} initial demo products` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Bulk import products into Supabase using service role in batches
  app.post('/api/admin/products/bulk-import', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { products } = req.body;
      if (!Array.isArray(products) || products.length === 0) {
        return res.status(400).json({ error: 'Array of products required for bulk import' });
      }

      // Helper to ensure all required categories exist in Supabase and return a lowercased name -> id Map
      const ensureCategories = async (categoryNames: string[]): Promise<{ categoryMap: Map<string, string>; defaultCategoryId: string }> => {
        const { data: existing } = await adminClient.from('categories').select('id, name, slug');
        const categoryMap = new Map<string, string>();
        
        if (existing) {
          existing.forEach((c: any) => {
            categoryMap.set(c.name.toLowerCase().trim(), c.id);
            if (c.slug) categoryMap.set(c.slug.toLowerCase().trim(), c.id);
          });
        }

        const missingNames = new Set<string>();
        categoryNames.forEach(rawName => {
          const clean = (rawName || 'Power Tools').trim();
          if (clean && !categoryMap.has(clean.toLowerCase())) {
            missingNames.add(clean);
          }
        });

        if (categoryMap.size === 0 && missingNames.size === 0) {
          missingNames.add('Power Tools');
        }

        if (missingNames.size > 0) {
          const newCategoryRows = Array.from(missingNames).map(name => {
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `cat-${Math.random().toString(36).substring(2, 7)}`;
            return {
              name,
              slug,
              description: `${name} industrial equipment & supplies`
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
              .insert({ name: 'Power Tools', slug: 'power-tools', description: 'Power tools & equipment' })
              .select('id')
              .single();
            if (emergency) {
              defaultCategoryId = emergency.id;
              categoryMap.set('power tools', defaultCategoryId);
            }
          }
        }

        return { categoryMap, defaultCategoryId };
      };

      // Extract all unique category names from payload
      const categoryNames = products.map((p: any) => p.category || 'Power Tools');
      const { categoryMap, defaultCategoryId } = await ensureCategories(categoryNames);

      const rowsToUpsert = products.map((product: any) => {
        const catName = (product.category || 'Power Tools').toLowerCase().trim();
        const categoryId = categoryMap.get(catName) || defaultCategoryId;

        return {
          sku: product.sku.trim().toUpperCase(),
          name: product.name,
          brand: product.brand || 'INGCO',
          category_id: categoryId,
          subcategory: product.category || '',
          retail_price: Number(product.retailPrice) || 0,
          wholesale_price: Number(product.wholesalePrice) || Math.round((Number(product.retailPrice) || 0) * 0.85),
          wholesale_moq: Number(product.wholesaleMoq) || 1,
          inventory_count: Number(product.inventoryCount) || 25,
          stock_status: product.stockStatus || 'in-stock',
          depot_location: 'Central Depot - Spintex',
          image_url: product.image || '',
          gallery_images: product.galleryImages || (product.image ? [product.image] : []),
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

      // Upsert in batches of 100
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

      res.json({
        success: true,
        count: totalInserted,
        message: `Successfully imported and synced ${totalInserted} products to Supabase catalog!`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Upsert/Save Product to Supabase using service role
  app.post('/api/admin/product/save', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { product } = req.body;
      if (!product || !product.sku || !product.name) {
        return res.status(400).json({ error: 'Product SKU and name are required' });
      }

      // Check or create category
      const catName = product.category || 'Power Tools & Cordless';
      const { data: existingCats } = await adminClient.from('categories').select('id, name').ilike('name', catName).limit(1);
      let categoryId = existingCats?.[0]?.id;

      if (!categoryId) {
        const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `cat-${Date.now()}`;
        const { data: newCat } = await adminClient
          .from('categories')
          .upsert({ id: `cat-${slug}`, name: catName, slug, description: `${catName} products` }, { onConflict: 'slug' })
          .select('id')
          .single();
        categoryId = newCat?.id;
      }

      if (!categoryId) {
        const { data: fallbackCat } = await adminClient.from('categories').select('id').limit(1);
        categoryId = fallbackCat?.[0]?.id;
      }

      const galleryImages = Array.isArray(product.galleryImages)
        ? product.galleryImages.filter((u: unknown) => typeof u === 'string' && u.trim() !== '')
        : (product.image ? [product.image] : []);

      const primaryImage = (product.image && String(product.image).trim()) || galleryImages[0] || '';

      const rowPayload: Record<string, any> = {
        sku: product.sku.trim().toUpperCase(),
        name: product.name.trim(),
        brand: (product.brand || 'TOTAL').trim(),
        category_id: categoryId,
        subcategory: product.subcategory || '',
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
        key_features: Array.isArray(product.keyFeatures) ? product.keyFeatures.filter((f: string) => f.trim() !== '') : ['Industrial Grade', 'Commercial Warranty'],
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

      res.json({ success: true, product: savedData });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete single product from Supabase products table
  app.post('/api/admin/product/delete', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { id, sku } = req.body;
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

      res.json({ success: true, deletedCount: data?.length ?? 0 });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Clear all products from Supabase products table
  app.post('/api/admin/clear-all-products', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { data, error } = await adminClient
        .from('products')
        .delete()
        .neq('id', 'non-existent-id')
        .select('id');

      if (error) throw error;
      res.json({ success: true, deletedCount: data?.length ?? 0, message: `Deleted ${data?.length ?? 0} products` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
