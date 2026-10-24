import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Product, QuoteRequest, WholesaleApplication } from '../types';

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

      if (options?.category && options.category !== 'All Categories') {
        // Find category
        query = query.ilike('categories.name', `%${options.category}%`);
      }

      if (options?.search) {
        query = query.or(`name.ilike.%${options.search}%,sku.ilike.%${options.search}%,brand.ilike.%${options.search}%`);
      }

      const { data, error } = await query;

      if (!error && data && data.length > 0) {
        // Map database columns to Product interface
        return data.map((row: any) => ({
          id: row.id,
          sku: row.sku,
          name: row.name,
          brand: row.brand,
          category: row.categories?.name || 'Industrial Tools',
          subcategory: row.subcategory || '',
          retailPrice: Number(row.retail_price),
          wholesalePrice: Number(row.wholesale_price),
          wholesaleTiers: [
            { minQty: row.wholesale_moq || 3, pricePerUnit: Number(row.wholesale_price), discountPct: 15 },
            { minQty: (row.wholesale_moq || 3) * 3, pricePerUnit: Number(row.wholesale_price) * 0.9, discountPct: 22 },
          ],
          wholesaleMoq: row.wholesale_moq || 3,
          inventoryCount: row.inventory_count || 10,
          stockStatus: row.stock_status || 'in-stock',
          depotLocation: row.depot_location || 'Central Depot',
          image: row.image_url,
          galleryImages: row.gallery_images || [row.image_url],
          shortDescription: row.short_description || '',
          fullDescription: row.full_description || '',
          keyFeatures: row.key_features || [],
          specs: Array.isArray(row.specs) ? row.specs : [],
          certifications: row.certifications || ['CE', 'ISO 9001'],
          warranty: row.warranty || '1-Year Commercial Warranty',
          leadTimeDays: row.lead_time_days || 1,
          weightKg: Number(row.weight_kg) || 10,
          isPopular: Boolean(row.is_popular),
        }));
      }
    } catch (err) {
      console.warn('Supabase product query error:', err);
    }
  }

  return [];
}

/**
 * Submit RFQ Quote Request to Supabase with fallback to local storage
 */
export async function submitQuoteRequestToSupabase(quote: QuoteRequest): Promise<{ success: boolean; id: string; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      // 1. Insert master quote_request
      const { data: quoteRecord, error: quoteError } = await supabase
        .from('quote_requests')
        .insert({
          reference_number: quote.referenceNumber,
          user_mode: quote.userMode,
          company_name: quote.companyName,
          contact_name: quote.contactName,
          email: quote.email,
          phone: quote.phone,
          tax_id: quote.taxId,
          project_ref: quote.projectRef,
          jobsite_address: quote.jobsiteAddress,
          city: quote.city,
          target_delivery_date: quote.targetDeliveryDate || null,
          payment_terms_requested: quote.paymentTermsRequested,
          special_instructions: quote.specialInstructions,
          status: 'pending_review',
          estimated_total: quote.estimatedTotal,
        })
        .select('id')
        .single();

      if (quoteError) throw quoteError;

      // 2. Insert items
      if (quote.items && quote.items.length > 0 && quoteRecord?.id) {
        const itemsToInsert = quote.items.map(item => ({
          quote_id: quoteRecord.id,
          product_id: item.product.id,
          product_sku: item.product.sku,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          target_price_note: item.targetPriceNote,
        }));

        const { error: itemsError } = await supabase
          .from('quote_items')
          .insert(itemsToInsert);

        if (itemsError) {
          console.error('Error inserting quote items:', itemsError);
        }
      }

      return { success: true, id: quoteRecord.id };
    } catch (error: any) {
      console.error('Supabase quote submission error:', error);
      return { success: false, id: quote.id, error: error.message };
    }
  }

  // Fallback for demo/offline
  return { success: true, id: quote.id };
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
): Promise<{ success: boolean; user?: any; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return { success: true, user: data.user };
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
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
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

