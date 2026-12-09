const { supabaseAnon, supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { isValidEthiopianPhone } = require('../middleware/validate');

async function listActiveKebeles() {
    const { data, error } = await supabaseAnon
        .from('kebeles')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });
    if (error) throw new AppError(error.message, 500);
    return data || [];
}

async function createOrder(userSupabase, payload) {
    const {
        items, kebele_id, customer_name, customer_phone,
        delivery_address, delivery_instructions = '',
        payment_method = 'cash_on_delivery', client_offline_id = null
    } = payload;

    if (!Array.isArray(items) || items.length === 0) {
        throw new AppError('Order must contain at least one product.', 400);
    }
    if (!kebele_id) throw new AppError('Please select a Chiro City kebele.', 400);
    if (!isValidEthiopianPhone(customer_phone)) {
        throw new AppError('Please enter a valid Ethiopian phone number (+2519... or 09...).', 400);
    }

    const cleanItems = items.map(i => ({
        product_id: i.product_id,
        quantity: Number(i.quantity)
    }));

    // Server-side validation & atomic stock lock runs inside PostgreSQL place_order_secure
    const { data, error } = await userSupabase.rpc('place_order_secure', {
        p_items: cleanItems,
        p_kebele_id: kebele_id,
        p_customer_name: customer_name?.trim(),
        p_customer_phone: customer_phone?.trim(),
        p_delivery_address: delivery_address?.trim(),
        p_delivery_instructions: delivery_instructions?.trim() || null,
        p_payment_method: payment_method,
        p_client_offline_id: client_offline_id
    });

    if (error) throw new AppError(error.message, 400);
    return data;
}

async function listCustomerOrders(userSupabase, userId) {
    const selectClause = `
        *,
        kebele:kebeles(name, name_om, name_am, estimated_minutes),
        order_items(*, farmer:farmer_profiles(farm_name)),
        delivery_assignment:delivery_assignments(*, delivery_person:delivery_profiles(vehicle_type, user:profiles!delivery_profiles_user_id_fkey(full_name, phone))),
        payments(*)
    `;

    const { data, error } = await userSupabase
        .from('orders')
        .select(selectClause)
        .eq('customer_id', userId)
        .order('created_at', { ascending: false });

    if (!error) return data || [];

    // Fallback scoped strictly to authenticated user's customer_id if 42P17 occurs prior to running fix_rls_recursion.sql
    if (error.code === '42P17') {
        const { data: scoped, error: fallbackErr } = await supabaseAdmin
            .from('orders')
            .select(selectClause)
            .eq('customer_id', userId)
            .order('created_at', { ascending: false });
        if (fallbackErr) throw new AppError(fallbackErr.message, 500);
        return scoped || [];
    }

    throw new AppError(error.message, 400);
}

async function cancelOrder(userSupabase, orderId, reason) {
    const { data, error } = await userSupabase.rpc('cancel_order_secure', {
        p_order_id: orderId,
        p_reason: reason || 'Cancelled by customer'
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function submitReview(userSupabase, userId, payload) {
    const { order_id, product_id, farmer_id, rating, comment } = payload;
    const numRating = Number(rating);
    if (!order_id || !product_id || !farmer_id || numRating < 1 || numRating > 5) {
        throw new AppError('Valid order, product, farmer, and rating (1-5) are required.', 400);
    }

    const { data, error } = await userSupabase
        .from('reviews')
        .insert({
            order_id,
            product_id,
            customer_id: userId,
            farmer_id,
            rating: numRating,
            comment: comment?.trim() || null
        })
        .select('*')
        .single();

    if (error) {
        if (error.message?.includes('duplicate')) {
            throw new AppError('You already reviewed this product for this order.', 409);
        }
        throw new AppError(error.message, 400);
    }
    return data;
}

async function listNotifications(userSupabase, userId) {
    const { data, error } = await userSupabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(30);
    if (error) throw new AppError(error.message, 400);
    return data || [];
}

async function markAllNotificationsRead(userSupabase, userId) {
    const { error } = await userSupabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);
    if (error) throw new AppError(error.message, 400);
    return { updated: true };
}

module.exports = {
    listActiveKebeles,
    createOrder,
    listCustomerOrders,
    cancelOrder,
    submitReview,
    listNotifications,
    markAllNotificationsRead
};
