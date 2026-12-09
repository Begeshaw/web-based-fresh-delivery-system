const { asyncHandler } = require('../middleware/errorHandler');
const productService = require('../services/productService');

const getCategories = asyncHandler(async (_req, res) => {
    const categories = await productService.listCategories();
    res.json({ categories });
});

const getProducts = asyncHandler(async (req, res) => {
    const products = await productService.listProducts({
        categoryId: req.query.category || '',
        search: req.query.q || '',
        featuredOnly: req.query.featured === 'true',
        sort: req.query.sort || 'featured',
        page: req.query.page || 1,
        limit: req.query.limit || 100
    });
    res.json({ products });
});

const getProductById = asyncHandler(async (req, res) => {
    const data = await productService.getProductDetails(req.params.id);
    res.json(data);
});

const createProduct = asyncHandler(async (req, res) => {
    const product = await productService.createProduct(req.supabase, req.farmerProfile, req.body);
    res.status(201).json({ product });
});

const updateProduct = asyncHandler(async (req, res) => {
    const product = await productService.updateProduct(req.supabase, req.params.id, req.body);
    res.json({ product });
});

const deleteProduct = asyncHandler(async (req, res) => {
    const result = await productService.deleteProduct(req.supabase, req.params.id);
    res.json(result);
});

const uploadImage = asyncHandler(async (req, res) => {
    const result = await productService.uploadProductImage(req.file, req.user.id, req.farmerProfile);
    res.status(201).json(result);
});

module.exports = {
    getCategories,
    getProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    uploadImage
};
