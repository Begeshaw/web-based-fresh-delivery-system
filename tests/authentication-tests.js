const assert = require('assert');
const { TestCollector, readProjectFile, startTestServer } = require('./test-helpers');

async function runAuthenticationTests() {
    const c = new TestCollector('Authentication & RBAC');
    const srv = await startTestServer();

    try {
        await c.test(
            'TC-AUTH-01',
            'Public config exposes only SUPABASE_URL and SUPABASE_ANON_KEY, never service_role or Chapa secrets',
            'HTTP 200 with supabaseUrl/supabaseAnonKey and no secret keys',
            async () => {
                const res = await fetch(`${srv.baseUrl}/api/public-config`);
                assert.strictEqual(res.status, 200);
                const text = await res.text();
                const json = JSON.parse(text);
                assert.ok(json.supabaseUrl, 'supabaseUrl present');
                assert.ok(json.supabaseAnonKey, 'supabaseAnonKey present');
                assert.ok(!text.includes('service_role'), 'Must not expose service_role');
                assert.ok(!('chapaSecretKey' in json), 'Must not expose chapaSecretKey');
                return 'HTTP 200, only public Supabase URL & anon key returned';
            }
        );

        await c.test(
            'TC-AUTH-02',
            'Sensitive files (.env, server.js, lib/env.js) are blocked over HTTP',
            'HTTP 403 Forbidden for sensitive server files',
            async () => {
                for (const p of ['/.env', '/server.js', '/lib/env.js', '/scripts/create-admin.js']) {
                    const r = await fetch(`${srv.baseUrl}${p}`);
                    assert.strictEqual(r.status, 403, `Expected 403 for ${p}, got ${r.status}`);
                }
                return 'All 4 sensitive paths returned 403 Forbidden';
            }
        );

        await c.test(
            'TC-AUTH-03',
            'Signup trigger handle_new_user() prevents self-assigning admin role',
            'Only customer, farmer, delivery accepted from signup metadata; admin coerced to customer',
            async () => {
                const sql = readProjectFile('database/functions.sql');
                assert.ok(sql.includes("IF v_requested_role IN ('customer', 'farmer', 'delivery') THEN"));
                assert.ok(sql.includes("v_safe_role := 'customer'"));
                return 'Verified handle_new_user() role whitelist in database/functions.sql';
            }
        );

        await c.test(
            'TC-AUTH-04',
            'Role guard requireRole protects Admin, Farmer, Delivery, and Customer dashboards',
            'Each dashboard calls requireRole with its authorized roles',
            async () => {
                const adminHtml = readProjectFile('pages/admin-dashboard.html');
                const farmerHtml = readProjectFile('pages/farmer-dashboard.html');
                const delivHtml = readProjectFile('pages/delivery-dashboard.html');
                const custHtml = readProjectFile('pages/customer-dashboard.html');
                assert.ok(adminHtml.includes("requireRole(['admin'])"));
                assert.ok(farmerHtml.includes("requireRole(['farmer', 'admin'])"));
                assert.ok(delivHtml.includes("requireRole(['delivery', 'admin'])"));
                assert.ok(custHtml.includes("requireRole(['customer', 'admin'])"));
                return 'All 4 dashboards enforce requireRole()';
            }
        );
    } finally {
        await srv.close();
    }

    return c.results;
}

module.exports = { runAuthenticationTests };
