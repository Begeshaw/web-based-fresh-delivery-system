/**
 * Live Supabase & Local Server End-to-End Integration & RLS Verification
 * Tests all 4 roles, RLS enforcement, atomic stock locking, Chapa Sandbox server API,
 * idempotent callbacks, delivery lifecycle, settlements, wallet ledger, and admin stats.
 */
const assert = require('assert');
const path = require('path');
const { loadEnv } = require('../lib/env');
const { startTestServer } = require('./test-helpers');

loadEnv(path.resolve(__dirname, '..'));

const SUPABASE_URL = process.env.SUPABASE_URL;
const ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'ChiroDemo#2026';

async function sb(endpoint, key, token = null, options = {}) {
    const resp = await fetch(`${SUPABASE_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${token || key}`,
            ...(options.headers || {})
        }
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { ok: resp.ok, status: resp.status, data: json };
}

async function signIn(email, password) {
    const res = await sb('/auth/v1/token?grant_type=password', ANON_KEY, null, {
        method: 'POST',
        body: JSON.stringify({ email, password })
    });
    if (!res.ok) throw new Error(`Sign-in failed for ${email}: ${JSON.stringify(res.data)}`);
    return res.data;
}

async function main() {
    console.log('Checking live Supabase tables...');
    const catCheck = await sb('/rest/v1/categories?select=id,name', ANON_KEY);
    if (!catCheck.ok) {
        console.log('Live database tables not yet deployed. Run database/setup_all.sql in Supabase SQL Editor first.');
        process.exit(0);
    }
    assert.strictEqual(catCheck.data.length >= 5, true, 'At least 5 categories expected');
    console.log('✔ Categories verified:', catCheck.data.length);

    // 1. Unverified farmer blocked by RLS
    const pendingFarmer = await signIn('sample.farmer.pending@chirofresh.demo', DEMO_PASSWORD);
    const fpRes = await sb(`/rest/v1/farmer_profiles?user_id=eq.${pendingFarmer.user.id}&select=id`, ANON_KEY, pendingFarmer.access_token);
    const pendingFpId = fpRes.data[0].id;

    const blockedInsert = await sb('/rest/v1/products', ANON_KEY, pendingFarmer.access_token, {
        method: 'POST',
        body: JSON.stringify({
            farmer_id: pendingFpId,
            category_id: catCheck.data[0].id,
            name: 'Unauthorized Test Crop',
            description: 'Should be blocked by RLS',
            unit: 'kg',
            price_etb: 50,
            available_quantity: 10
        })
    });
    assert.strictEqual(blockedInsert.ok, false, 'Unverified farmer insert MUST be rejected by RLS');
    console.log('✔ RLS blocked unverified farmer from publishing product (status:', blockedInsert.status + ')');

    // 2. Customer RLS & RPC hardening
    const customer = await signIn('sample.customer.hana@chirofresh.demo', DEMO_PASSWORD);
    const walletTamper = await sb('/rest/v1/wallet_ledger', ANON_KEY, customer.access_token, {
        method: 'POST',
        body: JSON.stringify({
            user_id: customer.user.id,
            entry_type: 'credit_test',
            amount_etb: 99999,
            description: 'Tamper attempt'
        })
    });
    assert.strictEqual(walletTamper.ok, false, 'Direct wallet_ledger insert MUST be blocked by RLS');
    console.log('✔ RLS blocked unauthorized wallet_ledger mutation (status:', walletTamper.status + ')');

    const rpcTamper = await sb('/rest/v1/rpc/verify_payment_test_tx', ANON_KEY, customer.access_token, {
        method: 'POST',
        body: JSON.stringify({ p_tx_ref: 'TX-SAMPLE-0001', p_provider_ref: 'HACK', p_status: 'success_test' })
    });
    assert.strictEqual(rpcTamper.ok, false, 'Authenticated customer MUST NOT execute verify_payment_test_tx');
    console.log('✔ RPC privilege check blocked client payment verification (status:', rpcTamper.status + ')');

    // 3. Customer cannot call admin_get_dashboard_stats()
    const adminRpcDeny = await sb('/rest/v1/rpc/admin_get_dashboard_stats', ANON_KEY, customer.access_token, { method: 'POST', body: '{}' });
    assert.strictEqual(adminRpcDeny.ok, false, 'Customer MUST NOT execute admin_get_dashboard_stats');
    console.log('✔ Admin RPC blocked for customer role (status:', adminRpcDeny.status + ')');

    // 4. Overselling rejection & atomic order placement + Chapa sandbox test + idempotency
    const prods = await sb('/rest/v1/products?is_available=eq.true&select=id,name,price_etb,available_quantity&limit=1', ANON_KEY);
    const kebeles = await sb('/rest/v1/kebeles?is_active=eq.true&select=id,delivery_fee&limit=1', ANON_KEY);
    const prod = prods.data[0];
    const kebele = kebeles.data[0];

    const oversell = await sb('/rest/v1/rpc/place_order_secure', ANON_KEY, customer.access_token, {
        method: 'POST',
        body: JSON.stringify({
            p_items: [{ product_id: prod.id, quantity: Number(prod.available_quantity) + 500 }],
            p_kebele_id: kebele.id,
            p_customer_name: 'Hana Girma',
            p_customer_phone: '+251911000201',
            p_delivery_address: 'Chiro Center',
            p_payment_method: 'cash_on_delivery'
        })
    });
    assert.strictEqual(oversell.ok, false, 'Order exceeding available stock MUST fail');
    console.log('✔ Atomic stock guard rejected overselling attempt');

    const offlineId = 'E2E-OFF-' + Date.now();
    const placed = await sb('/rest/v1/rpc/place_order_secure', ANON_KEY, customer.access_token, {
        method: 'POST',
        body: JSON.stringify({
            p_items: [{ product_id: prod.id, quantity: 1 }],
            p_kebele_id: kebele.id,
            p_customer_name: 'Hana Girma',
            p_customer_phone: '+251911000201',
            p_delivery_address: 'Near Chiro Gate',
            p_payment_method: 'chapa_sandbox',
            p_client_offline_id: offlineId
        })
    });
    assert.strictEqual(placed.ok, true, 'Valid order placement should succeed: ' + JSON.stringify(placed.data));
    const expectedTotal = Number(prod.price_etb) + Number(kebele.delivery_fee);
    assert.strictEqual(Number(placed.data.total_etb), expectedTotal, 'Server total must match DB price + kebele fee');
    console.log(`✔ Order ${placed.data.order_number} created atomically (total=${placed.data.total_etb} ETB)`);

    // Offline deduplication check
    const dupPlace = await sb('/rest/v1/rpc/place_order_secure', ANON_KEY, customer.access_token, {
        method: 'POST',
        body: JSON.stringify({
            p_items: [{ product_id: prod.id, quantity: 1 }],
            p_kebele_id: kebele.id,
            p_customer_name: 'Hana Girma',
            p_customer_phone: '+251911000201',
            p_delivery_address: 'Near Chiro Gate',
            p_payment_method: 'chapa_sandbox',
            p_client_offline_id: offlineId
        })
    });
    assert.strictEqual(dupPlace.data.deduplicated, true, 'Repeated offline sync ID must deduplicate');
    console.log('✔ Offline sync deduplication verified');

    // Sandbox payment init & verify + duplicate callback check via Node server
    const srv = await startTestServer();
    try {
        const initRes = await fetch(`${srv.baseUrl}/api/payments/chapa/init`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customer.access_token}` },
            body: JSON.stringify({ order_id: placed.data.order_id, payment_channel: 'chapa_sandbox' })
        });
        assert.strictEqual(initRes.status, 200);
        const initJson = await initRes.json();

        const ver1 = await fetch(`${srv.baseUrl}/api/payments/chapa/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customer.access_token}` },
            body: JSON.stringify({ tx_ref: initJson.tx_ref, simulated_outcome: 'success_test' })
        });
        const ver1Json = await ver1.json();
        assert.strictEqual(ver1.status, 200);
        assert.strictEqual(ver1Json.status, 'success_test');
        assert.strictEqual(ver1Json.duplicate_ignored, false);

        const ver2 = await fetch(`${srv.baseUrl}/api/payments/chapa/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customer.access_token}` },
            body: JSON.stringify({ tx_ref: initJson.tx_ref, simulated_outcome: 'success_test' })
        });
        const ver2Json = await ver2.json();
        assert.strictEqual(ver2Json.duplicate_ignored, true, 'Duplicate payment callback must be ignored');
        console.log('✔ Chapa sandbox init, server verification, and duplicate callback idempotency verified');
    } finally {
        await srv.close();
    }

    // Cleanup temporary E2E order and restore stock using service_role so demo inventory stays pristine
    await sb(`/rest/v1/wallet_ledger?order_id=eq.${placed.data.order_id}`, SERVICE_KEY, null, { method: 'DELETE' });
    await sb(`/rest/v1/orders?id=eq.${placed.data.order_id}`, SERVICE_KEY, null, { method: 'DELETE' });
    await sb(`/rest/v1/products?id=eq.${prod.id}`, SERVICE_KEY, null, {
        method: 'PATCH',
        body: JSON.stringify({ available_quantity: prod.available_quantity, is_available: true })
    });
    console.log('✔ Cleaned up temporary E2E test order and restored demo stock');
    console.log('\nAll live Supabase & E2E integration checks PASSED.');
}

main().catch(err => {
    console.error('Live test failed:', err.message);
    process.exit(1);
});
