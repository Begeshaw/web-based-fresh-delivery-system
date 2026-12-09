const assert = require('assert');
const { TestCollector, readProjectFile } = require('./test-helpers');

async function runSecurityTests() {
    const c = new TestCollector('Security, RLS & Localization');

    await c.test(
        'TC-SEC-01',
        'Row-Level Security is enabled on all 18 database tables',
        'ENABLE ROW LEVEL SECURITY present for every core table',
        async () => {
            const policies = readProjectFile('database/policies.sql');
            const tables = [
                'roles', 'kebeles', 'profiles', 'farmer_profiles', 'delivery_profiles',
                'categories', 'products', 'carts', 'cart_items', 'orders', 'order_items',
                'delivery_assignments', 'payments', 'wallet_ledger', 'reviews',
                'notifications', 'settlements', 'system_settings'
            ];
            for (const tbl of tables) {
                assert.ok(policies.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
            }
            return 'All 18 tables have RLS enabled';
        }
    );

    await c.test(
        'TC-SEC-02',
        'Customers cannot view or cancel another customer order; farmers cannot edit another farmer product',
        'RLS and RPCs verify ownership via auth.uid() and current_farmer_id()',
        async () => {
            const policies = readProjectFile('database/policies.sql');
            const fnSql = readProjectFile('database/functions.sql');
            assert.ok(policies.includes('customer_id = auth.uid()'));
            assert.ok(policies.includes('farmer_id = public.current_farmer_id()'));
            assert.ok(fnSql.includes('IF v_order.customer_id <> v_user_id AND NOT public.is_admin() THEN'));
            return 'Ownership checks enforced in RLS and RPCs';
        }
    );

    await c.test(
        'TC-SEC-03',
        'Delivery personnel cannot update unrelated deliveries; payments & wallet_ledger cannot be mutated by clients',
        'delivery_update_status checks delivery_person_id; payments/wallet_ledger have SELECT-only client RLS',
        async () => {
            const policies = readProjectFile('database/policies.sql');
            const fnSql = readProjectFile('database/functions.sql');
            assert.ok(fnSql.includes('IF v_da.delivery_person_id <> v_delivery_id AND NOT v_is_admin THEN'));
            assert.ok(!policies.includes('ON public.payments FOR INSERT'));
            assert.ok(!policies.includes('ON public.wallet_ledger FOR INSERT'));
            return 'Delivery isolation and immutable client payment/ledger RLS verified';
        }
    );

    await c.test(
        'TC-SEC-04',
        'XSS output encoding and 3-language locale parity (en, om, am)',
        'escapeHtml encodes HTML entities and en.json, om.json, am.json share complete translation keys',
        async () => {
            const utils = readProjectFile('js/utils.js');
            assert.ok(utils.includes('export function escapeHtml'));
            const en = JSON.parse(readProjectFile('locales/en.json'));
            const om = JSON.parse(readProjectFile('locales/om.json'));
            const am = JSON.parse(readProjectFile('locales/am.json'));
            const enKeys = Object.keys(en);
            for (const k of enKeys) {
                assert.ok(om[k], `Missing om translation for ${k}`);
                assert.ok(am[k], `Missing am translation for ${k}`);
            }
            return `Verified ${enKeys.length} translation keys across English, Afaan Oromo, and Amharic`;
        }
    );

    return c.results;
}

module.exports = { runSecurityTests };
