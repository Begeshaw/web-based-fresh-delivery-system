-- ============================================================================
-- Web-Based Fresh Delivery System for Chiro City
-- Oda Bultum University - Department of Computer Science
-- Database Schema (17 Core Tables + System Settings)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper function for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- 1. ROLES
CREATE TABLE IF NOT EXISTS public.roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE CHECK (name IN ('customer', 'farmer', 'delivery', 'admin')),
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. KEBELES (Configurable Chiro City delivery zones managed by Admin)
CREATE TABLE IF NOT EXISTS public.kebeles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    name_om TEXT,
    name_am TEXT,
    zone_description TEXT,
    delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 30.00 CHECK (delivery_fee >= 0),
    estimated_minutes INTEGER NOT NULL DEFAULT 45 CHECK (estimated_minutes > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PROFILES (Linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES public.roles(id) ON DELETE RESTRICT,
    role_name TEXT NOT NULL DEFAULT 'customer' CHECK (role_name IN ('customer', 'farmer', 'delivery', 'admin')),
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    phone TEXT,
    email TEXT NOT NULL,
    avatar_url TEXT,
    kebele_id UUID REFERENCES public.kebeles(id) ON DELETE SET NULL,
    address_detail TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'om', 'am')),
    is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. FARMER PROFILES
CREATE TABLE IF NOT EXISTS public.farmer_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    farm_name TEXT NOT NULL CHECK (char_length(trim(farm_name)) >= 2),
    kebele_id UUID REFERENCES public.kebeles(id) ON DELETE SET NULL,
    farm_location TEXT NOT NULL DEFAULT 'Chiro Area',
    id_document_number TEXT,
    license_document_url TEXT,
    description TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    rejection_reason TEXT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. DELIVERY PROFILES
CREATE TABLE IF NOT EXISTS public.delivery_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    vehicle_type TEXT NOT NULL DEFAULT 'motorcycle' CHECK (vehicle_type IN ('on_foot', 'bicycle', 'motorcycle', 'bajaj', 'van')),
    plate_number TEXT,
    national_id_number TEXT,
    service_kebele_id UUID REFERENCES public.kebeles(id) ON DELETE SET NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    rejection_reason TEXT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    total_deliveries INTEGER NOT NULL DEFAULT 0 CHECK (total_deliveries >= 0),
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. CATEGORIES
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    name_om TEXT,
    name_am TEXT,
    description TEXT,
    icon TEXT DEFAULT '🥬',
    image_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PRODUCTS
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES public.farmer_profiles(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
    name_om TEXT,
    name_am TEXT,
    description TEXT NOT NULL,
    image_url TEXT,
    unit TEXT NOT NULL CHECK (unit IN ('kg', 'bunch', 'piece', 'crate')),
    price_etb NUMERIC(10, 2) NOT NULL CHECK (price_etb > 0),
    available_quantity NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
    harvest_info TEXT,
    harvest_date DATE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. CARTS
CREATE TABLE IF NOT EXISTS public.carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. CART ITEMS
CREATE TABLE IF NOT EXISTS public.cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (cart_id, product_id)
);

-- 10. ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    kebele_id UUID NOT NULL REFERENCES public.kebeles(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    delivery_instructions TEXT,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash_on_delivery', 'chapa_sandbox', 'telebirr_sandbox', 'cbe_birr_sandbox', 'wallet_test')),
    payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid_test', 'cod_pending', 'cod_collected', 'failed', 'cancelled', 'refunded_test')),
    order_status TEXT NOT NULL DEFAULT 'pending' CHECK (order_status IN ('pending', 'accepted', 'rejected', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled')),
    subtotal_etb NUMERIC(12, 2) NOT NULL CHECK (subtotal_etb >= 0),
    delivery_fee_etb NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee_etb >= 0),
    total_etb NUMERIC(12, 2) NOT NULL CHECK (total_etb >= 0),
    cancellation_reason TEXT,
    is_offline_synced BOOLEAN NOT NULL DEFAULT FALSE,
    client_offline_id TEXT UNIQUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. ORDER ITEMS
CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    farmer_id UUID NOT NULL REFERENCES public.farmer_profiles(id) ON DELETE RESTRICT,
    product_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    unit_price_etb NUMERIC(10, 2) NOT NULL CHECK (unit_price_etb > 0),
    quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    line_total_etb NUMERIC(12, 2) NOT NULL CHECK (line_total_etb >= 0),
    farmer_status TEXT NOT NULL DEFAULT 'pending' CHECK (farmer_status IN ('pending', 'accepted', 'rejected', 'preparing', 'ready_for_pickup')),
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. DELIVERY ASSIGNMENTS (Exact 7 statuses from specification)
CREATE TABLE IF NOT EXISTS public.delivery_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
    delivery_person_id UUID REFERENCES public.delivery_profiles(id) ON DELETE SET NULL,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'Waiting for Assignment' CHECK (
        status IN (
            'Waiting for Assignment',
            'Assigned',
            'Accepted',
            'Picked Up',
            'Out for Delivery',
            'Delivered',
            'Failed Delivery'
        )
    ),
    delivery_fee_etb NUMERIC(10, 2) NOT NULL DEFAULT 30.00 CHECK (delivery_fee_etb >= 0),
    pickup_confirmed_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    failure_reason TEXT,
    delivery_notes TEXT,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. PAYMENTS
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash_on_delivery', 'chapa_sandbox', 'telebirr_sandbox', 'cbe_birr_sandbox', 'wallet_test')),
    tx_ref TEXT NOT NULL UNIQUE,
    provider_ref TEXT,
    amount_etb NUMERIC(12, 2) NOT NULL CHECK (amount_etb >= 0),
    currency TEXT NOT NULL DEFAULT 'ETB',
    status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'pending', 'success_test', 'cod_pending', 'cod_collected', 'failed', 'cancelled')),
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    gateway_response JSONB,
    verified_at TIMESTAMPTZ,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. WALLET LEDGER (Test-mode only internal financial ledger)
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('credit_test', 'debit_test', 'settlement_test', 'fee_test', 'refund_test')),
    amount_etb NUMERIC(12, 2) NOT NULL CHECK (amount_etb > 0),
    balance_after_etb NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (balance_after_etb >= 0),
    description TEXT NOT NULL,
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. REVIEWS
CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    farmer_id UUID NOT NULL REFERENCES public.farmer_profiles(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (order_id, product_id, customer_id)
);

-- 16. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'system' CHECK (type IN ('order', 'delivery', 'payment', 'verification', 'system')),
    reference_id UUID,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. SETTLEMENTS (Test-mode farmer & delivery settlement records)
CREATE TABLE IF NOT EXISTS public.settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    recipient_role TEXT NOT NULL CHECK (recipient_role IN ('farmer', 'delivery')),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    gross_amount_etb NUMERIC(12, 2) NOT NULL CHECK (gross_amount_etb >= 0),
    platform_fee_etb NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (platform_fee_etb >= 0),
    net_amount_etb NUMERIC(12, 2) NOT NULL CHECK (net_amount_etb >= 0),
    status TEXT NOT NULL DEFAULT 'pending_test' CHECK (status IN ('pending_test', 'settled_test', 'cancelled')),
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    settled_at TIMESTAMPTZ,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (recipient_id, recipient_role, order_id)
);

-- 18. SYSTEM SETTINGS (Admin-configurable platform parameters)
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_role_name ON public.profiles(role_name);
CREATE INDEX IF NOT EXISTS idx_farmer_profiles_status ON public.farmer_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_farmer ON public.products(farmer_id);
CREATE INDEX IF NOT EXISTS idx_products_available ON public.products(is_available, available_quantity);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_farmer ON public.order_items(farmer_id, farmer_status);
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_status ON public.delivery_assignments(status);
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_person ON public.delivery_assignments(delivery_person_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_tx_ref ON public.payments(tx_ref);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON public.wallet_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_settlements_recipient ON public.settlements(recipient_id, created_at DESC);

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'kebeles', 'profiles', 'farmer_profiles', 'delivery_profiles',
        'categories', 'products', 'carts', 'cart_items', 'orders',
        'order_items', 'delivery_assignments', 'payments', 'settlements'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
            tbl, tbl
        );
    END LOOP;
