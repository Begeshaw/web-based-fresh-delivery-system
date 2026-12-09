const { asyncHandler } = require('../middleware/errorHandler');
const adminService = require('../services/adminService');

const getDashboard = asyncHandler(async (req, res) => {
    const data = await adminService.getFullAdminDashboard(req.supabase);
    res.json(data);
});

const verifyFarmer = asyncHandler(async (req, res) => {
    const result = await adminService.verifyFarmer(req.supabase, req.params.id, req.body.status, req.body.reason);
    res.json(result);
});

const verifyDelivery = asyncHandler(async (req, res) => {
    const result = await adminService.verifyDeliveryPerson(req.supabase, req.params.id, req.body.status, req.body.reason);
    res.json(result);
});

const exportBackup = asyncHandler(async (_req, res) => {
    const backup = await adminService.exportDatabaseBackup();
    res.json(backup);
});

const toggleUserStatus = asyncHandler(async (req, res) => {
    const profile = await adminService.toggleUserActive(req.supabase, req.params.id, req.body.is_active);
    res.json({ profile });
});

const toggleProduct = asyncHandler(async (req, res) => {
    const product = await adminService.toggleProductAvailability(req.supabase, req.params.id, req.body.is_available);
    res.json({ product });
});

const createCategory = asyncHandler(async (req, res) => {
    const category = await adminService.createCategory(req.supabase, req.body);
    res.status(201).json({ category });
});

const assignDelivery = asyncHandler(async (req, res) => {
    const result = await adminService.assignDelivery(req.supabase, req.params.id, req.body.delivery_person_id);
    res.json(result);
});

const createKebele = asyncHandler(async (req, res) => {
    const kebele = await adminService.createKebele(req.supabase, req.body);
    res.status(201).json({ kebele });
});

const toggleKebele = asyncHandler(async (req, res) => {
    const kebele = await adminService.toggleKebele(req.supabase, req.params.id, req.body.is_active);
    res.json({ kebele });
});

module.exports = {
    getDashboard,
    verifyFarmer,
    verifyDelivery,
    exportBackup,
    toggleUserStatus,
    toggleProduct,
    createCategory,
    assignDelivery,
    createKebele,
    toggleKebele
};
