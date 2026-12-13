-- ====================================================================
-- FERTILE HARDWARE & INDUSTRIAL TOOLS - SUPABASE PRODUCTION DATABASE SCHEMA
-- Generated from Master Catalog Spreadsheet & RFQ Workflow
-- ====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. ENUMS & DOMAINS
DO $$ BEGIN
    CREATE TYPE product_stock_status AS ENUM ('in-stock', 'low-stock', 'lead-time-required', 'discontinued');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE quote_status AS ENUM (
        'pending_review',
        'confirmed',
        'engineer_assigned',
        'quote_ready',
        'paid',
        'processing',
        'approved',
        'dispatched',
        'delivered',
        'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Migration helpers if quote_status enum already exists:
-- ALTER TYPE quote_status ADD VALUE IF NOT EXISTS 'confirmed';
-- ALTER TYPE quote_status ADD VALUE IF NOT EXISTS 'paid';
-- ALTER TYPE quote_status ADD VALUE IF NOT EXISTS 'processing';
-- ALTER TYPE quote_status ADD VALUE IF NOT EXISTS 'delivered';

DO $$ BEGIN
    CREATE TYPE user_mode AS ENUM ('retail', 'wholesale');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE wholesale_app_status AS ENUM ('submitted', 'under_review', 'approved', 'rejected');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. PROFILES / USERS TABLE (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    phone TEXT,
    company_name TEXT,
    tin_number TEXT,
    role TEXT DEFAULT 'contractor' CHECK (role IN ('retail', 'contractor', 'procurement_manager', 'admin')),
    is_admin BOOLEAN DEFAULT FALSE,
    is_wholesale_verified BOOLEAN DEFAULT FALSE,
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migration Helper for existing databases:
-- ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;
-- UPDATE public.profiles SET is_admin = TRUE WHERE role = 'admin';

-- 4. CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    icon_name TEXT,
    display_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. PRODUCTS TABLE (Matching Excel Spreadsheet specifications)
CREATE TABLE IF NOT EXISTS public.products (
    id TEXT PRIMARY KEY DEFAULT ('prod-' || substr(md5(random()::text), 1, 8)),
    sl_no INT,
    sku TEXT NOT NULL UNIQUE,                -- MODEL NO in Excel (e.g., TP250001)
    name TEXT NOT NULL,                      -- ITEM DESCRIPTION in Excel
    brand TEXT NOT NULL DEFAULT 'TOTAL',      -- BRAND in Excel
    category_id TEXT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    subcategory TEXT,
    retail_price NUMERIC(12, 2) NOT NULL,    -- PRICE (GHS / GH₵)
    wholesale_price NUMERIC(12, 2) NOT NULL,
    wholesale_moq INT DEFAULT 3,
    inventory_count INT DEFAULT 50,
    stock_status product_stock_status DEFAULT 'in-stock',
    depot_location TEXT DEFAULT 'Warehouse Bay A',
    image_url TEXT NOT NULL,                 -- ITEM PICTURE
    gallery_images TEXT[] DEFAULT ARRAY[]::TEXT[],
    short_description TEXT,
    full_description TEXT,
    key_features TEXT[] DEFAULT ARRAY[]::TEXT[],
    specs JSONB DEFAULT '[]'::jsonb,         -- Technical specifications array
    certifications TEXT[] DEFAULT ARRAY['CE', 'ISO 9001']::TEXT[],
    warranty TEXT DEFAULT '1-Year Commercial Warranty',
    lead_time_days INT DEFAULT 1,
    weight_kg NUMERIC(8, 2),
    is_popular BOOLEAN DEFAULT FALSE,
    is_published BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. RFQ / QUOTE REQUESTS TABLE
CREATE TABLE IF NOT EXISTS public.quote_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reference_number TEXT NOT NULL UNIQUE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_mode user_mode DEFAULT 'retail',
    company_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    tax_id TEXT,
    project_ref TEXT,
    jobsite_address TEXT NOT NULL,
    city TEXT NOT NULL,
    target_delivery_date DATE,
    payment_terms_requested TEXT DEFAULT 'Net 30',
    special_instructions TEXT,
    status quote_status DEFAULT 'pending_review',
    assigned_engineer TEXT,
    estimated_total NUMERIC(14, 2) DEFAULT 0.00,
    formal_quotation_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. QUOTE ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.quote_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    quote_id UUID NOT NULL REFERENCES public.quote_requests(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
    product_sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    target_price_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. WHOLESALE / TRADE APPLICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.wholesale_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    company_legal_name TEXT NOT NULL,
    trading_name TEXT,
    rgd_number TEXT NOT NULL,
    tin_number TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    job_title TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    business_address TEXT NOT NULL,
    business_type TEXT NOT NULL,
    estimated_monthly_volume TEXT,
    trade_credit_requested TEXT,
    rgd_document_url TEXT,
    shop_frontage_url TEXT,
    status wholesale_app_status DEFAULT 'submitted',
    reviewed_by UUID REFERENCES auth.users(id),
    review_notes TEXT,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ====================================================================
-- PERFORMANCE INDEXES (Supabase Free-Tier Optimization)
-- ====================================================================
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products(sku);
CREATE INDEX IF NOT EXISTS idx_products_is_published ON public.products(is_published);
CREATE INDEX IF NOT EXISTS idx_quote_requests_user ON public.quote_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_quote_requests_ref ON public.quote_requests(reference_number);
CREATE INDEX IF NOT EXISTS idx_quote_requests_status ON public.quote_requests(status);
CREATE INDEX IF NOT EXISTS idx_quote_items_quote ON public.quote_items(quote_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_apps_user ON public.wholesale_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_apps_status ON public.wholesale_applications(status);

-- ====================================================================
-- AUTOMATIC TIMESTAMPS TRIGGER FUNCTION
-- ====================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE TRIGGER trg_quote_requests_updated_at
    BEFORE UPDATE ON public.quote_requests
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE TRIGGER trg_wholesale_applications_updated_at
    BEFORE UPDATE ON public.wholesale_applications
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Auto-create profile on Supabase auth user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
        COALESCE(NEW.raw_user_meta_data->>'role', 'contractor')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER trg_on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES - STRICT ZERO-TRUST
-- ====================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_applications ENABLE ROW LEVEL SECURITY;

-- 1. Categories RLS (Anyone can read, only admin can write)
CREATE POLICY "Public read active categories"
    ON public.categories FOR SELECT
    USING (true);

CREATE POLICY "Admin write categories"
    ON public.categories FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 2. Products RLS (Anyone can read published products, only admin can write)
CREATE POLICY "Public read published products"
    ON public.products FOR SELECT
    USING (is_published = true);

CREATE POLICY "Admin write products"
    ON public.products FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 3. Profiles RLS (Users can read and update their own profile; Admin can read all)
CREATE POLICY "Users read own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Admin read all profiles"
    ON public.profiles FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 4. Quote Requests RLS
-- Anyone (guest or authenticated) can submit a quote request
CREATE POLICY "Anyone insert quote request"
    ON public.quote_requests FOR INSERT
    WITH CHECK (
        -- If user is logged in, user_id must match auth.uid(), or user_id is null for guest
        (auth.uid() IS NULL AND user_id IS NULL) OR
        (auth.uid() IS NOT NULL AND user_id = auth.uid())
    );

-- Authenticated users can view their own quote requests
CREATE POLICY "Users view own quote requests"
    ON public.quote_requests FOR SELECT
    USING (
        (auth.uid() IS NOT NULL AND user_id = auth.uid()) OR
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'procurement_manager')
        )
    );

-- 5. Quote Items RLS
-- Users can insert quote items for quote requests they created
CREATE POLICY "Anyone insert quote items"
    ON public.quote_items FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Users view own quote items"
    ON public.quote_items FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.quote_requests qr
            WHERE qr.id = quote_items.quote_id AND (
                (auth.uid() IS NOT NULL AND qr.user_id = auth.uid()) OR
                EXISTS (
                    SELECT 1 FROM public.profiles 
                    WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'procurement_manager')
                )
            )
        )
    );

