import { getSupabase } from './supabase.js';

export const DELIVERY_STATUS_FLOW = [
    'Waiting for Assignment',
    'Assigned',
    'Accepted',
    'Picked Up',
    'Out for Delivery',
    'Delivered',
    'Failed Delivery'
];

export async function fetchAvailableDeliveries() {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('delivery_assignments')
        .select(`
            *,
            order:orders(
                id, order_number, customer_name, customer_phone, delivery_address,
                delivery_instructions, order_status, total_etb, payment_method, created_at,
                kebele:kebeles(name, estimated_minutes),
                order_items(product_name, quantity, unit, farmer:farmer_profiles(farm_name, farm_location))
            )
        `)
        .is('delivery_person_id', null)
        .eq('status', 'Waiting for Assignment')
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

export async function fetchMyDeliveries(deliveryProfileId) {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('delivery_assignments')
        .select(`
            *,
            order:orders(
                id, order_number, customer_name, customer_phone, delivery_address,
                delivery_instructions, order_status, total_etb, payment_method, payment_status, created_at,
                kebele:kebeles(name, estimated_minutes),
                order_items(product_name, quantity, unit, farmer:farmer_profiles(farm_name, farm_location, user:profiles(phone)))
            )
        `)
        .eq('delivery_person_id', deliveryProfileId)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

export async function updateDeliveryStatus(assignmentId, newStatus, notes = '') {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('delivery_update_status', {
        p_assignment_id: assignmentId,
        p_new_status: newStatus,
        p_notes: notes || null
    });
    if (error) throw error;
    return data;
}
