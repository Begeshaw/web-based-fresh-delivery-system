const { supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

const ASSIGNMENT_SELECT = `
    *,
    order:orders(
        id, order_number, customer_name, customer_phone, delivery_address,
        delivery_instructions, order_status, total_etb, payment_method, payment_status, created_at,
        kebele:kebeles(name, estimated_minutes),
        order_items(product_name, quantity, unit, farmer:farmer_profiles(farm_name, farm_location, user:profiles!farmer_profiles_user_id_fkey(phone)))
    )
`;

async function getDeliveryDashboardData(userSupabase, userId, deliveryProfile) {
    if (!deliveryProfile) throw new AppError('Delivery profile not found.', 404);

    let available = [];
    let mine = [];

    const availRes = await userSupabase
        .from('delivery_assignments')
        .select(ASSIGNMENT_SELECT)
        .is('delivery_person_id', null)
        .eq('status', 'Waiting for Assignment')
        .order('created_at', { ascending: false });

    if (!availRes.error) {
        available = availRes.data || [];
    } else if (availRes.error.code === '42P17') {
        const fb = await supabaseAdmin
            .from('delivery_assignments')
            .select(ASSIGNMENT_SELECT)
            .is('delivery_person_id', null)
            .eq('status', 'Waiting for Assignment')
            .order('created_at', { ascending: false });
        available = (fb.data || []).filter(a => ['accepted', 'preparing', 'ready_for_pickup'].includes(a.order?.order_status));
    } else {
        throw new AppError(availRes.error.message, 400);
    }

    const mineRes = await userSupabase
        .from('delivery_assignments')
        .select(ASSIGNMENT_SELECT)
        .eq('delivery_person_id', deliveryProfile.id)
        .order('created_at', { ascending: false });

    if (!mineRes.error) {
        mine = mineRes.data || [];
    } else if (mineRes.error.code === '42P17') {
        const fb = await supabaseAdmin
            .from('delivery_assignments')
            .select(ASSIGNMENT_SELECT)
            .eq('delivery_person_id', deliveryProfile.id)
            .order('created_at', { ascending: false });
        mine = fb.data || [];
    } else {
        throw new AppError(mineRes.error.message, 400);
    }

    const [{ data: settlements }, { data: ledger }] = await Promise.all([
        userSupabase.from('settlements').select('*, order:orders(order_number, created_at)').eq('recipient_id', userId).order('created_at', { ascending: false }),
        userSupabase.from('wallet_ledger').select('*, order:orders(order_number)').eq('user_id', userId).order('created_at', { ascending: false })
    ]);

    return {
        deliveryProfile,
        available,
        mine,
        settlements: settlements || [],
        walletLedger: ledger || []
    };
}

async function updateDeliveryStatus(userSupabase, assignmentId, newStatus, notes = null) {
    const valid = ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed Delivery'];
    if (!valid.includes(newStatus)) {
        throw new AppError(`Invalid delivery status: ${newStatus}`, 400);
    }
    const { data, error } = await userSupabase.rpc('delivery_update_status', {
        p_assignment_id: assignmentId,
        p_new_status: newStatus,
        p_notes: notes || null
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

async function updateDeliveryProfile(userSupabase, userId, deliveryProfile, payload) {
    if (!deliveryProfile) throw new AppError('Delivery profile not found.', 404);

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
        .from('delivery_profiles')
        .update({
            vehicle_type: payload.vehicle_type || deliveryProfile.vehicle_type,
            plate_number: payload.plate_number?.trim() || null,
            is_available: typeof payload.is_available === 'boolean' ? payload.is_available : deliveryProfile.is_available
        })
        .eq('id', deliveryProfile.id)
        .select('*')
        .single();

    if (error) throw new AppError(error.message, 400);
    return data;
}

module.exports = { getDeliveryDashboardData, updateDeliveryStatus, updateDeliveryProfile };
