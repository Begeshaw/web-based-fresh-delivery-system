const express = require('express');
const orderController = require('../controllers/orderController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/kebeles', orderController.getKebeles);

router.get('/orders', requireAuth, orderController.getMyOrders);
router.post('/orders', requireAuth, orderController.createOrder);
router.post('/orders/:id/cancel', requireAuth, orderController.cancelOrder);

router.post('/reviews', requireAuth, orderController.submitReview);
router.get('/notifications', requireAuth, orderController.getNotifications);
router.patch('/notifications/read-all', requireAuth, orderController.markNotificationsRead);

module.exports = router;
