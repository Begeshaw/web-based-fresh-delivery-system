const { asyncHandler } = require('../middleware/errorHandler');
const adminService = require('../services/adminService');

const getDashboard = asyncHandler(async (req, res) => {
    const data = await adminService.getFullAdminDashboard(req.supabase, req.isSuperAdmin);
    res.json(data);
});

const createUser = asyncHandler(async (req, res) => {
    const profile = await adminService.createUserBySuperAdmin(req.body);
    res.status(201).json({ profile });
});

const updateUser = asyncHandler(async (req, res) => {
    const profile = await adminService.updateUserByAdmin(req.profile, req.params.id, req.body);
    res.json({ profile });
});

const deleteUser = asyncHandler(async (req, res) => {
    const result = await adminService.deleteUserBySuperAdmin(req.profile, req.params.id);
    res.json(result);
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
    const profile = await adminService.toggleUserActive(req.profile, req.params.id, req.body.is_active);
    res.json({ profile });
});

const toggleProduct = asyncHandler(async (req, res) => {
    const product = await adminService.toggleProductAvailability(req.supabase, req.params.id, req.body.is_available);
    res.json({ product });
});

const deleteProduct = asyncHandler(async (req, res) => {
    const result = await adminService.deleteProductByAdmin(req.params.id);
    res.json(result);
});

const createCategory = asyncHandler(async (req, res) => {
    const category = await adminService.createCategory(req.supabase, req.body);
    res.status(201).json({ category });
});

const updateCategory = asyncHandler(async (req, res) => {
    const category = await adminService.updateCategory(req.params.id, req.body);
    res.json({ category });
});

const deleteCategory = asyncHandler(async (req, res) => {
    const result = await adminService.deleteCategory(req.params.id);
    res.json(result);
});

const assignDelivery = asyncHandler(async (req, res) => {
    const result = await adminService.assignDelivery(req.supabase, req.params.id, req.body.delivery_person_id);
    res.json(result);
});

const updateOrderStatus = asyncHandler(async (req, res) => {
    const order = await adminService.updateOrderStatusByAdmin(req.params.id, req.body.order_status);
    res.json({ order });
});

const deleteOrder = asyncHandler(async (req, res) => {
    const result = await adminService.deleteOrderBySuperAdmin(req.params.id);
    res.json(result);
});

const createKebele = asyncHandler(async (req, res) => {
    const kebele = await adminService.createKebele(req.supabase, req.body);
    res.status(201).json({ kebele });
});

const updateKebele = asyncHandler(async (req, res) => {
    const kebele = await adminService.updateKebele(req.params.id, req.body);
    res.json({ kebele });
});

const deleteKebele = asyncHandler(async (req, res) => {
    const result = await adminService.deleteKebele(req.params.id);
    res.json(result);
});

const toggleKebele = asyncHandler(async (req, res) => {
    const kebele = await adminService.toggleKebele(req.supabase, req.params.id, req.body.is_active);
    res.json({ kebele });
});

const deleteReview = asyncHandler(async (req, res) => {
    const result = await adminService.deleteReviewBySuperAdmin(req.params.id);
    res.json(result);
});

const updateSetting = asyncHandler(async (req, res) => {
    const setting = await adminService.updateSystemSetting(req.profile, req.params.key, req.body.value);
    res.json({ setting });
});

module.exports = {
    getDashboard,
    createUser,
    updateUser,
    deleteUser,
    verifyFarmer,
    verifyDelivery,
    exportBackup,
    toggleUserStatus,
    toggleProduct,
    deleteProduct,
    createCategory,
    updateCategory,
    deleteCategory,
    assignDelivery,
    updateOrderStatus,
    deleteOrder,
    createKebele,
    updateKebele,
    deleteKebele,
    toggleKebele,
    deleteReview,
    updateSetting
};
