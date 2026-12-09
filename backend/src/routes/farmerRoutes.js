const express = require('express');
const farmerController = require('../controllers/farmerController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('farmer', 'admin'));
router.get('/dashboard', farmerController.getDashboard);
router.patch('/profile', farmerController.updateProfile);
router.patch('/order-items/:id/status', farmerController.respondOrderItem);

module.exports = router;
