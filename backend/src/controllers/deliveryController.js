const { asyncHandler } = require('../middleware/errorHandler');
const deliveryService = require('../services/deliveryService');

const getDashboard = asyncHandler(async (req, res) => {
    const data = await deliveryService.getDeliveryDashboardData(req.supabase, req.user.id, req.deliveryProfile);
    res.json(data);
});

const updateStatus = asyncHandler(async (req, res) => {
    const result = await deliveryService.updateDeliveryStatus(req.supabase, req.params.id, req.body.status, req.body.notes);
    res.json(result);
});

const updateProfile = asyncHandler(async (req, res) => {
    const deliveryProfile = await deliveryService.updateDeliveryProfile(req.supabase, req.user.id, req.deliveryProfile, req.body);
    res.json({ deliveryProfile });
});

module.exports = { getDashboard, updateStatus, updateProfile };