END;
$$;


-- ============================================================================
-- Web-Based Fresh Delivery System for Chiro City
-- Database Functions, Triggers & Atomic Business Operations
-- ============================================================================

-- 1. ROLE & IDENTITY HELPERS (Used by RLS Policies & RPCs)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role_name FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role_name = 'admin' AND is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role_name = 'admin' AND is_super_admin = TRUE AND is_active = TRUE
    );
$$;

-- Trigger: Protects Super Admin account from being modified, disabled, or deleted by any other user
CREATE OR REPLACE FUNCTION public.protect_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.is_super_admin = TRUE THEN
            RAISE EXCEPTION 'Protected Super Admin account cannot be deleted.';
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.is_super_admin = TRUE THEN
        IF auth.uid() IS NOT NULL AND auth.uid() <> OLD.id THEN
            RAISE EXCEPTION 'Protected Super Admin cannot be modified by another user.';
        END IF;
        IF NEW.is_super_admin = FALSE OR NEW.role_name <> 'admin' OR NEW.is_active = FALSE THEN
            RAISE EXCEPTION 'Super Admin privileges and active status cannot be revoked.';
        END IF;
    END IF;

    IF NEW.is_super_admin = TRUE AND (TG_OP = 'INSERT' OR OLD.is_super_admin = FALSE) THEN
        IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
            RAISE EXCEPTION 'Only an existing Super Admin or server migration can grant Super Admin privileges.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_super_admin ON public.profiles;
CREATE TRIGGER trg_protect_super_admin
    BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_super_admin();

CREATE OR REPLACE FUNCTION public.current_farmer_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.farmer_profiles WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_delivery_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.delivery_profiles WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_order_customer(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.orders WHERE id = p_order_id AND customer_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_farmer_on_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.order_items
        WHERE order_id = p_order_id AND farmer_id = public.current_farmer_id()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_delivery_on_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.delivery_assignments
        WHERE order_id = p_order_id AND delivery_person_id = public.current_delivery_id()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_open_delivery_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.delivery_profiles dp
        WHERE dp.id = public.current_delivery_id() AND dp.verification_status = 'verified'
    ) AND EXISTS (
        SELECT 1
        FROM public.orders o
        JOIN public.delivery_assignments da ON da.order_id = o.id
        WHERE o.id = p_order_id
          AND da.status = 'Waiting for Assignment'
          AND o.order_status IN ('accepted', 'preparing', 'ready_for_pickup')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_customer_of_delivery_profile(p_delivery_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.delivery_assignments da
        JOIN public.orders o ON o.id = da.order_id
        WHERE da.delivery_person_id = p_delivery_profile_id
          AND o.customer_id = auth.uid()
    );
$$;

-- 2. AUTH SIGNUP TRIGGER: Creates profile & role-specific sub-profile safely
-- Security: Public signup metadata can NEVER grant 'admin' role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_requested_role TEXT;
    v_safe_role TEXT;
    v_role_id UUID;
    v_full_name TEXT;
    v_phone TEXT;
    v_lang TEXT;
    v_farm_name TEXT;
    v_farm_location TEXT;
    v_vehicle_type TEXT;
BEGIN
    v_requested_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer');
    IF v_requested_role IN ('customer', 'farmer', 'delivery') THEN
        v_safe_role := v_requested_role;
    ELSE
        v_safe_role := 'customer';
    END IF;

    SELECT id INTO v_role_id FROM public.roles WHERE name = v_safe_role LIMIT 1;
    v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1));
    v_phone := NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), '');
    v_lang := COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'preferred_language', ''), 'en');
    IF v_lang NOT IN ('en', 'om', 'am') THEN
        v_lang := 'en';
    END IF;

    INSERT INTO public.profiles (id, role_id, role_name, full_name, phone, email, preferred_language)
    VALUES (NEW.id, v_role_id, v_safe_role, v_full_name, v_phone, NEW.email, v_lang)
    ON CONFLICT (id) DO NOTHING;

    IF v_safe_role = 'customer' THEN
        INSERT INTO public.carts (customer_id) VALUES (NEW.id) ON CONFLICT (customer_id) DO NOTHING;
    ELSIF v_safe_role = 'farmer' THEN
        v_farm_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'farm_name'), ''), v_full_name || ' Farm');
        v_farm_location := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'farm_location'), ''), 'Chiro Area');
        INSERT INTO public.farmer_profiles (user_id, farm_name, farm_location, id_document_number, description, verification_status)
        VALUES (
            NEW.id,
            v_farm_name,
            v_farm_location,
            NULLIF(trim(NEW.raw_user_meta_data ->> 'id_document_number'), ''),
            NULLIF(trim(NEW.raw_user_meta_data ->> 'farm_description'), ''),
            'pending'
        )
        ON CONFLICT (user_id) DO NOTHING;
    ELSIF v_safe_role = 'delivery' THEN
        v_vehicle_type := COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'vehicle_type', ''), 'motorcycle');
        IF v_vehicle_type NOT IN ('on_foot', 'bicycle', 'motorcycle', 'bajaj', 'van') THEN
            v_vehicle_type := 'motorcycle';
        END IF;
        INSERT INTO public.delivery_profiles (user_id, vehicle_type, plate_number, national_id_number, verification_status)
        VALUES (
            NEW.id,
            v_vehicle_type,
            NULLIF(trim(NEW.raw_user_meta_data ->> 'plate_number'), ''),
            NULLIF(trim(NEW.raw_user_meta_data ->> 'national_id_number'), ''),
            'pending'
        )
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

-- 2B. WALLET BALANCE HELPER, IMMUTABILITY TRIGGER (BR-08) & TEST-MODE TOP-UP
CREATE OR REPLACE FUNCTION public.get_wallet_balance(p_user_id UUID)
RETURNS NUMERIC(12, 2)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        SUM(CASE WHEN entry_type IN ('credit_test', 'settlement_test', 'refund_test') THEN amount_etb ELSE -amount_etb END),
        0.00
    )::NUMERIC(12, 2)
    FROM public.wallet_ledger
    WHERE user_id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.prevent_wallet_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Wallet ledger entries are immutable (BR-08); record a new correction entry instead.';
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_ledger_immutable ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_immutable
    BEFORE UPDATE OR DELETE ON public.wallet_ledger
    FOR EACH ROW EXECUTE FUNCTION public.prevent_wallet_ledger_mutation();

