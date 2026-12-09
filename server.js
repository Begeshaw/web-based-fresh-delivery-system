const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const { loadEnv, isChapaConfigured } = require('./lib/env');

loadEnv(__dirname);

const PORT = Number(process.env.PORT || 3000);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CHAPA_SECRET_KEY = process.env.CHAPA_SECRET_KEY || '';
const CHAPA_BASE_URL = process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1';
const CHAPA_WEBHOOK_SECRET = process.env.CHAPA_WEBHOOK_SECRET || '';
const APP_BASE_URL = process.env.APP_BASE_URL || `http://localhost:${PORT}`;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', chunk => {
            data += chunk;
            if (data.length > 1024 * 1024) {
                reject(new Error('Request body too large'));
                req.destroy();
            }
        });
        req.on('end', () => {
            if (!data.trim()) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch {
                reject(new Error('Invalid JSON payload'));
            }
        });
        req.on('error', reject);
    });
}

async function supabaseServiceFetch(endpoint, options = {}) {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
        throw new Error('Supabase server environment variables are not configured.');
    }
    const resp = await fetch(`${SUPABASE_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            ...(options.headers || {})
        }
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    if (!resp.ok) {
        const err = new Error(json?.message || json?.error_description || `Supabase error (${resp.status})`);
        err.status = resp.status;
        err.details = json;
        throw err;
    }
    return json;
}

async function authenticateBearerUser(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;

    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`
        }
    });
    if (!resp.ok) return null;
    return await resp.json();
}

