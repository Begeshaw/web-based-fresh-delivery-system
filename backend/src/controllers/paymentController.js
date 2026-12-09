const { asyncHandler } = require('../middleware/errorHandler');
const paymentService = require('../services/paymentService');

const initChapa = asyncHandler(async (req, res) => {
    const result = await paymentService.initChapaSandbox(req.user, req.body.order_id, req.body.payment_channel);
    res.json(result);
});

const verifyChapa = asyncHandler(async (req, res) => {
    const result = await paymentService.verifyChapaSandbox(req.user, req.body.tx_ref, req.body.simulated_outcome);
    res.json(result);
});

const webhookChapa = asyncHandler(async (req, res) => {
    const signature = req.headers['chapa-signature'] || req.headers['x-chapa-signature'] || '';
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const result = await paymentService.handleChapaWebhook(rawBody, signature);
    res.json(result);
});

const getWallet = asyncHandler(async (req, res) => {
    const data = await paymentService.getMyWalletLedger(req.supabase, req.user.id);
    res.json(data);
});

const creditTestWallet = asyncHandler(async (req, res) => {
    const result = await paymentService.creditTestWallet(req.supabase, req.body.amount, req.body.description);
    res.status(201).json(result);
});

module.exports = { initChapa, verifyChapa, webhookChapa, getWallet, creditTestWallet };
