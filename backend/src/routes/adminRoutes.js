const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));
router.get('/dashboard', adminController.getDashboard);
router.get('/export-backup', adminController.exportBackup);
router.patch('/farmers/:id/verify', adminController.verifyFarmer);
router.patch('/delivery-personnel/:id/verify', adminController.verifyDelivery);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.patch('/products/:id/availability', adminController.toggleProduct);
router.post('/categories', adminController.createCategory);
router.post('/deliveries/:id/assign', adminController.assignDelivery);
router.post('/kebeles', adminController.createKebele);
router.patch('/kebeles/:id/toggle', adminController.toggleKebele);

module.exports = router;
