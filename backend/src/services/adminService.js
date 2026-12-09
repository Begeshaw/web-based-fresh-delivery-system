const { supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { isSuperAdminProfile } = require('../middleware/auth');
const { isValidEmail } = require('../middleware/validate');

function assertTargetNotProtectedSuperAdmin(targetProfile, callerProfile, actionLabel = 'modify') {
    if (!targetProfile) throw new AppError('Target user not found.', 404);
    if (isSuperAdminProfile(targetProfile) && callerProfile?.id !== targetProfile.id) {
        throw new AppError(`Forbidden: Cannot ${actionLabel} the protected Super Admin account.`, 403);
    }
}

async function getFullAdminDashboard(userSupabase, callerIsSuperAdmin = false) {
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

    const rawUsers = (usersRes.data || []).map(u => ({
        ...u,
        is_super_admin: isSuperAdminProfile(u)
    }));

    // Non-super-admin admins cannot view/target the Super Admin user in management lists
    const visibleUsers = callerIsSuperAdmin ? rawUsers : rawUsers.filter(u => !u.is_super_admin);

    return {
        stats: statsRes.data || {},
        users: visibleUsers,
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

// SUPER ADMIN ONLY: Create User (including admin, farmer, delivery, customer)
async function createUserBySuperAdmin(payload) {
    const { email, password, full_name, phone, role_name = 'customer' } = payload;
    if (!isValidEmail(email)) throw new AppError('Valid email is required.', 400);
    if (!password || password.length < 8) throw new AppError('Password must be at least 8 characters.', 400);
    if (!full_name || full_name.trim().length < 2) throw new AppError('Full name is required.', 400);
    if (!['customer', 'farmer', 'delivery', 'admin'].includes(role_name)) {
        throw new AppError('Invalid role_name.', 400);
    }

    const signupRole = role_name === 'admin' ? 'customer' : role_name;
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: email.trim(),
        password,
        email_confirm: true,
        user_metadata: {
            full_name: full_name.trim(),
            phone: phone?.trim() || null,
            role: signupRole,
            farm_name: payload.farm_name?.trim() || `${full_name.trim()} Farm`,
            farm_location: payload.farm_location?.trim() || 'Chiro Area',
            vehicle_type: payload.vehicle_type || 'motorcycle'
        }
    });
    if (error) throw new AppError(error.message, 400);

    if (role_name === 'admin') {
        const { data: roleRow } = await supabaseAdmin.from('roles').select('id').eq('name', 'admin').single();
        await supabaseAdmin
            .from('profiles')
            .update({ role_id: roleRow.id, role_name: 'admin', is_active: true })
            .eq('id', created.user.id);
    }

    const { data: prof } = await supabaseAdmin.from('profiles').select('*').eq('id', created.user.id).single();
    return prof;
}

// SUPER ADMIN ONLY: Update user profile/role (protects Super Admin from others)
async function updateUserByAdmin(callerProfile, targetUserId, payload) {
    const { data: target, error: tErr } = await supabaseAdmin.from('profiles').select('*').eq('id', targetUserId).maybeSingle();
    assertTargetNotProtectedSuperAdmin(target, callerProfile, 'modify');

    if (isSuperAdminProfile(target)) {
        // Super Admin updating own display info cannot accidentally strip own role/active/super status
        const safeSelf = {
            full_name: payload.full_name?.trim() || target.full_name,
            phone: payload.phone !== undefined ? (payload.phone?.trim() || null) : target.phone
        };
        const { data, error } = await supabaseAdmin.from('profiles').update(safeSelf).eq('id', targetUserId).select('*').single();
        if (error) throw new AppError(error.message, 400);
        return data;
    }

    const updates = {};
    if (payload.full_name?.trim()) updates.full_name = payload.full_name.trim();
    if (payload.phone !== undefined) updates.phone = payload.phone?.trim() || null;
    if (typeof payload.is_active === 'boolean') updates.is_active = payload.is_active;

    if (payload.role_name && ['customer', 'farmer', 'delivery', 'admin'].includes(payload.role_name)) {
        if (!callerProfile.is_super_admin) {
            throw new AppError('Only Super Admin can change user roles.', 403);
        }
        const { data: roleRow } = await supabaseAdmin.from('roles').select('id').eq('name', payload.role_name).single();
        updates.role_id = roleRow.id;
        updates.role_name = payload.role_name;
    }

    const { data, error } = await supabaseAdmin.from('profiles').update(updates).eq('id', targetUserId).select('*').single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

// SUPER ADMIN ONLY: Delete user (NEVER deletes Super Admin)
async function deleteUserBySuperAdmin(callerProfile, targetUserId) {
    const { data: target } = await supabaseAdmin.from('profiles').select('*').eq('id', targetUserId).maybeSingle();
    assertTargetNotProtectedSuperAdmin(target, callerProfile, 'delete');
    if (isSuperAdminProfile(target)) {
        throw new AppError('Forbidden: Super Admin account cannot be deleted.', 403);
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
    if (error) throw new AppError(error.message, 400);
    return { deleted: true, id: targetUserId };
}

async function toggleUserActive(callerProfile, targetUserId, isActive) {
    const { data: target } = await supabaseAdmin.from('profiles').select('*').eq('id', targetUserId).maybeSingle();
    assertTargetNotProtectedSuperAdmin(target, callerProfile, 'disable or modify');
    if (isSuperAdminProfile(target)) {
        throw new AppError('Forbidden: Super Admin account cannot be deactivated.', 403);
    }

    const { data, error } = await supabaseAdmin
        .from('profiles')
        .update({ is_active: Boolean(isActive) })
        .eq('id', targetUserId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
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

async function deleteProductByAdmin(productId) {
    const { error } = await supabaseAdmin.from('products').delete().eq('id', productId);
    if (error) throw new AppError('Cannot delete product referenced by orders; disable it instead.', 409);
    return { deleted: true };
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

async function updateCategory(categoryId, payload) {
    const { data, error } = await supabaseAdmin
        .from('categories')
        .update({
            ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
            ...(payload.name_om !== undefined ? { name_om: payload.name_om?.trim() || null } : {}),
            ...(payload.name_am !== undefined ? { name_am: payload.name_am?.trim() || null } : {}),
            ...(payload.icon !== undefined ? { icon: payload.icon?.trim() || '🌱' } : {}),
            ...(payload.description !== undefined ? { description: payload.description?.trim() || null } : {}),
            ...(typeof payload.is_active === 'boolean' ? { is_active: payload.is_active } : {})
        })
        .eq('id', categoryId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function deleteCategory(categoryId) {
    const { error } = await supabaseAdmin.from('categories').delete().eq('id', categoryId);
    if (error) throw new AppError('Cannot delete category that still has products.', 409);
    return { deleted: true };
}

async function assignDelivery(userSupabase, assignmentId, deliveryPersonId) {
    const { data, error } = await userSupabase.rpc('admin_assign_delivery', {
        p_assignment_id: assignmentId,
        p_delivery_person_id: deliveryPersonId
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function updateOrderStatusByAdmin(orderId, orderStatus) {
    const valid = ['pending', 'accepted', 'rejected', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled'];
    if (!valid.includes(orderStatus)) throw new AppError('Invalid order status.', 400);
    const { data, error } = await supabaseAdmin
        .from('orders')
        .update({ order_status: orderStatus })
        .eq('id', orderId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function deleteOrderBySuperAdmin(orderId) {
    const { error } = await supabaseAdmin.from('orders').delete().eq('id', orderId);
    if (error) throw new AppError(error.message, 400);
    return { deleted: true };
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

async function updateKebele(kebeleId, payload) {
    const { data, error } = await supabaseAdmin
        .from('kebeles')
        .update({
            ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
            ...(payload.delivery_fee !== undefined ? { delivery_fee: Number(payload.delivery_fee) } : {}),
            ...(payload.estimated_minutes !== undefined ? { estimated_minutes: Number(payload.estimated_minutes) } : {}),
            ...(payload.zone_description !== undefined ? { zone_description: payload.zone_description?.trim() || null } : {}),
            ...(typeof payload.is_active === 'boolean' ? { is_active: payload.is_active } : {})
        })
        .eq('id', kebeleId)
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function deleteKebele(kebeleId) {
    const { error } = await supabaseAdmin.from('kebeles').delete().eq('id', kebeleId);
    if (error) throw new AppError('Cannot delete kebele referenced by existing orders; disable it instead.', 409);
    return { deleted: true };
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

async function deleteReviewBySuperAdmin(reviewId) {
    const { error } = await supabaseAdmin.from('reviews').delete().eq('id', reviewId);
    if (error) throw new AppError(error.message, 400);
    return { deleted: true };
}

async function updateSystemSetting(callerProfile, key, value) {
    const { data, error } = await supabaseAdmin
        .from('system_settings')
        .upsert({ key, value, updated_by: callerProfile.id })
        .select('*')
        .single();
    if (error) throw new AppError(error.message, 400);
    return data;
}

module.exports = {
    getFullAdminDashboard,
    createUserBySuperAdmin,
    updateUserByAdmin,
    deleteUserBySuperAdmin,
    toggleUserActive,
    verifyFarmer,
    verifyDeliveryPerson,
    exportDatabaseBackup,
    toggleProductAvailability,
    deleteProductByAdmin,
    createCategory,
    updateCategory,
    deleteCategory,
    assignDelivery,
    updateOrderStatusByAdmin,
    deleteOrderBySuperAdmin,
    createKebele,
    updateKebele,
    deleteKebele,
    toggleKebele,
    deleteReviewBySuperAdmin,
    updateSystemSetting
};
