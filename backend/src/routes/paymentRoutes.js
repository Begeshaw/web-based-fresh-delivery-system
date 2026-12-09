const express = require('express');
const paymentController = require('../controllers/paymentController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/chapa/init', requireAuth, paymentController.initChapa);
router.post('/chapa/verify', requireAuth, paymentController.verifyChapa);
router.post('/chapa/webhook', express.text({ type: 'application/json' }), paymentController.webhookChapa);
router.get('/wallet', requireAuth, paymentController.getWallet);
router.post('/wallet/credit-test', requireAuth, paymentController.creditTestWallet);

module.exports = router;
