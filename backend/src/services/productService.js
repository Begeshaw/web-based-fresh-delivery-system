const { supabaseAnon, supabaseAdmin } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

async function listCategories() {
    const { data, error } = await supabaseAnon
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
    if (error) throw new AppError(error.message, 500);
    return data || [];
}

async function listProducts({ categoryId = '', search = '', featuredOnly = false, sort = 'featured', page = 1, limit = 100 }) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 100);
    const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;

    let query = supabaseAnon
        .from('products')
        .select(`
            *,
            category:categories(id, name, slug, name_om, name_am, icon),
            farmer:farmer_profiles(id, farm_name, farm_location, verification_status, user:profiles!farmer_profiles_user_id_fkey(full_name))
        `)
        .eq('is_available', true)
        .gt('available_quantity', 0)
        .range(offset, offset + safeLimit - 1);

    if (categoryId) query = query.eq('category_id', categoryId);
    if (featuredOnly) query = query.eq('is_featured', true);
    if (search) query = query.ilike('name', `%${search.trim()}%`);

    if (sort === 'price_asc') query = query.order('price_etb', { ascending: true });
    else if (sort === 'price_desc') query = query.order('price_etb', { ascending: false });
    else if (sort === 'name_asc') query = query.order('name', { ascending: true });
    else query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) throw new AppError(error.message, 500);
    return (data || []).filter(p => p.farmer?.verification_status === 'verified');
}

async function getProductDetails(productId) {
    const { data: product, error } = await supabaseAnon
        .from('products')
        .select(`
            *,
            category:categories(id, name, slug, name_om, name_am, icon),
            farmer:farmer_profiles(id, farm_name, farm_location, verification_status, description, user:profiles!farmer_profiles_user_id_fkey(full_name, phone))
        `)
        .eq('id', productId)
        .single();

    if (error || !product) throw new AppError('Product not found.', 404);

    const { data: reviews } = await supabaseAnon
        .from('reviews')
        .select('*, customer:profiles(full_name)')
        .eq('product_id', productId)
        .order('created_at', { ascending: false });

    return { product, reviews: reviews || [] };
}

async function createProduct(userSupabase, farmerProfile, payload) {
    if (!farmerProfile || farmerProfile.verification_status !== 'verified') {
        throw new AppError('Your farmer account must be verified by an administrator before publishing products.', 403);
    }
    const price = Number(payload.price_etb);
    const qty = Number(payload.available_quantity);
    if (!payload.name?.trim() || !payload.category_id || !payload.description?.trim()) {
        throw new AppError('Product name, category, and description are required.', 400);
    }
    if (!['kg', 'bunch', 'piece', 'crate'].includes(payload.unit)) {
        throw new AppError('Unit must be kg, bunch, piece, or crate.', 400);
    }
    if (!Number.isFinite(price) || price <= 0) throw new AppError('Price must be greater than 0 ETB.', 400);
    if (!Number.isFinite(qty) || qty < 0) throw new AppError('Quantity cannot be negative.', 400);

    const { data, error } = await userSupabase
        .from('products')
        .insert({
            farmer_id: farmerProfile.id,
            category_id: payload.category_id,
            name: payload.name.trim(),
            name_om: payload.name_om?.trim() || null,
            name_am: payload.name_am?.trim() || null,
            description: payload.description.trim(),
            image_url: payload.image_url?.trim() || '/assets/images/products/default-produce.svg',
            unit: payload.unit,
            price_etb: price,
            available_quantity: qty,
            harvest_info: payload.harvest_info?.trim() || null,
            harvest_date: payload.harvest_date || null,
            is_available: qty > 0
        })
        .select('*')
        .single();

    if (error) throw new AppError(error.message, 400);
    return data;
}

async function updateProduct(userSupabase, productId, payload) {
    const allowed = {};
    const fields = ['category_id', 'name', 'name_om', 'name_am', 'description', 'image_url', 'unit', 'price_etb', 'available_quantity', 'harvest_info', 'harvest_date', 'is_available'];
    for (const f of fields) {
        if (payload[f] !== undefined) allowed[f] = payload[f];
    }
    if (allowed.price_etb !== undefined && Number(allowed.price_etb) <= 0) {
        throw new AppError('Price must be greater than 0 ETB.', 400);
    }
    if (allowed.available_quantity !== undefined && Number(allowed.available_quantity) < 0) {
        throw new AppError('Quantity cannot be negative.', 400);
    }

    const { data, error } = await userSupabase
        .from('products')
        .update(allowed)
        .eq('id', productId)
        .select('*')
        .single();

    if (error) throw new AppError(error.message, 400);
    return data;
}

async function deleteProduct(userSupabase, productId) {
    const { error } = await userSupabase.from('products').delete().eq('id', productId);
    if (error) {
        throw new AppError('Cannot delete product that already has order history; pause availability instead.', 409);
    }
    return { deleted: true };
}

async function uploadProductImage(file, userId, farmerProfile) {
    if (!farmerProfile || farmerProfile.verification_status !== 'verified') {
        throw new AppError('Only verified farmers can upload product photos.', 403);
    }
    if (!file) throw new AppError('No image file uploaded.', 400);

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.mimetype)) {
        throw new AppError('Only JPG, PNG, WebP, or SVG images are allowed.', 400);
    }
    if (file.size > 5 * 1024 * 1024) {
        throw new AppError('Image file must be under 5 MB.', 400);
    }

    const ext = (file.originalname.split('.').pop() || 'png').toLowerCase();
    const storagePath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabaseAdmin.storage
        .from('product-images')
        .upload(storagePath, file.buffer, { contentType: file.mimetype, cacheControl: '3600', upsert: false });

    if (error) throw new AppError(error.message, 400);

    const { data } = supabaseAdmin.storage.from('product-images').getPublicUrl(storagePath);
    return { image_url: data.publicUrl };
}

module.exports = {
    listCategories,
    listProducts,
    getProductDetails,
    createProduct,
    updateProduct,
    deleteProduct,
    uploadProductImage
};
