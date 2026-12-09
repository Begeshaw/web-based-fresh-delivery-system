import { getSupabase } from './supabase.js';
import { isValidEmail } from './utils.js';

export function getDashboardUrl(roleName) {
    switch (roleName) {
        case 'admin': return '/pages/admin-dashboard.html';
        case 'farmer': return '/pages/farmer-dashboard.html';
        case 'delivery': return '/pages/delivery-dashboard.html';
        default: return '/pages/customer-dashboard.html';
    }
}

export async function getCurrentUserContext() {
    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

    if (error) throw error;

    let farmerProfile = null;
    let deliveryProfile = null;

    if (profile?.role_name === 'farmer') {
        const { data } = await supabase
            .from('farmer_profiles')
            .select('*')
            .eq('user_id', session.user.id)
            .maybeSingle();
        farmerProfile = data;
    } else if (profile?.role_name === 'delivery') {
        const { data } = await supabase
            .from('delivery_profiles')
            .select('*')
            .eq('user_id', session.user.id)
            .maybeSingle();
        deliveryProfile = data;
    }

    return {
        session,
        user: session.user,
        profile,
        farmerProfile,
        deliveryProfile
    };
}

export async function requireRole(allowedRoles = []) {
    try {
        const ctx = await getCurrentUserContext();
        if (!ctx || !ctx.profile) {
            const next = encodeURIComponent(window.location.pathname + window.location.search);
            window.location.replace(`/pages/login.html?next=${next}`);
            return null;
        }
        if (!ctx.profile.is_active) {
            await signOutUser();
            window.location.replace('/pages/login.html?reason=inactive');
            return null;
        }
        if (allowedRoles.length && !allowedRoles.includes(ctx.profile.role_name)) {
            window.location.replace(getDashboardUrl(ctx.profile.role_name));
            return null;
        }
        return ctx;
    } catch {
        window.location.replace('/pages/login.html');
        return null;
    }
}

export async function signInUser(email, password) {
    if (!isValidEmail(email)) throw new Error('Please enter a valid email address.');
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');

    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;

    const ctx = await getCurrentUserContext();
    return ctx;
}

export async function registerUser({
    email,
    password,
    fullName,
    phone,
    role = 'customer',
    preferredLanguage = 'en',
    farmName = '',
    farmLocation = '',
    idDocumentNumber = '',
    farmDescription = '',
    vehicleType = 'motorcycle',
    plateNumber = ''
}) {
    if (!isValidEmail(email)) throw new Error('Please enter a valid email address.');
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (!fullName || fullName.trim().length < 2) throw new Error('Full name is required.');
    if (!['customer', 'farmer', 'delivery'].includes(role)) {
        throw new Error('Invalid registration role selected.');
    }

    if (role === 'farmer' && (!farmName || farmName.trim().length < 2)) {
        throw new Error('Farm name is required for farmer registration.');
    }

    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.signUp({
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
    if (error) throw error;
    return data;
}

export async function signOutUser() {
    const supabase = await getSupabase();
    await supabase.auth.signOut();
}

export async function updateMyProfile(updates) {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not signed in.');

    const safePayload = {
        full_name: updates.full_name,
        phone: updates.phone,
        kebele_id: updates.kebele_id || null,
        address_detail: updates.address_detail || null,
        preferred_language: updates.preferred_language || 'en'
    };

    const { data, error } = await supabase
        .from('profiles')
        .update(safePayload)
        .eq('id', user.id)
        .select('*')
        .single();

    if (error) throw error;
    return data;
}
