import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import ProductCard from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../services/api';
import { cacheCatalogItem, getCachedCatalogItem } from '../services/offlineDb';

export default function ProductsPage() {
    const [searchParams] = useSearchParams();
    const { addToCart } = useCart();
    const { t, localizedField } = useLanguage();

    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [search, setSearch] = useState(searchParams.get('q') || '');
    const [categoryId, setCategoryId] = useState(searchParams.get('category') || '');
    const [sort, setSort] = useState('featured');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        setSearch(searchParams.get('q') || '');
        setCategoryId(searchParams.get('category') || '');
    }, [searchParams]);

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            const [catRes, prodRes] = await Promise.all([
                apiRequest('/api/categories'),
                apiRequest('/api/products')
            ]);
            const cats = catRes.categories || [];
            const prods = prodRes.products || [];
            setCategories(cats);
            setProducts(prods);
            await Promise.all([
                cacheCatalogItem('categories', cats),
                cacheCatalogItem('products', prods)
            ]);
        } catch (err) {
            const [cachedCats, cachedProds] = await Promise.all([
                getCachedCatalogItem('categories'),
                getCachedCatalogItem('products')
            ]);
            if (cachedCats) setCategories(cachedCats);
            if (cachedProds) setProducts(cachedProds);
            if (!cachedCats && !cachedProds) setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        let list = products.filter(p => {
            if (categoryId && p.category_id !== categoryId) return false;
            if (q) {
                const hay = `${p.name} ${p.name_om || ''} ${p.name_am || ''} ${p.description} ${p.farmer?.farm_name || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (sort === 'price_asc') list = [...list].sort((a, b) => Number(a.price_etb) - Number(b.price_etb));
        if (sort === 'price_desc') list = [...list].sort((a, b) => Number(b.price_etb) - Number(a.price_etb));
        if (sort === 'name_asc') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
        return list;
    }, [products, search, categoryId, sort]);

    return (
        <>
            <Navbar />
            <main className="section">
                <div className="container">
                    <div className="section-header">
                        <div>
                            <h1>{t('nav_products', 'Fresh Produce')}</h1>
                            <p>{t('sec_categories_sub')}</p>
                        </div>
                    </div>

                    <div className="toolbar">
                        <div className="search-box">
                            <input
                                type="search"
                                className="form-control"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t('search_placeholder', 'Search potatoes, tomatoes, mango...')}
                            />
                        </div>
                        <select className="form-control" style={{ maxWidth: '240px' }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                            <option value="">{t('cat_all', 'All Categories')}</option>
                            {categories.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.icon || ''} {localizedField(c, 'name')}
                                </option>
                            ))}
                        </select>
                        <select className="form-control" style={{ maxWidth: '200px' }} value={sort} onChange={(e) => setSort(e.target.value)}>
                            <option value="featured">Featured First</option>
                            <option value="price_asc">Price: Low to High</option>
                            <option value="price_desc">Price: High to Low</option>
                            <option value="name_asc">Name: A to Z</option>
                        </select>
                    </div>

                    {loading ? (
                        <div className="loading-box"><div className="spinner" /></div>
                    ) : error ? (
                        <div className="alert alert-danger" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                            <span>{error}</span>
                            <button type="button" className="btn btn-sm btn-outline" onClick={load}>↻ Retry</button>
                        </div>
                    ) : !filtered.length ? (
                        <div className="empty-state">
                            <div className="empty-icon">🥬</div>
                            <p>{t('empty_products', 'No matching fresh produce found.')}</p>
                        </div>
                    ) : (
                        <div className="product-grid">
                            {filtered.map(p => (
                                <ProductCard key={p.id} product={p} onAddToCart={(prod) => addToCart(prod, 1)} />
                            ))}
                        </div>
                    )}
                </div>
            </main>
            <Footer />
        </>
    );
}
