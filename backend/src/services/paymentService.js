const crypto = require('crypto');
const config = require('../config/env');
const { supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

async function initChapaSandbox(user, orderId, paymentChannel) {
    if (!orderId) throw new AppError('order_id is required.', 400);

    const { data: order, error: ordErr } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();

    if (ordErr || !order) throw new AppError('Order not found.', 404);
    if (order.customer_id !== user.id) throw new AppError('Forbidden: not your order.', 403);
    if (order.payment_status === 'paid_test') {
        throw new AppError('Order is already paid in test mode.', 400);
    }

    const { data: payments } = await supabaseAdmin
        .from('payments')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false })
        .limit(1);

    const payment = payments?.[0];
    const txRef = payment?.tx_ref || `TX-${order.order_number}-${Date.now()}`;
    const returnUrl = `${config.frontendUrl}/checkout?tx_ref=${encodeURIComponent(txRef)}&order_id=${encodeURIComponent(order.id)}`;
    const callbackUrl = `${config.backendUrl}/api/payments/chapa/webhook`;

    if (config.isChapaConfigured()) {
        const names = (order.customer_name || 'Chiro Customer').trim().split(/\s+/);
        const chapaResp = await fetch(`${config.chapaBaseUrl}/transaction/initialize`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.chapaSecretKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                amount: String(order.total_etb),
                currency: 'ETB',
                email: user.email || 'customer@chirofresh.local',
                first_name: names[0] || 'Customer',
                last_name: names.slice(1).join(' ') || 'Chiro',
                phone_number: order.customer_phone,
                tx_ref: txRef,
                callback_url: callbackUrl,
                return_url: returnUrl,
                customization: {
                    title: 'chirofreshdelivery (Test)',
                    description: `Order ${order.order_number} via ${paymentChannel || order.payment_method}`
                }
            })
        });

        const chapaJson = await chapaResp.json();
        if (!chapaResp.ok || chapaJson.status !== 'success') {
            throw new AppError(chapaJson.message || 'Chapa sandbox initialization failed.', 502);
        }

        await supabaseAdmin
            .from('payments')
            .update({ status: 'pending', gateway_response: chapaJson })
            .eq('tx_ref', txRef);

        return {
            mode: 'chapa_sandbox_api',
            chapa_configured: true,
            is_test_mode: true,
            tx_ref: txRef,
            amount_etb: order.total_etb,
            checkout_url: chapaJson.data.checkout_url
        };
    }

    await supabaseAdmin
        .from('payments')
        .update({
            status: 'pending',
            gateway_response: {
                mode: 'local_sandbox_unconfigured',
                note: 'CHAPA_SECRET_KEY is not set; using local Test-Mode Sandbox Simulator.'
            }
        })
        .eq('tx_ref', txRef);

    return {
        mode: 'local_sandbox_test',
        chapa_configured: false,
        is_test_mode: true,
        tx_ref: txRef,
        order_id: order.id,
        order_number: order.order_number,
        amount_etb: order.total_etb,
        channel: paymentChannel || order.payment_method,
        notice: 'CHAPA_SECRET_KEY is not configured in backend/.env. Using local Test-Mode Sandbox Simulator.'
    };
}

async function verifyChapaSandbox(user, txRef, simulatedOutcome) {
    if (!txRef) throw new AppError('tx_ref is required.', 400);

    const { data: payment, error: pErr } = await supabaseAdmin
        .from('payments')
        .select('*')
        .eq('tx_ref', txRef)
        .maybeSingle();

    if (pErr || !payment) throw new AppError('Payment transaction reference not found.', 404);
    if (payment.customer_id !== user.id) throw new AppError('Forbidden.', 403);

    let verifiedStatus = 'failed';
    let providerRef = '';
    let gatewayResponse = {};

    if (config.isChapaConfigured()) {
        const verifyResp = await fetch(`${config.chapaBaseUrl}/transaction/verify/${encodeURIComponent(txRef)}`, {
            headers: { Authorization: `Bearer ${config.chapaSecretKey}` }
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
            providerRef = data.reference || `CHAPA-TEST-${txRef}`;
        } else if (data?.status === 'cancelled') {
            verifiedStatus = 'cancelled';
        }
    } else {
        const outcome = ['success_test', 'cancelled', 'failed'].includes(simulatedOutcome)
            ? simulatedOutcome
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

    const { data: rpcData, error: rpcErr } = await supabaseAdmin.rpc('verify_payment_test_tx', {
        p_tx_ref: txRef,
        p_provider_ref: providerRef,
        p_status: verifiedStatus,
        p_gateway_response: gatewayResponse
    });

    if (rpcErr) throw new AppError(rpcErr.message, 500);

    return {
        is_test_mode: true,
        chapa_configured: config.isChapaConfigured(),
        ...rpcData
    };
}

async function handleChapaWebhook(rawBody, signatureHeader) {
    if (config.chapaWebhookSecret) {
        const expected = crypto.createHmac('sha256', config.chapaWebhookSecret).update(rawBody).digest('hex');
        if (signatureHeader !== expected) {
            throw new AppError('Invalid webhook signature.', 401);
        }
    }
    const event = JSON.parse(rawBody || '{}');
    const txRef = event.tx_ref || event.trx_ref;
    if (!txRef) throw new AppError('Missing tx_ref.', 400);
    if (!config.isChapaConfigured()) throw new AppError('Chapa secret is not configured.', 400);

    const verifyResp = await fetch(`${config.chapaBaseUrl}/transaction/verify/${encodeURIComponent(txRef)}`, {
        headers: { Authorization: `Bearer ${config.chapaSecretKey}` }
    });
    const verifyJson = await verifyResp.json();
    const isSuccess = verifyResp.ok && verifyJson.status === 'success' && verifyJson.data?.status === 'success';

    const { data, error } = await supabaseAdmin.rpc('verify_payment_test_tx', {
        p_tx_ref: txRef,
        p_provider_ref: verifyJson?.data?.reference || '',
        p_status: isSuccess ? 'success_test' : 'failed',
        p_gateway_response: verifyJson
    });

    if (error) throw new AppError(error.message, 500);
    return { received: true, ...data };
}

async function getMyWalletLedger(userSupabase, userId) {
    const { data, error } = await userSupabase
        .from('wallet_ledger')
        .select('*, order:orders(order_number)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
    if (error) throw new AppError(error.message, 400);
    const entries = data || [];
    const balance = entries.reduce((sum, e) => {
        const amt = Number(e.amount_etb || 0);
        return ['credit_test', 'settlement_test', 'refund_test'].includes(e.entry_type) ? sum + amt : sum - amt;
    }, 0);
    return { balance_etb: Math.max(0, Math.round(balance * 100) / 100), entries };
}

async function creditTestWallet(userSupabase, amount, description = 'Test-mode wallet top-up') {
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0 || num > 50000) {
        throw new AppError('Test credit amount must be between 1 and 50,000 ETB.', 400);
    }
    const { data, error } = await userSupabase.rpc('credit_test_wallet', {
        p_amount: num,
        p_description: description
    });
    if (error) throw new AppError(error.message, 400);
    return data;
}

module.exports = { initChapaSandbox, verifyChapaSandbox, handleChapaWebhook, getMyWalletLedger, creditTestWallet };