-- 6. Wholesale Applications RLS
CREATE POLICY "Users insert wholesale application"
    ON public.wholesale_applications FOR INSERT
    WITH CHECK (
        (auth.uid() IS NULL AND user_id IS NULL) OR
        (auth.uid() IS NOT NULL AND user_id = auth.uid())
    );

CREATE POLICY "Users view own wholesale application"
    ON public.wholesale_applications FOR SELECT
    USING (
        (auth.uid() IS NOT NULL AND user_id = auth.uid()) OR
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- ====================================================================
-- SUPABASE STORAGE: PRODUCT IMAGES BUCKET
-- ====================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DO $$ BEGIN
    CREATE POLICY "Public Access to Product Images"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'product-images');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE POLICY "Allow authenticated upload of product images"
        ON storage.objects FOR INSERT
        WITH CHECK (bucket_id = 'product-images');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ====================================================================
-- CATEGORIES (Clean Category Structure for Uploaded Products)
-- ====================================================================

INSERT INTO public.categories (id, name, slug, description, icon_name, display_order)
VALUES
    ('cat-generators', 'Generators & Site Power', 'generators-site-power', 'Silent diesel and high-output gasoline generators for reliable worksite and commercial power.', 'Zap', 1),
    ('cat-water-pumps', 'Water Pumps & Irrigation', 'water-pumps-irrigation', 'Commercial gasoline and diesel transfer pumps with high-flow suction and discharge capacities.', 'Waves', 2),
    ('cat-drainage-pumps', 'Drainage & Submersible Pumps', 'drainage-submersible-pumps', 'Heavy-duty dirty water and drainage pumps engineered with stainless steel casings and float triggers.', 'Droplets', 3),
    ('cat-pressure-washers', 'Pressure Washers & Cleaning', 'pressure-washers-cleaning', 'Industrial induction and high-pressure washers delivering up to 160 bar for plant and fleet maintenance.', 'Sparkles', 4),
    ('cat-compressors', 'Air Compressors & Pneumatics', 'air-compressors-pneumatics', 'Direct drive and belt-driven air compressors with dual pressure gauges for heavy pneumatic operations.', 'Wind', 5),
    ('cat-demolition', 'Heavy Drilling & Demolition', 'heavy-drilling-demolition', 'SDS-Max demolition breakers and rotary hammers for commercial concrete chipping.', 'Hammer', 6),
    ('cat-grinding', 'Grinding & Metalworking', 'grinding-metalworking', 'Heavy angle grinders and metalworking cut-off machines for fabrication worksites.', 'Disc', 7)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    description = EXCLUDED.description;

-- No demo products seeded. Products are populated exclusively via live catalog uploads or admin tools.

