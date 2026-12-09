const assert = require('assert');
const { TestCollector, readProjectFile, startTestServer } = require('./test-helpers');

async function runPaymentTests() {
    const c = new TestCollector('Payment & Wallet Ledger');
    const srv = await startTestServer();

    try {
        await c.test(
            'TC-PAY-01',
            'Payment initialization endpoint rejects unauthenticated requests',
            'POST /api/payments/chapa/init without Bearer token returns 401',
            async () => {
                const res = await fetch(`${srv.baseUrl}/api/payments/chapa/init`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ order_id: '00000000-0000-0000-0000-000000000000' })
                });
                assert.strictEqual(res.status, 401);
                return 'Returned HTTP 401 Unauthorized';
            }
        );

        await c.test(
            'TC-PAY-02',
            'Payment verification endpoint rejects unauthenticated requests',
            'POST /api/payments/chapa/verify without Bearer token returns 401',
            async () => {
                const res = await fetch(`${srv.baseUrl}/api/payments/chapa/verify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tx_ref: 'TX-FAKE' })
                });
                assert.strictEqual(res.status, 401);
                return 'Returned HTTP 401 Unauthorized';
            }
        );

        await c.test(
            'TC-PAY-03',
            'Duplicate payment callbacks are idempotent and verification RPC is restricted to service_role',
            'verify_payment_test_tx returns duplicate_ignored=TRUE and is revoked from anon/authenticated',
            async () => {
                const fnSql = readProjectFile('database/functions.sql');
                const polSql = readProjectFile('database/policies.sql');
                assert.ok(fnSql.includes("IF v_payment.status = 'success_test' THEN"));
                assert.ok(fnSql.includes("'duplicate_ignored', TRUE"));
                assert.ok(polSql.includes('REVOKE ALL ON FUNCTION public.verify_payment_test_tx(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;'));
                assert.ok(polSql.includes('GRANT EXECUTE ON FUNCTION public.verify_payment_test_tx(TEXT, TEXT, TEXT, JSONB) TO service_role;'));
                return 'Idempotency check and service_role-only execution verified';
            }
        );

        await c.test(
            'TC-PAY-04',
            'Health endpoint accurately reports Test Mode and Chapa Sandbox config state',
            'GET /api/health returns TEST_SANDBOX_ONLY and honest chapa_sandbox_configured boolean',
            async () => {
                const res = await fetch(`${srv.baseUrl}/api/health`);
                assert.strictEqual(res.status, 200);
                const json = await res.json();
                assert.strictEqual(json.payment_mode, 'TEST_SANDBOX_ONLY');
                assert.strictEqual(typeof json.chapa_sandbox_configured, 'boolean');
                return `HTTP 200, payment_mode=${json.payment_mode}, chapa_sandbox_configured=${json.chapa_sandbox_configured}`;
            }
        );
    } finally {
        await srv.close();
    }

    return c.results;
}

module.exports = { runPaymentTests };
