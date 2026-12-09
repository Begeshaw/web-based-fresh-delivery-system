const { supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

async function getFullAdminDashboard(userSupabase) {
    const [
        statsRes, usersRes, farmersRes, deliveryRes, productsRes,
        catsRes, ordersRes, assignmentsRes, paymentsRes, ledgerRes,
        reviewsRes, kebelesRes, settingsRes, settlementsRes
    ] = await Promise.all([
        userSupabase.rpc('admin_get_dashboard_stats'),
        supabaseAdmin.from('profiles').select('*').order('created_at', { ascending: false }),
        supabaseAdmin.from('farmer_profiles').select('*, user:profiles!farmer_profiles_user_id_fkey(full_name, email, phone)').order('created_at', { ascending: false }),
        supabaseAdmin.from('delivery_profiles').select('*, user:profiles!delivery_profiles_user_id_fkey(full_name, email, phone)').order('created_at', { ascending: false }),
        supabaseAdmin.from('products').select('*, category:categories(name), farmer:farmer_profiles(farm_name)').order('created_at', { ascending: false }),
        supabaseAdmin.from('categories').select('*').order('sort_order', { ascending: true }),
        supabaseAdmin.from('orders').select('*, kebele:kebeles(name)').order('created_at', { ascending: false }),
        supabaseAdmin.from('delivery_assignments').select('*, order:orders(order_number, customer_name, kebele:kebeles(name)), delivery_person:delivery_profiles(id, user:profiles!delivery_profiles_user_id_fkey(full_name))').order('created_at', { ascending: false }),
        supabaseAdmin.from('payments').select('*, order:orders(order_number)').order('created_at', { ascending: false }),
        supabaseAdmin.from('wallet_ledger').select('*, user:profiles(full_name), order:orders(order_number)').order('created_at', { ascending: false }),
        supabaseAdmin.from('reviews').select('*, customer:profiles(full_name), product:products(name), farmer:farmer_profiles(farm_name)').order('created_at', { ascending: false }),
        supabaseAdmin.from('kebeles').select('*').order('name', { ascending: true }),
        supabaseAdmin.from('system_settings').select('*').order('key', { ascending: true }),
        supabaseAdmin.from('settlements').select('*, recipient:profiles(full_name), order:orders(order_number)').order('created_at', { ascending: false })
    ]);

    if (statsRes.error) throw new AppError(statsRes.error.message, 403);

    return {
        stats: statsRes.data || {},
        users: usersRes.data || [],
        farmers: farmersRes.data || [],
        deliveryPeople: deliveryRes.data || [],
        products: productsRes.data || [],
        categories: catsRes.data || [],
        orders: ordersRes.data || [],
        assignments: assignmentsRes.data || [],
        payments: paymentsRes.data || [],
        ledger: ledgerRes.data || [],
        reviews: reviewsRes.data || [],
        kebeles: kebelesRes.data || [],
        settings: settingsRes.data || [],
        settlements: settlementsRes.data || []
    };
}

async function verifyFarmer(userSupabase, farmerProfileId, status, reason = null) {
    const { data, error } = await userSupabase.rpc('admin_verify_farmer', {
        p_farmer_profile_id: farmerProfileId,
        p_status: status,
        p_reason: reason
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function verifyDeliveryPerson(userSupabase, deliveryProfileId, status, reason = null) {
    const { data, error } = await userSupabase.rpc('admin_verify_delivery', {
        p_delivery_profile_id: deliveryProfileId,
        p_status: status,
        p_reason: reason
    });
    if (!error) return data;
    // Fallback if database/chapter2_updates.sql has not been applied yet
    if (error.code === '42883' || error.message?.includes('admin_verify_delivery')) {
        const { data: updated, error: upErr } = await supabaseAdmin
            .from('delivery_profiles')
            .update({ verification_status: status })
            .eq('id', deliveryProfileId)
            .select('*')
            .single();
        if (upErr) throw new AppError(upErr.message, 400);
        return { delivery_profile_id: updated.id, verification_status: updated.verification_status };
    }
    throw new AppError(error.message, 400);
}

async function exportDatabaseBackup() {
    const tables = [
        'roles', 'kebeles', 'profiles', 'farmer_profiles', 'delivery_profiles',
        'categories', 'products', 'orders', 'order_items', 'delivery_assignments',
        'payments', 'wallet_ledger', 'reviews', 'settlements', 'system_settings'
    ];
    const snapshot = {};
    await Promise.all(tables.map(async (tbl) => {
        const { data } = await supabaseAdmin.from(tbl).select('*');
        snapshot[tbl] = data || [];
    }));
    return {
        exported_at: new Date().toISOString(),
        project: 'chirofreshdelivery',
        tables: snapshot
    };
}

async function toggleUserActive(userSupabase, targetUserId, isActive) {
    const { data, error } = await userSupabase
        .from('profiles')
        .update({ is_active: Boolean(isActive) })
        .eq('id', targetUserId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function toggleProductAvailability(userSupabase, productId, isAvailable) {
    const { data, error } = await userSupabase
        .from('products')
        .update({ is_available: Boolean(isAvailable) })
        .eq('id', productId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function createCategory(userSupabase, payload) {
    const { data, error } = await userSupabase
        .from('categories')
        .insert({
            name: payload.name?.trim(),
            slug: payload.slug?.trim().toLowerCase(),
            name_om: payload.name_om?.trim() || null,
            name_am: payload.name_am?.trim() || null,
            icon: payload.icon?.trim() || '🌱',
            description: payload.description?.trim() || null
        })
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function assignDelivery(userSupabase, assignmentId, deliveryPersonId) {
    const { data, error } = await userSupabase.rpc('admin_assign_delivery', {
        p_assignment_id: assignmentId,
        p_delivery_person_id: deliveryPersonId
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function createKebele(userSupabase, payload) {
    const { data, error } = await userSupabase
        .from('kebeles')
        .insert({
            name: payload.name?.trim(),
            delivery_fee: Number(payload.delivery_fee),
            name_om: payload.name_om?.trim() || null,
            name_am: payload.name_am?.trim() || null,
            estimated_minutes: Number(payload.estimated_minutes || 40),
            zone_description: payload.zone_description?.trim() || null,
            is_sample_data: false
        })
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function toggleKebele(userSupabase, kebeleId, isActive) {
    const { data, error } = await userSupabase
        .from('kebeles')
        .update({ is_active: Boolean(isActive) })
        .eq('id', kebeleId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

module.exports = {
    getFullAdminDashboard,
    verifyFarmer,
    verifyDeliveryPerson,
    exportDatabaseBackup,
    toggleUserActive,
    toggleProductAvailability,
    createCategory,
    assignDelivery,
    createKebele,
    toggleKebele
};
