import { getSupabase } from './supabase.js';
import {
    getOfflineCartItems,
    putOfflineCartItem,
    removeOfflineCartItem,
    clearOfflineCart
} from './offline-db.js';
import { showToast } from './utils.js';

async function getOrCreateDbCart(supabase, userId) {
    let { data: cart } = await supabase
        .from('carts')
        .select('id')
        .eq('customer_id', userId)
        .maybeSingle();

    if (!cart) {
        const { data: created, error } = await supabase
            .from('carts')
            .insert({ customer_id: userId })
            .select('id')
            .single();
        if (error) throw error;
        cart = created;
    }
    return cart.id;
}

export async function getCartItems() {
    if (!navigator.onLine) {
        return await getOfflineCartItems();
    }

    try {
        const supabase = await getSupabase();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            return await getOfflineCartItems();
        }

        const cartId = await getOrCreateDbCart(supabase, session.user.id);
        const { data, error } = await supabase
            .from('cart_items')
            .select(`
                id,
                quantity,
                product_id,
                product:products(id, name, name_om, name_am, price_etb, unit, available_quantity, image_url, is_available, farmer:farmer_profiles(farm_name))
            `)
            .eq('cart_id', cartId)
            .order('created_at', { ascending: true });

        if (error) throw error;

        return (data || []).map(row => ({
            cart_item_id: row.id,
            product_id: row.product_id,
            quantity: Number(row.quantity),
            name: row.product?.name || 'Product',
            price_etb: Number(row.product?.price_etb || 0),
            unit: row.product?.unit || 'kg',
            available_quantity: Number(row.product?.available_quantity || 0),
            image_url: row.product?.image_url || '/assets/images/products/default-produce.svg',
            farm_name: row.product?.farmer?.farm_name || ''
        }));
    } catch {
        return await getOfflineCartItems();
    }
}

export async function syncGuestOfflineCartToDb() {
    if (!navigator.onLine) return;
    const offlineItems = await getOfflineCartItems();
    if (!offlineItems.length) return;

    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;

    const cartId = await getOrCreateDbCart(supabase, session.user.id);
    for (const item of offlineItems) {
        const { data: existing } = await supabase
            .from('cart_items')
            .select('id, quantity')
            .eq('cart_id', cartId)
            .eq('product_id', item.product_id)
            .maybeSingle();

        if (existing) {
            await supabase
                .from('cart_items')
                .update({ quantity: Number(existing.quantity) + Number(item.quantity) })
                .eq('id', existing.id);
        } else {
            await supabase
                .from('cart_items')
                .insert({ cart_id: cartId, product_id: item.product_id, quantity: item.quantity });
        }
    }
    await clearOfflineCart();
}

export async function addToCart(product, quantity = 1) {
    const qty = Number(quantity);
    if (!product || !product.id || qty <= 0) return;

    if (qty > Number(product.available_quantity)) {
        showToast(`Only ${product.available_quantity} ${product.unit} available.`, 'warning');
        return;
    }

    const offlinePayload = {
        product_id: product.id,
        name: product.name,
        price_etb: Number(product.price_etb),
        unit: product.unit,
        available_quantity: Number(product.available_quantity),
        image_url: product.image_url || '/assets/images/products/default-produce.svg',
        farm_name: product.farmer?.farm_name || ''
    };

    try {
        if (navigator.onLine) {
            const supabase = await getSupabase();
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user) {
                const cartId = await getOrCreateDbCart(supabase, session.user.id);
                const { data: existing } = await supabase
                    .from('cart_items')
                    .select('id, quantity')
                    .eq('cart_id', cartId)
                    .eq('product_id', product.id)
                    .maybeSingle();

                const nextQty = (existing ? Number(existing.quantity) : 0) + qty;
                if (nextQty > Number(product.available_quantity)) {
                    showToast(`Cannot exceed available stock (${product.available_quantity} ${product.unit}).`, 'warning');
                    return;
                }

                if (existing) {
                    const { error } = await supabase.from('cart_items').update({ quantity: nextQty }).eq('id', existing.id);
                    if (error) throw error;
                } else {
                    const { error } = await supabase.from('cart_items').insert({ cart_id: cartId, product_id: product.id, quantity: nextQty });
                    if (error) throw error;
                }

                await refreshCartBadge();
                showToast(`Added ${product.name} to cart.`);
                return;
            }
        }
    } catch (err) {
        showToast(err.message || 'Could not update cart.', 'error');
        return;
    }

    // Guest or Offline IndexedDB Cart
    const current = await getOfflineCartItems();
    const existing = current.find(i => i.product_id === product.id);
    const nextQty = (existing ? Number(existing.quantity) : 0) + qty;
    if (nextQty > Number(product.available_quantity)) {
        showToast(`Cannot exceed available stock (${product.available_quantity} ${product.unit}).`, 'warning');
        return;
    }
    await putOfflineCartItem({ ...offlinePayload, quantity: nextQty });
    await refreshCartBadge();
    showToast(`Added ${product.name} to ${navigator.onLine ? 'cart' : 'offline cart'}.`);
}

export async function updateCartItemQuantity(productId, newQuantity) {
    const qty = Number(newQuantity);
    if (qty <= 0) return removeCartItem(productId);

    if (navigator.onLine) {
        try {
            const supabase = await getSupabase();
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user) {
                const cartId = await getOrCreateDbCart(supabase, session.user.id);
                const { error } = await supabase
                    .from('cart_items')
                    .update({ quantity: qty })
                    .eq('cart_id', cartId)
                    .eq('product_id', productId);
                if (error) throw error;
                await refreshCartBadge();
                return;
            }
        } catch (err) {
            showToast(err.message, 'error');
            return;
        }
    }

    const current = await getOfflineCartItems();
    const item = current.find(i => i.product_id === productId);
    if (item) {
        await putOfflineCartItem({ ...item, quantity: qty });
        await refreshCartBadge();
    }
}

export async function removeCartItem(productId) {
    if (navigator.onLine) {
        try {
            const supabase = await getSupabase();
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user) {
                const cartId = await getOrCreateDbCart(supabase, session.user.id);
                await supabase.from('cart_items').delete().eq('cart_id', cartId).eq('product_id', productId);
                await refreshCartBadge();
                return;
            }
        } catch {
            // fallback below
        }
    }
    await removeOfflineCartItem(productId);
    await refreshCartBadge();
}

export async function clearCart() {
    await clearOfflineCart();
    if (navigator.onLine) {
        try {
            const supabase = await getSupabase();
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user) {
                const cartId = await getOrCreateDbCart(supabase, session.user.id);
                await supabase.from('cart_items').delete().eq('cart_id', cartId);
            }
        } catch {
            // ignore
        }
    }
    await refreshCartBadge();
}

export async function refreshCartBadge() {
    const badge = document.getElementById('cart-count-badge');
    if (!badge) return;
    const items = await getCartItems();
    const count = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    badge.textContent = String(Math.round(count * 100) / 100);
}