async function handleApi(req, res, reqUrl) {
    const pathname = reqUrl.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, {
            status: 'ok',
            service: 'Chiro Fresh Delivery System',
            supabase_configured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),
            chapa_sandbox_configured: isChapaConfigured(),
            payment_mode: 'TEST_SANDBOX_ONLY',
            timestamp: new Date().toISOString()
        });
    }

    if (pathname === '/api/public-config' && req.method === 'GET') {
        return sendJson(res, 200, {
            supabaseUrl: SUPABASE_URL,
            supabaseAnonKey: SUPABASE_ANON_KEY,
            chapaConfigured: isChapaConfigured(),
            paymentMode: 'TEST_SANDBOX_ONLY'
        });
    }

    // Initialize Chapa / Telebirr / CBE Birr Sandbox Payment
    if (pathname === '/api/payments/chapa/init' && req.method === 'POST') {
        try {
            const user = await authenticateBearerUser(req);
            if (!user) return sendJson(res, 401, { error: 'Authentication required.' });

            const body = await readJsonBody(req);
            const { order_id, payment_channel } = body;
            if (!order_id) return sendJson(res, 400, { error: 'order_id is required.' });

            const orders = await supabaseServiceFetch(`/rest/v1/orders?id=eq.${encodeURIComponent(order_id)}&select=*`);
            const order = orders?.[0];
            if (!order) return sendJson(res, 404, { error: 'Order not found.' });
            if (order.customer_id !== user.id) return sendJson(res, 403, { error: 'Forbidden: not your order.' });
            if (order.payment_status === 'paid_test') {
                return sendJson(res, 400, { error: 'Order is already paid in test mode.' });
            }

            const payments = await supabaseServiceFetch(`/rest/v1/payments?order_id=eq.${encodeURIComponent(order_id)}&order=created_at.desc&limit=1`);
            const payment = payments?.[0];
            const txRef = payment?.tx_ref || `TX-${order.order_number}-${Date.now()}`;

            const returnUrl = `${APP_BASE_URL}/pages/checkout.html?tx_ref=${encodeURIComponent(txRef)}&order_id=${encodeURIComponent(order.id)}`;
            const callbackUrl = `${APP_BASE_URL}/api/payments/chapa/webhook`;

            if (isChapaConfigured()) {
                const nameParts = (order.customer_name || 'Chiro Customer').trim().split(/\s+/);
                const chapaPayload = {
                    amount: String(order.total_etb),
                    currency: 'ETB',
                    email: user.email || 'customer@chirofresh.local',
                    first_name: nameParts[0] || 'Customer',
                    last_name: nameParts.slice(1).join(' ') || 'Chiro',
                    phone_number: order.customer_phone,
                    tx_ref: txRef,
                    callback_url: callbackUrl,
                    return_url: returnUrl,
                    customization: {
                        title: 'Chiro Fresh Delivery (Test)',
                        description: `Order ${order.order_number} via ${payment_channel || order.payment_method}`
                    }
                };

                const chapaResp = await fetch(`${CHAPA_BASE_URL}/transaction/initialize`, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${CHAPA_SECRET_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(chapaPayload)
                });
                const chapaJson = await chapaResp.json();
                if (!chapaResp.ok || chapaJson.status !== 'success') {
                    return sendJson(res, 502, {
                        error: chapaJson.message || 'Chapa sandbox initialization failed.',
                        gateway_status: 'error',
                        is_test_mode: true
                    });
                }

                await supabaseServiceFetch(`/rest/v1/payments?tx_ref=eq.${encodeURIComponent(txRef)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: 'pending', gateway_response: chapaJson })
                });

                return sendJson(res, 200, {
                    mode: 'chapa_sandbox_api',
                    chapa_configured: true,
                    is_test_mode: true,
                    tx_ref: txRef,
                    amount_etb: order.total_etb,
                    checkout_url: chapaJson.data.checkout_url
                });
            }

            // Honest local sandbox mode when CHAPA_SECRET_KEY is not configured in .env
            await supabaseServiceFetch(`/rest/v1/payments?tx_ref=eq.${encodeURIComponent(txRef)}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'pending',
                    gateway_response: {
                        mode: 'local_sandbox_unconfigured',
                        note: 'CHAPA_SECRET_KEY is not set in .env; running local test-mode simulator.'
                    }
                })
            });

            return sendJson(res, 200, {
                mode: 'local_sandbox_test',
                chapa_configured: false,
                is_test_mode: true,
                tx_ref: txRef,
                order_id: order.id,
                order_number: order.order_number,
                amount_etb: order.total_etb,
                channel: payment_channel || order.payment_method,
                notice: 'CHAPA_SECRET_KEY is not configured in .env. Using local Test-Mode Sandbox Simulator.'
            });
        } catch (err) {
            return sendJson(res, err.status || 500, { error: err.message || 'Payment init error' });
        }
    }

    // Server-side payment verification
    if (pathname === '/api/payments/chapa/verify' && req.method === 'POST') {
        try {
            const user = await authenticateBearerUser(req);
            if (!user) return sendJson(res, 401, { error: 'Authentication required.' });

            const body = await readJsonBody(req);
            const { tx_ref, simulated_outcome } = body;
            if (!tx_ref) return sendJson(res, 400, { error: 'tx_ref is required.' });

            const payments = await supabaseServiceFetch(`/rest/v1/payments?tx_ref=eq.${encodeURIComponent(tx_ref)}&select=*`);
            const payment = payments?.[0];
            if (!payment) return sendJson(res, 404, { error: 'Payment transaction reference not found.' });
            if (payment.customer_id !== user.id) return sendJson(res, 403, { error: 'Forbidden.' });

            let verifiedStatus = 'failed';
            let providerRef = null;
            let gatewayResponse = {};

            if (isChapaConfigured()) {
                const verifyResp = await fetch(`${CHAPA_BASE_URL}/transaction/verify/${encodeURIComponent(tx_ref)}`, {
                    headers: { Authorization: `Bearer ${CHAPA_SECRET_KEY}` }
                });
                const verifyJson = await verifyResp.json();
                gatewayResponse = verifyJson;

                const data = verifyJson?.data;
                if (
                    verifyResp.ok &&
                    verifyJson.status === 'success' &&
                    data?.status === 'success' &&
                    Number(data?.amount) >= Number(payment.amount_etb) &&
                    String(data?.currency).toUpperCase() === 'ETB'
                ) {
                    verifiedStatus = 'success_test';
                    providerRef = data.reference || `CHAPA-TEST-${tx_ref}`;
                } else if (data?.status === 'cancelled') {
                    verifiedStatus = 'cancelled';
                } else {
                    verifiedStatus = 'failed';
                }
            } else {
                // Local Sandbox Simulator verification (explicitly test-mode only)
                const outcome = simulated_outcome === 'success_test' || simulated_outcome === 'cancelled' || simulated_outcome === 'failed'
                    ? simulated_outcome
                    : 'failed';
                verifiedStatus = outcome;
                providerRef = `LOCAL-TEST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
                gatewayResponse = {
                    mode: 'local_sandbox_test',
                    chapa_configured: false,
                    simulated_outcome: outcome,
                    verified_at: new Date().toISOString()
                };
            }

            const rpcResult = await supabaseServiceFetch('/rest/v1/rpc/verify_payment_test_tx', {
                method: 'POST',
                body: JSON.stringify({
                    p_tx_ref: tx_ref,
                    p_provider_ref: providerRef || '',
                    p_status: verifiedStatus,
                    p_gateway_response: gatewayResponse
                })
            });

            return sendJson(res, 200, {
                is_test_mode: true,
                chapa_configured: isChapaConfigured(),
                ...rpcResult
            });
        } catch (err) {
            return sendJson(res, err.status || 500, { error: err.message || 'Verification failed' });
        }
    }

    // Chapa Webhook handler (verifies HMAC signature when CHAPA_WEBHOOK_SECRET is configured)
    if (pathname === '/api/payments/chapa/webhook' && req.method === 'POST') {
        try {
            const rawChunks = [];
            for await (const chunk of req) rawChunks.push(chunk);
            const rawBody = Buffer.concat(rawChunks).toString('utf8');

            if (CHAPA_WEBHOOK_SECRET) {
                const signature = req.headers['chapa-signature'] || req.headers['x-chapa-signature'] || '';
                const expected = crypto.createHmac('sha256', CHAPA_WEBHOOK_SECRET).update(rawBody).digest('hex');
                if (signature !== expected) {
                    return sendJson(res, 401, { error: 'Invalid webhook signature.' });
                }
            }

            const event = JSON.parse(rawBody || '{}');
            const txRef = event.tx_ref || event.trx_ref;
            if (!txRef) return sendJson(res, 400, { error: 'Missing tx_ref' });

            if (!isChapaConfigured()) {
                return sendJson(res, 400, { error: 'Chapa live/sandbox secret is not configured.' });
            }

            const verifyResp = await fetch(`${CHAPA_BASE_URL}/transaction/verify/${encodeURIComponent(txRef)}`, {
                headers: { Authorization: `Bearer ${CHAPA_SECRET_KEY}` }
            });
            const verifyJson = await verifyResp.json();
            const isSuccess = verifyResp.ok && verifyJson.status === 'success' && verifyJson.data?.status === 'success';

            const rpcResult = await supabaseServiceFetch('/rest/v1/rpc/verify_payment_test_tx', {
                method: 'POST',
                body: JSON.stringify({
                    p_tx_ref: txRef,
                    p_provider_ref: verifyJson?.data?.reference || '',
                    p_status: isSuccess ? 'success_test' : 'failed',
                    p_gateway_response: verifyJson
                })
            });

            return sendJson(res, 200, { received: true, ...rpcResult });
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    return sendJson(res, 404, { error: 'API endpoint not found' });
}

function serveStatic(req, res, reqUrl) {
    let safePath = decodeURIComponent(reqUrl.pathname);
    if (safePath === '/') safePath = '/index.html';

    const resolved = path.resolve(__dirname, '.' + safePath);
    if (!resolved.startsWith(__dirname)) {
        res.writeHead(403);
        return res.end('Forbidden');
    }

    // Never serve sensitive files
    const rel = path.relative(__dirname, resolved).replace(/\\/g, '/');
    if (
        rel === '.env' ||
        rel.startsWith('.env.') && rel !== '.env.example' ||
        rel.startsWith('.git') ||
        rel === 'server.js' ||
        rel.startsWith('lib/') ||
        rel.startsWith('scripts/')
    ) {
        res.writeHead(403);
        return res.end('Forbidden');
    }

    fs.stat(resolved, (err, stats) => {
        if (err || !stats.isFile()) {
            const offlineOrNotFound = path.join(__dirname, 'offline.html');
            if (req.headers.accept && req.headers.accept.includes('text/html') && fs.existsSync(offlineOrNotFound)) {
                res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end('<!doctype html><html><body style="font-family:sans-serif;padding:2rem"><h1>404 - Page Not Found</h1><p><a href="/index.html">Return to Chiro Fresh Delivery</a></p></body></html>');
            }
            res.writeHead(404);
            return res.end('Not found');
        }

        const ext = path.extname(resolved).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        const headers = { 'Content-Type': mime };
        if (rel === 'service-worker.js') {
            headers['Cache-Control'] = 'no-cache';
            headers['Service-Worker-Allowed'] = '/';
        }

        res.writeHead(200, headers);
        fs.createReadStream(resolved).pipe(res);
    });
}

function createAppServer() {
    return http.createServer(async (req, res) => {
        const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        if (reqUrl.pathname.startsWith('/api/')) {
            return handleApi(req, res, reqUrl);
        }
        return serveStatic(req, res, reqUrl);
    });
}

if (require.main === module) {
    const server = createAppServer();
    server.listen(PORT, () => {
        console.log(`Chiro Fresh Delivery server running at http://localhost:${PORT}`);
        console.log(`Supabase configured: ${Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)}`);
        console.log(`Chapa Sandbox key configured: ${isChapaConfigured()} (Mode: TEST_SANDBOX_ONLY)`);
    });
}

module.exports = { createAppServer };
