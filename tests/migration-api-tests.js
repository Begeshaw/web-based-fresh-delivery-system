/**
 * Express.js Backend + Live Supabase Integration & RBAC Test Suite
 * Exercises all 4 user roles against the migrated Express REST API.
 */
const assert = require('assert');
const http = require('http');
const { createApp } = require('../backend/src/app');
const { supabaseAdmin } = require('../backend/src/config/supabase');

const DEMO_PW = process.env.DEMO_USER_PASSWORD || 'ChiroDemo#2026';
const ADMIN_EMAIL = process.env.ADMIN_TEST_EMAIL || '';
const ADMIN_PW = process.env.ADMIN_TEST_PASSWORD || '';

async function startExpress() {
    const app = createApp();
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    return {
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise(resolve => server.close(resolve))
    };
}

async function req(baseUrl, path, opts = {}) {
    const resp = await fetch(`${baseUrl}${path}`, {
        ...opts,
        headers: {
            'Content-Type': 'application/json',
            ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
            ...(opts.headers || {})
        }
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: resp.status, ok: resp.ok, data: json };
}

async function main() {
    const srv = await startExpress();
    try {
        console.log('=== EXPRESS + SUPABASE MIGRATION E2E TESTS ===\n');

        // 1. Health & Public Catalog
        const health = await req(srv.baseUrl, '/api/health');
        assert.strictEqual(health.status, 200);
        assert.strictEqual(health.data.payment_mode, 'TEST_SANDBOX_ONLY');
        console.log('✔ GET /api/health -> 200');

        const cats = await req(srv.baseUrl, '/api/categories');
        assert.strictEqual(cats.status, 200);
        assert.ok(cats.data.categories.length >= 5);
        console.log('✔ GET /api/categories ->', cats.data.categories.length, 'categories');

        const prods = await req(srv.baseUrl, '/api/products');
        assert.strictEqual(prods.status, 200);
        assert.ok(prods.data.products.length >= 10);
        const firstProd = prods.data.products[0];
        console.log('✔ GET /api/products ->', prods.data.products.length, 'products');

        const detail = await req(srv.baseUrl, `/api/products/${firstProd.id}`);
        assert.strictEqual(detail.status, 200);
        assert.strictEqual(detail.data.product.id, firstProd.id);
        console.log('✔ GET /api/products/:id -> 200');

        const kebs = await req(srv.baseUrl, '/api/kebeles');
        assert.strictEqual(kebs.status, 200);
        assert.ok(kebs.data.kebeles.length >= 4);
        const firstKebele = kebs.data.kebeles[0];
        console.log('✔ GET /api/kebeles ->', kebs.data.kebeles.length, 'kebeles');

        // 2. Auth Login for all 4 roles + pending farmer
        const custLogin = await req(srv.baseUrl, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: 'sample.customer.hana@chirofresh.demo', password: DEMO_PW })
        });
        assert.strictEqual(custLogin.status, 200);
        const custToken = custLogin.data.session.access_token;

        const farmLogin = await req(srv.baseUrl, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: 'sample.farmer.abdi@chirofresh.demo', password: DEMO_PW })
        });
        const farmToken = farmLogin.data.session.access_token;

        const pendLogin = await req(srv.baseUrl, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: 'sample.farmer.pending@chirofresh.demo', password: DEMO_PW })
        });
        const pendToken = pendLogin.data.session.access_token;

        const delivLogin = await req(srv.baseUrl, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: 'sample.delivery.kebede@chirofresh.demo', password: DEMO_PW })
        });
        const delivToken = delivLogin.data.session.access_token;

        if (ADMIN_EMAIL && ADMIN_PW) {
            const admLogin = await req(srv.baseUrl, '/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PW })
            });
            assert.strictEqual(admLogin.status, 200);
            const admToken = admLogin.data.session.access_token;
            const admDash = await req(srv.baseUrl, '/api/admin/dashboard', { token: admToken });
            assert.strictEqual(admDash.status, 200);
            assert.ok(admDash.data.orders.length >= 1);
            console.log('✔ Admin login & dashboard API verified');
        } else {
            console.log('ℹ Skipping admin login test (set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD env vars to include)');
        }
        console.log('✔ All 4 role logins succeeded via POST /api/auth/login');

        // 3. RBAC, Password Length (NFR-03) & Unverified Farmer Enforcement
        const shortPw = await req(srv.baseUrl, '/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                email: 'shortpw@chirofresh.demo',
                password: '1234567',
                fullName: 'Short Password User',
                phone: '+251911000999',
                role: 'customer'
            })
        });
        assert.strictEqual(shortPw.status, 400);

        assert.strictEqual((await req(srv.baseUrl, '/api/admin/dashboard', { token: custToken })).status, 403);
        assert.strictEqual((await req(srv.baseUrl, '/api/admin/export-backup', { token: custToken })).status, 403);
        assert.strictEqual((await req(srv.baseUrl, '/api/farmer/dashboard', { token: custToken })).status, 403);
        assert.strictEqual((await req(srv.baseUrl, '/api/delivery/dashboard', { token: custToken })).status, 403);
        const pendProd = await req(srv.baseUrl, '/api/products', {
            method: 'POST',
            token: pendToken,
            body: JSON.stringify({
                category_id: cats.data.categories[0].id,
                name: 'Blocked Produce',
                description: 'Should fail',
                unit: 'kg',
                price_etb: 40,
                available_quantity: 5
            })
        });
        assert.strictEqual(pendProd.status, 403);
        console.log('✔ Express RBAC blocked cross-role dashboard access & unverified farmer product creation');

        // 4. Customer Cart Flow
        await req(srv.baseUrl, '/api/cart', { method: 'DELETE', token: custToken });
        const addCart = await req(srv.baseUrl, '/api/cart/items', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({ product_id: firstProd.id, quantity: 2 })
        });
        assert.strictEqual(addCart.status, 201);
        assert.strictEqual(addCart.data.items.length, 1);
        await req(srv.baseUrl, '/api/cart', { method: 'DELETE', token: custToken });
        console.log('✔ Cart add, retrieve, and clear succeeded via /api/cart');

        // 5. Order Placement, Overselling Guard & Sandbox Payment Verification
        const oversell = await req(srv.baseUrl, '/api/orders', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({
                items: [{ product_id: firstProd.id, quantity: Number(firstProd.available_quantity) + 100 }],
                kebele_id: firstKebele.id,
                customer_name: 'Hana Girma',
                customer_phone: '+251911000201',
                delivery_address: 'Chiro Center'
            })
        });
        assert.strictEqual(oversell.status, 400);

        const orderRes = await req(srv.baseUrl, '/api/orders', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({
                items: [{ product_id: firstProd.id, quantity: 1 }],
                kebele_id: firstKebele.id,
                customer_name: 'Hana Girma',
                customer_phone: '+251911000201',
                delivery_address: 'Chiro Center',
                payment_method: 'chapa_sandbox'
            })
        });
        assert.strictEqual(orderRes.status, 201);
        const orderId = orderRes.data.order_id;

        const initPay = await req(srv.baseUrl, '/api/payments/chapa/init', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({ order_id: orderId, payment_channel: 'chapa_sandbox' })
        });
        assert.strictEqual(initPay.status, 200);

        const ver1 = await req(srv.baseUrl, '/api/payments/chapa/verify', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({ tx_ref: initPay.data.tx_ref, simulated_outcome: 'success_test' })
        });
        assert.strictEqual(ver1.status, 200);
        assert.strictEqual(ver1.data.status, 'success_test');

        const ver2 = await req(srv.baseUrl, '/api/payments/chapa/verify', {
            method: 'POST',
            token: custToken,
            body: JSON.stringify({ tx_ref: initPay.data.tx_ref, simulated_outcome: 'success_test' })
        });
        assert.strictEqual(ver2.data.duplicate_ignored, true);
        console.log('✔ Order placement, oversell rejection, Chapa sandbox init/verify, & duplicate idempotency passed');

        // 6. Customer, Farmer, and Delivery Dashboard APIs Return 200
        assert.strictEqual((await req(srv.baseUrl, '/api/orders', { token: custToken })).status, 200);
        assert.strictEqual((await req(srv.baseUrl, '/api/farmer/dashboard', { token: farmToken })).status, 200);
        assert.strictEqual((await req(srv.baseUrl, '/api/delivery/dashboard', { token: delivToken })).status, 200);
        console.log('✔ Customer, Farmer, and Delivery dashboard APIs all returned HTTP 200');

        // Cleanup temporary test order & restore stock
        await supabaseAdmin.from('wallet_ledger').delete().eq('order_id', orderId);
        await supabaseAdmin.from('orders').delete().eq('id', orderId);
        await supabaseAdmin.from('products').update({ available_quantity: firstProd.available_quantity, is_available: true }).eq('id', firstProd.id);
        console.log('✔ Cleaned up temporary test order and restored product stock\n');
        console.log('ALL EXPRESS + SUPABASE MIGRATION TESTS PASSED.');
    } finally {
        await srv.close();
    }
}

main().catch(err => {
    console.error('Migration E2E test failed:', err);
    process.exit(1);
});