CREATE OR REPLACE FUNCTION public.credit_test_wallet(
    p_amount NUMERIC,
    p_description TEXT DEFAULT 'Test-mode wallet credit'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_prev_bal NUMERIC(12, 2);
    v_new_bal NUMERIC(12, 2);
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 50000 THEN
        RAISE EXCEPTION 'Test credit amount must be between 1 and 50,000 ETB.';
    END IF;

    v_prev_bal := public.get_wallet_balance(v_user_id);
    v_new_bal := v_prev_bal + ROUND(p_amount, 2);

    INSERT INTO public.wallet_ledger (user_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
    VALUES (v_user_id, 'credit_test', ROUND(p_amount, 2), v_new_bal, COALESCE(NULLIF(trim(p_description), ''), 'Test-mode wallet credit'), TRUE);

    RETURN jsonb_build_object('balance_etb', v_new_bal, 'credited_etb', ROUND(p_amount, 2), 'is_test_mode', TRUE);
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. SECURE ATOMIC ORDER PLACEMENT
-- Validates stock, farmer verification, server-side prices, kebele fee, prevents overselling & duplicate offline syncs.
CREATE OR REPLACE FUNCTION public.place_order_secure(
    p_items JSONB,
    p_kebele_id UUID,
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_delivery_address TEXT,
    p_delivery_instructions TEXT DEFAULT NULL,
    p_payment_method TEXT DEFAULT 'cash_on_delivery',
    p_client_offline_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_existing_order RECORD;
    v_kebele RECORD;
    v_item JSONB;
    v_product RECORD;
    v_qty NUMERIC(10, 2);
    v_subtotal NUMERIC(12, 2) := 0;
    v_total NUMERIC(12, 2);
    v_order_id UUID;
    v_order_number TEXT;
    v_tx_ref TEXT;
    v_payment_status TEXT;
    v_farmer_ids UUID[] := '{}';
    v_fid UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to place an order.';
    END IF;

    IF p_payment_method NOT IN ('cash_on_delivery', 'chapa_sandbox', 'telebirr_sandbox', 'cbe_birr_sandbox', 'wallet_test') THEN
        RAISE EXCEPTION 'Invalid payment method.';
    END IF;

    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one product.';
    END IF;

    IF char_length(trim(COALESCE(p_customer_name, ''))) < 2 OR char_length(trim(COALESCE(p_customer_phone, ''))) < 7 OR char_length(trim(COALESCE(p_delivery_address, ''))) < 3 THEN
        RAISE EXCEPTION 'Valid recipient name, phone number, and detailed delivery address are required.';
    END IF;

    -- Idempotency check for offline queue synchronization
    IF p_client_offline_id IS NOT NULL THEN
        SELECT id, order_number, total_etb, order_status, payment_status
        INTO v_existing_order
        FROM public.orders
        WHERE client_offline_id = p_client_offline_id AND customer_id = v_user_id
        LIMIT 1;

        IF FOUND THEN
            RETURN jsonb_build_object(
                'order_id', v_existing_order.id,
                'order_number', v_existing_order.order_number,
                'total_etb', v_existing_order.total_etb,
                'order_status', v_existing_order.order_status,
                'payment_status', v_existing_order.payment_status,
                'deduplicated', TRUE
            );
        END IF;
    END IF;

    -- Validate Kebele & fetch authoritative delivery fee
    SELECT * INTO v_kebele FROM public.kebeles WHERE id = p_kebele_id AND is_active = TRUE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected Chiro City kebele is not active or does not exist.';
    END IF;

    -- First pass: lock product rows in deterministic order to prevent deadlocks & overselling
    FOR v_item IN
        SELECT value FROM jsonb_array_elements(p_items) AS value
        ORDER BY (value ->> 'product_id')
    LOOP
        v_qty := (v_item ->> 'quantity')::NUMERIC(10, 2);
        IF v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Invalid quantity for product %', v_item ->> 'product_id';
        END IF;

        SELECT p.*, fp.verification_status, fp.user_id AS farmer_user_id
        INTO v_product
        FROM public.products p
        JOIN public.farmer_profiles fp ON fp.id = p.farmer_id
        WHERE p.id = (v_item ->> 'product_id')::UUID
        FOR UPDATE OF p;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Product not found: %', v_item ->> 'product_id';
        END IF;

        IF v_product.verification_status <> 'verified' THEN
            RAISE EXCEPTION 'Product "%" belongs to an unverified farmer and cannot be ordered.', v_product.name;
        END IF;

        IF NOT v_product.is_available OR v_product.available_quantity < v_qty THEN
            RAISE EXCEPTION 'Insufficient stock for "%". Available: % %', v_product.name, v_product.available_quantity, v_product.unit;
        END IF;

        v_subtotal := v_subtotal + ROUND(v_product.price_etb * v_qty, 2);
    END LOOP;

    v_total := v_subtotal + v_kebele.delivery_fee;

    IF p_payment_method = 'wallet_test' THEN
        IF public.get_wallet_balance(v_user_id) < v_total THEN
            RAISE EXCEPTION 'Insufficient test wallet balance (BR-08). Current balance: % ETB, required: % ETB.', public.get_wallet_balance(v_user_id), v_total;
        END IF;
    END IF;

    v_order_number := 'CHR-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 6));
    v_tx_ref := 'TX-' || v_order_number || '-' || floor(extract(epoch FROM NOW()))::TEXT;
    v_payment_status := CASE
        WHEN p_payment_method = 'cash_on_delivery' THEN 'cod_pending'
        WHEN p_payment_method = 'wallet_test' THEN 'paid_test'
        ELSE 'pending'
    END;

    INSERT INTO public.orders (
        order_number, customer_id, kebele_id, customer_name, customer_phone,
        delivery_address, delivery_instructions, payment_method, payment_status,
        order_status, subtotal_etb, delivery_fee_etb, total_etb,
        is_offline_synced, client_offline_id
    )
    VALUES (
        v_order_number, v_user_id, p_kebele_id, trim(p_customer_name), trim(p_customer_phone),
        trim(p_delivery_address), NULLIF(trim(COALESCE(p_delivery_instructions, '')), ''),
        p_payment_method, v_payment_status, 'pending', v_subtotal, v_kebele.delivery_fee, v_total,
        (p_client_offline_id IS NOT NULL), p_client_offline_id
    )
    RETURNING id INTO v_order_id;

    -- Second pass: create order_items & deduct stock atomically
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) AS value LOOP
        v_qty := (v_item ->> 'quantity')::NUMERIC(10, 2);
        SELECT p.*, fp.user_id AS farmer_user_id INTO v_product
        FROM public.products p
        JOIN public.farmer_profiles fp ON fp.id = p.farmer_id
        WHERE p.id = (v_item ->> 'product_id')::UUID;

        INSERT INTO public.order_items (
            order_id, product_id, farmer_id, product_name, unit,
            unit_price_etb, quantity, line_total_etb, farmer_status
        )
        VALUES (
            v_order_id, v_product.id, v_product.farmer_id, v_product.name, v_product.unit,
            v_product.price_etb, v_qty, ROUND(v_product.price_etb * v_qty, 2), 'pending'
        );

        UPDATE public.products
        SET available_quantity = available_quantity - v_qty,
            is_available = CASE WHEN (available_quantity - v_qty) <= 0 THEN FALSE ELSE is_available END
        WHERE id = v_product.id;

        IF NOT (v_product.farmer_user_id = ANY(v_farmer_ids)) THEN
            v_farmer_ids := array_append(v_farmer_ids, v_product.farmer_user_id);
        END IF;
    END LOOP;

    -- Create initial delivery assignment record
    INSERT INTO public.delivery_assignments (order_id, status, delivery_fee_etb)
    VALUES (v_order_id, 'Waiting for Assignment', v_kebele.delivery_fee);

    -- Create initial payment record
    INSERT INTO public.payments (
        order_id, customer_id, payment_method, tx_ref, amount_etb, status, is_test_mode, verified_at
    )
    VALUES (
        v_order_id, v_user_id, p_payment_method, v_tx_ref, v_total,
        CASE
            WHEN p_payment_method = 'cash_on_delivery' THEN 'cod_pending'
            WHEN p_payment_method = 'wallet_test' THEN 'success_test'
            ELSE 'initiated'
        END,
        TRUE,
        CASE WHEN p_payment_method = 'wallet_test' THEN NOW() ELSE NULL END
    );

    -- Deduct test wallet atomically when paying via wallet_test (BR-08: balance >= 0)
    IF p_payment_method = 'wallet_test' THEN
        INSERT INTO public.wallet_ledger (user_id, order_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
        VALUES (
            v_user_id, v_order_id, 'debit_test', v_total,
            public.get_wallet_balance(v_user_id) - v_total,
            'Test wallet payment for order ' || v_order_number, TRUE
        );
    END IF;

    -- Clear customer's active cart
    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE customer_id = v_user_id);

    -- Notify customer
    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_user_id,
        'Order Placed: ' || v_order_number,
        'Your order total is ' || v_total || ' ETB. Status: Pending farmer confirmation.',
        'order',
        v_order_id
    );

    -- Notify farmers
    FOREACH v_fid IN ARRAY v_farmer_ids LOOP
        INSERT INTO public.notifications (user_id, title, message, type, reference_id)
        VALUES (
            v_fid,
            'New Customer Order: ' || v_order_number,
            'You have a new fresh produce order awaiting your confirmation.',
            'order',
            v_order_id
        );
    END LOOP;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'order_number', v_order_number,
        'tx_ref', v_tx_ref,
        'subtotal_etb', v_subtotal,
        'delivery_fee_etb', v_kebele.delivery_fee,
        'total_etb', v_total,
        'order_status', 'pending',
        'payment_status', v_payment_status,
        'deduplicated', FALSE
    );
