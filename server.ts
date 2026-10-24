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
