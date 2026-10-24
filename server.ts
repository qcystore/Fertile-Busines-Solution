import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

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

  // Upsert/Save Product to Supabase using service role
  app.post('/api/admin/product/save', async (req, res) => {
    const adminClient = getAdminSupabase();
    if (!adminClient) {
      return res.status(500).json({ error: 'Supabase service role client not configured' });
    }

    try {
      const { product } = req.body;
      if (!product || !product.sku) {
        return res.status(400).json({ error: 'Product SKU and details are required' });
      }

      // Check if category exists or resolve category_id
      let categoryId = null;
      if (product.category) {
        const { data: catData } = await adminClient
          .from('categories')
          .select('id')
          .ilike('name', product.category)
          .limit(1);
        if (catData && catData.length > 0) {
          categoryId = catData[0].id;
        }
      }

      const rowPayload: Record<string, any> = {
        sku: product.sku.trim().toUpperCase(),
        name: product.name,
        brand: product.brand || 'TOTAL',
        category_id: categoryId,
        subcategory: product.subcategory || '',
        retail_price: Number(product.retailPrice) || 0,
        wholesale_price: Number(product.wholesalePrice) || 0,
        wholesale_moq: Number(product.wholesaleMoq) || 1,
        inventory_count: Number(product.inventoryCount) || 0,
        stock_status: product.stockStatus || 'in-stock',
        depot_location: product.depotLocation || 'Central Depot - Spintex',
        image_url: product.image || '',
        gallery_images: product.galleryImages || (product.image ? [product.image] : []),
        short_description: product.shortDescription || '',
        full_description: product.fullDescription || '',
        key_features: product.keyFeatures || ['Industrial Grade', 'Commercial Warranty'],
        specs: product.specs || [],
        certifications: product.certifications || ['CE', 'ISO 9001'],
        warranty: product.warranty || '1-Year Commercial Warranty',
        is_published: true,
        updated_at: new Date().toISOString(),
      };

      if (product.id && !product.id.startsWith('prod-user-') && !product.id.startsWith('prod-csv-')) {
        rowPayload.id = product.id;
      }

      const { data, error } = await adminClient
        .from('products')
        .upsert(rowPayload, { onConflict: 'sku' })
        .select();

      if (error) throw error;
      res.json({ success: true, product: data?.[0] });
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
