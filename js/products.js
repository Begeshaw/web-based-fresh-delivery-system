import { getSupabase } from './supabase.js';
import { cacheCatalogItem, getCachedCatalogItem } from './offline-db.js';
import { escapeHtml, formatEtb } from './utils.js';
import { localizedField, t } from './translations.js';

export async function fetchCategories() {
    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase
            .from('categories')
            .select('*')
            .eq('is_active', true)
            .order('sort_order', { ascending: true });
        if (error) throw error;
        await cacheCatalogItem('categories', data || []);
        return data || [];
    } catch (err) {
        const cached = await getCachedCatalogItem('categories');
        if (cached) return cached;
        throw err;
    }
}

export async function fetchProducts({ categoryId = '', search = '', featuredOnly = false, limit = 100 } = {}) {
    let items = [];
    try {
        const supabase = await getSupabase();
        let query = supabase
            .from('products')
            .select(`
                *,
                category:categories(id, name, slug, name_om, name_am, icon),
                farmer:farmer_profiles(id, farm_name, farm_location, verification_status, user:profiles!farmer_profiles_user_id_fkey(full_name))
            `)
            .eq('is_available', true)
            .gt('available_quantity', 0)
            .order('is_featured', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(limit);

        if (categoryId) query = query.eq('category_id', categoryId);
        if (featuredOnly) query = query.eq('is_featured', true);
        if (search) query = query.ilike('name', `%${search.trim()}%`);

        const { data, error } = await query;
        if (error) throw error;

        items = (data || []).filter(p => p.farmer?.verification_status === 'verified');
        if (!categoryId && !search && !featuredOnly) {
            await cacheCatalogItem('products', items);
        }
        return items;
    } catch (err) {
        const cached = await getCachedCatalogItem('products');
        if (cached) {
            return cached.filter(p => {
                if (categoryId && p.category_id !== categoryId) return false;
                if (featuredOnly && !p.is_featured) return false;
                if (search && !p.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
                return true;
            });
        }
        throw err;
    }
}

export async function fetchProductById(productId) {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('products')
        .select(`
            *,
            category:categories(id, name, slug, name_om, name_am, icon),
            farmer:farmer_profiles(id, farm_name, farm_location, verification_status, description, user:profiles!farmer_profiles_user_id_fkey(full_name, phone))
        `)
        .eq('id', productId)
        .single();
    if (error) throw error;
    return data;
}

export async function fetchProductReviews(productId) {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('reviews')
        .select('*, customer:profiles(full_name)')
        .eq('product_id', productId)
        .order('created_at', { ascending: false });
    if (error) return [];
    return data || [];
}

export function renderProductCard(product, onAddToCart) {
    const catName = product.category ? localizedField(product.category, 'name') : '';
    const title = localizedField(product, 'name');
    const farmerName = product.farmer?.farm_name || product.farmer?.user?.full_name || 'Verified Chiro Farmer';
    const imgSrc = product.image_url || '/assets/images/products/default-produce.svg';

    const card = document.createElement('article');
    card.className = 'product-card';
    card.innerHTML = `
        <a href="/pages/product-details.html?id=${encodeURIComponent(product.id)}" class="product-thumb">
            <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" loading="lazy" onerror="this.src='/assets/images/products/default-produce.svg'">
            <span class="product-cat-tag">${escapeHtml(product.category?.icon || '🌱')} ${escapeHtml(catName)}</span>
        </a>
        <div class="product-body">
            <a href="/pages/product-details.html?id=${encodeURIComponent(product.id)}" class="product-title">${escapeHtml(title)}</a>
            <div class="product-farmer">🌾 ${escapeHtml(farmerName)}</div>
            <p class="product-desc">${escapeHtml(product.description)}</p>
            <div class="product-meta">
                <div class="product-price">${formatEtb(product.price_etb)} <small>/ ${escapeHtml(product.unit)}</small></div>
                <div class="product-stock">${escapeHtml(product.available_quantity)} ${escapeHtml(product.unit)}</div>
            </div>
            <div class="product-actions">
                <button type="button" class="btn btn-primary btn-sm" data-add-cart="${escapeHtml(product.id)}">
                    🛒 ${escapeHtml(t('btn_add_cart', 'Add to Cart'))}
                </button>
                <a href="/pages/product-details.html?id=${encodeURIComponent(product.id)}" class="btn btn-outline btn-sm">
                    ${escapeHtml(t('btn_view_details', 'Details'))}
                </a>
            </div>
        </div>
    `;

    card.querySelector('[data-add-cart]')?.addEventListener('click', () => {
        if (onAddToCart) onAddToCart(product);
    });
    return card;
}

export async function uploadProductImage(file, farmerUserId) {
    if (!file) return null;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
        throw new Error('Only JPG, PNG, WebP, or SVG images are allowed.');
    }
    if (file.size > 5 * 1024 * 1024) {
        throw new Error('Product image must be under 5 MB.');
    }

    const supabase = await getSupabase();
    const ext = file.name.split('.').pop().toLowerCase();
    const path = `${farmerUserId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabase.storage.from('product-images').upload(path, file, {
        cacheControl: '3600',
        upsert: false
    });
    if (error) throw error;

    const { data } = supabase.storage.from('product-images').getPublicUrl(path);
    return data.publicUrl;
}
