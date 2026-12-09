import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import {
    clearOfflineCart,
    getOfflineCartItems,
    getQueuedOfflineOrders,
    putOfflineCartItem,
    removeOfflineCartItem,
    removeQueuedOfflineOrder,
    updateQueuedOfflineOrder
} from '../services/offlineDb';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [items, setItems] = useState([]);
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [queuedOrders, setQueuedOrders] = useState([]);

    const refreshOfflineQueue = useCallback(async () => {
        const q = await getQueuedOfflineOrders();
        setQueuedOrders(q);
    }, []);

    const refreshCart = useCallback(async () => {
        if (!navigator.onLine || !user) {
            const off = await getOfflineCartItems();
            setItems(off);
            return off;
        }
        try {
            const res = await apiRequest('/api/cart');
            setItems(res.items || []);
            return res.items || [];
        } catch {
            const off = await getOfflineCartItems();
            setItems(off);
            return off;
        }
    }, [user]);

    const syncGuestCartToServer = useCallback(async () => {
        if (!navigator.onLine || !user) return;
        const off = await getOfflineCartItems();
        if (!off.length) return;
        for (const item of off) {
            try {
                await apiRequest('/api/cart/items', {
                    method: 'POST',
                    body: JSON.stringify({ product_id: item.product_id, quantity: item.quantity })
                });
            } catch { /* ignore individual stock errors during merge */ }
        }
        await clearOfflineCart();
        await refreshCart();
    }, [user, refreshCart]);

    const syncOfflineOrders = useCallback(async () => {
        if (!navigator.onLine || !user) return { synced: 0, failed: 0 };
        const q = await getQueuedOfflineOrders();
        if (!q.length) return { synced: 0, failed: 0 };

        let synced = 0;
        let failed = 0;
        for (const rec of q) {
            if (rec.sync_status === 'VALIDATION_FAILED') continue;
            try {
                await apiRequest('/api/orders', {
                    method: 'POST',
                    body: JSON.stringify({
                        items: rec.items,
                        kebele_id: rec.kebele_id,
                        customer_name: rec.customer_name,
                        customer_phone: rec.customer_phone,
                        delivery_address: rec.delivery_address,
                        delivery_instructions: rec.delivery_instructions,
                        payment_method: rec.payment_method || 'cash_on_delivery',
                        client_offline_id: rec.client_offline_id
                    })
                });
                await removeQueuedOfflineOrder(rec.client_offline_id);
                synced += 1;
            } catch (err) {
                failed += 1;
                await updateQueuedOfflineOrder({
                    ...rec,
                    sync_status: 'VALIDATION_FAILED',
                    sync_error: err.message
                });
            }
        }
        await refreshOfflineQueue();
        if (synced > 0) showToast(`Synchronized ${synced} offline order(s) with server.`);
        if (failed > 0) showToast(`${failed} offline order(s) failed server validation.`, 'warning');
        return { synced, failed };
    }, [user, refreshOfflineQueue, showToast]);

    useEffect(() => {
        refreshCart();
        refreshOfflineQueue();
    }, [refreshCart, refreshOfflineQueue]);

    useEffect(() => {
        if (user && isOnline) {
            syncGuestCartToServer().then(() => syncOfflineOrders());
        }
    }, [user, isOnline, syncGuestCartToServer, syncOfflineOrders]);

    useEffect(() => {
        const onOnline = () => {
            setIsOnline(true);
            showToast('Internet connection restored. Checking offline queue...');
        };
        const onOffline = () => setIsOnline(false);
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
        };
    }, [showToast]);

    const addToCart = async (product, quantity = 1) => {
        const qty = Number(quantity);
        if (!product?.id || qty <= 0) return;
        if (qty > Number(product.available_quantity)) {
            showToast(`Only ${product.available_quantity} ${product.unit} available.`, 'warning');
            return;
        }

        if (isOnline && user) {
            try {
                const res = await apiRequest('/api/cart/items', {
                    method: 'POST',
                    body: JSON.stringify({ product_id: product.id, quantity: qty })
                });
                setItems(res.items || []);
                showToast(`Added ${product.name} to cart.`);
                return;
            } catch (err) {
                showToast(err.message, 'error');
                return;
            }
        }

        const existing = items.find(i => i.product_id === product.id);
        const nextQty = (existing ? Number(existing.quantity) : 0) + qty;
        if (nextQty > Number(product.available_quantity)) {
            showToast(`Cannot exceed available stock (${product.available_quantity} ${product.unit}).`, 'warning');
            return;
        }
        await putOfflineCartItem({
            product_id: product.id,
            name: product.name,
            name_om: product.name_om || null,
            name_am: product.name_am || null,
            price_etb: Number(product.price_etb),
            unit: product.unit,
            available_quantity: Number(product.available_quantity),
            image_url: product.image_url || '/assets/images/products/default-produce.svg',
            farm_name: product.farmer?.farm_name || '',
            quantity: nextQty
        });
        await refreshCart();
        showToast(`Added ${product.name} to ${isOnline ? 'cart' : 'offline cart'}.`);
    };

    const updateQuantity = async (productId, newQty) => {
        const qty = Number(newQty);
        if (qty <= 0) return removeItem(productId);

        if (isOnline && user) {
            try {
                const res = await apiRequest(`/api/cart/items/${encodeURIComponent(productId)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ quantity: qty })
                });
                setItems(res.items || []);
                return;
            } catch (err) {
                showToast(err.message, 'warning');
                return;
            }
        }

        const item = items.find(i => i.product_id === productId);
        if (item) {
            await putOfflineCartItem({ ...item, quantity: qty });
            await refreshCart();
        }
    };

    const removeItem = async (productId) => {
        if (isOnline && user) {
            const res = await apiRequest(`/api/cart/items/${encodeURIComponent(productId)}`, { method: 'DELETE' });
            setItems(res.items || []);
            return;
        }
        await removeOfflineCartItem(productId);
        await refreshCart();
    };

    const clearCart = async () => {
        await clearOfflineCart();
        if (isOnline && user) {
            await apiRequest('/api/cart', { method: 'DELETE' });
        }
        setItems([]);
    };

    const cartCount = Math.round(items.reduce((s, i) => s + Number(i.quantity || 0), 0) * 100) / 100;
    const subtotal = items.reduce((s, i) => s + Number(i.price_etb || 0) * Number(i.quantity || 0), 0);

    return (
        <CartContext.Provider value={{
            items,
            cartCount,
            subtotal,
            isOnline,
            queuedOrders,
            refreshCart,
            refreshOfflineQueue,
            syncOfflineOrders,
            addToCart,
            updateQuantity,
            removeItem,
            clearCart
        }}>
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    return useContext(CartContext);
}
