/**
 * IndexedDB Offline Storage Manager
 * Stores cached catalog data (products, categories, kebeles), guest/offline cart,
 * and queued offline orders pending server validation upon reconnection.
 * Security: Never stores passwords, tokens, or payment gateway credentials.
 */

const DB_NAME = 'chiro_fresh_offline_db';
const DB_VERSION = 1;

function openDb() {
    return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) {
            return reject(new Error('IndexedDB not supported in this browser.'));
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('catalog')) {
                db.createObjectStore('catalog', { keyPath: 'key' });
            }
            if (!db.objectStoreNames.contains('offline_cart')) {
                db.createObjectStore('offline_cart', { keyPath: 'product_id' });
            }
            if (!db.objectStoreNames.contains('offline_orders')) {
                db.createObjectStore('offline_orders', { keyPath: 'client_offline_id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function withStore(storeName, mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function cacheCatalogItem(key, data) {
    try {
        await withStore('catalog', 'readwrite', (s) => s.put({ key, data, updated_at: Date.now() }));
    } catch {
        // Ignore IndexedDB quota/private-mode errors gracefully
    }
}

export async function getCachedCatalogItem(key) {
    try {
        const rec = await withStore('catalog', 'readonly', (s) => s.get(key));
        return rec ? rec.data : null;
    } catch {
        return null;
    }
}

export async function getOfflineCartItems() {
    try {
        return await withStore('offline_cart', 'readonly', (s) => s.getAll());
    } catch {
        return [];
    }
}

export async function putOfflineCartItem(item) {
    return withStore('offline_cart', 'readwrite', (s) => s.put(item));
}

export async function removeOfflineCartItem(productId) {
    return withStore('offline_cart', 'readwrite', (s) => s.delete(productId));
}

export async function clearOfflineCart() {
    return withStore('offline_cart', 'readwrite', (s) => s.clear());
}

export async function queueOfflineOrder(orderPayload) {
    const record = {
        ...orderPayload,
        client_offline_id: orderPayload.client_offline_id || `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sync_status: 'PENDING_SERVER_VALIDATION',
        queued_at: new Date().toISOString()
    };
    await withStore('offline_orders', 'readwrite', (s) => s.put(record));
    return record;
}

export async function getQueuedOfflineOrders() {
    try {
        return await withStore('offline_orders', 'readonly', (s) => s.getAll());
    } catch {
        return [];
    }
}

export async function updateQueuedOfflineOrder(record) {
    return withStore('offline_orders', 'readwrite', (s) => s.put(record));
}

export async function removeQueuedOfflineOrder(clientOfflineId) {
    return withStore('offline_orders', 'readwrite', (s) => s.delete(clientOfflineId));
}
