const express = require('express');
const deliveryController = require('../controllers/deliveryController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('delivery', 'admin'));
router.get('/dashboard', deliveryController.getDashboard);
router.patch('/profile', deliveryController.updateProfile);
router.patch('/assignments/:id/status', deliveryController.updateStatus);

module.exports = router;
