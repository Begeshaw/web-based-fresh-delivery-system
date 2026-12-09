const { asyncHandler } = require('../middleware/errorHandler');
const orderService = require('../services/orderService');

const getKebeles = asyncHandler(async (_req, res) => {
    const kebeles = await orderService.listActiveKebeles();
    res.json({ kebeles });
});

const createOrder = asyncHandler(async (req, res) => {
    const result = await orderService.createOrder(req.supabase, req.body);
    res.status(201).json(result);
});

const getMyOrders = asyncHandler(async (req, res) => {
    const orders = await orderService.listCustomerOrders(req.supabase, req.user.id);
    res.json({ orders });
});

const cancelOrder = asyncHandler(async (req, res) => {
    const result = await orderService.cancelOrder(req.supabase, req.params.id, req.body.reason);
    res.json(result);
});

const submitReview = asyncHandler(async (req, res) => {
    const review = await orderService.submitReview(req.supabase, req.user.id, req.body);
    res.status(201).json({ review });
});

const getNotifications = asyncHandler(async (req, res) => {
    const notifications = await orderService.listNotifications(req.supabase, req.user.id);
    res.json({ notifications });
});

const markNotificationsRead = asyncHandler(async (req, res) => {
    const result = await orderService.markAllNotificationsRead(req.supabase, req.user.id);
    res.json(result);
});

module.exports = {
    getKebeles,
    createOrder,
    getMyOrders,
    cancelOrder,
    submitReview,
    getNotifications,
    markNotificationsRead
};
