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
