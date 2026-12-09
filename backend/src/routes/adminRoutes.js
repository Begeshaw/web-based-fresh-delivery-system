const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole, requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/export-backup', adminController.exportBackup);

// Super Admin protected full user/admin CRUD (other admins cannot CRUD Super Admin)
router.post('/users', requireSuperAdmin, adminController.createUser);
router.patch('/users/:id', requireSuperAdmin, adminController.updateUser);
router.delete('/users/:id', requireSuperAdmin, adminController.deleteUser);
router.patch('/users/:id/status', adminController.toggleUserStatus);

// Verification
router.patch('/farmers/:id/verify', adminController.verifyFarmer);
router.patch('/delivery-personnel/:id/verify', adminController.verifyDelivery);

// Products CRUD
router.patch('/products/:id/availability', adminController.toggleProduct);
router.delete('/products/:id', requireSuperAdmin, adminController.deleteProduct);

// Categories CRUD
router.post('/categories', adminController.createCategory);
router.patch('/categories/:id', requireSuperAdmin, adminController.updateCategory);
router.delete('/categories/:id', requireSuperAdmin, adminController.deleteCategory);

// Orders & Deliveries CRUD
router.patch('/orders/:id/status', requireSuperAdmin, adminController.updateOrderStatus);
router.delete('/orders/:id', requireSuperAdmin, adminController.deleteOrder);
router.post('/deliveries/:id/assign', adminController.assignDelivery);

// Kebeles CRUD
router.post('/kebeles', adminController.createKebele);
router.patch('/kebeles/:id', requireSuperAdmin, adminController.updateKebele);
router.delete('/kebeles/:id', requireSuperAdmin, adminController.deleteKebele);
router.patch('/kebeles/:id/toggle', adminController.toggleKebele);

// Reviews & Settings CRUD (Super Admin)
router.delete('/reviews/:id', requireSuperAdmin, adminController.deleteReview);
router.put('/settings/:key', requireSuperAdmin, adminController.updateSetting);

module.exports = router;
