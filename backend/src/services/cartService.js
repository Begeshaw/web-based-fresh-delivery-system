const { AppError } = require('../middleware/errorHandler');

async function getOrCreateCartId(userSupabase, userId) {
    let { data: cart } = await userSupabase
        .from('carts')
        .select('id')
        .eq('customer_id', userId)
        .maybeSingle();

    if (!cart) {
        const { data: created, error } = await userSupabase
            .from('carts')
            .insert({ customer_id: userId })
            .select('id')
            .single();
        if (error) throw new AppError(error.message, 400);
        cart = created;
    }
    return cart.id;
}

async function getCart(userSupabase, userId) {
    const cartId = await getOrCreateCartId(userSupabase, userId);
    const { data, error } = await userSupabase
        .from('cart_items')
        .select(`
            id,
            quantity,
            product_id,
            product:products(id, name, name_om, name_am, price_etb, unit, available_quantity, image_url, is_available, farmer:farmer_profiles(farm_name))
        `)
        .eq('cart_id', cartId)
        .order('created_at', { ascending: true });

    if (error) throw new AppError(error.message, 400);

    return (data || []).map(row => ({
        cart_item_id: row.id,
        product_id: row.product_id,
        quantity: Number(row.quantity),
        name: row.product?.name || 'Product',
        name_om: row.product?.name_om || null,
        name_am: row.product?.name_am || null,
        price_etb: Number(row.product?.price_etb || 0),
        unit: row.product?.unit || 'kg',
        available_quantity: Number(row.product?.available_quantity || 0),
        image_url: row.product?.image_url || '/assets/images/products/default-produce.svg',
        farm_name: row.product?.farmer?.farm_name || ''
    }));
}

async function addCartItem(userSupabase, userId, productId, quantity = 1) {
    const qty = Number(quantity);
    if (!productId || !Number.isFinite(qty) || qty <= 0) {
        throw new AppError('Valid product_id and positive quantity are required.', 400);
    }

    const { data: prod, error: prodErr } = await userSupabase
        .from('products')
        .select('id, name, unit, available_quantity, is_available')
        .eq('id', productId)
        .single();

    if (prodErr || !prod || !prod.is_available) {
        throw new AppError('Product is unavailable.', 404);
    }

    const cartId = await getOrCreateCartId(userSupabase, userId);
    const { data: existing } = await userSupabase
        .from('cart_items')
        .select('id, quantity')
        .eq('cart_id', cartId)
        .eq('product_id', productId)
        .maybeSingle();

    const nextQty = (existing ? Number(existing.quantity) : 0) + qty;
    if (nextQty > Number(prod.available_quantity)) {
        throw new AppError(`Cannot exceed available stock (${prod.available_quantity} ${prod.unit}).`, 400);
    }

    if (existing) {
        const { error } = await userSupabase.from('cart_items').update({ quantity: nextQty }).eq('id', existing.id);
        if (error) throw new AppError(error.message, 400);
    } else {
        const { error } = await userSupabase.from('cart_items').insert({ cart_id: cartId, product_id: productId, quantity: nextQty });
        if (error) throw new AppError(error.message, 400);
    }

    return getCart(userSupabase, userId);
}

async function updateCartItem(userSupabase, userId, productId, quantity) {
    const qty = Number(quantity);
    if (qty <= 0) return removeCartItem(userSupabase, userId, productId);

    const { data: prod } = await userSupabase
        .from('products')
        .select('available_quantity, unit')
        .eq('id', productId)
        .single();

    if (prod && qty > Number(prod.available_quantity)) {
        throw new AppError(`Max available stock is ${prod.available_quantity} ${prod.unit}.`, 400);
    }

    const cartId = await getOrCreateCartId(userSupabase, userId);
    const { error } = await userSupabase
        .from('cart_items')
        .update({ quantity: qty })
        .eq('cart_id', cartId)
        .eq('product_id', productId);

    if (error) throw new AppError(error.message, 400);
    return getCart(userSupabase, userId);
}

async function removeCartItem(userSupabase, userId, productId) {
    const cartId = await getOrCreateCartId(userSupabase, userId);
    const { error } = await userSupabase
        .from('cart_items')
        .delete()
        .eq('cart_id', cartId)
        .eq('product_id', productId);
    if (error) throw new AppError(error.message, 400);
    return getCart(userSupabase, userId);
}

async function clearCart(userSupabase, userId) {
    const cartId = await getOrCreateCartId(userSupabase, userId);
    await userSupabase.from('cart_items').delete().eq('cart_id', cartId);
    return [];
}

module.exports = { getCart, addCartItem, updateCartItem, removeCartItem, clearCart };