END;
$$;

-- 4. CUSTOMER ORDER CANCELLATION (Restores stock safely if eligible)
CREATE OR REPLACE FUNCTION public.cancel_order_secure(
    p_order_id UUID,
    p_reason TEXT DEFAULT 'Cancelled by customer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_order RECORD;
    v_oi RECORD;
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found.';
    END IF;

    IF v_order.customer_id <> v_user_id AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Not authorized to cancel this order.';
    END IF;

    IF v_order.order_status NOT IN ('pending', 'accepted', 'preparing', 'ready_for_pickup') THEN
        RAISE EXCEPTION 'Order cannot be cancelled after pickup or completion (status: %).', v_order.order_status;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.delivery_assignments da
        WHERE da.order_id = p_order_id AND da.status IN ('Picked Up', 'Out for Delivery', 'Delivered')
    ) THEN
        RAISE EXCEPTION 'Order cannot be cancelled after pickup (BR-06).';
    END IF;

    -- Restore inventory
    FOR v_oi IN SELECT * FROM public.order_items WHERE order_id = p_order_id LOOP
        UPDATE public.products
        SET available_quantity = available_quantity + v_oi.quantity,
            is_available = TRUE
        WHERE id = v_oi.product_id;
    END LOOP;

    -- Refund paid test-mode orders to customer test wallet (BR-06)
    IF v_order.payment_status = 'paid_test' AND v_order.total_etb > 0 THEN
        INSERT INTO public.wallet_ledger (user_id, order_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
        VALUES (
            v_order.customer_id, p_order_id, 'refund_test', v_order.total_etb,
            public.get_wallet_balance(v_order.customer_id) + v_order.total_etb,
            'Test wallet refund for cancelled order ' || v_order.order_number, TRUE
        );
    END IF;

    UPDATE public.orders
    SET order_status = 'cancelled',
        payment_status = CASE WHEN payment_status = 'paid_test' THEN 'refunded_test' ELSE 'cancelled' END,
        cancellation_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled by customer')
    WHERE id = p_order_id;

    UPDATE public.delivery_assignments
    SET status = 'Failed Delivery',
        failure_reason = 'Order cancelled'
    WHERE order_id = p_order_id;

    UPDATE public.payments
    SET status = 'cancelled'
    WHERE order_id = p_order_id AND status IN ('initiated', 'pending', 'cod_pending');

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_order.customer_id,
        'Order Cancelled: ' || v_order.order_number,
        'Your order has been cancelled and product quantities restored.',
        'order',
        p_order_id
    );

    RETURN jsonb_build_object('order_id', p_order_id, 'order_status', 'cancelled');
END;
$$;

-- 5. FARMER ORDER ITEM RESPONSE
CREATE OR REPLACE FUNCTION public.farmer_respond_order_item(
    p_order_item_id UUID,
    p_new_status TEXT,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_farmer_id UUID := public.current_farmer_id();
    v_oi RECORD;
    v_order RECORD;
    v_all_ready BOOLEAN;
    v_any_accepted BOOLEAN;
    v_all_rejected BOOLEAN;
    v_next_order_status TEXT;
BEGIN
    IF p_new_status NOT IN ('accepted', 'rejected', 'preparing', 'ready_for_pickup') THEN
        RAISE EXCEPTION 'Invalid farmer status: %', p_new_status;
    END IF;

    SELECT * INTO v_oi FROM public.order_items WHERE id = p_order_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order item not found.';
    END IF;

    IF v_oi.farmer_id <> v_farmer_id AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Not authorized to manage this order item.';
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = v_oi.order_id FOR UPDATE;
    IF v_order.order_status IN ('cancelled', 'delivered') THEN
        RAISE EXCEPTION 'Cannot update items on a % order.', v_order.order_status;
    END IF;

    -- Restore stock if farmer rejects an item that wasn't already rejected
    IF p_new_status = 'rejected' AND v_oi.farmer_status <> 'rejected' THEN
        UPDATE public.products
        SET available_quantity = available_quantity + v_oi.quantity,
            is_available = TRUE
        WHERE id = v_oi.product_id;
    END IF;

    UPDATE public.order_items
    SET farmer_status = p_new_status,
        rejection_reason = CASE WHEN p_new_status = 'rejected' THEN NULLIF(trim(p_reason), '') ELSE NULL END
    WHERE id = p_order_item_id;

    -- Recompute overall order status from all items
    SELECT
        BOOL_AND(farmer_status IN ('ready_for_pickup', 'rejected')) AND BOOL_OR(farmer_status = 'ready_for_pickup'),
        BOOL_OR(farmer_status IN ('accepted', 'preparing', 'ready_for_pickup')),
        BOOL_AND(farmer_status = 'rejected')
    INTO v_all_ready, v_any_accepted, v_all_rejected
    FROM public.order_items
    WHERE order_id = v_oi.order_id;

    IF v_all_rejected THEN
        v_next_order_status := 'rejected';
    ELSIF v_all_ready THEN
        v_next_order_status := 'ready_for_pickup';
    ELSIF EXISTS (SELECT 1 FROM public.order_items WHERE order_id = v_oi.order_id AND farmer_status = 'preparing') THEN
        v_next_order_status := 'preparing';
    ELSIF v_any_accepted THEN
        v_next_order_status := 'accepted';
    ELSE
        v_next_order_status := 'pending';
    END IF;

    UPDATE public.orders SET order_status = v_next_order_status WHERE id = v_oi.order_id;

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_order.customer_id,
        'Order Update: ' || v_order.order_number,
        'Item "' || v_oi.product_name || '" status changed to ' || replace(p_new_status, '_', ' ') || '.',
        'order',
        v_order.id
    );

    RETURN jsonb_build_object(
        'order_item_id', p_order_item_id,
        'farmer_status', p_new_status,
        'order_status', v_next_order_status
    );
END;
$$;

