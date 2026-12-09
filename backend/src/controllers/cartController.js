const { asyncHandler } = require('../middleware/errorHandler');
const cartService = require('../services/cartService');

const getCart = asyncHandler(async (req, res) => {
    const items = await cartService.getCart(req.supabase, req.user.id);
    res.json({ items });
});

const addItem = asyncHandler(async (req, res) => {
    const items = await cartService.addCartItem(req.supabase, req.user.id, req.body.product_id, req.body.quantity);
    res.status(201).json({ items });
});

const updateItem = asyncHandler(async (req, res) => {
    const items = await cartService.updateCartItem(req.supabase, req.user.id, req.params.productId, req.body.quantity);
    res.json({ items });
});

const removeItem = asyncHandler(async (req, res) => {
    const items = await cartService.removeCartItem(req.supabase, req.user.id, req.params.productId);
    res.json({ items });
});

const clearCart = asyncHandler(async (req, res) => {
    const items = await cartService.clearCart(req.supabase, req.user.id);
    res.json({ items });
});

module.exports = { getCart, addItem, updateItem, removeItem, clearCart };
