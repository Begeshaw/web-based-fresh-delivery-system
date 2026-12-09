const { supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

async function getFarmerDashboardData(userSupabase, userId, farmerProfile) {
    if (!farmerProfile) throw new AppError('Farmer profile not found.', 404);

    const { data: products, error: prodErr } = await userSupabase
        .from('products')
        .select('*, category:categories(name)')
        .eq('farmer_id', farmerProfile.id)
        .order('created_at', { ascending: false });
    if (prodErr) throw new AppError(prodErr.message, 400);

    const orderSelect = `
        *,
        order:orders(id, order_number, customer_name, customer_phone, delivery_address, order_status, payment_method, payment_status, created_at, kebele:kebeles(name))
    `;

    let orderItems = [];
    const { data: items, error: oiErr } = await userSupabase
        .from('order_items')
        .select(orderSelect)
        .eq('farmer_id', farmerProfile.id)
        .order('created_at', { ascending: false });

    if (!oiErr) {
        orderItems = items || [];
    } else if (oiErr.code === '42P17') {
        const { data: scoped, error: fbErr } = await supabaseAdmin
            .from('order_items')
            .select(orderSelect)
            .eq('farmer_id', farmerProfile.id)
            .order('created_at', { ascending: false });
        if (fbErr) throw new AppError(fbErr.message, 500);
        orderItems = scoped || [];
    } else {
        throw new AppError(oiErr.message, 400);
    }

    const [{ data: settlements }, { data: ledger }] = await Promise.all([
        userSupabase.from('settlements').select('*, order:orders(order_number, created_at)').eq('recipient_id', userId).order('created_at', { ascending: false }),
        userSupabase.from('wallet_ledger').select('*, order:orders(order_number)').eq('user_id', userId).order('created_at', { ascending: false })
    ]);

    return {
        farmerProfile,
        products: products || [],
        orderItems,
        settlements: settlements || [],
        walletLedger: ledger || []
    };
}

async function respondToOrderItem(userSupabase, orderItemId, newStatus, reason = null) {
    const { data, error } = await userSupabase.rpc('farmer_respond_order_item', {
        p_order_item_id: orderItemId,
        p_new_status: newStatus,
        p_reason: reason
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function updateFarmerProfile(userSupabase, userId, farmerProfile, payload) {
    if (!farmerProfile) throw new AppError('Farmer profile not found.', 404);

    if (payload.full_name || payload.phone) {
        const { error: pErr } = await userSupabase
            .from('profiles')
            .update({
                full_name: payload.full_name?.trim(),
                phone: payload.phone?.trim() || null
            })
            .eq('id', userId);
        if (pErr) throw new AppError(pErr.message, 400);
    }

    const { data, error } = await userSupabase
        .from('farmer_profiles')
        .update({
            farm_name: payload.farm_name?.trim() || farmerProfile.farm_name,
            farm_location: payload.farm_location?.trim() || farmerProfile.farm_location,
            id_document_number: payload.id_document_number?.trim() || null,
            description: payload.description?.trim() || null
        })
        .eq('id', farmerProfile.id)
        .select('*')
        .single();

    if (error) throw new AppError(error.message, 400);
    return data;
}

module.exports = { getFarmerDashboardData, respondToOrderItem, updateFarmerProfile };