-- 6. DELIVERY ASSIGNMENT CLAIM & STATUS PROGRESSION
CREATE OR REPLACE FUNCTION public.delivery_update_status(
    p_assignment_id UUID,
    p_new_status TEXT,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_delivery_id UUID := public.current_delivery_id();
    v_is_admin BOOLEAN := public.is_admin();
    v_da RECORD;
    v_order RECORD;
    v_item RECORD;
    v_farmer_user UUID;
    v_platform_fee_rate NUMERIC := 0.05;
    v_farmer_net NUMERIC(12, 2);
    v_farmer_fee NUMERIC(12, 2);
BEGIN
    IF p_new_status NOT IN ('Assigned', 'Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed Delivery') THEN
        RAISE EXCEPTION 'Invalid delivery status: %', p_new_status;
    END IF;

    SELECT * INTO v_da FROM public.delivery_assignments WHERE id = p_assignment_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery assignment not found.';
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = v_da.order_id FOR UPDATE;

    -- BR-01: Only approved delivery persons may claim or process deliveries
    IF NOT v_is_admin THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.delivery_profiles dp
            WHERE dp.id = v_delivery_id AND dp.verification_status = 'verified'
        ) THEN
            RAISE EXCEPTION 'Your delivery account must be verified by an administrator before accepting or updating deliveries (BR-01).';
        END IF;
    END IF;

    -- BR-07: Online and wallet payments must succeed before pickup; cash is collected at delivery
    IF p_new_status IN ('Picked Up', 'Out for Delivery') THEN
        IF v_order.payment_method <> 'cash_on_delivery' AND v_order.payment_status <> 'paid_test' THEN
            RAISE EXCEPTION 'Online or wallet payment must succeed before pickup (BR-07).';
        END IF;
    END IF;

    -- Claiming an open assignment
    IF v_da.delivery_person_id IS NULL THEN
        IF v_delivery_id IS NULL AND NOT v_is_admin THEN
            RAISE EXCEPTION 'Only registered delivery personnel or administrators can claim deliveries.';
        END IF;
        IF p_new_status NOT IN ('Accepted', 'Assigned') THEN
            RAISE EXCEPTION 'Available delivery must be accepted or assigned first.';
        END IF;
        UPDATE public.delivery_assignments
        SET delivery_person_id = v_delivery_id,
            status = p_new_status,
            delivery_notes = COALESCE(NULLIF(trim(p_notes), ''), delivery_notes)
        WHERE id = p_assignment_id;
    ELSE
        IF v_da.delivery_person_id <> v_delivery_id AND NOT v_is_admin THEN
            RAISE EXCEPTION 'You are not assigned to this delivery.';
        END IF;

        UPDATE public.delivery_assignments
        SET status = p_new_status,
            pickup_confirmed_at = CASE WHEN p_new_status = 'Picked Up' THEN COALESCE(pickup_confirmed_at, NOW()) ELSE pickup_confirmed_at END,
            delivered_at = CASE WHEN p_new_status = 'Delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
            failure_reason = CASE WHEN p_new_status = 'Failed Delivery' THEN NULLIF(trim(p_notes), '') ELSE failure_reason END,
            delivery_notes = COALESCE(NULLIF(trim(p_notes), ''), delivery_notes)
        WHERE id = p_assignment_id;
    END IF;

    -- Sync order_status with delivery progression
    IF p_new_status IN ('Picked Up', 'Out for Delivery') THEN
        UPDATE public.orders SET order_status = 'out_for_delivery' WHERE id = v_da.order_id;
    ELSIF p_new_status = 'Delivered' THEN
        UPDATE public.orders
        SET order_status = 'delivered',
            payment_status = CASE WHEN payment_method = 'cash_on_delivery' THEN 'cod_collected' ELSE payment_status END
        WHERE id = v_da.order_id;

        UPDATE public.payments
        SET status = 'cod_collected', verified_at = COALESCE(verified_at, NOW())
        WHERE order_id = v_da.order_id AND payment_method = 'cash_on_delivery' AND status = 'cod_pending';

        IF v_da.delivery_person_id IS NOT NULL THEN
            UPDATE public.delivery_profiles
            SET total_deliveries = total_deliveries + 1
            WHERE id = v_da.delivery_person_id;

            -- Record test-mode settlement for delivery person
            INSERT INTO public.settlements (
                recipient_id, recipient_role, order_id, gross_amount_etb, platform_fee_etb, net_amount_etb, status, is_test_mode, settled_at
            )
            SELECT dp.user_id, 'delivery', v_da.order_id, v_da.delivery_fee_etb, 0, v_da.delivery_fee_etb, 'settled_test', TRUE, NOW()
            FROM public.delivery_profiles dp
            WHERE dp.id = v_da.delivery_person_id
            ON CONFLICT (recipient_id, recipient_role, order_id) DO NOTHING;

            INSERT INTO public.wallet_ledger (user_id, order_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
            SELECT dp.user_id, v_da.order_id, 'settlement_test', v_da.delivery_fee_etb,
                COALESCE((SELECT SUM(CASE WHEN entry_type IN ('credit_test','settlement_test','refund_test') THEN amount_etb ELSE -amount_etb END) FROM public.wallet_ledger wl WHERE wl.user_id = dp.user_id), 0) + v_da.delivery_fee_etb,
                'Test-mode delivery earning for order ' || v_order.order_number, TRUE
            FROM public.delivery_profiles dp
            WHERE dp.id = v_da.delivery_person_id
              AND v_da.delivery_fee_etb > 0
              AND NOT EXISTS (
                  SELECT 1 FROM public.wallet_ledger wl
                  WHERE wl.user_id = dp.user_id AND wl.order_id = v_da.order_id AND wl.entry_type = 'settlement_test'
              );
        END IF;

        -- Record test-mode settlements for each farmer in the order
        FOR v_item IN
            SELECT farmer_id, SUM(line_total_etb) AS farmer_gross
            FROM public.order_items
            WHERE order_id = v_da.order_id AND farmer_status <> 'rejected'
            GROUP BY farmer_id
        LOOP
            SELECT user_id INTO v_farmer_user FROM public.farmer_profiles WHERE id = v_item.farmer_id;
            v_farmer_fee := ROUND(v_item.farmer_gross * v_platform_fee_rate, 2);
            v_farmer_net := v_item.farmer_gross - v_farmer_fee;

            INSERT INTO public.settlements (
                recipient_id, recipient_role, order_id, gross_amount_etb, platform_fee_etb, net_amount_etb, status, is_test_mode, settled_at
            )
            VALUES (v_farmer_user, 'farmer', v_da.order_id, v_item.farmer_gross, v_farmer_fee, v_farmer_net, 'settled_test', TRUE, NOW())
            ON CONFLICT (recipient_id, recipient_role, order_id) DO NOTHING;

            IF v_farmer_net > 0 AND NOT EXISTS (
                SELECT 1 FROM public.wallet_ledger
                WHERE user_id = v_farmer_user AND order_id = v_da.order_id AND entry_type = 'settlement_test'
            ) THEN
                INSERT INTO public.wallet_ledger (user_id, order_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
                VALUES (
                    v_farmer_user, v_da.order_id, 'settlement_test', v_farmer_net,
                    COALESCE((SELECT SUM(CASE WHEN entry_type IN ('credit_test','settlement_test','refund_test') THEN amount_etb ELSE -amount_etb END) FROM public.wallet_ledger wl WHERE wl.user_id = v_farmer_user), 0) + v_farmer_net,
                    'Test-mode produce settlement for order ' || v_order.order_number, TRUE
                );
            END IF;
        END LOOP;
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_order.customer_id,
        'Delivery Status: ' || p_new_status,
        'Order ' || v_order.order_number || ' delivery status is now: ' || p_new_status || '.',
        'delivery',
        v_order.id
    );

    RETURN jsonb_build_object('assignment_id', p_assignment_id, 'status', p_new_status, 'order_id', v_da.order_id);
END;
$$;

-- 7. ADMIN ASSIGN DELIVERY PERSON
CREATE OR REPLACE FUNCTION public.admin_assign_delivery(
    p_assignment_id UUID,
    p_delivery_person_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_delivery_user_id UUID;
    v_delivery_status TEXT;
    v_order_id UUID;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator privileges required.';
    END IF;

    SELECT user_id, verification_status INTO v_delivery_user_id, v_delivery_status
    FROM public.delivery_profiles WHERE id = p_delivery_person_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery personnel profile not found.';
    END IF;
    IF v_delivery_status <> 'verified' THEN
        RAISE EXCEPTION 'Delivery person must be verified/approved before receiving assignments (BR-01).';
    END IF;

    UPDATE public.delivery_assignments
    SET delivery_person_id = p_delivery_person_id,
        assigned_by = auth.uid(),
        status = 'Assigned'
    WHERE id = p_assignment_id
    RETURNING order_id INTO v_order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery assignment not found.';
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_delivery_user_id,
        'New Delivery Assigned',
        'An administrator assigned a fresh delivery request to you.',
        'delivery',
        v_order_id
    );

    RETURN jsonb_build_object('assignment_id', p_assignment_id, 'delivery_person_id', p_delivery_person_id, 'status', 'Assigned');
END;
$$;

-- 8. IDEMPOTENT PAYMENT VERIFICATION (Server/Edge-Function called, never trusting duplicate callbacks)
CREATE OR REPLACE FUNCTION public.verify_payment_test_tx(
    p_tx_ref TEXT,
    p_provider_ref TEXT,
    p_status TEXT,
    p_gateway_response JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_payment RECORD;
    v_order RECORD;
    v_prev_bal NUMERIC(12, 2);
BEGIN
    IF p_status NOT IN ('success_test', 'failed', 'cancelled') THEN
        RAISE EXCEPTION 'Invalid verification status.';
    END IF;

    SELECT * INTO v_payment FROM public.payments WHERE tx_ref = p_tx_ref FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment transaction reference not found: %', p_tx_ref;
    END IF;

    -- Prevent duplicate processing if already verified as success_test
    IF v_payment.status = 'success_test' THEN
        RETURN jsonb_build_object(
            'tx_ref', p_tx_ref,
            'status', v_payment.status,
            'duplicate_ignored', TRUE
        );
    END IF;

    UPDATE public.payments
    SET status = p_status,
        provider_ref = COALESCE(NULLIF(p_provider_ref, ''), provider_ref),
        gateway_response = COALESCE(p_gateway_response, '{}'::JSONB),
        verified_at = CASE WHEN p_status = 'success_test' THEN NOW() ELSE verified_at END
    WHERE id = v_payment.id;

    SELECT * INTO v_order FROM public.orders WHERE id = v_payment.order_id FOR UPDATE;

    IF p_status = 'success_test' THEN
        UPDATE public.orders SET payment_status = 'paid_test' WHERE id = v_order.id;

        v_prev_bal := public.get_wallet_balance(v_payment.customer_id);

        INSERT INTO public.wallet_ledger (user_id, order_id, payment_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
        VALUES (
            v_payment.customer_id, v_order.id, v_payment.id, 'credit_test', v_payment.amount_etb,
            v_prev_bal + v_payment.amount_etb,
            'Sandbox payment funded (' || v_payment.payment_method || ') for ' || v_order.order_number, TRUE
        );

        INSERT INTO public.wallet_ledger (user_id, order_id, payment_id, entry_type, amount_etb, balance_after_etb, description, is_test_mode)
        VALUES (
            v_payment.customer_id, v_order.id, v_payment.id, 'debit_test', v_payment.amount_etb,
            v_prev_bal,
            'Sandbox test payment applied (' || v_payment.payment_method || ') for ' || v_order.order_number, TRUE
        );

        INSERT INTO public.notifications (user_id, title, message, type, reference_id)
        VALUES (
            v_payment.customer_id,
            'Test Payment Recorded: ' || v_order.order_number,
            'Sandbox test payment of ' || v_payment.amount_etb || ' ETB verified (Test Mode).',
            'payment',
            v_order.id
        );
    ELSE
        UPDATE public.orders SET payment_status = p_status WHERE id = v_order.id;
    END IF;

    RETURN jsonb_build_object(
        'tx_ref', p_tx_ref,
        'status', p_status,
        'order_id', v_order.id,
        'duplicate_ignored', FALSE
    );
END;
$$;

-- 9. ADMIN FARMER VERIFICATION
CREATE OR REPLACE FUNCTION public.admin_verify_farmer(
    p_farmer_profile_id UUID,
    p_status TEXT,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fp RECORD;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator privileges required.';
    END IF;

    IF p_status NOT IN ('verified', 'rejected', 'pending') THEN
        RAISE EXCEPTION 'Invalid verification status.';
    END IF;

    UPDATE public.farmer_profiles
    SET verification_status = p_status,
        rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(trim(p_reason), '') ELSE NULL END,
        verified_by = CASE WHEN p_status = 'verified' THEN auth.uid() ELSE verified_by END,
        verified_at = CASE WHEN p_status = 'verified' THEN NOW() ELSE NULL END
    WHERE id = p_farmer_profile_id
    RETURNING * INTO v_fp;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Farmer profile not found.';
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_fp.user_id,
        'Farmer Verification: ' || upper(p_status),
        CASE
            WHEN p_status = 'verified' THEN 'Your farmer account has been verified! Your fresh produce can now be published to Chiro City customers.'
            WHEN p_status = 'rejected' THEN 'Your farmer verification was not approved: ' || COALESCE(p_reason, 'Please review your details.')
            ELSE 'Your farmer verification status is pending review.'
        END,
        'verification',
        v_fp.id
    );

    RETURN jsonb_build_object('farmer_profile_id', v_fp.id, 'verification_status', v_fp.verification_status);
END;
$$;

-- 9B. ADMIN DELIVERY VERIFICATION (FR-03 & BR-01)
CREATE OR REPLACE FUNCTION public.admin_verify_delivery(
    p_delivery_profile_id UUID,
    p_status TEXT,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_dp RECORD;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator privileges required.';
    END IF;

    IF p_status NOT IN ('verified', 'rejected', 'pending') THEN
        RAISE EXCEPTION 'Invalid verification status.';
    END IF;

    UPDATE public.delivery_profiles
    SET verification_status = p_status,
        rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(trim(p_reason), '') ELSE NULL END,
        verified_by = CASE WHEN p_status = 'verified' THEN auth.uid() ELSE verified_by END,
        verified_at = CASE WHEN p_status = 'verified' THEN NOW() ELSE NULL END
    WHERE id = p_delivery_profile_id
    RETURNING * INTO v_dp;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery profile not found.';
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, reference_id)
    VALUES (
        v_dp.user_id,
        'Delivery Account Verification: ' || upper(p_status),
        CASE
            WHEN p_status = 'verified' THEN 'Your delivery account has been approved! You can now accept and deliver Chiro City orders.'
            WHEN p_status = 'rejected' THEN 'Your delivery account verification was rejected: ' || COALESCE(p_reason, 'Contact administrator.')
            ELSE 'Your delivery account verification status is pending review.'
        END,
        'verification',
        v_dp.id
    );

    RETURN jsonb_build_object('delivery_profile_id', v_dp.id, 'verification_status', v_dp.verification_status);
END;
$$;

-- 10. ADMIN DASHBOARD ANALYTICS
CREATE OR REPLACE FUNCTION public.admin_get_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator privileges required.';
    END IF;

    RETURN jsonb_build_object(
        'total_customers', (SELECT COUNT(*) FROM public.profiles WHERE role_name = 'customer'),
        'total_farmers', (SELECT COUNT(*) FROM public.farmer_profiles),
        'verified_farmers', (SELECT COUNT(*) FROM public.farmer_profiles WHERE verification_status = 'verified'),
        'pending_farmers', (SELECT COUNT(*) FROM public.farmer_profiles WHERE verification_status = 'pending'),
        'total_delivery_personnel', (SELECT COUNT(*) FROM public.delivery_profiles),
        'total_products', (SELECT COUNT(*) FROM public.products),
        'available_products', (SELECT COUNT(*) FROM public.products WHERE is_available = TRUE AND available_quantity > 0),
        'total_orders', (SELECT COUNT(*) FROM public.orders),
        'completed_orders', (SELECT COUNT(*) FROM public.orders WHERE order_status = 'delivered'),
        'pending_orders', (SELECT COUNT(*) FROM public.orders WHERE order_status IN ('pending', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery')),
        'cancelled_orders', (SELECT COUNT(*) FROM public.orders WHERE order_status IN ('cancelled', 'rejected')),
        'total_sales_etb', (SELECT COALESCE(SUM(total_etb), 0) FROM public.orders WHERE order_status NOT IN ('cancelled', 'rejected')),
        'delivered_sales_etb', (SELECT COALESCE(SUM(total_etb), 0) FROM public.orders WHERE order_status = 'delivered'),
        'total_reviews', (SELECT COUNT(*) FROM public.reviews)
    );
END;
$$;


-- ============================================================================
-- Web-Based Fresh Delivery System for Chiro City
-- PostgreSQL Row-Level Security (RLS) Policies & Function Privileges
-- ============================================================================

-- Enable RLS on every table
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kebeles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. ROLES (Read-only reference table)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "roles_select_all" ON public.roles;
CREATE POLICY "roles_select_all" ON public.roles FOR SELECT USING (TRUE);

-- ----------------------------------------------------------------------------
-- 2. KEBELES (Public read active; Admin full management)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "kebeles_select_public" ON public.kebeles;
CREATE POLICY "kebeles_select_public" ON public.kebeles
    FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "kebeles_admin_insert" ON public.kebeles;
CREATE POLICY "kebeles_admin_insert" ON public.kebeles
    FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "kebeles_admin_update" ON public.kebeles;
CREATE POLICY "kebeles_admin_update" ON public.kebeles
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "kebeles_admin_delete" ON public.kebeles;
CREATE POLICY "kebeles_admin_delete" ON public.kebeles
    FOR DELETE USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. PROFILES (Own profile read/update; Admin full; prevent self role escalation)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
    FOR SELECT USING (
        id = auth.uid()
        OR public.is_super_admin()
        OR (public.is_admin() AND is_super_admin = FALSE)
        OR EXISTS (SELECT 1 FROM public.farmer_profiles fp WHERE fp.user_id = profiles.id AND fp.verification_status = 'verified')
    );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
    FOR UPDATE USING (
        id = auth.uid()
        OR public.is_super_admin()
        OR (public.is_admin() AND is_super_admin = FALSE)
    )
    WITH CHECK (
        public.is_super_admin()
        OR (public.is_admin() AND is_super_admin = FALSE)
        OR (
            id = auth.uid()
            AND role_name = (SELECT p.role_name FROM public.profiles p WHERE p.id = auth.uid())
            AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
            AND is_super_admin = (SELECT p.is_super_admin FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

DROP POLICY IF EXISTS "profiles_delete_super_admin" ON public.profiles;
CREATE POLICY "profiles_delete_super_admin" ON public.profiles
    FOR DELETE USING (public.is_super_admin() AND is_super_admin = FALSE);

-- ----------------------------------------------------------------------------
-- 4. FARMER PROFILES (Public sees verified farms; Farmer manages own; Admin manages all)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "farmer_profiles_select" ON public.farmer_profiles;
CREATE POLICY "farmer_profiles_select" ON public.farmer_profiles
    FOR SELECT USING (
        verification_status = 'verified'
        OR user_id = auth.uid()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "farmer_profiles_insert_own" ON public.farmer_profiles;
CREATE POLICY "farmer_profiles_insert_own" ON public.farmer_profiles
    FOR INSERT WITH CHECK (user_id = auth.uid() AND public.current_user_role() = 'farmer');

DROP POLICY IF EXISTS "farmer_profiles_update_own_or_admin" ON public.farmer_profiles;
CREATE POLICY "farmer_profiles_update_own_or_admin" ON public.farmer_profiles
    FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            user_id = auth.uid()
            AND verification_status = (SELECT fp.verification_status FROM public.farmer_profiles fp WHERE fp.user_id = auth.uid())
        )
    );

-- ----------------------------------------------------------------------------
-- 5. DELIVERY PROFILES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "delivery_profiles_select" ON public.delivery_profiles;
CREATE POLICY "delivery_profiles_select" ON public.delivery_profiles
    FOR SELECT USING (
        user_id = auth.uid()
        OR public.is_admin()
        OR public.is_customer_of_delivery_profile(id)
    );

DROP POLICY IF EXISTS "delivery_profiles_insert_own" ON public.delivery_profiles;
CREATE POLICY "delivery_profiles_insert_own" ON public.delivery_profiles
    FOR INSERT WITH CHECK (user_id = auth.uid() AND public.current_user_role() = 'delivery');

DROP POLICY IF EXISTS "delivery_profiles_update_own_or_admin" ON public.delivery_profiles;
CREATE POLICY "delivery_profiles_update_own_or_admin" ON public.delivery_profiles
    FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            user_id = auth.uid()
            AND verification_status = (SELECT dp.verification_status FROM public.delivery_profiles dp WHERE dp.user_id = auth.uid())
        )
    );

-- ----------------------------------------------------------------------------
-- 6. CATEGORIES (Public read active; Admin CRUD)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_select" ON public.categories;
CREATE POLICY "categories_select" ON public.categories
    FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "categories_admin_all" ON public.categories;
CREATE POLICY "categories_admin_all" ON public.categories
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. PRODUCTS (Verified farmers only for public visibility & publishing!)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "products_select" ON public.products;
CREATE POLICY "products_select" ON public.products
    FOR SELECT USING (
        (
            is_available = TRUE
            AND EXISTS (
                SELECT 1 FROM public.farmer_profiles fp
                WHERE fp.id = products.farmer_id AND fp.verification_status = 'verified'
            )
        )
        OR farmer_id = public.current_farmer_id()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "products_insert_verified_farmer" ON public.products;
CREATE POLICY "products_insert_verified_farmer" ON public.products
    FOR INSERT WITH CHECK (
        public.is_admin()
        OR (
            farmer_id = public.current_farmer_id()
            AND EXISTS (
                SELECT 1 FROM public.farmer_profiles fp
                WHERE fp.id = farmer_id AND fp.verification_status = 'verified'
            )
        )
    );

DROP POLICY IF EXISTS "products_update_own_verified_farmer" ON public.products;
CREATE POLICY "products_update_own_verified_farmer" ON public.products
    FOR UPDATE USING (farmer_id = public.current_farmer_id() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            farmer_id = public.current_farmer_id()
            AND EXISTS (
                SELECT 1 FROM public.farmer_profiles fp
                WHERE fp.id = farmer_id AND fp.verification_status = 'verified'
            )
        )
    );

DROP POLICY IF EXISTS "products_delete_own_farmer" ON public.products;
CREATE POLICY "products_delete_own_farmer" ON public.products
    FOR DELETE USING (farmer_id = public.current_farmer_id() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 8 & 9. CARTS & CART ITEMS (Strictly customer-owned)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "carts_own" ON public.carts;
CREATE POLICY "carts_own" ON public.carts
    FOR ALL USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "cart_items_own" ON public.cart_items;
CREATE POLICY "cart_items_own" ON public.cart_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_items.cart_id AND c.customer_id = auth.uid())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_items.cart_id AND c.customer_id = auth.uid())
    );

-- ----------------------------------------------------------------------------
-- 10. ORDERS (Customer sees own; Farmer sees orders containing their items;
--             Delivery sees ready/assigned orders; Admin sees all; Direct writes blocked)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_select" ON public.orders
    FOR SELECT USING (
        customer_id = auth.uid()
        OR public.is_admin()
        OR public.is_farmer_on_order(id)
        OR public.is_delivery_on_order(id)
        OR public.is_open_delivery_order(id)
    );

-- Direct client INSERT/UPDATE/DELETE on orders is blocked; clients must use place_order_secure / cancel_order_secure RPCs
DROP POLICY IF EXISTS "orders_admin_update" ON public.orders;
CREATE POLICY "orders_admin_update" ON public.orders
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 11. ORDER ITEMS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items
    FOR SELECT USING (
        farmer_id = public.current_farmer_id()
        OR public.is_admin()
        OR public.is_order_customer(order_id)
        OR public.is_delivery_on_order(order_id)
    );

-- ----------------------------------------------------------------------------
-- 12. DELIVERY ASSIGNMENTS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "delivery_assignments_select" ON public.delivery_assignments;
CREATE POLICY "delivery_assignments_select" ON public.delivery_assignments
    FOR SELECT USING (
        public.is_admin()
        OR delivery_person_id = public.current_delivery_id()
        OR public.is_open_delivery_order(order_id)
        OR public.is_order_customer(order_id)
        OR public.is_farmer_on_order(order_id)
    );

-- ----------------------------------------------------------------------------
-- 13. PAYMENTS (Customer reads own; Admin reads all; NO direct client mutation!)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "payments_select" ON public.payments;
CREATE POLICY "payments_select" ON public.payments
    FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 14. WALLET LEDGER (User reads own; Admin reads all; NO direct client mutation!)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "wallet_ledger_select" ON public.wallet_ledger;
CREATE POLICY "wallet_ledger_select" ON public.wallet_ledger
    FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 15. REVIEWS (Public reads; Customer inserts own for delivered orders)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "reviews_select_all" ON public.reviews;
CREATE POLICY "reviews_select_all" ON public.reviews FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "reviews_insert_customer" ON public.reviews;
CREATE POLICY "reviews_insert_customer" ON public.reviews
    FOR INSERT WITH CHECK (
        customer_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM public.orders o
            JOIN public.order_items oi ON oi.order_id = o.id
            WHERE o.id = reviews.order_id
              AND o.customer_id = auth.uid()
              AND o.order_status = 'delivered'
              AND oi.product_id = reviews.product_id
              AND oi.farmer_id = reviews.farmer_id
        )
    );

DROP POLICY IF EXISTS "reviews_delete_super_admin" ON public.reviews;
CREATE POLICY "reviews_delete_super_admin" ON public.reviews
    FOR DELETE USING (public.is_super_admin());

DROP POLICY IF EXISTS "orders_delete_super_admin" ON public.orders;
CREATE POLICY "orders_delete_super_admin" ON public.orders
    FOR DELETE USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 16. NOTIFICATIONS (User reads & marks own as read)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
    FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
    FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 17. SETTLEMENTS (Recipient reads own; Admin reads/manages)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "settlements_select" ON public.settlements;
CREATE POLICY "settlements_select" ON public.settlements
    FOR SELECT USING (recipient_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 18. SYSTEM SETTINGS (Public reads non-sensitive settings; Admin manages)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "system_settings_select" ON public.system_settings;
CREATE POLICY "system_settings_select" ON public.system_settings
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "system_settings_admin_all" ON public.system_settings;
CREATE POLICY "system_settings_admin_all" ON public.system_settings
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- RPC EXECUTION HARDENING
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.verify_payment_test_tx(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_payment_test_tx(TEXT, TEXT, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.place_order_secure(JSONB, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order_secure(JSONB, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_order_secure(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order_secure(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.farmer_respond_order_item(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.farmer_respond_order_item(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delivery_update_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_update_status(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_assign_delivery(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_delivery(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_verify_farmer(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_farmer(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_verify_delivery(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_delivery(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.credit_test_wallet(NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_test_wallet(NUMERIC, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_wallet_balance(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_wallet_balance(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_get_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_stats() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- STORAGE BUCKET POLICIES (product-images public read, verified farmer upload)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read" ON storage.objects
    FOR SELECT USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_authenticated_upload" ON storage.objects;
CREATE POLICY "product_images_authenticated_upload" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'product-images'
        AND auth.role() = 'authenticated'
        AND (
            public.is_admin()
            OR EXISTS (
                SELECT 1 FROM public.farmer_profiles fp
                WHERE fp.user_id = auth.uid() AND fp.verification_status = 'verified'
            )
        )
    );

DROP POLICY IF EXISTS "product_images_owner_delete" ON storage.objects;
CREATE POLICY "product_images_owner_delete" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'product-images'
        AND (owner = auth.uid() OR public.is_admin())
    );

DROP POLICY IF EXISTS "farmer_documents_owner_or_admin_read" ON storage.objects;
CREATE POLICY "farmer_documents_owner_or_admin_read" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'farmer-documents'
        AND (owner = auth.uid() OR public.is_admin())
    );

DROP POLICY IF EXISTS "farmer_documents_authenticated_upload" ON storage.objects;
CREATE POLICY "farmer_documents_authenticated_upload" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'farmer-documents'
        AND auth.role() = 'authenticated'
    );


-- ============================================================================
-- Web-Based Fresh Delivery System for Chiro City
-- Seed Data (Roles, Categories, Configurable Kebele Placeholders, Settings)
-- Note: Sample users, farmer accounts, products & orders are seeded safely
--       via `npm run seed:demo` (Auth Admin API) so auth.users stays consistent
--       and no hardcoded admin credentials are stored in code.
-- ============================================================================

-- 1. ROLES
INSERT INTO public.roles (name, description) VALUES
    ('customer', 'Chiro City residents and buyers ordering fresh agricultural produce'),
    ('farmer', 'Local farmers supplying fresh agricultural products (requires admin verification)'),
    ('delivery', 'Delivery personnel transporting orders across Chiro City'),
    ('admin', 'System administrator managing verifications, catalog, orders, and reports')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description;

-- 2. FIVE AGRICULTURAL PRODUCT CATEGORIES
INSERT INTO public.categories (name, slug, name_om, name_am, description, icon, sort_order, is_active) VALUES
    (
        'Vegetables',
        'vegetables',
        'Kuduraalee',
        'አትክልቶች',
        'Fresh locally harvested vegetables including tomatoes, onions, cabbage, and peppers.',
        '🍅',
        1,
        TRUE
    ),
    (
        'Fruits',
        'fruits',
        'Fuduraalee',
        'ፍራፍሬዎች',
        'Ripe seasonal fruits from Chiro and West Hararghe orchards including banana, mango, and avocado.',
        '🥭',
        2,
        TRUE
    ),
    (
        'Root Crops',
        'root-crops',
        'Midhaan Hiddaa',
        'የሥር ሰብሎች',
        'Farm-fresh potatoes, carrots, garlic, and underground tubers.',
        '🥔',
        3,
        TRUE
    ),
    (
        'Green Vegetables',
        'green-vegetables',
        'Baala Magariisaa',
        'አረንጓዴ ቅጠላ ቅጠሎች',
        'Crisp leafy greens, kale, lettuce, and fresh herbs harvested daily.',
        '🥬',
        4,
        TRUE
    ),
    (
        'Other Fresh Produce',
        'other-fresh-produce',
        'Oomishaalee Qonnaa Biroo',
        'ሌሎች ትኩስ ምርቶች',
        'Additional farm-fresh agricultural produce, herbs, and seasonal harvests.',
        '🌿',
        5,
        TRUE
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    name_om = EXCLUDED.name_om,
    name_am = EXCLUDED.name_am,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    sort_order = EXCLUDED.sort_order;

-- 3. CONFIGURABLE CHIRO CITY KEBELE PLACEHOLDERS
-- Important: Administrators configure the official Chiro City kebeles via Admin Dashboard -> Settings/Kebeles.
INSERT INTO public.kebeles (name, name_om, name_am, zone_description, delivery_fee, estimated_minutes, is_active, is_sample_data) VALUES
    (
        'Chiro Kebele Zone A (Configurable Sample)',
        'Ganda Ciroo A (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ሀ (ሊስተካከል የሚችል ናሙና)',
        'Configurable central market & commercial zone placeholder — update with official kebele name in Admin Settings',
        25.00,
        30,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone B (Configurable Sample)',
        'Ganda Ciroo B (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ለ (ሊስተካከል የሚችል ናሙና)',
        'Configurable residential neighborhood zone placeholder — update with official kebele name in Admin Settings',
        35.00,
        40,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone C (Configurable Sample)',
        'Ganda Ciroo C (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ሐ (ሊስተካከል የሚችል ናሙና)',
        'Configurable university / Oda Bultum area placeholder — update with official kebele name in Admin Settings',
        40.00,
        45,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone D (Configurable Sample)',
        'Ganda Ciroo D (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን መ (ሊስተካከል የሚችል ናሙና)',
        'Configurable outer perimeter zone placeholder — update with official kebele name in Admin Settings',
        50.00,
        60,
        TRUE,
        TRUE
    )
ON CONFLICT (name) DO NOTHING;

-- 4. SYSTEM SETTINGS
INSERT INTO public.system_settings (key, value, description) VALUES
    (
        'platform_info',
        '{"name": "Chiro Fresh Delivery", "city": "Chiro City, Ethiopia", "university": "Oda Bultum University", "currency": "ETB", "payment_mode": "TEST_SANDBOX_ONLY"}'::JSONB,
        'General platform metadata and test-mode designation'
    ),
    (
        'commission_config',
        '{"farmer_platform_fee_percent": 5, "default_delivery_fee_etb": 35}'::JSONB,
        'Test-mode settlement commission and fee configuration'
    ),
    (
        'payment_methods',
        '{"cash_on_delivery": true, "chapa_sandbox": true, "telebirr_sandbox": true, "cbe_birr_sandbox": true, "wallet_test": true}'::JSONB,
        'Enabled checkout payment methods (Sandbox/Test Mode)'
    )
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description;

-- 5. STORAGE BUCKETS (Safe idempotent creation if running inside Supabase SQL Editor)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('product-images', 'product-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
    ('farmer-documents', 'farmer-documents', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;
