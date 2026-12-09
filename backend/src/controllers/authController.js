const { asyncHandler } = require('../middleware/errorHandler');
const authService = require('../services/authService');

const register = asyncHandler(async (req, res) => {
    const result = await authService.registerUser(req.body);
    res.status(201).json(result);
});

const login = asyncHandler(async (req, res) => {
    const result = await authService.loginUser(req.body.email, req.body.password);
    res.json(result);
});

const me = asyncHandler(async (req, res) => {
    res.json({
        user: req.user,
        profile: req.profile,
        farmerProfile: req.farmerProfile,
        deliveryProfile: req.deliveryProfile
    });
});

const updateProfile = asyncHandler(async (req, res) => {
    const updated = await authService.updateProfile(req.supabase, req.user.id, req.body);
    res.json({ profile: updated });
});

const forgotPassword = asyncHandler(async (req, res) => {
    const result = await authService.requestPasswordReset(req.body.email, req.body.redirect_to);
    res.json(result);
});

module.exports = { register, login, me, updateProfile, forgotPassword };
