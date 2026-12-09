import { getSupabase } from './supabase.js';
import {
    cacheCatalogItem,
    getCachedCatalogItem,
    queueOfflineOrder,
    getQueuedOfflineOrders,
    updateQueuedOfflineOrder,
    removeQueuedOfflineOrder,
    clearOfflineCart
} from './offline-db.js';
import { showToast } from './utils.js';

export async function fetchKebeles() {
    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase
            .from('kebeles')
            .select('*')
            .eq('is_active', true)
            .order('name', { ascending: true });
        if (error) throw error;
        await cacheCatalogItem('kebeles', data || []);
        return data || [];
    } catch (err) {
        const cached = await getCachedCatalogItem('kebeles');
        if (cached) return cached;
        throw err;
    }
}

export async function placeOrder({
    items,
    kebeleId,
    customerName,
    customerPhone,
    deliveryAddress,
    deliveryInstructions = '',
    paymentMethod = 'cash_on_delivery',
    clientOfflineId = null
}) {
    const cleanItems = (items || []).map(i => ({
        product_id: i.product_id,
        quantity: Number(i.quantity)
    }));

    if (!cleanItems.length) throw new Error('Your cart is empty.');
    if (!kebeleId) throw new Error('Please select a Chiro City kebele.');

    // Offline handling: queue eligible Cash on Delivery orders in IndexedDB as PENDING_SERVER_VALIDATION
    if (!navigator.onLine) {
        if (paymentMethod !== 'cash_on_delivery') {
            throw new Error('Online sandbox payments require an internet connection. Select Cash on Delivery to queue an offline order.');
        }
        const queued = await queueOfflineOrder({
            items: cleanItems,
            kebele_id: kebeleId,
            customer_name: customerName,
            customer_phone: customerPhone,
            delivery_address: deliveryAddress,
            delivery_instructions: deliveryInstructions,
            payment_method: 'cash_on_delivery'
        });
        await clearOfflineCart();
        return { offline_queued: true, queued_record: queued };
    }

    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('place_order_secure', {
        p_items: cleanItems,
        p_kebele_id: kebeleId,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_delivery_address: deliveryAddress,
        p_delivery_instructions: deliveryInstructions || null,
        p_payment_method: paymentMethod,
        p_client_offline_id: clientOfflineId
    });

    if (error) throw error;
    return { offline_queued: false, ...data };
}

export async function syncOfflineOrders() {
    if (!navigator.onLine) return { synced: 0, failed: 0 };
    const queued = await getQueuedOfflineOrders();
    if (!queued.length) return { synced: 0, failed: 0 };

    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { synced: 0, failed: 0, needs_auth: true };

    let synced = 0;
    let failed = 0;

    for (const rec of queued) {
        if (rec.sync_status === 'VALIDATION_FAILED') continue;
        try {
            const { error } = await supabase.rpc('place_order_secure', {
                p_items: rec.items,
                p_kebele_id: rec.kebele_id,
                p_customer_name: rec.customer_name,
                p_customer_phone: rec.customer_phone,
                p_delivery_address: rec.delivery_address,
                p_delivery_instructions: rec.delivery_instructions || null,
                p_payment_method: rec.payment_method || 'cash_on_delivery',
                p_client_offline_id: rec.client_offline_id
            });
            if (error) throw error;
            await removeQueuedOfflineOrder(rec.client_offline_id);
            synced += 1;
        } catch (err) {
            failed += 1;
            await updateQueuedOfflineOrder({
                ...rec,
                sync_status: 'VALIDATION_FAILED',
                sync_error: err.message || 'Server validation failed'
            });
        }
    }

    if (synced > 0) {
        showToast(`Synchronized ${synced} offline order(s) with server.`);
    }
    if (failed > 0) {
        showToast(`${failed} offline order(s) failed server stock/price validation. Check My Orders.`, 'warning');
    }
    window.dispatchEvent(new CustomEvent('chiro:offline-sync-updated'));
    return { synced, failed };
}

export async function fetchCustomerOrders() {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
        .from('orders')
        .select(`
            *,
            kebele:kebeles(name, name_om, name_am, estimated_minutes),
            order_items(*, farmer:farmer_profiles(farm_name)),
            delivery_assignment:delivery_assignments(*, delivery_person:delivery_profiles(vehicle_type, user:profiles(full_name, phone))),
            payments(*)
        `)
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

export async function cancelCustomerOrder(orderId, reason) {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('cancel_order_secure', {
        p_order_id: orderId,
        p_reason: reason || 'Cancelled by customer'
    });
    if (error) throw error;
    return data;
}

export async function submitProductReview({ orderId, productId, farmerId, rating, comment }) {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required.');

    const { data, error } = await supabase
        .from('reviews')
        .insert({
            order_id: orderId,
            product_id: productId,
            customer_id: user.id,
            farmer_id: farmerId,
            rating: Number(rating),
            comment: comment?.trim() || null
        })
        .select('*')
        .single();

    if (error) throw error;
    return data;
}

export async function fetchFarmerOrderItems() {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('order_items')
        .select(`
            *,
            order:orders(id, order_number, customer_name, customer_phone, delivery_address, order_status, payment_method, payment_status, created_at, kebele:kebeles(name))
        `)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

export async function respondToFarmerOrderItem(orderItemId, newStatus, reason = null) {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('farmer_respond_order_item', {
        p_order_item_id: orderItemId,
        p_new_status: newStatus,
        p_reason: reason
    });
    if (error) throw error;
    return data;
}
