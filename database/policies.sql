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
