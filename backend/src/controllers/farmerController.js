const { asyncHandler } = require('../middleware/errorHandler');
const farmerService = require('../services/farmerService');

const getDashboard = asyncHandler(async (req, res) => {
    const data = await farmerService.getFarmerDashboardData(req.supabase, req.user.id, req.farmerProfile);
    res.json(data);
});

const respondOrderItem = asyncHandler(async (req, res) => {
    const result = await farmerService.respondToOrderItem(
        req.supabase,
        req.params.id,
        req.body.status,
        req.body.reason || null
    );
    res.json(result);
});

const updateProfile = asyncHandler(async (req, res) => {
    const farmerProfile = await farmerService.updateFarmerProfile(req.supabase, req.user.id, req.farmerProfile, req.body);
    res.json({ farmerProfile });
});

module.exports = { getDashboard, respondOrderItem, updateProfile };
