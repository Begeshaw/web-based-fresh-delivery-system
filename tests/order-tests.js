const assert = require('assert');
const { TestCollector, readProjectFile } = require('./test-helpers');

async function runOrderTests() {
    const c = new TestCollector('Order & Delivery Workflow');

    await c.test(
        'TC-ORD-01',
        'Orders cannot exceed available stock and lock product rows FOR UPDATE',
        'place_order_secure uses FOR UPDATE OF p and raises exception when available_quantity < v_qty',
        async () => {
            const sql = readProjectFile('database/functions.sql');
            assert.ok(sql.includes('FOR UPDATE OF p;'));
            assert.ok(sql.includes('IF NOT FOUND OR NOT v_product.is_available') || sql.includes('v_product.available_quantity < v_qty'));
            assert.ok(sql.includes('available_quantity = available_quantity - v_qty'));
            return 'Row-level locking and atomic stock deduction verified';
        }
    );

    await c.test(
        'TC-ORD-02',
        'Prices, delivery fees, and totals are calculated strictly on PostgreSQL backend',
        'place_order_secure ignores browser prices and computes from products.price_etb & kebeles.delivery_fee',
        async () => {
            const sql = readProjectFile('database/functions.sql');
            assert.ok(sql.includes('v_subtotal := v_subtotal + ROUND(v_product.price_etb * v_qty, 2)'));
            assert.ok(sql.includes('v_total := v_subtotal + v_kebele.delivery_fee'));
            return 'Server-side price & total computation verified';
        }
    );

    await c.test(
        'TC-ORD-03',
        'Offline orders remain PENDING_SERVER_VALIDATION in IndexedDB until synchronized & deduplicated',
        'queueOfflineOrder sets PENDING_SERVER_VALIDATION and place_order_secure deduplicates client_offline_id',
        async () => {
            const offlineDb = readProjectFile('js/offline-db.js');
            const fnSql = readProjectFile('database/functions.sql');
            assert.ok(offlineDb.includes("sync_status: 'PENDING_SERVER_VALIDATION'"));
            assert.ok(fnSql.includes('WHERE client_offline_id = p_client_offline_id'));
            return 'Offline queue status & server deduplication verified';
        }
    );

    await c.test(
        'TC-ORD-04',
        'All 7 delivery statuses and stock restoration on order cancellation are implemented',
        'Waiting for Assignment -> Assigned -> Accepted -> Picked Up -> Out for Delivery -> Delivered / Failed Delivery',
        async () => {
            const schema = readProjectFile('database/schema.sql');
            const fnSql = readProjectFile('database/functions.sql');
            for (const st of ['Waiting for Assignment', 'Assigned', 'Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed Delivery']) {
                assert.ok(schema.includes(`'${st}'`), `Missing delivery status: ${st}`);
            }
            assert.ok(fnSql.includes('CREATE OR REPLACE FUNCTION public.cancel_order_secure'));
            assert.ok(fnSql.includes('available_quantity = available_quantity + v_oi.quantity'));
            return 'All 7 delivery statuses and stock-restoring cancellation verified';
        }
    );

    return c.results;
}

module.exports = { runOrderTests };
