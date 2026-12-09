-- ============================================================================
-- Patch: Resolve RLS Infinite Recursion (42P17) between orders, order_items,
-- delivery_assignments, and delivery_profiles via SECURITY DEFINER helpers.
-- Run this once in Supabase SQL Editor if setup_all.sql was executed earlier.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_order_customer(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (SELECT 1 FROM public.orders WHERE id = p_order_id AND customer_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_farmer_on_order(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.order_items
        WHERE order_id = p_order_id AND farmer_id = public.current_farmer_id()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_delivery_on_order(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.delivery_assignments
        WHERE order_id = p_order_id AND delivery_person_id = public.current_delivery_id()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_open_delivery_order(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT public.current_delivery_id() IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.orders o
        JOIN public.delivery_assignments da ON da.order_id = o.id
        WHERE o.id = p_order_id
          AND da.status = 'Waiting for Assignment'
          AND o.order_status IN ('accepted', 'preparing', 'ready_for_pickup')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_customer_of_delivery_profile(p_delivery_profile_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.delivery_assignments da
        JOIN public.orders o ON o.id = da.order_id
        WHERE da.delivery_person_id = p_delivery_profile_id
          AND o.customer_id = auth.uid()
    );
$$;

DROP POLICY IF EXISTS "delivery_profiles_select" ON public.delivery_profiles;
CREATE POLICY "delivery_profiles_select" ON public.delivery_profiles
    FOR SELECT USING (
        user_id = auth.uid()
        OR public.is_admin()
        OR public.is_customer_of_delivery_profile(id)
    );

DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_select" ON public.orders
    FOR SELECT USING (
        customer_id = auth.uid()
        OR public.is_admin()
        OR public.is_farmer_on_order(id)
        OR public.is_delivery_on_order(id)
        OR public.is_open_delivery_order(id)
    );

DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items
    FOR SELECT USING (
        farmer_id = public.current_farmer_id()
        OR public.is_admin()
        OR public.is_order_customer(order_id)
        OR public.is_delivery_on_order(order_id)
    );

DROP POLICY IF EXISTS "delivery_assignments_select" ON public.delivery_assignments;
CREATE POLICY "delivery_assignments_select" ON public.delivery_assignments
    FOR SELECT USING (
        public.is_admin()
        OR delivery_person_id = public.current_delivery_id()
        OR public.is_open_delivery_order(order_id)
        OR public.is_order_customer(order_id)
        OR public.is_farmer_on_order(order_id)
    );
