const express = require('express');
const multer = require('multer');
const productController = require('../controllers/productController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/categories', productController.getCategories);
router.get('/products', productController.getProducts);
router.post('/products/upload-image', requireAuth, requireRole('farmer', 'admin'), upload.single('image'), productController.uploadImage);
router.get('/products/:id', productController.getProductById);

router.post('/products', requireAuth, requireRole('farmer', 'admin'), productController.createProduct);
router.patch('/products/:id', requireAuth, requireRole('farmer', 'admin'), productController.updateProduct);
router.delete('/products/:id', requireAuth, requireRole('farmer', 'admin'), productController.deleteProduct);

module.exports = router;
