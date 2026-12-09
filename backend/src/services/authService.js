const { supabaseAnon, supabaseAdmin } = require('../config/supabase');
const { isSuperAdminProfile } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { isValidEmail, isValidEthiopianPhone } = require('../middleware/validate');

async function registerUser(payload) {
    const {
        email, password, fullName, phone, role = 'customer',
        preferredLanguage = 'en', farmName = '', farmLocation = 'Chiro Area',
        idDocumentNumber = '', farmDescription = '', vehicleType = 'motorcycle', plateNumber = ''
    } = payload;

    if (!isValidEmail(email)) throw new AppError('Please enter a valid email address.', 400);
    if (!password || password.length < 8) throw new AppError('Password must be at least 8 characters (NFR-03).', 400);
    if (!fullName || fullName.trim().length < 2) throw new AppError('Full name is required.', 400);
    if (!isValidEthiopianPhone(phone)) throw new AppError('Please enter a valid Ethiopian phone number (+2519... or 09...).', 400);
    if (!['customer', 'farmer', 'delivery'].includes(role)) {
        throw new AppError('Invalid registration role selected.', 400);
    }
    if (role === 'farmer' && (!farmName || farmName.trim().length < 2)) {
        throw new AppError('Farm name is required for farmer registration.', 400);
    }

    const { data, error } = await supabaseAnon.auth.signUp({
        email: email.trim(),
        password,
        options: {
            data: {
                full_name: fullName.trim(),
                phone: phone.trim(),
                role,
                preferred_language: preferredLanguage,
                farm_name: farmName.trim(),
                farm_location: farmLocation.trim() || 'Chiro Area',
                id_document_number: idDocumentNumber.trim(),
                farm_description: farmDescription.trim(),
                vehicle_type: vehicleType,
                plate_number: plateNumber.trim()
            }
        }
    });

    if (error) throw new AppError(error.message, 400);
    return data;
}

async function loginUser(email, password) {
    if (!isValidEmail(email)) throw new AppError('Please enter a valid email address.', 400);
    if (!password || password.length < 6) throw new AppError('Password must be at least 6 characters.', 400);

    const { data, error } = await supabaseAnon.auth.signInWithPassword({
        email: email.trim(),
        password
    });
    if (error) throw new AppError(error.message, 401);

    const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

    if (profile && !profile.is_active) {
        throw new AppError('Your account is currently deactivated. Contact an administrator.', 403);
    }
    if (profile) {
        profile.is_super_admin = isSuperAdminProfile(profile);
    }

    let farmerProfile = null;
    let deliveryProfile = null;
    if (profile?.role_name === 'farmer') {
        const { data: fp } = await supabaseAdmin.from('farmer_profiles').select('*').eq('user_id', data.user.id).maybeSingle();
        farmerProfile = fp;
    } else if (profile?.role_name === 'delivery') {
        const { data: dp } = await supabaseAdmin.from('delivery_profiles').select('*').eq('user_id', data.user.id).maybeSingle();
        deliveryProfile = dp;
    }

    return { session: data.session, user: data.user, profile, farmerProfile, deliveryProfile };
}

async function updateProfile(userSupabase, userId, updates) {
    const safePayload = {
        full_name: updates.full_name?.trim(),
        phone: updates.phone?.trim() || null,
        kebele_id: updates.kebele_id || null,
        address_detail: updates.address_detail?.trim() || null,
        preferred_language: ['en', 'om', 'am'].includes(updates.preferred_language) ? updates.preferred_language : 'en'
    };

    const { data, error } = await userSupabase
        .from('profiles')
        .update(safePayload)
        .eq('id', userId)
        .select('*')
        .single();

    if (error) throw new AppError(error.message, 400);
    return data;
}

async function requestPasswordReset(email, redirectTo) {
    if (!isValidEmail(email)) throw new AppError('Please enter a valid email address.', 400);
    const { error } = await supabaseAnon.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectTo || undefined
    });
    if (error) throw new AppError(error.message, 400);
    return { sent: true, message: 'Password reset instructions have been sent if the email is registered.' };
}

module.exports = { registerUser, loginUser, updateProfile, requestPasswordReset };
