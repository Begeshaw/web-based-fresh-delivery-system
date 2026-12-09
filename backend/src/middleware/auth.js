const config = require('../config/env');
const { supabaseAdmin, createUserClient } = require('../config/supabase');
const { AppError, asyncHandler } = require('./errorHandler');

function isSuperAdminProfile(profile) {
    if (!profile || profile.role_name !== 'admin' || !profile.is_active) return false;
    return Boolean(
        profile.is_super_admin === true ||
        (config.superAdminEmail && profile.email?.toLowerCase() === config.superAdminEmail)
    );
}

/**
 * Verifies Supabase JWT via Auth server and loads authoritative profile & role from PostgreSQL.
 * Never trusts role information supplied by the client.
 */
const requireAuth = asyncHandler(async (req, _res, next) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
        throw new AppError('Authentication required.', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        throw new AppError('Missing bearer token.', 401);
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData?.user) {
        throw new AppError('Invalid or expired session token.', 401);
    }

    const user = userData.user;
    const { data: profile, error: profErr } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

    if (profErr || !profile) {
        throw new AppError('User profile not found.', 403);
    }

    if (!profile.is_active) {
        throw new AppError('Account is deactivated. Contact an administrator.', 403);
    }

    const superAdminFlag = isSuperAdminProfile(profile);
    profile.is_super_admin = superAdminFlag;

    let farmerProfile = null;
    let deliveryProfile = null;

    if (profile.role_name === 'farmer') {
        const { data } = await supabaseAdmin
            .from('farmer_profiles')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();
        farmerProfile = data || null;
    } else if (profile.role_name === 'delivery') {
        const { data } = await supabaseAdmin
            .from('delivery_profiles')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();
        deliveryProfile = data || null;
    }

    req.token = token;
    req.user = user;
    req.profile = profile;
    req.isSuperAdmin = superAdminFlag;
    req.farmerProfile = farmerProfile;
    req.deliveryProfile = deliveryProfile;
    req.supabase = createUserClient(token);
    next();
});

function requireRole(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.profile) {
            return next(new AppError('Authentication required.', 401));
        }
        if (!allowedRoles.includes(req.profile.role_name)) {
            return next(new AppError(`Forbidden: requires role [${allowedRoles.join(', ')}].`, 403));
        }
        next();
    };
}

function requireSuperAdmin(req, _res, next) {
    if (!req.profile || !req.isSuperAdmin) {
        return next(new AppError('Forbidden: Super Admin privileges required.', 403));
    }
    next();
}

module.exports = { requireAuth, requireRole, requireSuperAdmin, isSuperAdminProfile };
